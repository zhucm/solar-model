import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { calculateLayout } from '../src/layout.js';
import { calculateStageTwo } from '../src/stage-two.js';
import { createStageThree } from '../src/stage-three.js';
import { calculateStageFour, createStageFour, validateStageFour } from '../src/stage-four.js';

const layout = calculateLayout();
const plan = calculateStageFour(layout);
const near = (a, b, epsilon = 0.001) => assert.ok(Math.abs(a - b) < epsilon, `${a} != ${b}`);

test('all north and south 3# channels meet at a continuous vertical ridge seam', () => {
  for (const x of plan.drainXs) {
    const ends = [-1, 1].map(side => {
      const p = plan.parts.find(p => p.type === '3#水槽' && p.side === side && p.boundaryX === x);
      const seam = p.faces.flat().filter(v => Math.abs(v[2]) < 0.001);
      assert.ok(seam.length >= 6);
      assert.ok(p.faces.flat().every(v => side * v[2] >= -0.001));
      return seam;
    });
    for (const vertex of ends[0]) {
      assert.ok(ends[1].some(v => Math.hypot(...v.map((n, i) => n - vertex[i])) < 0.001));
    }
  }
});

test('ridge gutter has open outlets and descending tongues toward both slopes', () => {
  const water = createStageFour(layout, plan);
  const ridge = water.selectable.find(mesh => mesh.name === 'GR');
  ridge.updateMatrixWorld(true);
  const tongues = plan.parts.filter(p => p.id.startsWith('DR-'));
  assert.equal(tongues.length, 12);
  for (const side of [-1, 1]) for (const x of plan.drainXs) {
    const u = side * 40;
    const outside = plan.ridgePoint(x, u + side * 5, 25);
    const inside = plan.ridgePoint(x, u - side * 5, 25);
    const ray = new THREE.Raycaster(
      new THREE.Vector3(...outside.map(v => v / 1000)),
      new THREE.Vector3(...inside.map((v, i) => v - outside[i])).normalize(), 0, 0.01);
    assert.equal(ray.intersectObject(ridge, false).length, 0, `ridge outlet blocked at ${side}, ${x}`);
    const tongue = tongues.find(p => p.side === side && p.focus[0] === x);
    assert.ok(tongue);
    assert.ok(tongue.focus[1] < plan.ridgePoint(x, u, 0)[1]);
  }
});

test('all 16 eaves auxiliary tubes remain outside the gutter and touch its inner wall', () => {
  const auxiliaries = plan.parts.filter(p => p.type === '天沟辅助梁');
  assert.equal(auxiliaries.length, 16);
  for (const p of auxiliaries) {
    const origin = new THREE.Vector3(...plan.at(p.side, layout.slopeLength - 50, p.x, 0));
    const tangent = new THREE.Vector3(0, -Math.sin(layout.angle), p.side * Math.cos(layout.angle));
    const normal = new THREE.Vector3(0, Math.cos(layout.angle), p.side * Math.sin(layout.angle));
    const offsets = p.outer.map(v => new THREE.Vector3(...v).sub(origin));
    const us = offsets.map(v => v.dot(tangent));
    const qs = offsets.map(v => v.dot(normal));
    near(Math.min(...us), -40); near(Math.max(...us), 0);
    near(Math.min(...qs), 0); near(Math.max(...qs), 70);
    near(Math.max(...p.outer.map(v => v[0])) - Math.min(...p.outer.map(v => v[0])), 200);
  }
});

test('water collection layout meets component seams, perimeter cover and spacing limits', () => {
  for (const check of validateStageFour(layout, plan)) assert.ok(check.pass, check.name);
  assert.equal(plan.length, 23649);
  near(plan.drainSpacing, 4707.8);
  near(plan.drainXs[0], -layout.width / 2);
  near(plan.drainXs.at(-1), layout.width / 2);
  assert.equal(plan.boundaryXs.length, 17);
  assert.equal(plan.parts.filter(p => p.type === '1#水槽').length, 102);
  for (const side of [-1, 1]) {
    for (const x of [-layout.width / 2, layout.width / 2]) {
      const edge = plan.parts.find(p => p.type === '3#水槽' && p.side === side && p.boundaryX === x);
      assert.ok(edge);
      near(plan.length / 2 - Math.abs(x), 55);
      assert.ok(!plan.parts.some(p => p.type === '1#水槽' && p.boundaryX === x));
    }
  }
  const firstGutter = plan.parts.find(p => p.type === '1#水槽' && p.row === 0);
  const nextGutter = plan.parts.find(p => p.type === '1#水槽' && p.row === 1 && p.side === firstGutter.side);
  near(nextGutter.from - firstGutter.to, 65);
  const seam = plan.rowSeams[0];
  near(seam - firstGutter.to, 32.5);
  near(nextGutter.from - seam, 32.5);
});

