/** The core against the docs fixtures and golden meshes (docs/06 T-01 to T-10). Ported from prototype/test-core.js. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as P from '../../src/core';
import type { Hsl, MeshSettings, Pixels, Rect, Shape } from '../../src/core';

const docs = join(import.meta.dirname, '..', '..', 'docs');
const csv = (f: string) => readFileSync(join(docs, f), 'utf8').trim().split(/\r?\n/).slice(1).map(l => l.split(','));
const hslOf8 = (c: number[]): Hsl => P.hsl(c[0] / 255, c[1] / 255, c[2] / 255);
const near = (a: number, b: number, tol: number) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol);
const settings = (shape: Shape, extra: Partial<MeshSettings> = {}): MeshSettings => ({ shape, pitch: 3, plate: 1.2, hMin: 0.8, hMax: 4, alpha: 0.95, invert: true, ...extra });

/** RGBA rows of [r, g, b, alpha 0–1]. */
const img = (rows: number[][][]): Pixels => {
  const height = rows.length, width = rows[0].length, data = new Uint8ClampedArray(width * height * 4);
  rows.flat().forEach((px, i) => data.set([px[0], px[1], px[2], Math.round(px[3] * 255)], 4 * i));
  return { width, height, data };
};
const R = [255, 0, 0, 1], G = [0, 255, 0, 1], B = [0, 0, 255, 1], W = [255, 255, 255, 1], K = [0, 0, 0, 1];
const ramp = [0, 1, 2, 3].map(j => [0, 1, 2, 3].map(i => [16 * (4 * j + i), 16 * (4 * j + i), 16 * (4 * j + i), 1]));
const palette = [[0, 0, 0], [255, 255, 255], [128, 128, 128], [255, 0, 0], [255, 255, 0], [0, 255, 0], [0, 255, 255], [0, 0, 255], [255, 0, 255], [255, 128, 0], [224, 160, 160]];
const paletteHsl = (i: number) => hslOf8(palette[i % 11]);

describe('colour mapping (T-01, GE-05 to GE-09)', () => {
  const apexRow = (row: string[], s: P.ApexSettings) => {
    const [preset, part, , r8, g8, b8] = row;
    const [H, S, L] = hslOf8([+r8, +g8, +b8]);
    const shape: Shape = preset === P.PRESETS.square ? 'square' : 'triangle';
    return [H, S, L, ...P.apexLocal(H, S, L, shape, part === 'square' ? 'square' : (part as 'A' | 'B'), s)];
  };
  it('matches reference_colours.csv', () => {
    for (const row of csv('reference_colours.csv')) {
      const got = apexRow(row, { pitch: 3, alpha: 0.95, hMin: 1, hMax: 5, invert: true });
      got.forEach((v, k) => near(v, +row[6 + k], 1e-9));
    }
  });
  it('matches reference_extended.csv', () => {
    for (const row of csv('reference_extended.csv')) {
      const s = { pitch: +row[0], alpha: +row[1], hMin: +row[2], hMax: +row[3], invert: row[4] === 'true' };
      apexRow(row.slice(5), s).forEach((v, k) => near(v, +row[11 + k], 1e-9));
    }
  });
  it('is continuous at every hue anchor and centres neutral tips', () => {
    const cases: [Shape, 'square' | 'A' | 'B', number[]][] = [['square', 'square', [60, 180, 240, 360]], ['triangle', 'A', [120, 240, 360]], ['triangle', 'B', [120, 240, 360]]];
    for (const [shape, part, knots] of cases) {
      const s = { pitch: 3, alpha: 0.95, hMin: 1, hMax: 5, invert: false };
      for (const k of knots) {
        const lo = P.apexLocal(k - 1e-9, 1, 0.5, shape, part, s), hi = P.apexLocal(k % 360, 1, 0.5, shape, part, s);
        near(Math.hypot(lo[0] - hi[0], lo[1] - hi[1]), 0, 1e-6);
      }
      const V = P.baseVertices(shape, part, 3), Gc = [0, 1].map(k => V.reduce((a, v) => a + v[k], 0) / V.length);
      for (const [S, alpha] of [[0, 0.95], [1, 0]]) {
        const ap = P.apexLocal(200, S, 0.5, shape, part, { ...s, alpha });
        near(Math.hypot(ap[0] - Gc[0], ap[1] - Gc[1]), 0, 1e-12);
      }
    }
  });
  it('rejects hues outside [0, 360)', () => {
    for (const H of [360, NaN, -1]) expect(() => P.apexLocal(H, 1, 0.5, 'square', 'square', { pitch: 3, alpha: 0.95, hMin: 1, hMax: 5, invert: false })).toThrow();
  });
  it('takes HSL from the encoded colour', () => {
    const h = P.colours([1, P.decode(0.5), 0]).hsl[0];
    near(h[0], 30, 1e-9); near(h[1], 1, 1e-9); near(h[2], 0.5, 1e-9);
  });
});

