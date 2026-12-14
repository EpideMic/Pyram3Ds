/** Crop and grid (docs/02 UX-12 to UX-14, UX-17; docs/03 GE-11). */
import { MAX_GRID } from './geometry';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type SizeAnchor = 'width' | 'height' | 'pitch';

export function deriveRows(columns: number, rw: number, rh: number): number {
  return Math.min(MAX_GRID, Math.max(1, Math.floor((columns * rh) / rw + 0.5)));
}

export interface GridInput {
  columns: number;
  /** Used only when unlocked and no height target is set. */
  rows: number;
  /** Height follows width through the picture's proportions (rows follow crop). */
  locked: boolean;
  heightTargetMm: number | null;
  anchor: SizeAnchor;
  anchorMm: number;
  pitch: number;
  pitchMin: number;
  pitchMax: number;
  imgW: number;
  imgH: number;
}

export type GridError =
  | { id: 'width' | 'height'; code: 'positive' }
  | { id: 'width' | 'height'; code: 'pitchRange'; along: number; each: number }
  | { id: 'height'; code: 'rowsRange'; n: number };

/**
 * Output size (UX-17, UX-18): width, height and cell size are three views of one pitch. The anchor is
 * the one the user set last and decides the pitch. Rows follow the picture when locked, follow
 * heightTargetMm when unlocked and that is set, else come from g.rows. Inputs already checked by the
 * caller are numbers, the rest NaN.
 */
export function resolveGrid(g: GridInput): { rows: number; pitch: number; error: GridError | null } {
  const { columns, anchor, anchorMm, heightTargetMm } = g, fromHeight = !g.locked && heightTargetMm !== null;
  let rows = g.locked ? (Number.isFinite(columns) ? deriveRows(columns, g.imgW, g.imgH) : NaN) : fromHeight ? NaN : g.rows;
  let pitch = NaN, error: GridError | null = null;
  if (anchor === 'pitch') pitch = g.pitch;
  else {
    const along = anchor === 'width' ? columns : rows, each = anchorMm / along;
    if (!Number.isFinite(along)) { /* grid not known yet */ }
    else if (!(anchorMm > 0)) error = { id: anchor, code: 'positive' };
    else if (each < g.pitchMin || each > g.pitchMax) error = { id: anchor, code: 'pitchRange', along, each };
    else pitch = each;
  }
  if (fromHeight && Number.isFinite(pitch)) {
    const n = Math.round(heightTargetMm / pitch);
    if (!(heightTargetMm > 0)) error = { id: 'height', code: 'positive' };
    else if (n < 1 || n > MAX_GRID) error = { id: 'height', code: 'rowsRange', n };
    else rows = n;
  }
  return { rows, pitch, error };
}

/** The centred, aspect-corrected part of the requested crop that is sampled (GE-11). */
export function effectiveCrop(req: Rect, columns: number, rows: number): Rect {
  let width: number, height: number;
  if (req.width * rows >= req.height * columns) {
    height = req.height;
    width = (req.height * columns) / rows;
  } else {
    width = req.width;
    height = (req.width * rows) / columns;
  }
  return { x: req.x + (req.width - width) / 2, y: req.y + (req.height - height) / 2, width, height };
}