test('1# rests on purlin tops and interior 3# wings align with all 48 purlin junctions', () => {
  let count = 0;
  for (const p of plan.purlins.parts) {
    const shallow = plan.at(p.side, p.alongSlope, 0, 70);
    for (let i = 0; i < 3; i++) near(shallow[i], p.top[i]);
    for (const gutter of plan.parts.filter(g => g.type === '3#水槽' && g.side === p.side && !g.edge)) {
      const contact = plan.at(p.side, p.alongSlope, gutter.boundaryX, 0);
      near(contact[1], p.bottom[1]); near(contact[2], p.bottom[2]);
      count++;
    }
  }
  assert.equal(count, 48);
});

test('purlin ends are sealed outside edge channels and edge wings remain continuous', () => {
  const purlins = createStageThree(layout);
  purlins.group.updateMatrixWorld(true);
  let caps = 0;
  for (const mesh of purlins.selectable) {
    near(mesh.userData.length / 2, layout.width / 2 - 55);
    for (const cap of mesh.children.filter(c => c.userData.type === '黑色塑料端封')) {
      caps++;
      assert.equal(cap.material.color.getHex(), 0x16191b);
      near(cap.geometry.parameters.width * 1000, 2);
      near(cap.geometry.parameters.height * 1000, 70);
      near(cap.geometry.parameters.depth * 1000, 40);
      near(Math.abs(cap.position.x) * 1000 - 1, mesh.userData.length / 2);
      assert.ok(Math.abs(cap.position.x) * 1000 + 1 < layout.width / 2 - 40);
      const side = Math.sign(cap.position.x);
      const origin = new THREE.Vector3(cap.position.x + side * 0.01, 0, 0).applyMatrix4(mesh.matrixWorld);
      const direction = new THREE.Vector3(-side, 0, 0);
      const ray = new THREE.Raycaster(origin, direction, 0, 0.02);
      assert.ok(ray.intersectObject(cap, false).length > 0);
    }
  }
  assert.equal(caps, 24);
  const water = createStageFour(layout, plan); water.group.updateMatrixWorld(true);
  for (const gutter of water.selectable.filter(m => m.userData.type === '3#水槽' && m.userData.edge)) {
    for (const p of plan.purlins.parts.filter(p => p.side === gutter.userData.side)) {
      const x = gutter.userData.boundaryX - Math.sign(gutter.userData.boundaryX) * 47.5;
      const position = new THREE.Vector3(...plan.at(p.side, p.alongSlope, x, 0).map(v => v / 1000));
      const normal = new THREE.Vector3(...p.normal);
      const ray = new THREE.Raycaster(position.clone().addScaledVector(normal, 0.01), normal.negate(), 0, 0.02);
      assert.ok(ray.intersectObject(gutter, false).length > 0);
    }
  }
});

test('all rafter sections remain outside the eaves inner-wall plane', () => {
  for (const p of calculateStageTwo(layout).parts.filter(p => p.type === '斜梁')) {
    const origin = new THREE.Vector3(...plan.at(p.side, layout.slopeLength - 50, p.x, 0));
    const tangent = new THREE.Vector3(0, -Math.sin(layout.angle), p.side * Math.cos(layout.angle));
    for (const vertex of p.points) {
      assert.ok(new THREE.Vector3(...vertex).sub(origin).dot(tangent) <= 0.001, p.id);
    }
  }
});

test('2# open ends stop inside edge 3# channels with unobstructed vertical drainage', () => {
  const { selectable, group } = createStageFour(layout, plan);
  group.updateMatrixWorld(true);
  const normal = side => new THREE.Vector3(0, Math.cos(layout.angle), side * Math.sin(layout.angle));
  const outlets = plan.joints.filter(j => j.type === '2#端部落水');
  assert.equal(outlets.length, 8);
  for (const p of plan.parts.filter(p => p.type === '2#水槽')) {
    near(p.length, layout.width);
    const xs = p.faces.flat().map(v => v[0]);
    near(Math.min(...xs), -layout.width / 2);
    near(Math.max(...xs), layout.width / 2);
    for (const x of [-layout.width / 2, layout.width / 2]) {
      const gutter = selectable.find(m => m.userData.type === '3#水槽' && m.userData.side === p.side && m.userData.boundaryX === x);
      // Just beyond the upper channel end, the first surface below is the receiving floor.
      const position = plan.at(p.side, p.seam, x + Math.sign(x) * 5, 0);
      const ray = new THREE.Raycaster(new THREE.Vector3(...position.map(v => v / 1000)), normal(p.side).negate(), 0, 0.1);
      const hits = ray.intersectObjects(selectable, false);
      assert.ok(hits.length > 0);
      assert.equal(hits[0].object, gutter);
      near(hits[0].distance * 1000, 65);
    }
  }
});

