/** Footprints and apex positions (docs/03 GE-06 to GE-09, GE-12, GE-13). */

export type Shape = 'triangle' | 'square';
/** Footprint of a cell: the square, or the lower-left (A) and upper-right (B) triangle. */
export type Part = 'square' | 'A' | 'B';
export type Vec2 = [number, number];
export type Vec3 = [number, number, number];

/** Settings that place an apex. Heights in mm above the plate top. */
export interface ApexSettings {
  pitch: number;
  alpha: number;
  hMin: number;
  hMax: number;
  invert: boolean;
}

export const PRESETS = { triangle: 'TRI_RGB_V1', square: 'QUAD_RYCB_V1' } as const;
/** Columns and rows each. */
export const MAX_GRID = 500;

export const partsPerCell = (shape: Shape): 1 | 2 => (shape === 'square' ? 1 : 2);

/** Footprint k of a cell, in GE-17 order. */
export const partName = (shape: Shape, k: number): Part => (shape === 'square' ? 'square' : k === 0 ? 'A' : 'B');

export function baseVertices(shape: Shape, part: Part, p: number): Vec2[] {
  if (shape === 'square') return [[0, p], [p, p], [p, 0], [0, 0]];
  return part === 'A' ? [[0, 0], [p, 0], [0, p]] : [[p, p], [0, p], [p, 0]];
}

const KNOTS: Record<Shape, number[]> = { square: [0, 60, 180, 240, 360], triangle: [0, 120, 240, 360] };

/** Apex [x, y, height] in cell coordinates. Throws for a hue outside [0, 360). */
export function apexLocal(H: number, S: number, L: number, shape: Shape, part: Part, s: ApexSettings): Vec3 {
  const V = baseVertices(shape, part, s.pitch), knots = KNOTS[shape], n = V.length;
  const G = [0, 1].map(k => V.reduce((acc, v) => acc + v[k], 0) / n);
  for (let j = 0; j < knots.length - 1; j++) {
    if (knots[j] <= H && H < knots[j + 1]) {
      const t = (H - knots[j]) / (knots[j + 1] - knots[j]);
      const v = V[j], w = V[(j + 1) % n];
      const Q = [0, 1].map(k => (1 - t) * v[k] + t * w[k]);
      const xy = [0, 1].map(k => G[k] + s.alpha * S * (Q[k] - G[k]));
      return [xy[0], xy[1], s.hMin + (s.invert ? 1 - L : L) * (s.hMax - s.hMin)];
    }
  }
  throw new Error('hue outside range');
}
