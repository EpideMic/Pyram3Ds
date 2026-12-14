/** Exact area sampling (docs/03 GE-02 to GE-04). */
import { LUT8, decode } from './colour';
import { partsPerCell, type Shape } from './geometry';
import type { Rect } from './grid';

/** RGBA pixels, 4 bytes per pixel, rows from the top. ImageData fits. */
export interface Pixels {
  width: number;
  height: number;
  data: ArrayLike<number>;
}

/** Area of the rectangle [x0,x1]×[y0,y1] where x <= y (local cell units, v downward): part A. */
function areaBelowDiagonal(x0: number, x1: number, y0: number, y1: number): number {
  const poly: number[][] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], out: number[][] = [];
  const f = (q: number[]) => q[0] - q[1];
  for (let i = 0; i < poly.length; i++) {
    const q = poly[i], prev = poly[(i + poly.length - 1) % poly.length];
    const fq = f(q), fp = f(prev);
    if (fq <= 0) {
      if (fp > 0) {
        const t = fp / (fp - fq);
        out.push([prev[0] + t * (q[0] - prev[0]), prev[1] + t * (q[1] - prev[1])]);
      }
      out.push(q);
    } else if (fp <= 0) {
      const t = fp / (fp - fq);
      out.push([prev[0] + t * (q[0] - prev[0]), prev[1] + t * (q[1] - prev[1])]);
    }
  }
  let a = 0;
  for (let i = 0; i < out.length; i++) {
    const p = out[(i + out.length - 1) % out.length], q = out[i];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return Math.abs(a) / 2;
}

/** Linear RGB per footprint in GE-17 order (3 values per footprint). bgSrgb is encoded sRGB 0–1. */
export function sample(img: Pixels, crop: Rect, columns: number, rows: number, shape: Shape, bgSrgb: readonly number[]): Float64Array {
  const su = crop.width / columns, sv = crop.height / rows, W = img.width, Hh = img.height, data = img.data;
  const bg = bgSrgb.map(decode), per = partsPerCell(shape);
  const out = new Float64Array(columns * rows * per * 3);
  const a = [0, 0, 0], b = [0, 0, 0];
  for (let r = 0; r < rows; r++) {
    const vt = crop.y + crop.height - (r + 1) * sv, vb = crop.y + crop.height - r * sv;
    for (let c = 0; c < columns; c++) {
      const u0 = crop.x + c * su, u1 = u0 + su;
      a[0] = a[1] = a[2] = b[0] = b[1] = b[2] = 0;
      for (let j = Math.max(0, Math.floor(vt)); j < Math.min(Hh, Math.ceil(vb)); j++) {
        const y0 = Math.max(j, vt), y1 = Math.min(j + 1, vb);
        if (y1 <= y0) continue;
        for (let i = Math.max(0, Math.floor(u0)); i < Math.min(W, Math.ceil(u1)); i++) {
          const x0 = Math.max(i, u0), x1 = Math.min(i + 1, u1);
          if (x1 <= x0) continue;
          const o = 4 * (j * W + i), al = data[o + 3] / 255;
          const full = (x1 - x0) * (y1 - y0);
          let wa = full, wb = 0;
          if (per === 2) {
            wa = areaBelowDiagonal((x0 - u0) / su, (x1 - u0) / su, (y0 - vt) / sv, (y1 - vt) / sv) * su * sv;
            wb = full - wa;
          }
          for (let k = 0; k < 3; k++) {
            const lin = al * LUT8[data[o + k]] + (1 - al) * bg[k];
            a[k] += wa * lin;
            b[k] += wb * lin;
          }
        }
      }
      const base = (r * columns + c) * per * 3, nominal = (su * sv) / per;
      for (let k = 0; k < 3; k++) {
        out[base + k] = a[k] / nominal;
        if (per === 2) out[base + 3 + k] = b[k] / nominal;
      }
    }
  }
  return out;
}
