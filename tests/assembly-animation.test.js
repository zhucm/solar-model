import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateLayout } from '../src/layout.js';
import { createStageOne } from '../src/stage-one.js';
import { createStageTwo } from '../src/stage-two.js';
import { createStageThree } from '../src/stage-three.js';
import { createStageFour } from '../src/stage-four.js';
import { createStageFive } from '../src/stage-five.js';
import { createAssemblyAnimation } from '../src/assembly-animation.js';

function fixture() {
  const layout = calculateLayout();
  const stages = Object.fromEntries([createStageOne, createStageTwo, createStageThree, createStageFour, createStageFive]
    .map((create, i) => [i + 1, create(layout).selectable]));
  const bases = new Map(Object.values(stages).flat().map(m => [m, { position: m.position.clone(), geometry: m.geometry, material: m.material }]));
  return { stages, bases, animation: createAssemblyAnimation(stages) };
}

test('all five stages move rigidly and finish at exact original coordinates after their batch delays', () => {
  const { stages, bases, animation } = fixture();
  for (let stage = 1; stage <= 5; stage++) {
    animation.start(stage, 100);
    assert.equal(animation.running, true);
    assert.equal(animation.duration, [0, 1200, 1600, 800, 2600, 1800][stage]);
    for (const mesh of stages[stage]) {
      assert.ok(Math.abs(mesh.position.distanceTo(bases.get(mesh).position) - 2) < 1e-9);
    }
    for (const elapsed of [0, animation.duration * .25, animation.duration * .5, animation.duration * .8]) {
      animation.update(100 + elapsed);
      for (const mesh of stages[stage]) {
        const base = bases.get(mesh);
        assert.ok(mesh.position.distanceTo(base.position) <= 2 + 1e-9);
        const horizontal = ['坡向斜撑', '八字撑', '腰梁'].includes(mesh.userData.type);
        if (horizontal) assert.equal(mesh.position.y, base.position.y);
        else { assert.equal(mesh.position.x, base.position.x); assert.equal(mesh.position.z, base.position.z); }
        assert.equal(mesh.geometry, base.geometry); assert.equal(mesh.material, base.material);
      }
      for (let earlier = 1; earlier < stage; earlier++) for (const mesh of stages[earlier]) {
        assert.ok(mesh.position.equals(bases.get(mesh).position));
      }
    }
    animation.update(100 + animation.duration - 1);
    assert.equal(animation.running, true);
    animation.update(100 + animation.duration);
    assert.equal(animation.running, false);
    for (const mesh of stages[stage]) {
      assert.ok(mesh.position.equals(bases.get(mesh).position)); assert.equal(mesh.visible, true);
    }
  }
});

test('rapid switching and cancellation restore every part without accumulating offsets', () => {
  const { stages, bases, animation } = fixture();
  for (const stage of [1, 4, 2, 5, 3, 4, 1, 5]) {
    animation.start(stage, 0); animation.update(1000);
  }
  animation.finish(); animation.finish();
  assert.equal(animation.running, false);
  for (const mesh of Object.values(stages).flat()) {
    assert.ok(mesh.position.equals(bases.get(mesh).position)); assert.equal(mesh.visible, true);
  }
});

test('stage two overlaps 0.8-second moves with exact 0.2-second category start delays', () => {
  const { stages, bases, animation } = fixture();
  animation.start(2, 0);
  const byType = type => stages[2].filter(m => m.userData.type === type);
  animation.update(199);
  assert.ok(byType('斜梁').every(m => m.visible));
  assert.ok(byType('坡向斜撑').every(m => !m.visible));
  animation.update(200);
  assert.ok(byType('坡向斜撑').every(m => m.visible));
  assert.ok(byType('八字撑').every(m => !m.visible));
  animation.update(400);
  assert.ok(byType('八字撑').every(m => m.visible));
  for (const mesh of byType('坡向斜撑')) {
    const base = bases.get(mesh).position;
    assert.equal(mesh.position.x, base.x); assert.equal(mesh.position.y, base.y);
    assert.ok(Math.abs(mesh.position.z - base.z) > 0);
  }
  for (const mesh of byType('八字撑')) {
    const base = bases.get(mesh).position;
    assert.equal(mesh.position.z, base.z); assert.equal(mesh.position.y, base.y);
    assert.equal(Math.abs(mesh.position.x - base.x), 2);
  }
  animation.update(500);
  assert.ok(byType('斜梁').every(m => !m.position.equals(bases.get(m).position)));
  assert.ok(byType('坡向斜撑').every(m => m.visible && !m.position.equals(bases.get(m).position)));
  animation.update(800);
  assert.ok(byType('斜梁').every(m => m.position.equals(bases.get(m).position)));
  animation.update(1000);
  assert.ok(byType('坡向斜撑').every(m => m.position.equals(bases.get(m).position)));
  animation.update(1200);
  assert.ok(byType('八字撑').every(m => m.position.equals(bases.get(m).position)));
  animation.finish();
});

test('footing plates settle before columns and ribs, module caps travel with their purlin', () => {
  const { stages, animation } = fixture();
  animation.start(1, 0); animation.update(100);
  assert.ok(stages[1].filter(m => m.userData.type === '柱脚底板').every(m => m.visible));
  assert.ok(stages[1].filter(m => m.userData.type === '立柱').every(m => !m.visible));
  assert.ok(stages[1].filter(m => m.userData.type === '柱脚加劲肋').every(m => !m.visible));
  animation.start(3, 0);
  for (const mesh of stages[3]) {
    assert.equal(mesh.children.filter(c => c.userData.type === '黑色塑料端封').length, 2);
  }
  animation.finish();
});
