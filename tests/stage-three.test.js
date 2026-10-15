import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { calculateLayout } from '../src/layout.js';
import { calculateStageTwo, createStageTwo } from '../src/stage-two.js';
import { calculateStageThree, createStageThree, validateStageThree } from '../src/stage-three.js';

const layout = calculateLayout();
const plan = calculateStageThree(layout);
const near = (a, b, epsilon = 1e-6) => assert.ok(Math.abs(a - b) < epsilon, `${a} != ${b}`);

test('12 continuous purlin lines match 6 module rows with alternating 1400 and 989 spacing', () => {
  assert.equal(plan.parts.length, 12);
  for (const check of validateStageThree(layout, plan)) assert.ok(check.pass, check.name);
  for (const side of [-1, 1]) {
    const lines = plan.parts.filter(p => p.side === side);
    for (let i = 1; i < lines.length; i++) near(lines[i].alongSlope - lines[i - 1].alongSlope, i % 2 ? 1400 : 989);
    for (const p of lines) {
      near(Math.abs(p.top[2]), 2.5 + p.alongSlope * Math.cos(layout.angle));
      near(p.length, 23429);
      near(layout.xs[0] + p.length / 2, 545);
    }
  }
});

test('rotated purlin geometry has 40 by 70 cross section and bottom corners meet the rafter plane', () => {
  const { group, selectable } = createStageThree(layout, plan);
  group.updateMatrixWorld(true);
  for (const mesh of selectable) {
    near(mesh.rotation.x, mesh.userData.side * layout.angle);
    assert.equal(mesh.material.color.getHex(), 0xc0c0c0);
    const geometry = mesh.geometry;
    geometry.computeBoundingBox();
    near(geometry.boundingBox.max.x - geometry.boundingBox.min.x, 23.429, 0.000002);
    near(geometry.boundingBox.max.y - geometry.boundingBox.min.y, 0.07, 1e-7);
    near(geometry.boundingBox.max.z - geometry.boundingBox.min.z, 0.04, 1e-7);
    const positions = geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      if (Math.abs(positions.getY(i) + 0.035) > 1e-7) continue;
      const point = new THREE.Vector3().fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
      near(point.y * 1000, plan.rafterTopAt(point.z * 1000), 0.001);
    }
  }
});

test('96 rafter junctions keep a single contact surface and purlin underside remains elsewhere', () => {
  const rafters = createStageTwo(layout, calculateStageTwo(layout));
  const purlins = createStageThree(layout, plan);
  rafters.group.updateMatrixWorld(true);
  purlins.group.updateMatrixWorld(true);
  let contacts = 0;
  for (const purlin of purlins.selectable) {
    const p = purlin.userData;
    const normal = new THREE.Vector3(...p.normal);
    for (let frame = 0; frame < layout.frameCount; frame++) {
      const contact = new THREE.Vector3(layout.xs[frame] / 1000, p.bottom[1] / 1000, p.bottom[2] / 1000);
      const ray = new THREE.Raycaster(contact.clone().addScaledVector(normal, -0.02), normal, 0, 0.03);
      const rafter = rafters.selectable.find(m => m.userData.type === '斜梁' && m.userData.frame === frame && m.userData.side === p.side);
      assert.ok(ray.intersectObject(rafter, false).some(hit => Math.abs(hit.distance - 0.02) < 0.000005));
      assert.equal(ray.intersectObject(purlin, false).length, 0, `duplicate contact patch ${p.id} frame ${frame}`);
      contacts++;
    }
    const mid = (layout.xs[0] + layout.xs[1]) / 2000;
    const bottom = new THREE.Vector3(mid, p.bottom[1] / 1000, p.bottom[2] / 1000);
    const ray = new THREE.Raycaster(bottom.clone().addScaledVector(normal, -0.02), normal, 0, 0.03);
    assert.ok(ray.intersectObject(purlin, false).some(hit => Math.abs(hit.distance - 0.02) < 0.000005));
  }
  assert.equal(contacts, 96);
});