describe('colour transfer (GE-04)', () => {
  it('encode inverts decode on every 8-bit value', () => {
    for (let i = 0; i < 256; i++) near(P.encode(P.decode(i / 255)), i / 255, 1e-12);
  });
  it('encode clamps', () => {
    expect(P.encode(-1)).toBe(0);
    near(P.encode(2), 1, 1e-12);
  });
  it('the decode table follows the formula', () => {
    for (let i = 0; i < 256; i++) expect(P.LUT8[i]).toBe(P.decode(i / 255));
  });
});

describe('sampling (T-06, GE-04, GE-11)', () => {
  const cases: Record<string, [Pixels, Rect, number, number]> = {
    fourColour: [img([[R, G], [B, W]]), { x: 0, y: 0, width: 2, height: 2 }, 1, 1],
    blackWhiteHalves: [img([[K, W], [K, W]]), { x: 0, y: 0, width: 2, height: 2 }, 1, 1],
    halfAlphaRed: [img([[[255, 0, 0, 0.5]]]), { x: 0, y: 0, width: 1, height: 1 }, 1, 1],
    nonIntegerCrop: [img(ramp), { x: 0.5, y: 0.5, width: 2, height: 2 }, 1, 1],
    rampGrid: [img(ramp), { x: 0, y: 0, width: 4, height: 4 }, 2, 2],
  };
  it('matches reference_sampling.csv', () => {
    const samples: Record<string, Float64Array> = {};
    for (const row of csv('reference_sampling.csv')) {
      const [name, shape, r, c, part] = row, [im, crop, cols, rows] = cases[name];
      const key = name + shape;
      samples[key] ??= P.sample(im, crop, cols, rows, shape as Shape, [1, 1, 1]);
      const per = P.partsPerCell(shape as Shape), idx = ((+r * cols + +c) * per + (part === 'B' ? 1 : 0)) * 3;
      const enc = P.colours(samples[key].subarray(idx, idx + 3)).enc;
      for (let k = 0; k < 3; k++) {
        near(samples[key][idx + k], +row[5 + k], 1e-9);
        near(enc[k], +row[8 + k], 1e-9);
      }
    }
  });
  it('composites transparency over the decoded background', () => {
    const lin = P.sample(cases.halfAlphaRed[0], { x: 0, y: 0, width: 1, height: 1 }, 1, 1, 'square', [0, 0, 0]);
    near(lin[0], 128 / 255, 1e-12); near(lin[1], 0, 1e-12); near(lin[2], 0, 1e-12);
    const clear = P.sample(img([[[255, 0, 0, 0]]]), { x: 0, y: 0, width: 1, height: 1 }, 1, 1, 'square', [0.5, 0.5, 0.5]);
    for (let k = 0; k < 3; k++) near(clear[k], 0.2140411405, 1e-9);
  });
});

