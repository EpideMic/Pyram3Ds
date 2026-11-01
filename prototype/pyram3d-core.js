/* Pyram3D prototype core: sampling, mapping, mesh and STL per docs/03_Colour_and_Geometry.md.
   Plain script: exposes window.Pyram3D in the browser and module.exports in Node. */
(function (root) {
  'use strict';

  // ---------- colour (GE-04, GE-05) ----------
  const decode = c => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  const encode = u => { u = Math.min(1, Math.max(0, u)); return u <= 0.0031308 ? 12.92 * u : 1.055 * Math.pow(u, 1 / 2.4) - 0.055; };
  const LUT8 = Float64Array.from({ length: 256 }, (_, i) => decode(i / 255));

  function hsl(r, g, b) {
    const M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m, L = (M + m) / 2;
    if (d === 0) return [0, 0, L];
    const S = Math.min(1, d / (1 - Math.abs(2 * L - 1)));
    let H;
    if (M === r) { const x = (g - b) / d; H = 60 * (((x % 6) + 6) % 6); }
    else if (M === g) H = 60 * ((b - r) / d + 2);
    else H = 60 * ((r - g) / d + 4);
    return [H % 360, S, L];
  }

  // ---------- apex (GE-06 to GE-09, GE-12, GE-13) ----------
  function baseVertices(shape, part, p) {
    if (shape === 'square') return [[0, p], [p, p], [p, 0], [0, 0]];
    return part === 'A' ? [[0, 0], [p, 0], [0, p]] : [[p, p], [0, p], [p, 0]];
  }
  const KNOTS = { square: [0, 60, 180, 240, 360], triangle: [0, 120, 240, 360] };

  function apexLocal(H, S, L, shape, part, s) {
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

  // ---------- crop and grid (UX-12, UX-13, GE-11) ----------
  function deriveRows(columns, rw, rh) {
    return Math.min(500, Math.max(1, Math.floor((columns * rh) / rw + 0.5)));
  }
  function effectiveCrop(req, columns, rows) {
    let width, height;
    if (req.width * rows >= req.height * columns) { height = req.height; width = req.height * columns / rows; }
    else { width = req.width; height = req.width * rows / columns; }
    return { x: req.x + (req.width - width) / 2, y: req.y + (req.height - height) / 2, width, height };
  }

  // area of rectangle [x0,x1]x[y0,y1] where x <= y (local cell units, v downward): part A
  function areaBelowDiagonal(x0, x1, y0, y1) {
    let poly = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], out = [];
    const f = q => q[0] - q[1];
    for (let i = 0; i < poly.length; i++) {
      const q = poly[i], prev = poly[(i + poly.length - 1) % poly.length];
      const fq = f(q), fp = f(prev);
      if (fq <= 0) {
        if (fp > 0) { const t = fp / (fp - fq); out.push([prev[0] + t * (q[0] - prev[0]), prev[1] + t * (q[1] - prev[1])]); }
        out.push(q);
      } else if (fp <= 0) { const t = fp / (fp - fq); out.push([prev[0] + t * (q[0] - prev[0]), prev[1] + t * (q[1] - prev[1])]); }
    }
    let a = 0;
    for (let i = 0; i < out.length; i++) { const p = out[(i + out.length - 1) % out.length], q = out[i]; a += p[0] * q[1] - q[0] * p[1]; }
    return Math.abs(a) / 2;
  }

  /* Exact area sampling (GE-04). img: {width, height, data: RGBA Uint8 array}. Returns linear RGB per
     footprint in GE-17 order (Float64Array, 3 per footprint). */
  function sample(img, crop, columns, rows, shape, bgSrgb) {
    const su = crop.width / columns, sv = crop.height / rows, W = img.width, Hh = img.height, data = img.data;
    const bg = bgSrgb.map(decode), per = shape === 'square' ? 1 : 2;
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
              a[k] += wa * lin; b[k] += wb * lin;
            }
          }
        }
        const base = (r * columns + c) * per * 3, nominal = su * sv / per;
        for (let k = 0; k < 3; k++) {
          out[base + k] = a[k] / nominal;
          if (per === 2) out[base + 3 + k] = b[k] / nominal;
        }
      }
    }
    return out;
  }

  // ---------- mesh (GE-15 to GE-17, GE-21) ----------
  // GE-21: apex strictly inside footprint by 1e-4 mm on float32 values
  function apexInside(V, P, ccw) {
    const f = Math.fround, m = V.length;
    for (let e = 0; e < m; e++) {
      const A = V[e], B = V[(e + 1) % m];
      const ex = f(B[0]) - f(A[0]), ey = f(B[1]) - f(A[1]);
      const d = ccw * (ex * (f(P[1]) - f(A[1])) - ey * (f(P[0]) - f(A[0]))) / Math.hypot(ex, ey);
      if (!(d >= 1e-4)) return false;
    }
    return true;
  }

  /* hslOf(index) -> [H,S,L] for footprint index in GE-17 order. Returns positions (Float32Array, 9 per
     triangle), apex XY problems and counts. */
  function buildMesh(s, columns, rows, hslOf) {
    const p = s.pitch, t = s.plate, per = s.shape === 'square' ? 1 : 2;
    const top = (per === 1 ? 4 : 6) * columns * rows, tris = top + 4 * (columns + rows) + 2 * columns * rows;
    const pos = new Float32Array(tris * 9);
    let n = 0, apexMarginOk = true;
    const tri = (a, b, c) => { pos.set(a, n); pos.set(b, n + 3); pos.set(c, n + 6); n += 9; };
    for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
      const x = c * p, y = r * p;
      for (let k = 0; k < per; k++) {
        const part = per === 1 ? 'square' : (k === 0 ? 'A' : 'B');
        const [H, S, L] = hslOf((r * columns + c) * per + k);
        const ap = apexLocal(H, S, L, s.shape, part, s);
        const P = [x + ap[0], y + ap[1], t + ap[2]];
        const V = baseVertices(s.shape, part, p).map(v => [x + v[0], y + v[1], t]);
        if (!apexInside(V, P, per === 2 ? 1 : -1)) apexMarginOk = false;
        if (per === 1) {
          const [A, B, C, D] = V;
          tri(A, P, B); tri(B, P, C); tri(C, P, D); tri(A, D, P);
        } else {
          const [A, B, C] = V;
          tri(A, B, P); tri(B, C, P); tri(A, P, C);
        }
      }
    }
    const W = columns * p, Hm = rows * p, ring = [];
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

  /* Loose pyramids without a plate, each a closed solid on Z=0 with its own base face. Cells c0..c1-1 and
     r0..r1-1 are laid out in picture order and orientation, separated by at least gap mm (gap 0 gives the
     assembled look for the preview; such a mesh does not pass validate). Footprints and apexes match
     buildMesh, so a piece glued at its cell recreates the picture. */
  function piecesLayout(s, gap) {
    const tri = s.shape !== 'square';
    // part B moves by (gap, gap): its hypotenuse ends up gap·√2 from part A, its legs gap from the next cell
    return { step: s.pitch + (tri ? 2 : 1) * gap, shiftB: tri ? gap : 0 };
  }
  function buildPieces(s, columns, rows, hslOf, gap, range) {
    const { c0, r0, c1, r1 } = range || { c0: 0, r0: 0, c1: columns, r1: rows };
    const p = s.pitch, per = s.shape === 'square' ? 1 : 2, { step, shiftB } = piecesLayout(s, gap);
    const tris = (per === 1 ? 6 : 8) * (c1 - c0) * (r1 - r0);
    const pos = new Float32Array(tris * 9), ps = Object.assign({}, s, { plate: 0 });
    let n = 0, apexMarginOk = true;
    const tri = (a, b, c) => { pos.set(a, n); pos.set(b, n + 3); pos.set(c, n + 6); n += 9; };
    for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) {
      for (let k = 0; k < per; k++) {
        const part = per === 1 ? 'square' : (k === 0 ? 'A' : 'B');
        const x = (c - c0) * step + (k ? shiftB : 0), y = (r - r0) * step + (k ? shiftB : 0);
        const [H, S, L] = hslOf((r * columns + c) * per + k);
        const ap = apexLocal(H, S, L, s.shape, part, ps);
        const P = [x + ap[0], y + ap[1], ap[2]];
        const V = baseVertices(s.shape, part, p).map(v => [x + v[0], y + v[1], 0]);
        if (!apexInside(V, P, per === 2 ? 1 : -1)) apexMarginOk = false;
        if (per === 1) {
          const [A, B, C, D] = V;
          tri(A, P, B); tri(B, P, C); tri(C, P, D); tri(A, D, P);
          tri(A, B, C); tri(A, C, D);
        } else {
          const [A, B, C] = V;
          tri(A, B, P); tri(B, C, P); tri(A, P, C);
          tri(A, C, B);
        }
      }
    }
    return { positions: pos, triangles: tris, apexMarginOk };
  }

  /* Splits columns x rows into near-equal blocks whose spaced layout fits a bed x bed mm square. Returns
     null when a single cell does not fit, else an array of {c0, r0, c1, r1}. */
  function pieceBatches(s, columns, rows, gap, bed) {
    const { step, shiftB } = piecesLayout(s, gap), extent = s.pitch + shiftB;
    if (extent > bed) return null;
    const most = Math.floor((bed - extent) / step) + 1;
    const split = n => {
      const k = Math.ceil(n / most), out = [];
      for (let i = 0; i < k; i++) out.push([Math.round(i * n / k), Math.round((i + 1) * n / k)]);
      return out;
    };
    const out = [];
    for (const [r0, r1] of split(rows).reverse()) for (const [c0, c1] of split(columns)) out.push({ c0, r0, c1, r1 });
    return out;
  }

  /* GE-15 checks on float32 vertices. Returns null when valid, or the name of the failed check. */
  function validate(mesh) {
    if (!mesh.apexMarginOk) return 'apex-inside';
    const P = mesh.positions, edges = new Map();
    const key = i => P[i] + ',' + P[i + 1] + ',' + P[i + 2];
    let vol = 0;
    for (let f = 0; f < mesh.triangles; f++) {
      const o = f * 9, k = [key(o), key(o + 3), key(o + 6)];
      for (let e = 0; e < 3; e++) {
        const id = k[e] + '|' + k[(e + 1) % 3];
        edges.set(id, (edges.get(id) || 0) + 1);
      }
      const ux = P[o + 3] - P[o], uy = P[o + 4] - P[o + 1], uz = P[o + 5] - P[o + 2];
      const wx = P[o + 6] - P[o], wy = P[o + 7] - P[o + 1], wz = P[o + 8] - P[o + 2];
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      if (Math.hypot(nx, ny, nz) / 2 < 1e-8) return 'degenerate';
      vol += (P[o] * (P[o + 4] * P[o + 8] - P[o + 5] * P[o + 7]) - P[o + 1] * (P[o + 3] * P[o + 8] - P[o + 5] * P[o + 6])
        + P[o + 2] * (P[o + 3] * P[o + 7] - P[o + 4] * P[o + 6])) / 6;
    }
    for (const [id, cnt] of edges) {
      if (cnt !== 1) return 'closed';
      const [a, b] = id.split('|');
      if (edges.get(b + '|' + a) !== 1) return 'closed';
    }
    return vol > 0 ? null : 'volume';
  }

  // ---------- STL (GE-18) ----------
  function stl(mesh, version) {
    const P = mesh.positions, buf = new ArrayBuffer(84 + 50 * mesh.triangles), dv = new DataView(buf);
    const head = ('Pyram3D ' + String(version).slice(0, 40) + ' PYRAMID_MAPPING_V1 mm').padEnd(80, ' ');
    for (let i = 0; i < 80; i++) dv.setUint8(i, head.charCodeAt(i));
    dv.setUint32(80, mesh.triangles, true);
    for (let f = 0; f < mesh.triangles; f++) {
      const o = f * 9, q = 84 + 50 * f;
      const ux = P[o + 3] - P[o], uy = P[o + 4] - P[o + 1], uz = P[o + 5] - P[o + 2];
      const wx = P[o + 6] - P[o], wy = P[o + 7] - P[o + 1], wz = P[o + 8] - P[o + 2];
      const n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
      const L = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]);
      for (let k = 0; k < 3; k++) dv.setFloat32(q + 4 * k, n[k] / L, true);
      for (let k = 0; k < 9; k++) dv.setFloat32(q + 12 + 4 * k, P[o + k], true);
      dv.setUint16(q + 48, 0, true);
    }
    return buf;
  }

  function bounds(mesh) {
    const P = mesh.positions, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i + k]); hi[k] = Math.max(hi[k], P[i + k]); }
    return { min: lo, max: hi };
  }

  const api = { decode, encode, LUT8, hsl, apexLocal, baseVertices, deriveRows, effectiveCrop, sample, buildMesh, buildPieces, pieceBatches, validate, stl, bounds };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Pyram3D = api;
})(typeof self !== 'undefined' ? self : this);
