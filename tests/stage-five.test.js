import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { calculateLayout } from '../src/layout.js';
import { calculateStageFive, createStageFive, validateStageFive } from '../src/stage-five.js';

const layout = calculateLayout();
const plan = calculateStageFive(layout);
const near = (a, b, epsilon = 0.001) => assert.ok(Math.abs(a - b) < epsilon, `${a} != ${b}`);

test('108 panels preserve dimensions, both gaps, and purlin support planes', () => {
  for (const check of validateStageFive(layout, plan)) assert.ok(check.pass, check.name);
  const first = plan.parts.find(p => p.side === 1 && p.row === 0 && p.column === 0);
  const last = plan.parts.find(p => p.side === 1 && p.row === 2 && p.column === 17);
  near(first.x - first.width / 2, -layout.width / 2);
  near(last.x + last.width / 2, layout.width / 2);
  near(last.start + last.length, layout.slopeLength);
});

test('rendered panel envelope is accurate, frames have empty backs, and geometry is shared', () => {
  const model = createStageFive(layout, plan); model.group.updateMatrixWorld(true);
  assert.equal(model.selectable.length, 108);
  for (const mesh of model.selectable) {
    const p = mesh.userData;
    // Frame geometry itself supplies the nominal structural envelope; fine grid is visual only.
    mesh.geometry.computeBoundingBox();
    const size = mesh.geometry.boundingBox.getSize(new THREE.Vector3()).multiplyScalar(1000);
    near(size.x, 1303); near(size.y, 33); near(size.z, 2384);
    assert.equal(mesh.geometry, model.selectable[0].geometry);
    const local = new THREE.Vector3(0, -p.thickness / 2000, 0);
    const world = local.clone().applyMatrix4(mesh.matrixWorld);
    for (let i = 0; i < 3; i++) near(world.getComponent(i) * 1000, p.bottom[i]);
    // A ray from inside the back must reach the panel at q=100, not a solid body at q=70.
    const direction = new THREE.Vector3(...p.normal);
    const ray = new THREE.Raycaster(world.clone().addScaledVector(direction, 0.001), direction, 0, 0.04);
    const hit = ray.intersectObject(mesh, true)[0];
    assert.ok(hit); near(hit.distance * 1000, 29);
  }
});
