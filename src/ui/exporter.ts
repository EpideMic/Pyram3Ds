/** STL export with settings sidecar (docs/04 TA-09; the single export ZIP is not implemented yet). */
import { PRESETS, bounds, buildPieces, partsPerCell, stl, validate, zip, type CellRange, type Mesh } from '../core';
import type { Snapshot } from './types';

export const VERSION = '0.1.0';

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (data: BufferSource) => hex(await crypto.subtle.digest('SHA-256', data));

export function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Sidecar for one STL, from the build snapshot only. */
async function sidecar(snap: Snapshot, batch: CellRange | null, buf: ArrayBuffer, mesh: Mesh, pyramids: number, pngHash: string) {
  const { r, img } = snap, b = bounds(mesh);
  return {
    schemaVersion: '1.0', format: 'STL_BINARY', units: 'mm', applicationVersion: VERSION, exportedAtUtc: new Date().toISOString(),
    sourceSha256: pngHash, meshSha256: await sha256(buf),
    boundsMm: { min: b.min, max: b.max }, pyramidCount: pyramids, triangleCount: mesh.triangles,
    project: {
      schemaVersion: '1.0', mappingVersion: 'PYRAMID_MAPPING_V1',
      source: { path: 'source.png', sha256: pngHash, width: img.width, height: img.height },
      crop: r.crop, requestedCrop: r.req, rowsFollowCrop: r.rowsFollowCrop, backgroundSrgb: r.s.bg,
      grid: { columns: r.columns, rows: r.rows, pitchMm: r.s.pitch, sizeAnchor: r.sizeAnchor }, shape: r.s.shape,
      presets: PRESETS,
      height: { minMm: r.s.hMin, maxMm: r.s.hMax, invert: r.s.invert, scaleWithSize: r.scaleWithSize }, plateThicknessMm: r.s.plate, tipDisplacement: r.s.alpha,
      print: batch
        ? { mode: 'pieces', bedMm: r.bed, gapMm: r.gap, batch: { columnStart: batch.c0, rowStart: batch.r0, columnEnd: batch.c1, rowEnd: batch.r1 } }
        : { mode: 'plate', bedMm: r.bed },
    },
  };
}

/**
 * Validates every batch, then downloads them all: one STL and its sidecar, or a ZIP for several
 * batches. Returns the message to show. `source` is the full-size canvas of snap.img.
 */
export async function exportSnapshot(snap: Snapshot, source: HTMLCanvasElement, progress: (msg: string) => void, num: Intl.NumberFormat): Promise<string> {
  const { r, name: base } = snap, per = partsPerCell(r.s.shape);
  // one STL per batch; the plate is a single batch whose mesh is already built
  const batches: (CellRange | null)[] = r.mode === 'pieces' ? r.batches! : [null];
  const across = batches.filter(b => b && b.r0 === batches[0]!.r0).length;
  const png = await new Promise<Blob | null>(res => source.toBlob(res, 'image/png'));
  if (!png) throw new Error('png');
  const pngHash = await sha256(await png.arrayBuffer());
  const files: [string, ArrayBuffer, object][] = [];
  for (let i = 0; i < batches.length; i++) {
    progress(batches.length > 1 ? `Validating batch ${i + 1} of ${batches.length}…` : 'Validating…');
    await new Promise(res => setTimeout(res, 0));
    const b = batches[i], mesh = b ? buildPieces(r.s, r.columns, r.rows, k => snap.hsl[k], r.gap, b) : snap.mesh;
    const bad = validate(mesh);
    if (bad) return `The model failed the ${bad} check, so it was not exported. Please report this problem.`;
    const buf = stl(mesh, VERSION), pyramids = b ? (b.c1 - b.c0) * (b.r1 - b.r0) * per : r.count;
    const name = !b ? base : batches.length === 1 ? base + '_pieces' : `${base}_pieces_r${Math.floor(i / across) + 1}c${(i % across) + 1}`;
    files.push([name, buf, await sidecar(snap, b, buf, mesh, pyramids, pngHash)]);
  }
  // all batches passed validation before anything is written (TA-09 pairs)
  const json = (meta: object) => new TextEncoder().encode(JSON.stringify(meta, null, 2));
  const mib = num.format(Math.round(files.reduce((a, f) => a + f[1].byteLength, 0) / 104857.6) / 10);
  if (files.length === 1) {
    const [name, buf, meta] = files[0];
    download(new Blob([buf], { type: 'model/stl' }), name + '.stl');
    download(new Blob([json(meta)], { type: 'application/json' }), name + '.settings.json');
    return `Exported ${name}.stl (${mib} MiB) and ${name}.settings.json`;
  }
  const archive = base + '_pieces.zip';
  download(new Blob([zip(files.flatMap(([name, buf, meta]) => [[name + '.stl', new Uint8Array(buf)], [name + '.settings.json', json(meta)]]))], { type: 'application/zip' }), archive);
  return `Exported ${archive} with ${files.length} batches (${mib} MiB of STL): r = batch row from the top, c = batch column from the left.`;
}
