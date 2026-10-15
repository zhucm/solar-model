import * as THREE from 'three';
import { tubeGeometry, tubeWall, clearSpans } from './tube-geometry.js';

export const supportParameters = Object.freeze({
  rafterWidth: 80, rafterHeight: 100,
  ridgePlateWidth: 100, ridgePlateHeight: 120,
  waistHeight: 1200, waistWidth: 70, waistDepth: 40,
  braceWidth: 40, braceDepth: 70, braceRun: 800,
});

const distance = (a, b) => Math.hypot(...a.map((value, i) => value - b[i]));

// A brace in a vertical plane: first cut is vertical; second cut follows a beam underside.
function cutBrace({ axis, fixed, start, end, roofSlope, roofIntercept, width, depth }) {
  const slope = (end[1] - start[1]) / (end[0] - start[0]);
  const intercept = start[1] - slope * start[0];
  const ring = (isEnd, wall = 0) => {
    const offset = (depth - 2 * wall) * Math.sqrt(1 + slope * slope) / 2;
    const point = (offsetSign, widthSign) => {
      const u = isEnd ? (roofIntercept - intercept - offsetSign * offset) / (slope - roofSlope) : start[0];
      const y = slope * u + intercept + offsetSign * offset;
      return axis === 'z' ? [fixed + widthSign * (width / 2 - wall), y, u] : [u, y, fixed + widthSign * (width / 2 - wall)];
    };
    return [point(-1, -1), point(-1, 1), point(1, 1), point(1, -1)];
  };
  const points = [...ring(false), ...ring(true)];
  const innerPoints = [...ring(false, tubeWall), ...ring(true, tubeWall)];
  const world = ([u, y]) => axis === 'z' ? [fixed, y, u] : [u, y, fixed];
  return {
    points, innerPoints, start: world(start), end: world(end), length: distance(world(start), world(end)),
    shortEdge: Math.min(...[0, 1, 2, 3].map(i => distance(points[i], points[i + 4]))),
    angleToColumn: Math.atan(Math.abs(end[0] - start[0]) / Math.abs(end[1] - start[1])) * 180 / Math.PI,
  };
}

