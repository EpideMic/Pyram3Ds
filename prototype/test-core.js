// Checks the prototype core against the fixtures in ../docs. Run: node prototype/test-core.js
'use strict';
const fs = require('fs'), path = require('path');
const P = require('./pyram3d-core.js');
const docs = path.join(__dirname, '..', 'docs');
const csv = f => fs.readFileSync(path.join(docs, f), 'utf8').trim().split(/\r?\n/).slice(1).map(l => l.split(','));
let failures = 0, checks = 0;
const near = (a, b, tol, what) => { checks++; if (!(Math.abs(a - b) <= tol)) { failures++; if (failures < 10) console.log('FAIL', what, a, b); } };
const ok = (cond, what) => { checks++; if (!cond) { failures++; console.log('FAIL', what); } };
const hslOf8 = c => P.hsl(c[0] / 255, c[1] / 255, c[2] / 255);

// apex fixtures (GE-05 to GE-09)
const apexRow = (row, s) => {
  const [preset, part, , r8, g8, b8] = row;
  const [H, S, L] = hslOf8([r8, g8, b8]);
  const shape = preset === P.PRESETS.square ? 'square' : 'triangle';
  return [H, S, L, ...P.apexLocal(H, S, L, shape, part === 'square' ? 'square' : part, s)];
};
for (const row of csv('reference_colours.csv')) {
  const got = apexRow(row, { pitch: 3, alpha: 0.95, hMin: 1, hMax: 5, invert: true });
  got.forEach((v, k) => near(v, +row[6 + k], 1e-9, 'core ' + row.slice(0, 3).join('/')));
}
for (const row of csv('reference_extended.csv')) {
  const s = { pitch: +row[0], alpha: +row[1], hMin: +row[2], hMax: +row[3], invert: row[4] === 'true' };
  const got = apexRow(row.slice(5), s);
  got.forEach((v, k) => near(v, +row[11 + k], 1e-9, 'extended ' + row.slice(0, 8).join('/')));
}

// sampling fixtures (GE-04, GE-11): same images as generate_reference.py
const img = rows => {
  const height = rows.length, width = rows[0].length, data = new Uint8ClampedArray(width * height * 4);
  rows.flat().forEach((px, i) => data.set([px[0], px[1], px[2], Math.round(px[3] * 255)], 4 * i));
  return { width, height, data };
};
const R = [255, 0, 0, 1], G = [0, 255, 0, 1], B = [0, 0, 255, 1], W = [255, 255, 255, 1], K = [0, 0, 0, 1];
const ramp = [0, 1, 2, 3].map(j => [0, 1, 2, 3].map(i => [16 * (4 * j + i), 16 * (4 * j + i), 16 * (4 * j + i), 1]));
const cases = {
  fourColour: [img([[R, G], [B, W]]), { x: 0, y: 0, width: 2, height: 2 }, 1, 1],
  blackWhiteHalves: [img([[K, W], [K, W]]), { x: 0, y: 0, width: 2, height: 2 }, 1, 1],
  halfAlphaRed: [img([[[255, 0, 0, 0.5]]]), { x: 0, y: 0, width: 1, height: 1 }, 1, 1],
  nonIntegerCrop: [img(ramp), { x: 0.5, y: 0.5, width: 2, height: 2 }, 1, 1],
  rampGrid: [img(ramp), { x: 0, y: 0, width: 4, height: 4 }, 2, 2],
};
const samples = {};
for (const row of csv('reference_sampling.csv')) {
  const [name, shape, r, c, part] = row, [im, crop, cols, rows] = cases[name];
  const key = name + shape;
  samples[key] = samples[key] || P.sample(im, crop, cols, rows, shape, [1, 1, 1]);
  const per = P.partsPerCell(shape), idx = ((+r * cols + +c) * per + (part === 'B' ? 1 : 0)) * 3;
  const enc = P.colours(samples[key].subarray(idx, idx + 3)).enc;
  for (let k = 0; k < 3; k++) {
    near(samples[key][idx + k], +row[5 + k], 1e-9, 'sampling linear ' + row.slice(0, 5).join('/'));
    near(enc[k], +row[8 + k], 1e-9, 'sampling sRGB ' + row.slice(0, 5).join('/'));
  }
}
// background shows through transparency: 128/255 red over black
{
  const lin = P.sample(cases.halfAlphaRed[0], { x: 0, y: 0, width: 1, height: 1 }, 1, 1, 'square', [0, 0, 0]);
  near(lin[0], 128 / 255, 1e-12, 'alpha over black R'); near(lin[1], 0, 1e-12, 'alpha over black G'); near(lin[2], 0, 1e-12, 'alpha over black B');
}