test('65-mm channel height is preserved, with a measurable 5-mm normal gap to the 70-mm mounting plane', () => {
  for (const p of plan.parts.filter(p => p.type === '2#水槽')) {
    const a = plan.at(p.side, p.seam, 0, 65);
    const b = plan.at(p.side, p.seam, 0, 70);
    near(Math.hypot(...a.map((v, i) => b[i] - v)), 5);
    const floor = plan.at(p.side, p.seam, 0, 0);
    near(Math.hypot(...a.map((v, i) => v - floor[i])), 65);
    assert.equal(p.windows.length, 4);
    for (const window of p.windows) { near(window.x1 - window.x0, 60); near(window.high - window.low, 50); }
  }
});

test('2# side outlets and gutter entries are geometrically open rather than solid overlapping walls', () => {
  const rendered = createStageFour(layout, plan);
  rendered.group.updateMatrixWorld(true);
  for (const mesh of rendered.selectable.filter(p => p.userData.type === '2#水槽')) {
    const g = mesh.userData;
    const x = plan.drainXs[2];
    const target = new THREE.Vector3(...plan.at(g.side, g.seam + 40, x, 25).map(v => v / 1000));
    const direction = new THREE.Vector3(0, -Math.sin(layout.angle), g.side * Math.cos(layout.angle));
    const ray = new THREE.Raycaster(target.clone().addScaledVector(direction, 0.005), direction.clone().negate(), 0, 0.01);
    assert.equal(ray.intersectObject(mesh, false).length, 0, `${g.id} outlet blocked`);
    const solid = new THREE.Vector3(...plan.at(g.side, g.seam + 40, x + 100, 25).map(v => v / 1000));
    ray.set(solid.clone().addScaledVector(direction, 0.005), direction.clone().negate());
    assert.ok(ray.intersectObject(mesh, false).length > 0, `${g.id} remaining wall missing`);
  }
  assert.equal(rendered.selectable.filter(p => p.userData.type === '天沟端部封板').length, 4);
});

test('water geometry is gray, auxiliary tubes have true 2-mm walls and no future components are added', () => {
  const { selectable } = createStageFour(layout, plan);
  for (const mesh of selectable) {
    assert.equal(mesh.userData.stage, 4);
    if (/水槽|天沟$|封板|导水/.test(mesh.userData.type)) assert.equal(mesh.material.color.getHex(), 0x808080);
    if (mesh.userData.outer && !mesh.userData.bracket) {
      const p = mesh.geometry.getAttribute('position');
      near(Math.hypot(p.getY(10) - p.getY(9), p.getZ(10) - p.getZ(9)) * 1000, 66);
      near(Math.hypot(p.getY(9) - p.getY(8), p.getZ(9) - p.getZ(8)) * 1000, 36);
    }
    const positions = mesh.geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++) assert.ok(Number.isFinite(positions.getX(i)) && Number.isFinite(positions.getY(i)) && Number.isFinite(positions.getZ(i)));
  }
  assert.ok(!selectable.some(p => /组件|落水管/.test(p.userData.type)));
});

test('longitudinal gutter floors stay opaque and continuous at every purlin crossing', () => {
  const rendered = createStageFour(layout, plan);
  rendered.group.updateMatrixWorld(true);
  for (const mesh of rendered.selectable.filter(p => p.userData.type === '1#水槽' || p.userData.type === '3#水槽')) {
    const g = mesh.userData;
    assert.equal(mesh.material.transparent, false);
    assert.equal(mesh.material.opacity, 1);
    // Purlin outlines have zero offset: a positive gutter offset exposes those lines.
    assert.equal(mesh.material.depthTest, true);
    assert.ok(mesh.material.polygonOffsetFactor < 0);
    assert.ok(mesh.material.polygonOffsetUnits < 0);
    const normal = new THREE.Vector3(0, Math.cos(layout.angle), g.side * Math.sin(layout.angle));
    const purlins = plan.purlins.parts.filter(p => p.side === g.side && (g.type === '3#水槽' || p.row === g.row));
    for (const p of purlins) {
      const point = new THREE.Vector3(...plan.at(g.side, p.alongSlope, g.boundaryX, g.type === '1#水槽' ? 70 : -65).map(v => v / 1000));
      const ray = new THREE.Raycaster(point.clone().addScaledVector(normal, 0.01), normal.clone().negate(), 0, 0.02);
      assert.ok(ray.intersectObject(mesh, false).some(hit => Math.abs(hit.distance - 0.01) < 0.000005), `${g.id} has a missing floor at ${p.id}`);
    }
  }
});

