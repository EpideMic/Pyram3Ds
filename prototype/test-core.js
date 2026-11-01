// Checks the prototype core against the fixtures in ../docs. Run: node prototype/test-core.js
'use strict';
const fs = require('fs'), path = require('path');
const P = require('./pyram3d-core.js');
const docs = path.join(__dirname, '..', 'docs');
const csv = f => fs.readFileSync(path.join(docs, f), 'utf8').trim().split(/\r?\n/).slice(1).map(l => l.split(','));
let failures = 0, checks = 0;
const near = (a, b, tol, what) => { checks++; if (!(Math.abs(a - b) <= tol)) { failures++; if (failures < 10) console.log('FAIL', what, a, b); } };

// apex fixtures (GE-05 to GE-09)
const apexRow = (row, s) => {
  const [preset, part, , r8, g8, b8] = row;
  const [H, S, L] = P.hsl(r8 / 255, g8 / 255, b8 / 255);
  const shape = preset === 'QUAD_RYCB_V1' ? 'square' : 'triangle';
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
  const per = shape === 'square' ? 1 : 2, idx = ((+r * cols + +c) * per + (part === 'B' ? 1 : 0)) * 3;
  for (let k = 0; k < 3; k++) near(samples[key][idx + k], +row[5 + k], 1e-9, 'sampling ' + row.slice(0, 5).join('/'));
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
  const mesh = P.buildMesh(s, cols, rows, i => { const c = rgbOf(i); return P.hsl(c[0] / 255, c[1] / 255, c[2] / 255); });
  checks++; const bad = P.validate(mesh); if (bad) { failures++; console.log('FAIL validate', name, bad); }
  const mine = Buffer.from(P.stl(mesh, '0.0.0-reference')), ref = fs.readFileSync(path.join(docs, 'golden', name + '.stl'));
  checks++;
  if (!mine.equals(ref)) {
    failures++;
    const diff = [...mine].findIndex((v, i) => v !== ref[i]);
    console.log('FAIL golden', name, 'first differing byte', diff, 'sizes', mine.length, ref.length);
  }
}
// single pyramids: every batch is a set of closed, separate solids that covers each cell once and fits the bed
for (const shape of ['square', 'triangle']) {
  const s = { shape, pitch: 3, plate: 1.2, hMin: 0.8, hMax: 4, alpha: 0.95, invert: true }, cols = 13, rows = 7, gap = 0.4, bed = 20;
  const hslOf = i => { const c = palette[i % 11]; return P.hsl(c[0] / 255, c[1] / 255, c[2] / 255); };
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