// colour transfer (GE-04): encode inverts decode on every 8-bit value
for (let i = 0; i < 256; i++) near(P.encode(P.decode(i / 255)), i / 255, 1e-12, 'encode/decode ' + i);
ok(P.encode(-1) === 0 && Math.abs(P.encode(2) - 1) < 1e-12, 'encode clamps');

// grid (UX-12, UX-13, UX-17, UX-18, GE-11)
ok(P.deriveRows(48, 480, 320) === 32, 'deriveRows proportion');
ok(P.deriveRows(3, 2, 1) === 2, 'deriveRows rounds half up');
ok(P.deriveRows(10, 1000, 1) === 1 && P.deriveRows(500, 1, 1000) === P.MAX_GRID, 'deriveRows clamps');
{
  const c = P.effectiveCrop({ x: 0, y: 0, width: 400, height: 100 }, 2, 1);
  ok(c.x === 100 && c.y === 0 && c.width === 200 && c.height === 100, 'effectiveCrop trims width, centred');
  const t = P.effectiveCrop({ x: 10, y: 0, width: 100, height: 400 }, 1, 1);
  ok(t.x === 10 && t.y === 150 && t.width === 100 && t.height === 100, 'effectiveCrop trims height, centred');
}
{
  const g = { columns: 48, rows: NaN, locked: true, heightTargetMm: null, anchor: 'width', anchorMm: 144, pitch: NaN, pitchMin: 1, pitchMax: 200, imgW: 480, imgH: 320 };
  const a = P.resolveGrid(g);
  ok(a.rows === 32 && a.pitch === 3 && !a.error, 'resolveGrid width anchor, locked');
  const h = P.resolveGrid({ ...g, anchor: 'height', anchorMm: 64 });
  ok(h.rows === 32 && h.pitch === 2 && !h.error, 'resolveGrid height anchor');
  const p = P.resolveGrid({ ...g, anchor: 'pitch', pitch: 5, locked: false, rows: 7 });
  ok(p.rows === 7 && p.pitch === 5 && !p.error, 'resolveGrid pitch anchor, manual rows');
  const f = P.resolveGrid({ ...g, locked: false, heightTargetMm: 31 });
  ok(f.rows === 10 && f.pitch === 3 && !f.error, 'resolveGrid rows from height');
  ok(P.resolveGrid({ ...g, anchorMm: 10 }).error.code === 'pitchRange', 'resolveGrid pitch too small');
  ok(P.resolveGrid({ ...g, anchorMm: 0 }).error.code === 'positive', 'resolveGrid zero width');
  ok(P.resolveGrid({ ...g, locked: false, heightTargetMm: 3000 }).error.code === 'rowsRange', 'resolveGrid too many rows');
  const none = P.resolveGrid({ ...g, columns: NaN });
  ok(Number.isNaN(none.pitch) && !none.error, 'resolveGrid waits for a valid column count');
}

// apex: hue must be in [0, 360)
for (const H of [360, NaN]) {
  let threw = false;
  try { P.apexLocal(H, 1, 0.5, 'square', 'square', { pitch: 3, alpha: 0.95, hMin: 1, hMax: 5, invert: false }); } catch (e) { threw = true; }
  ok(threw, 'apexLocal rejects hue ' + H);
}

// golden meshes (GE-15 to GE-18): bytes from offset 80 must match
const palette = [[0, 0, 0], [255, 255, 255], [128, 128, 128], [255, 0, 0], [255, 255, 0], [0, 255, 0], [0, 255, 255], [0, 0, 255], [255, 0, 255], [255, 128, 0], [224, 160, 160]];
const golden = [
  ['G1_square_1x1', 'square', 1, 1, () => [255, 0, 0]],
  ['G2_triangle_1x1', 'triangle', 1, 1, i => i % 2 === 0 ? [255, 0, 0] : [0, 255, 255]],
  ['G3_square_3x2', 'square', 3, 2, i => palette[i % 11]],
  ['G4_triangle_3x2', 'triangle', 3, 2, i => palette[i % 11]],
];
for (const [name, shape, cols, rows, rgbOf] of golden) {
  const s = { shape, pitch: 3, plate: 1.2, hMin: 0.8, hMax: 4, alpha: 0.95, invert: true };
  const mesh = P.buildMesh(s, cols, rows, i => hslOf8(rgbOf(i)));
  const bad = P.validate(mesh); ok(!bad, `validate ${name} ${bad}`);
  // the header carries the application version, so the comparison starts after it
  const mine = Buffer.from(P.stl(mesh, 'any-version')).subarray(80), ref = fs.readFileSync(path.join(docs, 'golden', name + '.stl')).subarray(80);
  if (!mine.equals(ref)) console.log('first differing byte', 80 + [...mine].findIndex((v, i) => v !== ref[i]), 'sizes', mine.length, ref.length);
  ok(mine.equals(ref), 'golden ' + name);
  // STL normals: unit length; the plate's bottom faces point down
  const dv = new DataView(P.stl(mesh, 'x'));
  for (let f = 0; f < mesh.triangles; f++) {
    const n = [0, 1, 2].map(k => dv.getFloat32(84 + 50 * f + 4 * k, true));
    near(Math.hypot(...n), 1, 1e-6, `normal length ${name} ${f}`);
    if ([0, 3, 6].every(k => mesh.positions[9 * f + k + 2] === 0)) near(n[2], -1, 1e-6, `bottom normal ${name} ${f}`);
  }
}

