import * as THREE from 'three';

export const tubeWall = 2;

// Rings A/B each contain four outer and four inner corners, cut on the same end planes.
export function tubeGeometry(outer, inner, { omitStartRim = false, omitEndRim = false, bottomSpans = null } = {}) {
  const vertices = [...outer, ...inner].map(p => new THREE.Vector3(...p));
  const indices = [];
  const center = points => points.reduce((sum, p) => sum.add(p), new THREE.Vector3()).multiplyScalar(1 / points.length);
  const centerA = center(vertices.slice(0, 4)); const centerB = center(vertices.slice(4, 8));
  const middle = center([centerA, centerB]);
  const quad = (ids, desired) => {
    const normal = new THREE.Vector3().subVectors(vertices[ids[1]], vertices[ids[0]]).cross(new THREE.Vector3().subVectors(vertices[ids[2]], vertices[ids[0]]));
    const order = normal.dot(desired) >= 0 ? ids : [ids[0], ids[3], ids[2], ids[1]];
    indices.push(order[0], order[1], order[2], order[0], order[2], order[3]);
  };
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const outside = [i, j, j + 4, i + 4];
    const desired = center(outside.map(id => vertices[id])).sub(middle);
    if (i === 0 && bottomSpans) {
      for (const [t0, t1] of bottomSpans) {
        const ids = [];
        for (const [corner, t] of [[i, t0], [j, t0], [j, t1], [i, t1]]) {
          ids.push(vertices.length);
          vertices.push(vertices[corner].clone().lerp(vertices[corner + 4], t));
        }
        quad(ids, desired);
      }
    } else quad(outside, desired);
    const inside = [i + 8, j + 8, j + 12, i + 12];
    quad(inside, middle.clone().sub(center(inside.map(id => vertices[id]))));
    if (!omitStartRim) quad([i, j, j + 8, i + 8], centerA.clone().sub(centerB));
    if (!omitEndRim) quad([i + 4, j + 4, j + 12, i + 12], centerB.clone().sub(centerA));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices.flatMap(p => [p.x / 1000, p.y / 1000, p.z / 1000]), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function clearSpans(start, end, contacts) {
  const spans = [];
  let previous = start;
  for (const [a, b] of [...contacts].sort((a, b) => a[0] - b[0])) {
    if (a > previous) spans.push([(previous - start) / (end - start), (a - start) / (end - start)]);
    previous = Math.max(previous, b);
  }
  if (previous < end) spans.push([(previous - start) / (end - start), 1]);
  return spans;
}