export function calculateStageTwo(layout, s = supportParameters) {
  const parts = [];
  const verticalRafterHeight = s.rafterHeight / Math.cos(layout.angle);
  const ridgeTop = layout.topAt(0) + verticalRafterHeight;
  for (const [frame, x] of layout.xs.entries()) {
    for (const side of [-1, 1]) {
      const eaveZ = layout.p.gap / 2 + (layout.slopeLength - 50) * Math.cos(layout.angle)
        - (70 + s.rafterHeight) * Math.sin(layout.angle);
      const zs = side < 0 ? [-eaveZ, 0] : [0, eaveZ];
      const points = zs.flatMap(z => {
        const low = layout.topAt(z);
        const high = low + verticalRafterHeight;
        return [[x - s.rafterWidth / 2, low, z], [x + s.rafterWidth / 2, low, z],
          [x + s.rafterWidth / 2, high, z], [x - s.rafterWidth / 2, high, z]];
      });
      const innerPoints = zs.flatMap(z => {
        const low = layout.topAt(z) + tubeWall / Math.cos(layout.angle);
        const high = layout.topAt(z) + verticalRafterHeight - tubeWall / Math.cos(layout.angle);
        const half = s.rafterWidth / 2 - tubeWall;
        return [[x - half, low, z], [x + half, low, z], [x + half, high, z], [x - half, high, z]];
      });
      const contacts = layout.columns.filter(c => c.frame === frame && Math.sign(c.z) === side).map(c => [c.z - 50, c.z + 50]);
      parts.push({ id: `F${frame + 1}-${side < 0 ? 'S' : 'N'}`, type: '斜梁', points, innerPoints, frame, side,
        bottomSpans: clearSpans(zs[0], zs[1], contacts),
        x, z: side * eaveZ / 2, width: s.rafterWidth, depth: s.rafterHeight,
        length: eaveZ / Math.cos(layout.angle), slopeDegrees: layout.p.slopeDegrees,
        dimensions: '宽80 × 坡面法向高100 mm · 空心 · 壁厚2 mm', details: '底面贴合柱顶 · 屋脊端竖直切口 · 5°' });
    }
    parts.push({ id: `F${frame + 1}-RP`, type: '屋脊连接板', frame, x, z: 0,
      width: s.ridgePlateWidth, height: s.ridgePlateHeight, top: ridgeTop,
      dimensions: '东西100 × 竖向120 mm · 厚度忽略', details: '顶端与两坡斜梁顶面平齐' });
  }
  for (const c of layout.columns.filter(c => c.row === 1 || c.row === layout.rowCount - 2)) {
    const side = Math.sign(c.z);
    const columnFace = c.z + side * layout.p.columnNorthSouth / 2;
    const endZ = columnFace + side * s.braceRun;
    const endY = layout.topAt(endZ);
    const roofSlope = -side * Math.tan(layout.angle);
    const cut = cutBrace({ axis: 'z', fixed: c.x, start: [columnFace, endY - s.braceRun],
      end: [endZ, endY], roofSlope, roofIntercept: layout.topAt(0), width: s.braceWidth, depth: s.braceDepth });
    parts.push({ ...cut, id: `${c.id}-SB`, type: '坡向斜撑', columnId: c.id, row: c.row, frame: c.frame,
      x: c.x, z: (columnFace + endZ) / 2, side, roofSlope, roofIntercept: layout.topAt(0),
      dimensions: '坡面内70 × 东西40 mm · 空心 · 壁厚2 mm', details: '两坡第二排立柱 · 朝各自檐口 · 中心线45°' });
  }
  for (const row of [0, layout.rowCount - 1]) {
    const z = layout.zs[row];
    for (let frame = 0; frame < layout.frameCount - 1; frame++) {
      const x0 = layout.xs[frame] + layout.p.columnEastWest / 2;
      const x1 = layout.xs[frame + 1] - layout.p.columnEastWest / 2;
      const id = `W${row + 1}-${frame + 1}`;
      parts.push({ id, type: '腰梁', row, frame, x: (x0 + x1) / 2, z, start: [x0, s.waistHeight, z],
        end: [x1, s.waistHeight, z], length: x1 - x0, centerHeight: s.waistHeight,
        width: s.waistWidth, depth: s.waistDepth, dimensions: '南北水平70 × 竖向40 mm · 躺放 · 空心壁厚2 mm',
        details: '仅南北外侧两排 · 柱面间分段 · 中心高度1200 mm' });
      for (const side of [1, -1]) {
        const startX = side > 0 ? x0 : x1;
        const endX = startX + side * s.braceRun;
        const endY = s.waistHeight - s.waistDepth / 2;
        const cut = cutBrace({ axis: 'x', fixed: z, start: [startX, endY - s.braceRun],
          end: [endX, endY], roofSlope: 0, roofIntercept: endY, width: s.braceWidth, depth: s.braceDepth });
        parts.push({ ...cut, id: `${id}-K${side > 0 ? 1 : 2}`, type: '八字撑', row, frame,
          columnId: `C${row + 1}-${frame + (side > 0 ? 1 : 2)}`, waistId: id,
          x: (startX + endX) / 2, z, side, dimensions: '支撑平面内70 × 南北40 mm · 空心 · 壁厚2 mm',
          details: '柱侧面至腰梁底面 · 两端切口贴合 · 中心线45°' });
      }
    }
  }
  return { parts, s, ridgeTop, verticalRafterHeight };
}