test('eaves profile has 140 inner wall, 180 outer wall and an inward high-side return', () => {
  for (const gutter of plan.parts.filter(p => p.type === '天沟')) {
    const origin = new THREE.Vector3(...plan.at(gutter.side, gutter.innerS, 0, 0));
    const tangent = new THREE.Vector3(0, -Math.sin(layout.angle), gutter.side * Math.cos(layout.angle));
    const normal = new THREE.Vector3(0, Math.cos(layout.angle), gutter.side * Math.sin(layout.angle));
    const local = gutter.faces.flat().map(point => {
      const delta = new THREE.Vector3(...point).sub(origin);
      return { u: delta.dot(tangent), q: delta.dot(normal) };
    });
    const levels = u => local.filter(p => Math.abs(p.u - u) < 0.001).map(p => p.q);
    near(Math.max(...levels(0)) - Math.min(...levels(0)), 140);
    near(Math.max(...levels(150)) - Math.min(...levels(150)), 180);
    near(Math.min(...local.map(p => p.q)), -70);
    assert.ok(local.some(p => Math.abs(p.u - 120) < 0.001 && Math.abs(p.q - 110) < 0.001));
    assert.ok(local.some(p => Math.abs(p.u - 120) < 0.001 && Math.abs(p.q - 90) < 0.001));
    assert.ok(!local.some(p => Math.abs(p.u + 30) < 0.001 && p.q < 69.999), 'inner low-side flange must not have the high-side downfold');
    const upright = plan.parts.filter(p => p.type === '天沟七字形方管托架' && p.id.startsWith(`AV-${gutter.side < 0 ? 'S' : 'N'}`));
    for (const bracket of upright) {
      const qs = bracket.outer.map(point => new THREE.Vector3(...point).sub(origin).dot(normal));
      near(Math.min(...qs), -100); near(Math.max(...qs), 50);
    }
    for (const joint of plan.joints.filter(p => p.type === '3/天沟交接' && p.side === gutter.side)) {
      near(new THREE.Vector3(...joint.target).sub(origin).dot(normal), -70);
      near(new THREE.Vector3(...joint.source).sub(origin).dot(normal), -65);
    }
  }
  const south = plan.parts.find(p => p.id === 'E-S'); const north = plan.parts.find(p => p.id === 'E-N');
  assert.equal(south.faces.length, north.faces.length);
  for (let i = 0; i < south.faces.length; i++) for (let j = 0; j < south.faces[i].length; j++) {
    near(south.faces[i][j][0], north.faces[i][j][0]);
    near(south.faces[i][j][1], north.faces[i][j][1]);
    near(south.faces[i][j][2], -north.faces[i][j][2]);
  }
});

test('seven-shaped brackets have two hollow tubes, bearing floor contact and a welded butt joint', () => {
  const brackets = plan.parts.filter(p => p.bracket);
  assert.equal(brackets.length, 32);
  for (const horizontal of brackets.filter(p => p.id.startsWith('AB-'))) {
    const vertical = brackets.find(p => p.id === horizontal.id.replace('AB-', 'AV-'));
    assert.ok(vertical);
    for (const p of [horizontal, vertical]) {
      near(Math.hypot(...p.inner[1].map((n, i) => n - p.inner[0][i])), 26);
      near(Math.hypot(...p.inner[2].map((n, i) => n - p.inner[1][i])), 26);
    }
    for (const vertex of horizontal.outer.slice(4)) {
      assert.ok(vertical.outer.some(v => Math.hypot(...v.map((n, i) => n - vertex[i])) < 0.001) ||
        vertical.outer.some(v => Math.abs(v[0] - vertex[0]) < 0.001));
    }
    const innerS = layout.slopeLength - 50;
    const floor = plan.at(horizontal.side, innerS + 75, horizontal.x + 55, -70);
    const top = horizontal.outer[3].map((v, i) => v + (horizontal.outer[7][i] - v) * (205 / 280));
    top[0] += 15;
    near(Math.hypot(...floor.map((v, i) => v - top[i])), 0);
  }
});
