import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { calculateLayout } from '../src/layout.js';
import { createStageOne } from '../src/stage-one.js';
import { calculateStageTwo, createStageTwo, validateStageTwo } from '../src/stage-two.js';

const layout = calculateLayout();
const plan = calculateStageTwo(layout);
const near = (a, b, epsilon = 1e-6) => assert.ok(Math.abs(a - b) < epsilon, `${a} != ${b}`);

test('stage two contains exactly the approved structural members and passes node checks', () => {
  const counts = Object.fromEntries(['斜梁', '屋脊连接板', '坡向斜撑', '腰梁', '八字撑'].map(type =>
    [type, plan.parts.filter(p => p.type === type).length]));
  assert.deepEqual(counts, { '斜梁': 16, '屋脊连接板': 8, '坡向斜撑': 16, '腰梁': 14, '八字撑': 28 });
  for (const check of validateStageTwo(layout, plan)) assert.ok(check.pass, check.name);
  assert.equal(plan.parts.length, 82);
});

test('mitered rafters meet at the ridge, preserve 80 by 100 section and touch all column corners', () => {
  for (const rafter of plan.parts.filter(p => p.type === '斜梁')) {
    const a = rafter.points[0]; const b = rafter.points[4];
    near(Math.abs(b[1] - a[1]) / Math.abs(b[2] - a[2]), Math.tan(layout.angle));
    near(rafter.points[1][0] - a[0], 80);
    near((rafter.points[3][1] - a[1]) * Math.cos(layout.angle), 100);
    const ridge = rafter.points.filter(v => v[2] === 0);
    assert.equal(ridge.length, 4);
    near(Math.max(...ridge.map(v => v[1])), plan.ridgeTop);
    const columns = layout.columns.filter(c => c.frame === rafter.frame && Math.sign(c.z) === rafter.side);
    for (const c of columns) {
      for (let i = 0; i < 2; i++) {
        const z = c.z + (i ? 50 : -50);
        near(a[1] + (z - a[2]) * (b[1] - a[1]) / (b[2] - a[2]), c.edgeHeights[i]);
      }
    }
  }
  for (const plate of plan.parts.filter(p => p.type === '屋脊连接板')) near(plate.top, plan.ridgeTop);
});

test('brace cut faces meet supporting planes without floating or piercing the opposite faces', () => {
  for (const brace of plan.parts.filter(p => p.type === '坡向斜撑' || p.type === '八字撑')) {
    const column = layout.columns.find(c => c.id === brace.columnId);
    const inSlope = brace.type === '坡向斜撑';
    const axis = inSlope ? 2 : 0;
    const center = inSlope ? column.z : column.x;
    const half = inSlope ? 50 : 40;
    for (const vertex of brace.points.slice(0, 4)) near(vertex[axis], center + brace.side * half);
    for (const vertex of brace.points) {
      assert.ok(brace.side * (vertex[axis] - center) >= half - 1e-6);
      if (inSlope) assert.ok(vertex[1] <= layout.topAt(vertex[2]) + 1e-6);
      else assert.ok(vertex[1] <= 1180 + 1e-6 && vertex[1] > 100);
    }
    assert.ok(brace.shortEdge >= 1000);
    near(brace.length, 800 * Math.SQRT2);
    near(brace.angleToColumn, 45);
  }
});

test('rendered geometry retains cut planes and no future-stage objects are created', () => {
  const rendered = createStageTwo(layout, plan);
  assert.equal(rendered.selectable.length, 82);
  for (const mesh of rendered.selectable) {
    assert.equal(mesh.userData.stage, 2);
    if (mesh.userData.points) {
      const vertices = mesh.geometry.getAttribute('position');
      const expected = [...mesh.userData.points, ...mesh.userData.innerPoints];
      for (let i = 0; i < expected.length; i++) {
        for (let axis = 0; axis < 3; axis++) near(vertices.getComponent(i, axis) * 1000, expected[i][axis], 0.001);
      }
    }
    if (mesh.userData.type === '斜梁') assert.equal(mesh.material.color.getHex(), 0xc0c0c0);
    if (mesh.userData.type === '腰梁') {
      mesh.geometry.computeBoundingBox();
      const box = mesh.geometry.boundingBox;
      near((box.max.y - box.min.y) * 1000, 40, 0.001);
      near((box.max.z - box.min.z) * 1000, 70, 0.001);
    }
  }
});

test('brace-to-column joint has one visible contact surface, without a duplicate brace end cap', () => {
  const first = createStageOne(layout);
  const second = createStageTwo(layout, plan);
  first.group.updateMatrixWorld(true);
  second.group.updateMatrixWorld(true);
  for (const mesh of second.selectable.filter(p => p.userData.type === '八字撑' || p.userData.type === '坡向斜撑')) {
    const part = mesh.userData;
    const axis = part.type === '八字撑' ? 0 : 2;
    const direction = new THREE.Vector3();
    direction.setComponent(axis, -part.side);
    const origin = new THREE.Vector3(...part.start.map(n => n / 1000));
    origin.setComponent(axis, origin.getComponent(axis) + part.side * 0.02);
    const ray = new THREE.Raycaster(origin, direction, 0, 0.03);
    const column = first.selectable.find(c => c.userData.type === '立柱' && c.userData.id === part.columnId);
    assert.ok(ray.intersectObject(column, false).some(hit => Math.abs(hit.distance - 0.02) < 0.000005), part.id);
    assert.equal(ray.intersectObject(mesh, false).length, 0, `${part.id} contains a coplanar contact cap`);
  }
});
