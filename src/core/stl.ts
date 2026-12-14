/** Binary STL (docs/03 GE-18). */
import { faceNormal, type Mesh } from './mesh';

export function stl(mesh: Mesh, version: string): ArrayBuffer {
  const P = mesh.positions, buf = new ArrayBuffer(84 + 50 * mesh.triangles), dv = new DataView(buf);
  const head = ('Pyram3D ' + String(version).slice(0, 40) + ' PYRAMID_MAPPING_V1 mm').padEnd(80, ' ');
  for (let i = 0; i < 80; i++) dv.setUint8(i, head.charCodeAt(i));
  dv.setUint32(80, mesh.triangles, true);
  for (let f = 0; f < mesh.triangles; f++) {
    const o = f * 9, q = 84 + 50 * f;
    const n = faceNormal(P, o), L = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) || 1;
    for (let k = 0; k < 3; k++) dv.setFloat32(q + 4 * k, n[k] / L, true);
    for (let k = 0; k < 9; k++) dv.setFloat32(q + 12 + 4 * k, P[o + k], true);
    dv.setUint16(q + 48, 0, true);
  }
  return buf;
}
