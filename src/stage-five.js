import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { calculateStageFour } from './stage-four.js';

export function calculateStageFive(layout, water = calculateStageFour(layout)) {
  const parts = [];
  for (const side of [-1, 1]) for (let row = 0; row < layout.p.rowsPerSlope; row++) {
    const start = row * (layout.p.moduleLength + layout.p.gap);
    for (let column = 0; column < layout.p.columns; column++) {
      const x = -layout.width / 2 + layout.p.moduleWidth / 2 + column * (layout.p.moduleWidth + layout.p.gap);
      const alongSlope = start + layout.p.moduleLength / 2;
      const bottom = water.at(side, alongSlope, x, 70);
      const normal = [0, Math.cos(layout.angle), side * Math.sin(layout.angle)];
      const center = bottom.map((n, i) => n + normal[i] * layout.p.moduleThickness / 2);
      parts.push({ id: `PV-${side < 0 ? 'S' : 'N'}${row + 1}-${column + 1}`, type: '光伏组件',
        side, row, column, start, alongSlope, bottom, center, normal, x, z: center[2],
        width: layout.p.moduleWidth, length: layout.p.moduleLength, thickness: layout.p.moduleThickness,
        angle: side * layout.angle, stage: 5, dimensions: '2384×1303×33 mm',
        details: `${side < 0 ? '南' : '北'}坡第${row + 1}排第${column + 1}列 · 双向净距5 mm · 深蓝面板、银色边框` });
    }
  }
  return { parts, water };
}

export function validateStageFive(layout, plan) {
  const near = (a, b) => Math.abs(a - b) < 1e-6;
  return [
    ['组件总数108且南北各54', plan.parts.length === 108 && [-1, 1].every(s => plan.parts.filter(p => p.side === s).length === 54)],
    ['组件外包2384×1303×33', plan.parts.every(p => p.length === 2384 && p.width === 1303 && p.thickness === 33)],
    ['横向组件净距5', plan.parts.filter(p => p.column > 0).every(p => {
      const previous = plan.parts.find(a => a.side === p.side && a.row === p.row && a.column === p.column - 1);
      return near(p.x - previous.x - p.width, 5);
    })],
    ['沿坡组件净距5', plan.parts.filter(p => p.row > 0).every(p => {
      const previous = plan.parts.find(a => a.side === p.side && a.column === p.column && a.row === p.row - 1);
      return near(p.start - previous.start - p.length, 5);
    })],
    ['组件背面支承层与檩条顶面一致', plan.parts.every(p => plan.water.purlins.parts.filter(a => a.side === p.side && a.row === p.row).every(a => {
      const point = plan.water.at(p.side, a.alongSlope, p.x, 70);
      return near(point[1], a.top[1]) && near(point[2], a.top[2]);
    }))],
  ].map(([name, pass]) => ({ name, pass }));
}

export function createStageFive(layout, plan = calculateStageFive(layout)) {
  const group = new THREE.Group(); group.name = 'stage-five';
  const selectable = [];
  const w = layout.p.moduleWidth / 1000; const l = layout.p.moduleLength / 1000;
  const h = layout.p.moduleThickness / 1000; const rim = 0.03;
  const bars = [];
  for (const side of [-1, 1]) {
    bars.push(new THREE.BoxGeometry(rim, h, l).translate(side * (w - rim) / 2, 0, 0));
    bars.push(new THREE.BoxGeometry(w - 2 * rim, h, rim).translate(0, 0, side * (l - rim) / 2));
  }
  const frame = mergeGeometries(bars); bars.forEach(g => g.dispose());
  const panel = new THREE.BoxGeometry(w - 2 * rim, 0.003, l - 2 * rim);
  const silver = new THREE.MeshLambertMaterial({ color: 0xc0c0c0 });
  const blue = new THREE.MeshLambertMaterial({ color: 0x102d55 });
  const points = []; const y = h / 2 + 0.0001;
  const add = (x0, z0, x1, z1) => points.push(x0, y, z0, x1, y, z1);
  for (let i = 1; i < 6; i++) { const x = -w / 2 + rim + (w - 2 * rim) * i / 6; add(x, -l / 2 + rim, x, l / 2 - rim); }
  for (let i = 1; i < 24; i++) { const z = -l / 2 + rim + (l - 2 * rim) * i / 24; add(-w / 2 + rim, z, w / 2 - rim, z); }
  const grid = new THREE.BufferGeometry(); grid.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  const gridMaterial = new THREE.LineBasicMaterial({ color: 0x7690aa });
  const split = new THREE.BoxGeometry(w - 2 * rim, 0.0002, 0.006);
  for (const p of plan.parts) {
    const mesh = new THREE.Mesh(frame, silver); mesh.name = p.id; mesh.userData = p;
    mesh.position.set(...p.center.map(n => n / 1000)); mesh.rotation.x = p.angle;
    const face = new THREE.Mesh(panel, blue); face.position.y = h / 2 - 0.0015; mesh.add(face);
    mesh.add(new THREE.LineSegments(grid, gridMaterial));
    const divider = new THREE.Mesh(split, silver); divider.position.y = h / 2; mesh.add(divider);
    group.add(mesh); selectable.push(mesh);
  }
  return { group, selectable };
}
