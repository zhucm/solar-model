import * as THREE from 'three';
import { supportParameters } from './stage-two.js';
import { tubeGeometry, tubeWall, clearSpans } from './tube-geometry.js';

export const purlinParameters = Object.freeze({ width: 40, height: 70, holeInset: 492 });

export function calculateStageThree(layout, p = purlinParameters) {
  const rafterTopAt = z => layout.topAt(z) + supportParameters.rafterHeight / Math.cos(layout.angle);
  const parts = [];
  for (const side of [-1, 1]) {
    const normal = [0, Math.cos(layout.angle), side * Math.sin(layout.angle)];
    for (let row = 0; row < layout.p.rowsPerSlope; row++) {
      const moduleStart = row * (layout.p.moduleLength + layout.p.gap);
      for (const [index, inset] of [p.holeInset, layout.p.moduleLength - p.holeInset].entries()) {
        const alongSlope = moduleStart + inset;
        const topZ = side * (layout.p.gap / 2 + alongSlope * Math.cos(layout.angle));
        const bottomZ = topZ - normal[2] * p.height;
        const bottom = [0, rafterTopAt(bottomZ), bottomZ];
        const center = bottom.map((n, i) => n + normal[i] * p.height / 2);
        const top = bottom.map((n, i) => n + normal[i] * p.height);
        const supports = layout.xs.map(x => ({ x, startX: x - supportParameters.rafterWidth / 2, endX: x + supportParameters.rafterWidth / 2 }));
        parts.push({ id: `P-${side < 0 ? 'S' : 'N'}${row + 1}-${index + 1}`, type: '檩条', side, row, index,
          x: 0, z: center[2], center, bottom, top, normal, alongSlope, moduleStart,
          length: layout.width - 110, width: p.width, height: p.height, angle: side * layout.angle, supports,
          dimensions: '沿坡宽40 × 法向高70 mm · 空心 · 壁厚2 mm',
          details: `${side < 0 ? '南' : '北'}坡第${row + 1}排 · 单块组件支承线距端部492 mm · 8榀支承 · 两端悬挑545 mm · 黑色塑料端封` });
      }
    }
  }
  return { parts, p, rafterTopAt };
}

export function validateStageThree(layout, plan) {
  const close = (a, b) => Math.abs(a - b) < 1e-6;
  const checks = [
    ['6排组件对应12道檩条', plan.parts.length === layout.p.rowsPerSlope * 4],
    ['檩条端部收于边槽翼板外', plan.parts.every(p => close(p.length, layout.width - 110))],
    ['每排两条背锁支承线间距1400', [-1, 1].every(side => Array.from({ length: layout.p.rowsPerSlope }, (_, row) => {
      const pair = plan.parts.filter(p => p.side === side && p.row === row);
      return pair.length === 2 && close(pair[0].alongSlope - pair[0].moduleStart, 492) &&
        close(pair[1].alongSlope - pair[1].moduleStart, layout.p.moduleLength - 492) && close(pair[1].alongSlope - pair[0].alongSlope, 1400);
    }).every(Boolean))],
    ['每道檩条底面贴合8榀斜梁', plan.parts.every(p => p.supports.length === layout.frameCount && close(p.bottom[1], plan.rafterTopAt(p.bottom[2])))],
    ['檩条法向70且沿坡宽40', plan.parts.every(p => close(Math.hypot(...p.top.map((v, i) => v - p.bottom[i])), 70) && p.width === 40)],
    ['两端悬挑545≤650', plan.parts.every(p => close(layout.xs[0] + p.length / 2, 545) && close(p.length / 2 - layout.xs.at(-1), 545))],
    ['全部檩条位于单坡范围内', plan.parts.every(p => {
      const edge = p.width * Math.cos(layout.angle) / 2;
      return Math.abs(p.bottom[2]) - edge > 0 && Math.abs(p.bottom[2]) + edge < layout.depth / 2;
    })],
  ];
  return checks.map(([name, pass]) => ({ name, pass }));
}

function purlinGeometry(part) {
  const x = part.length / 2;
  const ring = (at, wall) => {
    const y = part.height / 2 - wall; const z = part.width / 2 - wall;
    return [[at, -y, -z], [at, -y, z], [at, y, z], [at, y, -z]];
  };
  return tubeGeometry([...ring(-x, 0), ...ring(x, 0)], [...ring(-x, tubeWall), ...ring(x, tubeWall)], {
    bottomSpans: clearSpans(-x, x, part.supports.map(s => [s.startX, s.endX])),
  });
}

export function createStageThree(layout, plan = calculateStageThree(layout)) {
  const group = new THREE.Group();
  group.name = 'stage-three';
  const selectable = [];
  const material = new THREE.MeshLambertMaterial({ color: 0xc0c0c0,
    polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 4 });
  const capMaterial = new THREE.MeshLambertMaterial({ color: 0x16191b, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  for (const part of plan.parts) {
    const geometry = purlinGeometry(part);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...part.center.map(n => n / 1000));
    mesh.rotation.x = part.angle;
    mesh.name = part.id;
    mesh.userData = { ...part, stage: 3 };
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry), new THREE.LineBasicMaterial({ color: 0x52656e })));
    for (const side of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.002, part.height / 1000, part.width / 1000), capMaterial);
      cap.position.x = side * (part.length / 2000 + 0.001);
      cap.name = `${part.id}-cap-${side}`;
      cap.userData = { type: '黑色塑料端封', stage: 3 };
      mesh.add(cap);
    }
    group.add(mesh);
    selectable.push(mesh);
  }
  return { group, selectable };
}
