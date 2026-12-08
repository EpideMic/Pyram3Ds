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

// golden meshes (GE-15 to GE-18): with the version set to 0.0.0-reference the whole file must match (doc 06)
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
  const mine = Buffer.from(P.stl(mesh, '0.0.0-reference')), ref = fs.readFileSync(path.join(docs, 'golden', name + '.stl'));
  if (!mine.equals(ref)) console.log('first differing byte', [...mine].findIndex((v, i) => v !== ref[i]), 'sizes', mine.length, ref.length);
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
  // inside out: every triangle wound the other way is still closed, but encloses negative volume
  const inverted = copy();
  for (let f = 0; f < good.triangles; f++) { const o = 9 * f; inverted.positions.set(good.positions.subarray(o + 6, o + 9), o + 3); inverted.positions.set(good.positions.subarray(o + 3, o + 6), o + 6); }
  ok(P.validate(inverted) === 'volume', 'validate inside-out mesh');
  // the same directed edge twice (a duplicated face)
  const dup = { ...good, positions: Float32Array.from([...good.positions, ...good.positions.subarray(0, 9)]), triangles: good.triangles + 1 };
  ok(P.validate(dup) === 'closed', 'validate duplicated face');
  // GE-15 degenerate threshold is an area of 1e-8 mm²: legs of 1e-4 mm (area 5e-9) fail, 2e-4 mm (2e-8) pass that check
  const tiny = leg => { const m = copy(), o = m.positions; o.set([o[0] + leg, o[1], o[2]], 3); o.set([o[0], o[1] + leg, o[2]], 6); return P.validate(m); };
  ok(tiny(1e-4) === 'degenerate', 'validate area below threshold');
  ok(tiny(2e-4) !== 'degenerate', 'validate area above threshold');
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

// piece layout: each apex is the plate apex moved by its cell's share of the gaps and down by the plate
for (const shape of ['square', 'triangle']) {
  const s = { shape, pitch: 3, plate: 1.2, hMin: 0.8, hMax: 4, alpha: 0.95, invert: true }, cols = 3, rows = 2, gap = 0.4, tri = shape === 'triangle';
  const hslOf = i => hslOf8(palette[i % 11]), per = P.partsPerCell(shape);
  const plate = P.buildMesh(s, cols, rows, hslOf), loose = P.buildPieces(s, cols, rows, hslOf, gap);
  const step = s.pitch + (tri ? 2 : 1) * gap, apexAt = tri ? 2 : 1, plateTris = tri ? 3 : 4, looseTris = tri ? 4 : 6;
  let worst = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) for (let k = 0; k < per; k++) {
    const i = (r * cols + c) * per + k, shift = tri && k ? gap : 0;
    const a = 9 * i * plateTris + 3 * apexAt, b = 9 * i * looseTris + 3 * apexAt;
    const want = [plate.positions[a] + c * (step - s.pitch) + shift, plate.positions[a + 1] + r * (step - s.pitch) + shift, plate.positions[a + 2] - s.plate];
    worst = Math.max(worst, ...want.map((v, q) => Math.abs(v - loose.positions[b + q])));
  }
  near(worst, 0, 1e-5, 'pieces layout ' + shape);
  const bb = P.bounds(P.buildPieces(s, 2, 1, hslOf, gap));
  near(bb.max[0], tri ? 7.2 : 6.4, 1e-5, 'pieces width ' + shape); near(bb.max[1], tri ? 3.4 : 3, 1e-5, 'pieces depth ' + shape);
}
// batch size: as many cells per batch as fit the bed
{
  const n = (shape, cols, bed) => P.pieceBatches({ shape, pitch: 3 }, cols, 1, 0.4, bed).length;
  ok(n('square', 6, 21) === 1 && n('square', 7, 21) === 2, 'pieceBatches square fill');
  ok(n('triangle', 5, 21) === 1 && n('triangle', 6, 21) === 2, 'pieceBatches triangle fill');
  ok(P.pieceBatches({ shape: 'triangle', pitch: 20 }, 1, 1, 1, 20.5) === null, 'pieceBatches triangle oversize (part B shift)');
  ok(P.pieceBatches({ shape: 'square', pitch: 20 }, 1, 1, 1, 20.5).length === 1, 'pieceBatches square just fits');
}

// GE-21 apex margin on real geometry: a fully saturated red tip near a corner of a tiny cell
for (const shape of ['square', 'triangle']) {
  const s = p => ({ shape, pitch: p, plate: 1.2, hMin: 0.8, hMax: 4, alpha: 0.98, invert: true }), red = () => [0, 1, 0.5];
  const small = P.buildMesh(s(0.005), 1, 1, red), fine = P.buildMesh(s(0.02), 1, 1, red);
  ok(small.apexMarginOk === false && P.validate(small) === 'apex-inside', 'apex margin fails on tiny cell ' + shape);
  ok(fine.apexMarginOk === true && P.validate(fine) === null, 'apex margin holds on larger cell ' + shape);
}

