/** Mesh building and validation (docs/03 GE-15 to GE-17, GE-21). */
import type { Hsl } from './colour';
import { apexLocal, baseVertices, partName, partsPerCell, type ApexSettings, type Part, type Shape, type Vec2, type Vec3 } from './geometry';

export interface MeshSettings extends ApexSettings {
  shape: Shape;
  /** Plate thickness in mm. */
  plate: number;
}

export interface Mesh {
  /** 9 values per triangle, three corners in winding order. */
  positions: Float32Array;
  triangles: number;
  /** Every apex keeps its GE-21 margin inside its footprint. */
  apexMarginOk: boolean;
}

/** Cells c0..c1-1 and rows r0..r1-1. */
export interface CellRange {
  c0: number;
  r0: number;
  c1: number;
  r1: number;
}

/** [H, S, L] of the footprint with this index in GE-17 order. */
export type HslOf = (index: number) => Hsl;

/** GE-21: apex strictly inside the footprint by 1e-4 mm, on float32 values. */
function apexInside(V: Vec3[] | Vec2[], P: Vec3, ccw: number): boolean {
  const f = Math.fround, m = V.length;
  for (let e = 0; e < m; e++) {
    const A = V[e], B = V[(e + 1) % m];
    const ex = f(B[0]) - f(A[0]), ey = f(B[1]) - f(A[1]);
    const d = (ccw * (ex * (f(P[1]) - f(A[1])) - ey * (f(P[0]) - f(A[0])))) / Math.hypot(ex, ey);
    if (!(d >= 1e-4)) return false;
  }
  return true;
}

type Tri = (a: Vec3, b: Vec3, c: Vec3) => void;

function triangleWriter(tris: number): { pos: Float32Array; tri: Tri } {
  const pos = new Float32Array(tris * 9);
  let n = 0;
  return {
    pos,
    tri: (a, b, c) => {
      pos.set(a, n);
      pos.set(b, n + 3);
      pos.set(c, n + 6);
      n += 9;
    },
  };
}

/**
 * One pyramid on footprint `part` with its origin at (x, y) and its base at z0, faces in GE-17 order.
 * withBase closes it with its own base face (loose pieces). Returns false when the apex misses GE-21.
 */
function emitPyramid(tri: Tri, s: MeshSettings, part: Part, x: number, y: number, z0: number, [H, S, L]: Hsl, withBase: boolean): boolean {
  const ap = apexLocal(H, S, L, s.shape, part, s);
  const P: Vec3 = [x + ap[0], y + ap[1], z0 + ap[2]];
  const V = baseVertices(s.shape, part, s.pitch).map((v): Vec3 => [x + v[0], y + v[1], z0]);
  if (V.length === 4) {
    const [A, B, C, D] = V;
    tri(A, P, B); tri(B, P, C); tri(C, P, D); tri(A, D, P);
    if (withBase) { tri(A, B, C); tri(A, C, D); }
  } else {
    const [A, B, C] = V;
    tri(A, B, P); tri(B, C, P); tri(A, P, C);
    if (withBase) tri(A, C, B);
  }
  return apexInside(V, P, V.length === 3 ? 1 : -1);
}

/** The plate model: pyramids on a plate with skirt and bottom, in GE-17 face order. */
export function buildMesh(s: MeshSettings, columns: number, rows: number, hslOf: HslOf): Mesh {
  const p = s.pitch, t = s.plate, per = partsPerCell(s.shape);
  const top = (per === 1 ? 4 : 6) * columns * rows, tris = top + 4 * (columns + rows) + 2 * columns * rows;
  const { pos, tri } = triangleWriter(tris);
  let apexMarginOk = true;
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) for (let k = 0; k < per; k++) {
    if (!emitPyramid(tri, s, partName(s.shape, k), c * p, r * p, t, hslOf((r * columns + c) * per + k), false)) apexMarginOk = false;
  }
  const W = columns * p, Hm = rows * p, ring: Vec2[] = [];
  for (let c = 0; c < columns; c++) ring.push([c * p, 0]);
  for (let r = 0; r < rows; r++) ring.push([W, r * p]);
  for (let c = 0; c < columns; c++) ring.push([W - c * p, Hm]);
  for (let r = 0; r < rows; r++) ring.push([0, Hm - r * p]);
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    tri([a[0], a[1], 0], [b[0], b[1], 0], [b[0], b[1], t]);
    tri([a[0], a[1], 0], [b[0], b[1], t], [a[0], a[1], t]);
  }
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
    const x = c * p, y = r * p;
    tri([x, y, 0], [x, y + p, 0], [x + p, y, 0]);
    tri([x + p, y + p, 0], [x + p, y, 0], [x, y + p, 0]);
  }
  return { positions: pos, triangles: tris, apexMarginOk };
}

/** Spacing of loose pieces. Part B moves by (gap, gap): its hypotenuse ends up gap·√2 from part A, its legs gap from the next cell. */
function piecesLayout(s: Pick<MeshSettings, 'shape' | 'pitch'>, gap: number): { step: number; shiftB: number } {
  const tri = s.shape !== 'square';
  return { step: s.pitch + (tri ? 2 : 1) * gap, shiftB: tri ? gap : 0 };
}