describe('crop and grid (T-07, T-30, UX-12 to UX-17)', () => {
  it('derives rows from the picture', () => {
    expect(P.deriveRows(48, 480, 320)).toBe(32);
    expect(P.deriveRows(3, 2, 1)).toBe(2);
    expect(P.deriveRows(10, 1000, 1)).toBe(1);
    expect(P.deriveRows(500, 1, 1000)).toBe(P.MAX_GRID);
  });
  it('centres the effective crop', () => {
    expect(P.effectiveCrop({ x: 0, y: 0, width: 400, height: 100 }, 2, 1)).toEqual({ x: 100, y: 0, width: 200, height: 100 });
    expect(P.effectiveCrop({ x: 10, y: 0, width: 100, height: 400 }, 1, 1)).toEqual({ x: 10, y: 150, width: 100, height: 100 });
  });
  const g: P.GridInput = { columns: 48, rows: NaN, locked: true, heightTargetMm: null, anchor: 'width', anchorMm: 144, pitch: NaN, pitchMin: 1, pitchMax: 200, imgW: 480, imgH: 320 };
  it('resolves each anchor', () => {
    expect(P.resolveGrid(g)).toEqual({ rows: 32, pitch: 3, error: null });
    expect(P.resolveGrid({ ...g, anchor: 'height', anchorMm: 64 })).toEqual({ rows: 32, pitch: 2, error: null });
    expect(P.resolveGrid({ ...g, anchor: 'pitch', pitch: 5, locked: false, rows: 7 })).toEqual({ rows: 7, pitch: 5, error: null });
    expect(P.resolveGrid({ ...g, locked: false, heightTargetMm: 31 })).toEqual({ rows: 10, pitch: 3, error: null });
  });
  it('reports grid errors', () => {
    expect(P.resolveGrid({ ...g, anchorMm: 10 }).error?.code).toBe('pitchRange');
    expect(P.resolveGrid({ ...g, anchorMm: 0 }).error?.code).toBe('positive');
    expect(P.resolveGrid({ ...g, locked: false, heightTargetMm: 3000 }).error?.code).toBe('rowsRange');
    const none = P.resolveGrid({ ...g, columns: NaN });
    expect(none.pitch).toBeNaN();
    expect(none.error).toBeNull();
  });
  it('holds the width limits', () => {
    const w = (mm: number) => P.resolveGrid({ ...g, anchorMm: mm });
    expect(w(47.52).error).toMatchObject({ code: 'pitchRange', id: 'width' });
    expect(w(48).pitch).toBe(1);
    expect(w(9600).pitch).toBe(200);
    expect(w(9600.48).error?.code).toBe('pitchRange');
  });
  it('derives rows from an unlinked height', () => {
    const h = (mm: number) => P.resolveGrid({ ...g, locked: false, heightTargetMm: mm });
    for (const mm of [0, -5]) expect(h(mm).error).toEqual({ id: 'height', code: 'positive' });
    expect(h(1).error).toMatchObject({ code: 'rowsRange', n: 0 });
    expect([h(1.5).rows, h(1500).rows, h(32).rows]).toEqual([1, P.MAX_GRID, 11]);
    expect(h(1501.5).error).toMatchObject({ code: 'rowsRange', n: 501 });
  });
});

describe('golden meshes (T-08 to T-10, GE-15 to GE-18)', () => {
  const golden: [string, Shape, number, number, (i: number) => number[]][] = [
    ['G1_square_1x1', 'square', 1, 1, () => [255, 0, 0]],
    ['G2_triangle_1x1', 'triangle', 1, 1, i => (i % 2 === 0 ? [255, 0, 0] : [0, 255, 255])],
    ['G3_square_3x2', 'square', 3, 2, i => palette[i % 11]],
    ['G4_triangle_3x2', 'triangle', 3, 2, i => palette[i % 11]],
  ];
  for (const [name, shape, cols, rows, rgbOf] of golden) {
    it(`${name} validates and matches the golden STL byte for byte`, () => {
      const mesh = P.buildMesh(settings(shape), cols, rows, i => hslOf8(rgbOf(i)));
      expect(P.validate(mesh)).toBeNull();
      const mine = Buffer.from(P.stl(mesh, '0.0.0-reference')), ref = readFileSync(join(docs, 'golden', name + '.stl'));
      expect(mine.equals(ref)).toBe(true);
      // unit normals; the plate's bottom faces point down
      const dv = new DataView(P.stl(mesh, 'x'));
      for (let f = 0; f < mesh.triangles; f++) {
        const n = [0, 1, 2].map(k => dv.getFloat32(84 + 50 * f + 4 * k, true));
        near(Math.hypot(...n), 1, 1e-6);
        if ([0, 3, 6].every(k => mesh.positions[9 * f + k + 2] === 0)) near(n[2], -1, 1e-6);
      }
    });
  }
  it('builds and validates the grid limits 500 × 1 and 1 × 500', () => {
    const flat = settings('square', { hMin: 2, hMax: 2, alpha: 0 });
    const wide = P.buildMesh(flat, P.MAX_GRID, 1, () => [0, 0, 0.5]);
    expect(wide.triangles).toBe(5004);
    expect(P.validate(wide)).toBeNull();
    const tall = P.buildMesh({ ...flat, shape: 'triangle', hMin: 0.8, hMax: 4, alpha: 0.98 }, 1, P.MAX_GRID, paletteHsl);
    expect(tall.triangles).toBe(6004);
    expect(P.validate(tall)).toBeNull();
  });
  it('writes the STL header (GE-18)', () => {
    const m = P.buildMesh(settings('square'), 1, 1, () => [0, 1, 0.5]);
    const head = Buffer.from(P.stl(m, 'v'.repeat(50))).subarray(0, 80).toString('latin1');
    expect(head).toBe(('Pyram3D ' + 'v'.repeat(40) + ' PYRAMID_MAPPING_V1 mm').padEnd(80, ' '));
    expect(head.startsWith('solid')).toBe(false);
  });
  it('runs the app path: image, sample, colours, valid mesh', () => {
    for (const shape of ['square', 'triangle'] as const) {
      const im = img([[R, G, B], [W, K, [255, 128, 0, 0.5]]]);
      const crop = P.effectiveCrop({ x: 0, y: 0, width: 3, height: 2 }, 3, 2), lin = P.sample(im, crop, 3, 2, shape, [1, 1, 1]);
      const { enc, hsl } = P.colours(lin);
      expect(enc.length).toBe(lin.length);
      expect(hsl.length).toBe(lin.length / 3);
      expect(P.validate(P.buildMesh(settings(shape), 3, 2, i => hsl[i]))).toBeNull();
    }
  });
});