// grid limits (T-08, GE-16): 500 x 1 and 1 x 500 build, count and validate
{
  const flat = { shape: 'square', pitch: 3, plate: 1.2, hMin: 2, hMax: 2, alpha: 0, invert: true };
  const wide = P.buildMesh(flat, P.MAX_GRID, 1, () => [0, 0, 0.5]);
  ok(wide.triangles === 5004 && !P.validate(wide), 'square 500 x 1');
  const tall = P.buildMesh({ ...flat, shape: 'triangle', hMin: 0.8, hMax: 4, alpha: 0.98 }, 1, P.MAX_GRID, i => hslOf8(palette[i % 11]));
  ok(tall.triangles === 6004 && !P.validate(tall), 'triangle 1 x 500');
}

// STL header (GE-18): version cut to 40 characters, 80 bytes, never starts with "solid"
{
  const m = P.buildMesh({ shape: 'square', pitch: 3, plate: 1.2, hMin: 0.8, hMax: 4, alpha: 0.95, invert: true }, 1, 1, () => [0, 1, 0.5]);
  const head = Buffer.from(P.stl(m, 'v'.repeat(50))).subarray(0, 80).toString('latin1');
  ok(head === ('Pyram3D ' + 'v'.repeat(40) + ' PYRAMID_MAPPING_V1 mm').padEnd(80, ' '), 'STL header truncates the version');
  ok(!head.startsWith('solid'), 'STL header is not ASCII STL');
}

// colours and sampling use the encoded and decoded values, not the raw ones
{
  const h = P.colours([1, P.decode(0.5), 0]).hsl[0];
  near(h[0], 30, 1e-9, 'colours hue from encoded'); near(h[1], 1, 1e-9, 'colours saturation'); near(h[2], 0.5, 1e-9, 'colours lightness');
  const clear = P.sample(img([[[255, 0, 0, 0]]]), { x: 0, y: 0, width: 1, height: 1 }, 1, 1, 'square', [0.5, 0.5, 0.5]);
  for (let k = 0; k < 3; k++) near(clear[k], 0.2140411405, 1e-9, 'background is decoded ' + k);
}

// resolveGrid at its limits (T-30): width anchor over 48 columns, then rows from an unlinked height
{
  const g = { columns: 48, rows: NaN, locked: true, heightTargetMm: null, anchor: 'width', anchorMm: 144, pitch: NaN, pitchMin: 1, pitchMax: 200, imgW: 480, imgH: 320 };
  const w = mm => P.resolveGrid({ ...g, anchorMm: mm });
  ok(w(47.52).error.code === 'pitchRange' && w(47.52).error.id === 'width', 'resolveGrid width just below minimum');
  ok(w(48).pitch === 1 && w(9600).pitch === 200, 'resolveGrid width at both limits');
  ok(w(9600.48).error.code === 'pitchRange', 'resolveGrid width just above maximum');
  const h = mm => P.resolveGrid({ ...g, locked: false, heightTargetMm: mm });
  ok(['positive', 'positive'].every((c, i) => { const e = h([0, -5][i]).error; return e.code === c && e.id === 'height'; }), 'resolveGrid height must be positive');
  ok(h(1).error.code === 'rowsRange' && h(1).error.n === 0, 'resolveGrid height below one row');
  ok(h(1.5).rows === 1 && h(1500).rows === P.MAX_GRID && h(32).rows === 11, 'resolveGrid rows round to nearest');
  ok(h(1501.5).error.code === 'rowsRange' && h(1501.5).error.n === 501, 'resolveGrid height above row limit');
}

// apex continuity (T-01): just below each hue anchor the tip meets the anchor's position; no saturation or alpha 0 puts it at the centroid
for (const [shape, part, knots] of [['square', 'square', [60, 180, 240, 360]], ['triangle', 'A', [120, 240, 360]], ['triangle', 'B', [120, 240, 360]]]) {
  const s = { pitch: 3, alpha: 0.95, hMin: 1, hMax: 5, invert: false };
  for (const K of knots) {
    const lo = P.apexLocal(K - 1e-9, 1, 0.5, shape, part, s), hi = P.apexLocal(K % 360, 1, 0.5, shape, part, s);
    near(Math.hypot(lo[0] - hi[0], lo[1] - hi[1]), 0, 1e-6, `continuity ${shape}/${part} at ${K}`);
  }
  const V = P.baseVertices(shape, part, 3), G = [0, 1].map(k => V.reduce((a, v) => a + v[k], 0) / V.length);
  for (const [S, alpha] of [[0, 0.95], [1, 0]]) {
    const ap = P.apexLocal(200, S, 0.5, shape, part, { ...s, alpha });
    near(Math.hypot(ap[0] - G[0], ap[1] - G[1]), 0, 1e-12, `centroid ${shape}/${part} S=${S} alpha=${alpha}`);
  }
}
{ let threw = false; try { P.apexLocal(-1, 1, 0.5, 'square', 'square', { pitch: 3, alpha: 0.95, hMin: 1, hMax: 5 }); } catch (e) { threw = true; } ok(threw, 'apexLocal rejects negative hue'); }

// the schema's grid limits are the ones the core enforces
{
  const schema = JSON.parse(fs.readFileSync(path.join(docs, 'project.schema.json'), 'utf8')), grid = schema.properties.grid.properties;
  ok(grid.columns.maximum === P.MAX_GRID && grid.rows.maximum === P.MAX_GRID, 'schema grid maximum matches core');
}

console.log(failures ? `${failures} of ${checks} checks failed` : `all ${checks} checks passed`);
process.exit(failures ? 1 : 0);
