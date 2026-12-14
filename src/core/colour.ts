/** sRGB transfer and HSL (docs/03 GE-04, GE-05). */

export type Rgb = [number, number, number];
/** [hue in degrees 0–360, saturation 0–1, lightness 0–1] */
export type Hsl = [number, number, number];

export const decode = (c: number): number => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

export const encode = (u: number): number => {
  u = Math.min(1, Math.max(0, u));
  return u <= 0.0031308 ? 12.92 * u : 1.055 * Math.pow(u, 1 / 2.4) - 0.055;
};

/** Linear value of every 8-bit sRGB code (GE-04 decode table). */
export const LUT8 = Float64Array.from({ length: 256 }, (_, i) => decode(i / 255));

export function hsl(r: number, g: number, b: number): Hsl {
  const M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m, L = (M + m) / 2;
  if (d === 0) return [0, 0, L];
  const S = Math.min(1, d / (1 - Math.abs(2 * L - 1)));
  let H: number;
  if (M === r) {
    const x = (g - b) / d;
    H = 60 * (((x % 6) + 6) % 6);
  } else if (M === g) H = 60 * ((b - r) / d + 2);
  else H = 60 * ((r - g) / d + 4);
  return [H % 360, S, L];
}

/** Display colour per footprint: linear RGB (from sample) -> encoded sRGB and [H, S, L] (GE-05). */
export function colours(linear: ArrayLike<number>): { enc: Float64Array; hsl: Hsl[] } {
  const n = linear.length / 3, enc = new Float64Array(linear.length), hslv: Hsl[] = new Array(n);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) enc[3 * i + k] = encode(linear[3 * i + k]);
    hslv[i] = hsl(enc[3 * i], enc[3 * i + 1], enc[3 * i + 2]);
  }
  return { enc, hsl: hslv };
}