describe('validation (T-08, GE-15, GE-21)', () => {
  const s = settings('square');
  const good = P.buildMesh(s, 2, 1, () => hslOf8([255, 0, 0]));
  const copy = () => ({ ...good, positions: good.positions.slice() });
  it('rejects broken meshes', () => {
    const flipped = copy();
    flipped.positions.copyWithin(0, 3, 6);
    flipped.positions.set(good.positions.subarray(0, 3), 3);
    expect(P.validate(flipped)).toBe('closed');
    expect(P.validate({ ...good, positions: good.positions.subarray(9), triangles: good.triangles - 1 })).toBe('closed');
    const flat = copy();
    flat.positions.set(flat.positions.subarray(0, 3), 6);
    expect(P.validate(flat)).toBe('degenerate');
    expect(P.validate({ ...good, apexMarginOk: false })).toBe('apex-inside');
    // inside out: still closed, but encloses negative volume
    const inverted = copy();
    for (let f = 0; f < good.triangles; f++) {
      const o = 9 * f;
      inverted.positions.set(good.positions.subarray(o + 6, o + 9), o + 3);
      inverted.positions.set(good.positions.subarray(o + 3, o + 6), o + 6);
    }
    expect(P.validate(inverted)).toBe('volume');
    // the same directed edge twice (a duplicated face)
    const dup = { ...good, positions: Float32Array.from([...good.positions, ...good.positions.subarray(0, 9)]), triangles: good.triangles + 1 };
    expect(P.validate(dup)).toBe('closed');
  });
  it('uses the 1e-8 mm² degenerate threshold', () => {
    const tiny = (leg: number) => {
      const m = copy(), o = m.positions;
      o.set([o[0] + leg, o[1], o[2]], 3);
      o.set([o[0], o[1] + leg, o[2]], 6);
      return P.validate(m);
    };
    expect(tiny(1e-4)).toBe('degenerate');
    expect(tiny(2e-4)).not.toBe('degenerate');
  });
  it('measures bounds (red is mid-lightness)', () => {
    const b = P.bounds(good);
    expect(b.min).toEqual([0, 0, 0]);
    expect(b.max[0]).toBe(6);
    expect(b.max[1]).toBe(3);
    near(b.max[2], s.plate + (s.hMin + s.hMax) / 2, 1e-6);
  });
  it('checks the apex margin on real geometry', () => {
    for (const shape of ['square', 'triangle'] as const) {
      const red = (): Hsl => [0, 1, 0.5];
      const small = P.buildMesh(settings(shape, { pitch: 0.005, alpha: 0.98 }), 1, 1, red);
      const fine = P.buildMesh(settings(shape, { pitch: 0.02, alpha: 0.98 }), 1, 1, red);
      expect(small.apexMarginOk).toBe(false);
      expect(P.validate(small)).toBe('apex-inside');
      expect(fine.apexMarginOk).toBe(true);
      expect(P.validate(fine)).toBeNull();
    }
  });
});

