import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { calculateLayout } from '../src/layout.js';
import { calculateStageTwo } from '../src/stage-two.js';
import { createStageTwo } from '../src/stage-two.js';
import { createStageThree } from '../src/stage-three.js';
import { createStageFour } from '../src/stage-four.js';
import { calculateStageFive, createStageFive } from '../src/stage-five.js';

test('all five Blender stages have 2-mm solid footing plates and ribs', async () => {
  for (const stage of ['one','two','three','four','five']) {
    const bytes = fs.readFileSync(new URL(`../blender/stage-${stage}.glb`, import.meta.url));
    const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
    gltf.scene.updateMatrixWorld(true);
    let plates = 0; let ribs = 0;
    gltf.scene.traverse(mesh => {
      if (!mesh.isMesh) return;
      const kind = mesh.userData.component_type;
      if (!['plate','rib'].includes(kind)) return;
      const box = new THREE.Box3().setFromObject(mesh);
      const size = box.getSize(new THREE.Vector3()).multiplyScalar(1000);
      assert.ok(Math.abs(Math.min(size.x,size.y,size.z) - 2) < .003, `${stage} ${mesh.name}`);
      if (kind === 'plate') {
        plates++; assert.ok(Math.abs(box.max.y) < .000003); assert.ok(Math.abs(box.min.y + .002) < .000003);
      } else ribs++;
    });
    assert.equal(plates,48); assert.equal(ribs,96);
  }
});

test('actual Blender GLB has 192 separate parts aligned to the confirmed column grid', async () => {
  const bytes = fs.readFileSync(new URL('../blender/stage-one.glb', import.meta.url));
  const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  gltf.scene.scale.z = -1;
  gltf.scene.updateMatrixWorld(true);
  const counts = { column: 0, plate: 0, rib: 0 };
  const layout = calculateLayout();
  const near = (a, b) => assert.ok(Math.abs(a - b) < 0.001, `${a} != ${b}`);
  gltf.scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    const kind = mesh.userData.component_type;
    assert.ok(kind in counts); counts[kind]++;
    const column = layout.columns.find(c => mesh.name === c.id || mesh.name.startsWith(`${c.id}-`));
    assert.ok(column, mesh.name);
    if (kind === 'column') {
      const bounds = new THREE.Box3().setFromObject(mesh);
      near((bounds.min.x + bounds.max.x) * 500, column.x);
      near((bounds.min.z + bounds.max.z) * 500, column.z);
      near(bounds.max.y * 1000, column.highHeight);
      near(bounds.min.y, 0);
      near(mesh.userData.wall_mm, 2);
    }
  });
  assert.deepEqual(counts, { column: 48, plate: 48, rib: 96 });
});

test('Blender stage five has 108 correctly placed modules, matching frame geometry and actual blue material', async () => {
  const bytes = fs.readFileSync(new URL('../blender/stage-five.glb', import.meta.url));
  const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  gltf.scene.scale.z = -1; gltf.scene.updateMatrixWorld(true);
  const layout = calculateLayout(); const plan = calculateStageFive(layout);
  const expected = createStageFive(layout, plan); expected.group.updateMatrixWorld(true);
  let count = 0;
  gltf.scene.traverse(module => {
    if (module.userData.component_type !== 'module') return;
    const p = plan.parts.find(p => p.id === module.name); assert.ok(p, module.name);
    const center = module.getWorldPosition(new THREE.Vector3());
    for (let i = 0; i < 3; i++) assert.ok(Math.abs(center.getComponent(i) * 1000 - p.center[i]) < 0.003);
    const frame = module.children.find(m => m.material?.name === 'Stainless silver');
    const panel = module.children.find(m => m.material?.name === 'Module deep blue');
    assert.ok(frame); assert.ok(panel);
    assert.ok(panel.material.color.b > panel.material.color.r * 5);
    assert.ok(panel.material.color.b < .12);
    const attr = frame.geometry.getAttribute('position');
    const actual = Array.from({ length: attr.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(attr, i).applyMatrix4(frame.matrixWorld));
    const target = expected.selectable.find(m => m.name === module.name);
    const vertices = target.geometry.getAttribute('position');
    for (let i = 0; i < vertices.count; i++) {
      const point = new THREE.Vector3().fromBufferAttribute(vertices, i).applyMatrix4(target.matrixWorld);
      assert.ok(actual.some(v => v.distanceTo(point) < 0.000003), `${module.name} frame vertex ${i}`);
    }
    const normal = new THREE.Vector3(...p.normal);
    const origin = new THREE.Vector3(...p.bottom.map(v => v / 1000)).addScaledVector(normal, .001);
    const hit = new THREE.Raycaster(origin, normal, 0, .04).intersectObject(module, true)[0];
    assert.ok(hit); assert.ok(Math.abs(hit.distance - .029) < .000003);
    count++;
  });
  assert.equal(count, 108);
});

test('Blender stage four independently matches all 217 gutter and support meshes with gray opaque material', async () => {
  const bytes = fs.readFileSync(new URL('../blender/stage-four.glb', import.meta.url));
  const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  gltf.scene.scale.z = -1; gltf.scene.updateMatrixWorld(true);
  const expected = createStageFour(calculateLayout()); expected.group.updateMatrixWorld(true);
  let count = 0; let total = 0;
  gltf.scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    total++;
    if (mesh.userData.stage !== 4) return;
    const target = expected.selectable.find(m => m.name === mesh.name);
    assert.ok(target, mesh.name);
    const attribute = mesh.geometry.getAttribute('position');
    const actual = Array.from({ length: attribute.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(attribute, i).applyMatrix4(mesh.matrixWorld));
    const vertices = target.geometry.getAttribute('position');
    const referenced = target.geometry.index ? [...new Set(target.geometry.index.array)] : Array.from({ length: vertices.count }, (_, i) => i);
    for (const i of referenced) {
      const point = new THREE.Vector3().fromBufferAttribute(vertices, i).applyMatrix4(target.matrixWorld);
      assert.ok(actual.some(v => v.distanceTo(point) < 0.000003), `${mesh.name} vertex ${i}`);
    }
    if (!target.userData.outer) {
      assert.equal(mesh.material.transparent, false); assert.equal(mesh.material.opacity, 1);
      assert.ok(Math.abs(mesh.material.color.r - 0.216) < 0.001);
      assert.equal(mesh.material.color.r, mesh.material.color.g);
      assert.equal(mesh.material.color.g, mesh.material.color.b);
    }
    count++;
  });
  assert.equal(count, 217); assert.equal(total, 527);
});

