import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateLayout, validateLayout } from '../src/layout.js';
import { createStageOne, columnGeometry } from '../src/stage-one.js';

const layout = calculateLayout();

test('108-module envelope and smallest symmetric grid meet III-class constraints', () => {
  assert.equal(layout.width, 23539);
  assert.equal(layout.slopeLength, 7162);
  assert.equal(layout.frameCount, 8);
  assert.equal(layout.rowCount, 6);
  assert.equal(layout.columns.length, 48);
  assert.ok(validateLayout(layout).every(c => c.pass));
  const shorterFrameCount = layout.frameCount - 1;
  assert.ok((layout.width - 1200) / (shorterFrameCount - 1) > 3700);
  assert.ok((layout.depth - 1500) / (layout.rowCount - 3) > 3600);
  for (let i = 0; i < layout.zs.length; i++) assert.ok(Math.abs(layout.zs[i] + layout.zs.at(-i - 1)) < 1e-7);
});

test('column top cuts follow both 5 degree slopes and lowest edge stays at 3000', () => {
  for (const c of layout.columns) {
    assert.ok(Math.abs(Math.abs(c.edgeHeights[1] - c.edgeHeights[0]) / 100 - Math.tan(layout.angle)) < 1e-10);
    const geometry = columnGeometry(c, layout.p);
    const points = geometry.getAttribute('position');
    assert.ok(Math.abs(points.getY(4) * 1000 - c.edgeHeights[0]) < 0.001);
    assert.ok(Math.abs(points.getY(6) * 1000 - c.edgeHeights[1]) < 0.001);
    assert.ok(c.lowHeight >= 3000 - 1e-7 && c.highHeight < 4500);
  }
});

test('stage one has only 48 columns, 48 plates and 96 connected ribs', () => {
  const { selectable } = createStageOne(layout);
  const count = type => selectable.filter(p => p.userData.type === type).length;
  assert.equal(count('立柱'), 48);
  assert.equal(count('柱脚底板'), 48);
  assert.equal(count('柱脚加劲肋'), 96);
  assert.equal(selectable.length, 192);
  for (const plate of selectable.filter(p => p.userData.type === '柱脚底板')) {
    plate.geometry.computeBoundingBox();
    assert.ok(Math.abs(plate.geometry.boundingBox.max.y - plate.geometry.boundingBox.min.y - .002) < 1e-7);
    assert.ok(Math.abs(plate.position.y + .001) < 1e-7);
  }
  for (const part of selectable.filter(p => p.userData.type === '柱脚加劲肋')) {
    part.geometry.computeBoundingBox();
    assert.equal(part.geometry.boundingBox.min.y, 0);
    assert.ok(Math.abs(part.geometry.boundingBox.max.y - 0.1) < 1e-7);
    assert.ok(part.userData.perimeter);
    const size = part.geometry.boundingBox;
    assert.ok(Math.abs(Math.min(size.max.x - size.min.x, size.max.z - size.min.z) - .002) < 1e-7);
  }
});