// validate rejects broken meshes and bounds measures the mesh
{
  const s = { shape: 'square', pitch: 3, plate: 1.2, hMin: 0.8, hMax: 4, alpha: 0.95, invert: true };
  const good = P.buildMesh(s, 2, 1, () => hslOf8([255, 0, 0])), copy = () => ({ ...good, positions: good.positions.slice() });
  const flipped = copy(); flipped.positions.copyWithin(0, 3, 6); flipped.positions.set(good.positions.subarray(0, 3), 3);
  ok(P.validate(flipped) === 'closed', 'validate flipped triangle');
  const open = { ...good, positions: good.positions.subarray(9), triangles: good.triangles - 1 };
  ok(P.validate(open) === 'closed', 'validate open mesh');
  const flat = copy(); flat.positions.set(flat.positions.subarray(0, 3), 6);
  ok(P.validate(flat) === 'degenerate', 'validate degenerate face');
  ok(P.validate({ ...good, apexMarginOk: false }) === 'apex-inside', 'validate apex margin');
  const b = P.bounds(good);
  ok(b.min.every(v => v === 0) && b.max[0] === 6 && b.max[1] === 3 && Math.abs(b.max[2] - (s.plate + (s.hMin + s.hMax) / 2)) < 1e-6, 'bounds (red is mid-lightness)');
}

// the path the app runs: image -> sample -> colours -> mesh -> valid STL
for (const shape of ['square', 'triangle']) {
  const im = img([[R, G, B], [W, K, [255, 128, 0, 0.5]]]);
  const crop = P.effectiveCrop({ x: 0, y: 0, width: 3, height: 2 }, 3, 2), lin = P.sample(im, crop, 3, 2, shape, [1, 1, 1]);
  const { enc, hsl } = P.colours(lin);
  ok(enc.length === lin.length && hsl.length === lin.length / 3, 'colours sizes ' + shape);
  const s = { shape, pitch: 3, plate: 1.2, hMin: 0.8, hMax: 4, alpha: 0.95, invert: true };
  ok(!P.validate(P.buildMesh(s, 3, 2, i => hsl[i])), 'image to valid mesh ' + shape);
}
// single pyramids: every batch is a set of closed, separate solids that covers each cell once and fits the bed
for (const shape of ['square', 'triangle']) {
  const s = { shape, pitch: 3, plate: 1.2, hMin: 0.8, hMax: 4, alpha: 0.95, invert: true }, cols = 13, rows = 7, gap = 0.4, bed = 20;
  const hslOf = i => hslOf8(palette[i % 11]);
  const batches = P.pieceBatches(s, cols, rows, gap, bed), seen = new Array(cols * rows).fill(0);
  for (const b of batches) {
    const mesh = P.buildPieces(s, cols, rows, hslOf, gap, b), bad = P.validate(mesh), bb = P.bounds(mesh);
    checks++; if (bad) { failures++; console.log('FAIL pieces validate', shape, b, bad); }
    checks++; if (bb.max[0] > bed + 1e-4 || bb.max[1] > bed + 1e-4 || bb.min[2] !== 0) { failures++; console.log('FAIL pieces bounds', shape, b, bb); }
    for (let r = b.r0; r < b.r1; r++) for (let c = b.c0; c < b.c1; c++) seen[r * cols + c]++;
  }
  checks++; if (seen.some(v => v !== 1)) { failures++; console.log('FAIL pieces coverage', shape); }
  checks++; if (batches[0].r1 !== rows || batches[0].c0 !== 0) { failures++; console.log('FAIL pieces order', shape); }
  // same apexes as the plate, shifted down by the plate thickness
  const plate = P.buildMesh(s, 1, 1, hslOf), loose = P.buildPieces(s, 1, 1, hslOf, gap);
  near(Math.max(...plate.positions.filter((_, i) => i % 3 === 2)) - s.plate, Math.max(...loose.positions.filter((_, i) => i % 3 === 2)), 1e-6, 'pieces apex ' + shape);
}
checks++; if (P.pieceBatches({ shape: 'square', pitch: 20 }, 1, 1, 1, 19) !== null) { failures++; console.log('FAIL pieces oversize'); }

console.log(failures ? `${failures} of ${checks} checks failed` : `all ${checks} checks passed`);
process.exit(failures ? 1 : 0);
