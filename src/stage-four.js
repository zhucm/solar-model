import * as THREE from 'three';
import { calculateStageThree } from './stage-three.js';
import { tubeGeometry, tubeWall, clearSpans } from './tube-geometry.js';

const intervals = (start, end, cuts) => {
  const clipped = cuts.map(([a, b]) => [Math.max(start, a), Math.min(end, b)]).filter(([a, b]) => b > a);
  return clearSpans(start, end, clipped).map(([a, b]) => [start + a * (end - start), start + b * (end - start)]);
};
const strip = (point, t0, t1, a, b) => [point(t0, ...a), point(t1, ...a), point(t1, ...b), point(t0, ...b)];

export function calculateStageFour(layout) {
  const purlins = calculateStageThree(layout);
  const cos = Math.cos(layout.angle); const sin = Math.sin(layout.angle);
  const length = layout.width + 110; const half = length / 2;
  const parts = []; const joints = [];
  const at = (side, s, x, q = 0) => {
    const floorZ = side * (layout.p.gap / 2 + s * cos - 70 * sin);
    return [x, purlins.rafterTopAt(floorZ) + q * cos, floorZ + side * q * sin];
  };
  const pitch = layout.p.moduleWidth + layout.p.gap;
  const boundaryXs = Array.from({ length: layout.p.columns - 1 }, (_, i) =>
    -layout.width / 2 + (i + 1) * pitch - layout.p.gap / 2);
  const outerX = layout.width / 2;
  const drainCount = Math.ceil(2 * outerX / (4 * pitch)) + 1;
  const drainXs = Array.from({ length: drainCount }, (_, i) => -outerX + i * 2 * outerX / (drainCount - 1));
  const rowSeams = Array.from({ length: layout.p.rowsPerSlope - 1 }, (_, i) => (i + 1) * (layout.p.moduleLength + layout.p.gap) - layout.p.gap / 2);
  const add = (id, type, faces, focus, dimensions, details, extra = {}) => {
    const part = { id, type, faces, focus, x: focus[0], z: focus[2], dimensions, details, ...extra };
    parts.push(part); return part;
  };
  function wallWithWindows(point, from, to, u, low, high, windows) {
    const faces = intervals(from, to, windows.map(w => [w.x0, w.x1])).map(([a, b]) => strip(point, a, b, [u, low], [u, high]));
    for (const w of windows) {
      if (w.low > low) faces.push(strip(point, w.x0, w.x1, [u, low], [u, w.low]));
      if (w.high < high) faces.push(strip(point, w.x0, w.x1, [u, w.high], [u, high]));
    }
    return faces;
  }
  for (const side of [-1, 1]) {
    const prefix = side < 0 ? 'S' : 'N';
    for (let row = 0; row < layout.p.rowsPerSlope; row++) {
      const rowStart = row * (layout.p.moduleLength + layout.p.gap);
      const from = rowStart + 30;
      const to = rowStart + layout.p.moduleLength - (row < layout.p.rowsPerSlope - 1 ? 30 : 0);
      for (const [i, x] of boundaryXs.entries()) {
        const point = (s, u, q) => at(side, s, x + u, q);
        const faces = [strip(point, from, to, [-40, 70], [-40, 80]), strip(point, from, to, [40, 70], [40, 80]),
          strip(point, from, to, [-40, 70], [40, 70])];
        add(`G1-${prefix}${row + 1}-${i + 1}`, '1#水槽', faces, point((from + to) / 2, 0, 70),
          '底宽80 × 侧高10 mm', '组件长边接缝下方 · 浅槽底贴檩条顶面 · 排间断开65 mm', { side, row, from, to, boundaryX: x });
      }
    }
    for (const [row, s] of rowSeams.entries()) {
      const point = (x, u, q) => at(side, s + u, x, q);
      const end = layout.width / 2;
      const interiorDrains = drainXs.slice(1, -1);
      const windows = interiorDrains.map(x => ({ x0: x - 30, x1: x + 30, low: 0, high: 50 }));
      const profile = [[-55, 65], [-40, 65], [-40, 0], [40, 0], [40, 65], [55, 65]];
      const faces = [];
      for (let i = 0; i < profile.length - 1; i++) {
        if (i === 3) faces.push(...wallWithWindows(point, -end, end, 40, 0, 65, windows));
        else faces.push(strip(point, -end, end, profile[i], profile[i + 1]));
      }
      add(`G2-${prefix}${row + 1}`, '2#水槽', faces, point(0, 0, 32.5),
        '底宽80 × 高65 × 外翻边15 mm', '末端缩至边缘3#开口中央直接落水 · 槽顶比组件背面支承层低5 mm · 底板不切断', { side, seam: s, windows, length: layout.width });
      for (const x of [-end, end]) joints.push({ type: '2#端部落水', side, x, s,
        source: point(x, 0, 0), target: point(x, 0, -65) });
      for (const [i, x] of interiorDrains.entries()) {
        const run = 50 / Math.SQRT2;
        const tongue = [point(x - 30, 40, 0), point(x + 30, 40, 0), point(x + 30, 40 + run, -run), point(x - 30, 40 + run, -run)];
        const outlet = at(side, s + 40 + run, x, -run);
        add(`D-${prefix}${row + 1}-${i + 1}`, '导水折片', [tongue], outlet, '宽60 × 长50 mm · 下折45°', '2#侧向开口导入3#槽 · 不切断2#底板', { side });
        joints.push({ type: '2/3交接', side, x, s, source: at(side, s + 40, x, 0), tip: outlet, target: at(side, s + 40 + run, x, -65) });
      }
    }
    const from = (70 * sin - layout.p.gap / 2) / cos;
    const to = layout.slopeLength + 30;
    const flangeCuts = [...purlins.parts.filter(p => p.side === side).map(p => [p.alongSlope - 20, p.alongSlope + 20]),
      ...rowSeams.map(s => [s - 40, s + 40]), [from, 55]];
    for (const [i, x] of drainXs.entries()) {
      const edge = i === 0 || i === drainXs.length - 1;
      const start = from;
      const point = (s, u, q) => at(side,
        Math.abs(s - start) < 1e-6 ? (70 * sin - layout.p.gap / 2 - q * sin) / cos : s, x + u, q);
      const faces = [strip(point, start, to, [-40, -65], [40, -65]), strip(point, start, to, [-40, -65], [-40, 0]), strip(point, start, to, [40, -65], [40, 0])];
      for (const [a, b] of intervals(start, to, edge ? [] : flangeCuts)) {
        faces.push(strip(point, a, b, [-55, 0], [-40, 0]), strip(point, a, b, [40, 0], [55, 0]));
      }
      const anchors = edge ? [] : purlins.parts.filter(p => p.side === side).map(p => at(side, p.alongSlope, x, 0));
      add(`G3-${prefix}${i + 1}`, '3#水槽', faces, point((start + to) / 2, 0, -32.5),
        '底宽80 × 高65 × 外翻边15 mm', `南北屋脊竖直接口连续 · 翼板贴檩条底面 · 槽体下挂 · ${anchors.length}处檩条交接`,
        { side, from: start, to, boundaryX: x, anchors, edge });
    }
  }
  const ridgePoint = (x, u, q) => {
    const sign = Math.sign(u) || 1;
    const z = u * cos + sign * q * sin;
    return [x, purlins.rafterTopAt(u * cos) + q * cos, z];
  };
  const ridgeProfile = [[-55, 65], [-40, 65], [-40, 0], [0, 0], [40, 0], [40, 65], [55, 65]];
  const ridgeFaces = [];
  const ridgeWindows = drainXs.map(x => ({ x0: x - 30, x1: x + 30, low: 0, high: 50 }));
  for (let i = 0; i < ridgeProfile.length - 1; i++) {
    if (i === 1 || i === 4) ridgeFaces.push(...wallWithWindows(ridgePoint, -half, half, i === 1 ? -40 : 40, 0, 65, ridgeWindows));
    else ridgeFaces.push(strip(ridgePoint, -half, half, ridgeProfile[i], ridgeProfile[i + 1]));
  }
  add('GR', '屋脊水槽', ridgeFaces, ridgePoint(0, 0, 0), '双侧底段40+40 × 高65 × 翻边15 mm',
    '折形槽底随双侧5° · 南北两侧导入3#槽 · 保留65/70截面差异', { length });
  for (const side of [-1, 1]) for (const [i, x] of drainXs.entries()) {
    const run = 50 / Math.SQRT2;
    const u = side * 40;
    const tongue = [ridgePoint(x - 30, u, 0), ridgePoint(x + 30, u, 0), ridgePoint(x + 30, u + side * run, -run), ridgePoint(x - 30, u + side * run, -run)];
    add(`DR-${side < 0 ? 'S' : 'N'}${i + 1}`, '导水折片', [tongue], ridgePoint(x, u + side * run, -run), '宽60 × 长50 mm · 下折45°', '屋脊至南北两坡3#槽导水交接', { side });
  }
  function auxiliary(type, side, x, floorZ, frame, id) {
    const point = (atX, u, q) => [atX, purlins.rafterTopAt(floorZ) - u * sin + q * cos, floorZ + side * (u * cos + q * sin)];
    const ring = (atX, wall) => [point(atX, -20 + wall, wall), point(atX, 20 - wall, wall), point(atX, 20 - wall, 70 - wall), point(atX, -20 + wall, 70 - wall)];
    const outer = [...ring(x - 100, 0), ...ring(x + 100, 0)];
    const inner = [...ring(x - 100, tubeWall), ...ring(x + 100, tubeWall)];
    const focus = point(x, 0, 35);
    parts.push({ id, type, x, z: focus[2], focus, outer, inner, frame, side,
      dimensions: '长200 × 沿坡40 × 法向70 mm · 空心壁厚2 mm', details: '沿8榀自动布置 · 底面贴斜梁 · 保留规范槽高差异' });
  }
  for (const [frame, x] of layout.xs.entries()) for (const side of [-1, 1]) {
    auxiliary('屋脊辅助梁', side, x, side * 75 * cos, frame, `AR-${frame + 1}-${side}`);
  }
  for (const side of [-1, 1]) {
    const prefix = side < 0 ? 'S' : 'N';
    const innerS = layout.slopeLength - 50;
    const point = (x, u, q) => at(side, innerS + u, x, q);
    const windows = drainXs.map(x => ({ x0: x - 40, x1: x + 40, low: -65, high: 0 }));
    const profile = [[-30, 70], [0, 70], [0, -70], [150, -70], [150, 110], [120, 110], [120, 90]];
    const faces = [];
    for (let i = 0; i < profile.length - 1; i++) {
      if (i === 1) faces.push(...wallWithWindows(point, -half, half, 0, -70, 70, windows));
      else faces.push(strip(point, -half, half, profile[i], profile[i + 1]));
    }
    add(`E-${prefix}`, '天沟', faces, point(0, 75, 0), '底宽150 × 内低边140 / 外高边180 × 内折30 / 下翻20 mm',
      `${prefix === 'S' ? '南' : '北'}侧组件短边 · 东西通长${length} mm · 3#导水口 · 不含落水管`, { side, innerS, length, windows });
    for (const [i, x] of [-half, half].entries()) {
      const outline = [[0, -70], [150, -70], [150, 110], [0, 70]].map(([u, q]) => point(x, u, q));
      add(`EC-${prefix}${i + 1}`, '天沟端部封板', [outline], point(x, 75, 0), '底宽150 · 内低140 / 外高180 · 厚度忽略', '东、西端封闭 · 排水出口细节暂不建模');
    }
    for (const [frame, x] of layout.xs.entries()) {
      const floorZ = point(x, -20, 0)[2];
      auxiliary('天沟辅助梁', side, x, floorZ, frame, `AE-${prefix}${frame + 1}`);
      const x0 = x + 40; const x1 = x0 + 30;
      // Two hollow tubes form a welded seven-shaped bracket beneath the gutter.
      const bracket = (id, ring, focus, length, omitEndRim = false) => {
        const outer = [...ring(0, false), ...ring(0, true)];
        const inner = [...ring(tubeWall, false), ...ring(tubeWall, true)];
        parts.push({ id, type: '天沟七字形方管托架', side, frame, x, z: focus[2], focus,
          outer, inner, bracket: true, omitEndRim,
          dimensions: `暂定30×30×2 mm · 段长${length} mm`,
          details: '两段空心方管焊成七字形 · 水平段托槽底并贴斜梁侧面 · 截面及长度暂定' });
      };
      bracket(`AB-${prefix}${frame + 1}`, (w, end) => {
        const u = end ? 150 : -130;
        return [[x0 + w, -100 + w], [x1 - w, -100 + w], [x1 - w, -70 - w], [x0 + w, -70 - w]]
          .map(([atX, q]) => point(atX, u, q));
      }, point(x + 55, 10, -85), 280, true);
      bracket(`AV-${prefix}${frame + 1}`, (w, end) => {
        const q = end ? 50 : -100;
        return [[x0 + w, 150 + w], [x1 - w, 150 + w], [x1 - w, 180 - w], [x0 + w, 180 - w]]
          .map(([atX, u]) => point(atX, u, q));
      }, point(x + 55, 165, -25), 150);
    }
    for (const x of drainXs) joints.push({ type: '3/天沟交接', side, x,
      source: at(side, innerS, x, -65), target: at(side, innerS + 80, x, -70),
      tip: at(side, layout.slopeLength + 30, x, -65) });
  }
  return { parts, joints, at, length, boundaryXs, drainXs, rowSeams, drainSpacing: 2 * outerX / (drainCount - 1),
    heightDifference: 5, purlins, ridgePoint };
}