export function validateStageTwo(layout, plan) {
  const { parts, s } = plan;
  const type = name => parts.filter(p => p.type === name);
  const close = (a, b) => Math.abs(a - b) < 1e-6;
  const braces = [...type('坡向斜撑'), ...type('八字撑')];
  const columns = new Map(layout.columns.map(c => [c.id, c]));
  const checks = [
    ['每榀双坡斜梁与连接板', type('斜梁').length === layout.frameCount * 2 && type('屋脊连接板').length === layout.frameCount],
    ['斜梁法向截面100且双侧5°', type('斜梁').every(p => {
      const a = p.points[0]; const b = p.points[4];
      return close(Math.abs((b[1] - a[1]) / (b[2] - a[2])), Math.tan(layout.angle)) &&
        close((p.points[3][1] - a[1]) * Math.cos(layout.angle), s.rafterHeight);
    })],
    ['斜梁底面与柱顶贴合', layout.columns.every(c => type('斜梁').some(p => p.frame === c.frame && p.side === Math.sign(c.z) &&
      c.edgeHeights.every((height, i) => close(height, layout.topAt(c.z + (i ? 1 : -1) * layout.p.columnNorthSouth / 2)))))],
    ['两坡第二排均有斜撑', type('坡向斜撑').length === layout.frameCount * 2 && type('坡向斜撑').every(p => p.row === 1 || p.row === layout.rowCount - 2)],
    ['支撑中心线及短边≥1000', braces.every(p => p.length >= 1000 && p.shortEdge >= 1000)],
    ['支撑中心线夹角45°', braces.every(p => close(p.angleToColumn, 45))],
    ['斜撑两端贴合柱面及梁底', type('坡向斜撑').every(p => {
      const c = columns.get(p.columnId);
      const face = c.z + p.side * layout.p.columnNorthSouth / 2;
      return p.points.slice(0, 4).every(v => close(v[2], face)) && p.points.slice(4).every(v => close(v[1], layout.topAt(v[2])));
    })],
    ['腰梁躺放且在柱面间分段', type('腰梁').length === 2 * (layout.frameCount - 1) && type('腰梁').every(p =>
      (p.row === 0 || p.row === layout.rowCount - 1) && close(p.centerHeight, 1200) && p.depth === 40 && p.width === 70 &&
      close(p.start[0], layout.xs[p.frame] + layout.p.columnEastWest / 2) && close(p.end[0], layout.xs[p.frame + 1] - layout.p.columnEastWest / 2))],
    ['八字撑两端贴合柱面及腰梁底', type('八字撑').length === type('腰梁').length * 2 && type('八字撑').every(p => {
      const c = columns.get(p.columnId);
      const waist = parts.find(w => w.id === p.waistId);
      return p.points.slice(0, 4).every(v => close(v[0], c.x + p.side * layout.p.columnEastWest / 2)) &&
        p.points.slice(4).every(v => close(v[1], s.waistHeight - s.waistDepth / 2) && v[0] >= waist.start[0] && v[0] <= waist.end[0]);
    })],
  ];
  return checks.map(([name, pass]) => ({ name, pass }));
}

export function createStageTwo(layout, plan = calculateStageTwo(layout)) {
  const group = new THREE.Group();
  group.name = 'stage-two';
  const selectable = [];
  const silver = new THREE.MeshLambertMaterial({ color: 0xc0c0c0, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const support = new THREE.MeshLambertMaterial({ color: 0x7a969c, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  for (const part of plan.parts) {
    let geometry;
    if (part.points) geometry = tubeGeometry(part.points, part.innerPoints, part.type === '斜梁' ? {
      omitStartRim: part.side > 0, omitEndRim: part.side < 0, bottomSpans: part.bottomSpans,
    } : { omitStartRim: true, omitEndRim: true });
    else if (part.type === '腰梁') {
      const ring = (x, wall) => [[x, -part.depth / 2 + wall, -part.width / 2 + wall],
        [x, -part.depth / 2 + wall, part.width / 2 - wall], [x, part.depth / 2 - wall, part.width / 2 - wall],
        [x, part.depth / 2 - wall, -part.width / 2 + wall]];
      geometry = tubeGeometry([...ring(-part.length / 2, 0), ...ring(part.length / 2, 0)],
        [...ring(-part.length / 2, tubeWall), ...ring(part.length / 2, tubeWall)], { omitStartRim: true, omitEndRim: true });
    }
    else geometry = new THREE.PlaneGeometry(part.width / 1000, part.height / 1000);
    const mesh = new THREE.Mesh(geometry, part.type === '斜梁' || part.type === '屋脊连接板' ? silver : support);
    if (part.type === '腰梁') mesh.position.set(part.x / 1000, part.centerHeight / 1000, part.z / 1000);
    if (part.type === '屋脊连接板') mesh.position.set(part.x / 1000, (part.top - part.height / 2) / 1000, 0);
    mesh.name = part.id;
    mesh.userData = { ...part, stage: 2 };
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry), new THREE.LineBasicMaterial({ color: 0x52656e })));
    group.add(mesh);
    selectable.push(mesh);
  }
  return { group, selectable };
}
