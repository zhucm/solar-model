import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { calculateLayout } from '../src/layout.js';
import { columnGeometry } from '../src/stage-one.js';
import { calculateStageTwo, createStageTwo } from '../src/stage-two.js';
import { createStageThree } from '../src/stage-three.js';

const layout = calculateLayout();
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.001, `${a} != ${b}`);

test('column internal opening is 76 by 96 and follows the same 5-degree top cut', () => {
  for (const c of layout.columns) {
    const positions = columnGeometry(c, layout.p).getAttribute('position');
    near((positions.getX(9) - positions.getX(8)) * 1000, 76);
    near((positions.getZ(10) - positions.getZ(8)) * 1000, 96);
    for (const i of [12, 13, 14, 15]) {
      const z = positions.getZ(i) * 1000;
      const height = c.edgeHeights[0] + (z + 50) / 100 * (c.edgeHeights[1] - c.edgeHeights[0]);
      near(positions.getY(i) * 1000, height);
    }
  }
});

test('rafter cavity is 76 wide and 96 normal height without changing outer cut corners', () => {
  const plan = calculateStageTwo(layout);
  for (const p of plan.parts.filter(p => p.type === '斜梁')) {
    near(p.innerPoints[1][0] - p.innerPoints[0][0], 76);
    near((p.innerPoints[3][1] - p.innerPoints[0][1]) * Math.cos(layout.angle), 96);
    near((p.innerPoints[0][1] - p.points[0][1]) * Math.cos(layout.angle), 2);
    near(p.innerPoints[0][2], p.points[0][2]);
  }
});

test('purlin ends have a genuine 36 by 66 opening and 2-mm annular rim', () => {
  const { group, selectable } = createStageThree(layout);
  group.updateMatrixWorld(true);
  for (const mesh of selectable) {
    const positions = mesh.geometry.getAttribute('position');
    near((positions.getZ(9) - positions.getZ(8)) * 1000, 36);
    near((positions.getY(10) - positions.getY(8)) * 1000, 66);
    const x = mesh.userData.length / 2000;
    const localOrigin = new THREE.Vector3(-x - 0.05, 0, 0);
    const direction = new THREE.Vector3(1, 0, 0).transformDirection(mesh.matrixWorld);
    const ray = new THREE.Raycaster(localOrigin.applyMatrix4(mesh.matrixWorld), direction, 0, 0.1);
    assert.equal(ray.intersectObject(mesh, false).length, 0, `${mesh.name} opening is filled`);
    const rimOrigin = new THREE.Vector3(-x - 0.05, 0.034, 0).applyMatrix4(mesh.matrixWorld);
    ray.set(rimOrigin, direction);
    assert.ok(ray.intersectObject(mesh, false).some(hit => Math.abs(hit.distance - 0.05) < 0.000005), `${mesh.name} rim is missing`);
  }
});

test('all previously solid support members now include hollow inner walls', () => {
  const { selectable } = createStageTwo(layout);
  for (const mesh of selectable.filter(p => ['腰梁', '坡向斜撑', '八字撑'].includes(p.userData.type))) {
    assert.ok(mesh.geometry.getAttribute('position').count >= 16);
    if (mesh.userData.type === '腰梁') {
      const positions = mesh.geometry.getAttribute('position');
      near((positions.getY(10) - positions.getY(8)) * 1000, 36);
      near((positions.getZ(9) - positions.getZ(8)) * 1000, 66);
    } else {
      const outer = mesh.userData.points;
      const inner = mesh.userData.innerPoints;
      const axis = mesh.userData.type === '坡向斜撑' ? 0 : 2;
      near(inner[1][axis] - inner[0][axis], 36);
      near(outer[1][axis] - inner[1][axis], 2);
    }
  }
});