describe('loose pieces', () => {
  for (const shape of ['square', 'triangle'] as const) {
    it(`${shape}: batches are closed solids that cover each cell once and fit the bed`, () => {
      const s = settings(shape), cols = 13, rows = 7, gap = 0.4, bed = 20;
      const batches = P.pieceBatches(s, cols, rows, gap, bed)!, seen = new Array(cols * rows).fill(0);
      for (const b of batches) {
        const mesh = P.buildPieces(s, cols, rows, paletteHsl, gap, b), bb = P.bounds(mesh);
        expect(P.validate(mesh)).toBeNull();
        expect(bb.max[0]).toBeLessThanOrEqual(bed + 1e-4);
        expect(bb.max[1]).toBeLessThanOrEqual(bed + 1e-4);
        expect(bb.min[2]).toBe(0);
        for (let r = b.r0; r < b.r1; r++) for (let c = b.c0; c < b.c1; c++) seen[r * cols + c]++;
      }
      expect(seen.every(v => v === 1)).toBe(true);
      expect(batches[0].r1).toBe(rows);
      expect(batches[0].c0).toBe(0);
      // same apexes as the plate, shifted down by the plate thickness
      const z = (m: P.Mesh) => Math.max(...m.positions.filter((_, i) => i % 3 === 2));
      near(z(P.buildMesh(s, 1, 1, paletteHsl)) - s.plate, z(P.buildPieces(s, 1, 1, paletteHsl, gap)), 1e-6);
    });
    it(`${shape}: each apex is the plate apex moved by its cell's share of the gaps`, () => {
      const s = settings(shape), cols = 3, rows = 2, gap = 0.4, tri = shape === 'triangle', per = P.partsPerCell(shape);
      const plate = P.buildMesh(s, cols, rows, paletteHsl), loose = P.buildPieces(s, cols, rows, paletteHsl, gap);
      const step = s.pitch + (tri ? 2 : 1) * gap, apexAt = tri ? 2 : 1, plateTris = tri ? 3 : 4, looseTris = tri ? 4 : 6;
      let worst = 0;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) for (let k = 0; k < per; k++) {
        const i = (r * cols + c) * per + k, shift = tri && k ? gap : 0;
        const a = 9 * i * plateTris + 3 * apexAt, b = 9 * i * looseTris + 3 * apexAt;
        const want = [plate.positions[a] + c * (step - s.pitch) + shift, plate.positions[a + 1] + r * (step - s.pitch) + shift, plate.positions[a + 2] - s.plate];
        worst = Math.max(worst, ...want.map((v, q) => Math.abs(v - loose.positions[b + q])));
      }
      near(worst, 0, 1e-5);
      const bb = P.bounds(P.buildPieces(s, 2, 1, paletteHsl, gap));
      near(bb.max[0], tri ? 7.2 : 6.4, 1e-5);
      near(bb.max[1], tri ? 3.4 : 3, 1e-5);
    });
  }
  it('fills each batch with as many cells as fit the bed', () => {
    const n = (shape: Shape, cols: number, bed: number) => P.pieceBatches({ shape, pitch: 3 }, cols, 1, 0.4, bed)!.length;
    expect([n('square', 6, 21), n('square', 7, 21)]).toEqual([1, 2]);
    expect([n('triangle', 5, 21), n('triangle', 6, 21)]).toEqual([1, 2]);
    expect(P.pieceBatches({ shape: 'triangle', pitch: 20 }, 1, 1, 1, 20.5)).toBeNull();
    expect(P.pieceBatches({ shape: 'square', pitch: 20 }, 1, 1, 1, 20.5)).toHaveLength(1);
    expect(P.pieceBatches({ shape: 'square', pitch: 20 }, 1, 1, 1, 19)).toBeNull();
  });
});

describe('zip', () => {
  it('stores entries that read back with their CRCs', () => {
    const a = new TextEncoder().encode('hello'), b = new Uint8Array([0, 1, 2, 255]);
    const out = P.zip([['a.txt', a], ['dir/b.bin', b]], new Date(2026, 11, 14, 10, 30, 0));
    const dv = new DataView(out.buffer);
    expect(dv.getUint32(0, true)).toBe(0x04034b50);
    expect(dv.getUint32(14, true)).toBe(P.crc32(a));
    expect(P.crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    const end = out.length - 22;
    expect(dv.getUint32(end, true)).toBe(0x06054b50);
    expect(dv.getUint16(end + 10, true)).toBe(2);
    const dirAt = dv.getUint32(end + 16, true);
    expect(dv.getUint32(dirAt, true)).toBe(0x02014b50);
    expect(new TextDecoder().decode(out.subarray(30, 35))).toBe('a.txt');
    expect([...out.subarray(35, 40)]).toEqual([...a]);
  });
});

describe('schema agreement (T-28)', () => {
  it('the schema grid limits are the core limits', () => {
    const schema = JSON.parse(readFileSync(join(docs, 'project.schema.json'), 'utf8')), grid = schema.properties.grid.properties;
    expect(grid.columns.maximum).toBe(P.MAX_GRID);
    expect(grid.rows.maximum).toBe(P.MAX_GRID);
  });
});
