import * as THREE from 'three';
import { tubeGeometry, tubeWall } from './tube-geometry.js';

const meters = n => n / 1000;

export function columnGeometry(column, p) {
  const x = p.columnEastWest / 2;
  const z = p.columnNorthSouth / 2;
  const [h0, h1] = column.edgeHeights;
  const outer = [[-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z],
    [-x, h0, -z], [x, h0, -z], [x, h1, z], [-x, h1, z]];
  const ix = x - tubeWall; const iz = z - tubeWall;
  const topAt = u => h0 + (u + z) / (2 * z) * (h1 - h0);
  const inner = [[-ix, 0, -iz], [ix, 0, -iz], [ix, 0, iz], [-ix, 0, iz],
    [-ix, topAt(-iz), -iz], [ix, topAt(-iz), -iz], [ix, topAt(iz), iz], [-ix, topAt(iz), iz]];
  return tubeGeometry(outer, inner, { omitStartRim: true });
}

export function createStageOne(layout) {
  const group = new THREE.Group();
  group.name = 'stage-one';
  const selectable = [];
  const columnMaterial = new THREE.MeshLambertMaterial({
    color: 0xc0c0c0,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  });
  const plateMaterial = new THREE.MeshLambertMaterial({
    color: 0xc0c0c0, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  });
  const ribMaterial = new THREE.MeshLambertMaterial({ color: 0x427f8c, side: THREE.DoubleSide });
  function addPart(geometry, material, x, y, z, info) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(meters(x), meters(y), meters(z));
    mesh.userData = info;
    mesh.name = info.id;
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry), new THREE.LineBasicMaterial({ color: 0x344957 })));
    group.add(mesh);
    selectable.push(mesh);
    return mesh;
  }
  const p = layout.p;
  for (const c of layout.columns) {
    addPart(columnGeometry(c, p), columnMaterial, c.x, 0, c.z, { ...c, type: '立柱', dimensions: '东西80 × 南北100 mm · 空心 · 壁厚2 mm' });
    const plate = new THREE.BoxGeometry(meters(p.baseSize), 0.002, meters(p.baseSize));
    addPart(plate, plateMaterial, c.x, -1, c.z, { ...c, type: '柱脚底板', dimensions: '250 × 250 × 2 mm · 螺栓孔忽略' });
    for (let side = 0; side < c.ribCount; side += 1) {
      const alongX = side < 2;
      const sign = side % 2 ? -1 : 1;
      const face = (alongX ? p.columnEastWest : p.columnNorthSouth) / 2;
      const a = sign * face;
      const b = sign * (face + p.ribReach);
      const vertices = alongX ? [a, 0, 0, b, 0, 0, a, p.ribHeight, 0] : [0, 0, a, 0, 0, b, 0, p.ribHeight, a];
      const geometry = new THREE.BufferGeometry();
      const points = [];
      for (const offset of [-1, 1]) for (let i = 0; i < 9; i += 3) {
        points.push(vertices[i] + (alongX ? 0 : offset), vertices[i + 1], vertices[i + 2] + (alongX ? offset : 0));
      }
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.map(meters), 3));
      geometry.setIndex([0,2,1,3,4,5,0,1,4,0,4,3,1,2,5,1,5,4,2,0,3,2,3,5]);
      geometry.computeVertexNormals();
      addPart(geometry, ribMaterial, c.x, 0, c.z, { ...c, id: `${c.id}-R${side + 1}`, type: '柱脚加劲肋', dimensions: '高100 × 外伸50 × 厚2 mm' });
    }
  }
  return { group, selectable };
}