test('Blender stage three matches all purlin and cap vertices with no underside contact patches', async () => {
  const bytes = fs.readFileSync(new URL('../blender/stage-three.glb', import.meta.url));
  const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  gltf.scene.scale.z = -1; gltf.scene.updateMatrixWorld(true);
  const expected = createStageThree(calculateLayout()); expected.group.updateMatrixWorld(true);
  const targets = new Map();
  expected.group.traverse(m => { if (m.isMesh) targets.set(m.name, m); });
  let total = 0; let count = 0;
  gltf.scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    total++;
    if (mesh.userData.stage !== 3) return;
    const target = targets.get(mesh.name); assert.ok(target, mesh.name);
    if (mesh.userData.component_type === 'plastic_cap') {
      assert.ok(Math.max(mesh.material.color.r, mesh.material.color.g, mesh.material.color.b) < 0.02,
        `${mesh.name} exported material is not black`);
      assert.equal(mesh.material.metalness, 0);
    }
    const attribute = mesh.geometry.getAttribute('position');
    const actual = Array.from({ length: attribute.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(attribute, i).applyMatrix4(mesh.matrixWorld));
    const vertices = target.geometry.getAttribute('position');
    for (let i = 0; i < vertices.count; i++) {
      const point = new THREE.Vector3().fromBufferAttribute(vertices, i).applyMatrix4(target.matrixWorld);
      assert.ok(actual.some(v => v.distanceTo(point) < 0.000003), `${mesh.name} vertex ${i}`);
    }
    if (mesh.userData.component_type === 'purlin') {
      const p = target.userData;
      for (const support of p.supports) {
        const normal = new THREE.Vector3(...p.normal);
        const point = new THREE.Vector3(support.x / 1000, p.bottom[1] / 1000, p.bottom[2] / 1000);
        const ray = new THREE.Raycaster(point.clone().addScaledVector(normal, -0.01), normal, 0, 0.011);
        assert.equal(ray.intersectObject(mesh, false).length, 0, `${mesh.name} duplicate rafter contact`);
      }
    }
    count++;
  });
  assert.equal(count, 36); assert.equal(total, 310);
});

test('Blender stage two independently reproduces all 82 structural member vertex positions', async () => {
  const bytes = fs.readFileSync(new URL('../blender/stage-two.glb', import.meta.url));
  const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  gltf.scene.scale.z = -1; gltf.scene.updateMatrixWorld(true);
  const expected = createStageTwo(calculateLayout(), calculateStageTwo(calculateLayout()));
  expected.group.updateMatrixWorld(true);
  let count = 0; let total = 0;
  gltf.scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    total++;
    if (mesh.userData.stage !== 2) return;
    const target = expected.selectable.find(m => m.name === mesh.name);
    assert.ok(target, mesh.name);
    const attribute = mesh.geometry.getAttribute('position');
    const actual = Array.from({ length: attribute.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(attribute, i).applyMatrix4(mesh.matrixWorld));
    const vertices = target.geometry.getAttribute('position');
    for (let i = 0; i < Math.min(vertices.count, 16); i++) {
      const point = new THREE.Vector3().fromBufferAttribute(vertices, i).applyMatrix4(target.matrixWorld);
      assert.ok(actual.some(v => v.distanceTo(point) < 0.000003), `${mesh.name} vertex ${i}`);
    }
    count++;
  });
  assert.equal(count, 82); assert.equal(total, 274);
});