/**
 * Loose pyramids without a plate, each a closed solid on Z=0 with its own base face, laid out in picture
 * order and orientation and separated by at least gap mm (gap 0 gives the assembled look for the preview;
 * such a mesh does not pass validate). Footprints and apexes match buildMesh, so a piece glued at its
 * cell recreates the picture.
 */
export function buildPieces(s: MeshSettings, columns: number, rows: number, hslOf: HslOf, gap: number, range?: CellRange): Mesh {
  const { c0, r0, c1, r1 } = range ?? { c0: 0, r0: 0, c1: columns, r1: rows };
  const per = partsPerCell(s.shape), { step, shiftB } = piecesLayout(s, gap);
  const { pos, tri } = triangleWriter((per === 1 ? 6 : 8) * (c1 - c0) * (r1 - r0));
  let apexMarginOk = true;
  for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) for (let k = 0; k < per; k++) {
    const shift = k ? shiftB : 0, x = (c - c0) * step + shift, y = (r - r0) * step + shift;
    if (!emitPyramid(tri, s, partName(s.shape, k), x, y, 0, hslOf((r * columns + c) * per + k), true)) apexMarginOk = false;
  }
  return { positions: pos, triangles: pos.length / 9, apexMarginOk };
}

/**
 * Splits columns × rows into near-equal blocks whose spaced layout fits a bed × bed mm square, top row
 * first. Returns null when a single cell does not fit.
 */
export function pieceBatches(s: Pick<MeshSettings, 'shape' | 'pitch'>, columns: number, rows: number, gap: number, bed: number): CellRange[] | null {
  const { step, shiftB } = piecesLayout(s, gap), extent = s.pitch + shiftB;
  if (extent > bed) return null;
  const most = Math.floor((bed - extent) / step) + 1;
  const split = (n: number) => {
    const k = Math.ceil(n / most), out: [number, number][] = [];
    for (let i = 0; i < k; i++) out.push([Math.round((i * n) / k), Math.round(((i + 1) * n) / k)]);
    return out;
  };
  const out: CellRange[] = [];
  for (const [r0, r1] of split(rows).reverse()) for (const [c0, c1] of split(columns)) out.push({ c0, r0, c1, r1 });
  return out;
}

/** Unnormalised normal (cross product of two edges) of the triangle starting at P[o]. */
export function faceNormal(P: ArrayLike<number>, o: number): Vec3 {
  const ux = P[o + 3] - P[o], uy = P[o + 4] - P[o + 1], uz = P[o + 5] - P[o + 2];
  const wx = P[o + 6] - P[o], wy = P[o + 7] - P[o + 1], wz = P[o + 8] - P[o + 2];
  return [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
}

export type ValidationFailure = 'apex-inside' | 'degenerate' | 'closed' | 'volume';

/** GE-15 checks on float32 vertices. Returns null when valid, or the name of the failed check. */
export function validate(mesh: Mesh): ValidationFailure | null {
  if (!mesh.apexMarginOk) return 'apex-inside';
  const P = mesh.positions, ids = new Map<string, number>(), corner = new Uint32Array(3 * mesh.triangles);
  // each distinct vertex gets a small integer, so edges are numeric keys rather than long strings
  for (let v = 0; v < corner.length; v++) {
    const k = P[3 * v] + ',' + P[3 * v + 1] + ',' + P[3 * v + 2];
    let id = ids.get(k);
    if (id === undefined) ids.set(k, (id = ids.size));
    corner[v] = id;
  }
  const nv = ids.size, edges = new Map<number, number>();
  let vol = 0;
  for (let f = 0; f < mesh.triangles; f++) {
    const o = f * 9;
    for (let e = 0; e < 3; e++) {
      const id = corner[3 * f + e] * nv + corner[3 * f + ((e + 1) % 3)];
      edges.set(id, (edges.get(id) ?? 0) + 1);
    }
    if (Math.hypot(...faceNormal(P, o)) / 2 < 1e-8) return 'degenerate';
    vol += (P[o] * (P[o + 4] * P[o + 8] - P[o + 5] * P[o + 7]) - P[o + 1] * (P[o + 3] * P[o + 8] - P[o + 5] * P[o + 6])
      + P[o + 2] * (P[o + 3] * P[o + 7] - P[o + 4] * P[o + 6])) / 6;
  }
  // closed and consistently wound: every directed edge's reverse occurs exactly once. That also rules
  // out an edge occurring twice, because the check made from its reverse then fails.
  for (const id of edges.keys()) {
    const a = Math.floor(id / nv), b = id % nv;
    if (edges.get(b * nv + a) !== 1) return 'closed';
  }
  return vol > 0 ? null : 'volume';
}

export function bounds(mesh: Mesh): { min: Vec3; max: Vec3 } {
  const P = mesh.positions, lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) {
    lo[k] = Math.min(lo[k], P[i + k]);
    hi[k] = Math.max(hi[k], P[i + k]);
  }
  return { min: lo, max: hi };
}