export function validateStageFour(layout, plan) {
  const type = name => plan.parts.filter(p => p.type === name);
  const checks = [
    ['水槽数量与6×18阵列匹配', type('1#水槽').length === 102 && type('2#水槽').length === 4 && type('3#水槽').length === 12 && type('屋脊水槽').length === 1 && type('天沟').length === 2],
    ['南北3#槽及屋脊导水口双侧连续', type('3#水槽').every(p => p.faces.flat().some(v => Math.abs(v[2]) < 0.001)) &&
      plan.parts.filter(p => p.id.startsWith('DR-')).length === 12],
    ['东西边槽为3#且不叠加1#', Math.abs(plan.drainXs[0] + layout.width / 2) < 1e-6 && Math.abs(layout.width / 2 - plan.drainXs.at(-1)) < 1e-6 && plan.boundaryXs.every(x => Math.abs(x) < layout.width / 2)],
    ['3#间距≤4块组件', plan.drainSpacing <= 4 * (layout.p.moduleWidth + layout.p.gap)],
    ['中间3#支承交接且边槽不开孔', type('3#水槽').every(p => p.anchors.length === (p.edge ? 0 : 6))],
    ['1#排间断开65', [-1, 1].every(side => [0, 1].every(row => {
      const a = type('1#水槽').find(p => p.side === side && p.row === row);
      const b = type('1#水槽').find(p => p.side === side && p.row === row + 1);
      return Math.abs(b.from - a.to - 65) < 1e-6;
    }))],
    ['导水折片下落且进入3#槽', plan.joints.filter(j => j.type === '2/3交接').every(j => j.source[1] > j.tip[1] && j.tip[1] > j.target[1])],
    ['两坡3#出水进入对应天沟', plan.joints.filter(j => j.type === '3/天沟交接').every(j => j.source[1] > j.target[1] && Math.abs(j.tip[2]) < Math.abs(plan.at(j.side, layout.slopeLength + 100, j.x, -70)[2]))],
    ['辅助梁托架及封板数量正确', type('屋脊辅助梁').length === 16 && type('天沟辅助梁').length === 16 && type('天沟七字形方管托架').length === 32 && type('天沟端部封板').length === 4],
    ['3#避开斜梁及辅助方管', plan.drainXs.every(x => layout.xs.every(frameX => Math.abs(frameX - x) > 155))],
    ['保留65槽高与70檩条差异', plan.heightDifference === 5],
  ];
  return checks.map(([name, pass]) => ({ name, pass }));
}

function sheetGeometry(faces) {
  const vertices = [];
  for (const face of faces) for (let i = 1; i < face.length - 1; i++) vertices.push(...face[0], ...face[i], ...face[i + 1]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices.map(n => n / 1000), 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function createStageFour(layout, plan = calculateStageFour(layout)) {
  const group = new THREE.Group(); group.name = 'stage-four';
  const selectable = [];
  const gray = new THREE.MeshLambertMaterial({ color: 0x808080, side: THREE.DoubleSide, transparent: false, opacity: 1,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const silver = new THREE.MeshLambertMaterial({ color: 0xc0c0c0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  for (const p of plan.parts) {
    const geometry = p.outer ? tubeGeometry(p.outer, p.inner, p.bracket ? { omitEndRim: p.omitEndRim } : { bottomSpans: clearSpans(-100, 100, [[-40, 40]]) }) : sheetGeometry(p.faces);
    const material = p.outer || p.type === '天沟七字形方管托架' ? silver : gray;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = p.id; mesh.userData = { ...p, stage: 4 };
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry), new THREE.LineBasicMaterial({ color: 0x525e64 })));
    group.add(mesh); selectable.push(mesh);
  }
  return { group, selectable };
}
