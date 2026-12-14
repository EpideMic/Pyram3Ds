/**
 * The settings panel without the DOM (docs/02 UX-09, UX-14, UX-17, UX-18): field limits, checks, the
 * output-size state and how it changes, and deriveSettings, which turns the field text into the settings
 * of one build plus the field values that follow from them. main.ts only reads and writes the page.
 */
import { MAX_GRID, effectiveCrop, partsPerCell, resolveGrid, type CellRange, type GridError, type MeshSettings, type Rect, type Rgb, type Shape, type SizeAnchor } from '../core';

export type PrintMode = 'plate' | 'pieces';
export type Unit = 'mm' | 'cm';
export type Format = (v: number) => string;

export interface FieldError {
  id: string;
  msg: string;
}

/** Everything one read of the settings panel produced. */
export interface Settings {
  errs: FieldError[];
  columns: number;
  rows: number;
  count: number;
  /** Effective crop; null while the grid is invalid. */
  crop: Rect | null;
  req: Rect;
  mode: PrintMode;
  gap: number;
  bed: number;
  rowsFollowCrop: boolean;
  sizeAnchor: SizeAnchor;
  scaleWithSize: boolean;
  s: MeshSettings & { bg: Rgb };
  /** Loose pieces only, set once the settings are valid. */
  batches?: CellRange[];
}

// ---------- fields and limits ----------
export const LIMIT = 100000, MAX_PLATE = 1000, MIN_TIP = 0.2;
// output size is entered in a display unit; geometry, cell size and printer values stay in mm
export const UNITS: Record<Unit, number> = { mm: 1, cm: 10 };

export interface Field { min: number; max: number; step: number; unit: string }
/** The only place field limits live; the page's inputs get them from here. */
export const FIELDS: Record<string, Field> = {
  columns: { min: 1, max: MAX_GRID, step: 1, unit: '' }, rows: { min: 1, max: MAX_GRID, step: 1, unit: '' },
  pitch: { min: 1, max: 200, step: 0.01, unit: 'mm' }, plate: { min: 0.8, max: 10, step: 0.1, unit: 'mm' },
  hMin: { min: 0.2, max: 400, step: 0.01, unit: 'mm' }, hMax: { min: 0.2, max: 400, step: 0.01, unit: 'mm' },
  alpha: { min: 0, max: 98, step: 1, unit: '%' },
  pieceGap: { min: 0.4, max: 10, step: 0.1, unit: 'mm' }, bed: { min: 50, max: 1000, step: 1, unit: 'mm' },
  az: { min: 0, max: 345, step: 15, unit: '°' }, el: { min: 10, max: 90, step: 5, unit: '°' }, li: { min: 0, max: 100, step: 5, unit: '%' },
};
/** The field that shows each anchor. */
export const ANCHOR_FIELD: Record<SizeAnchor, string> = { width: 'outW', height: 'outH', pitch: 'pitch' };

/** Field text as a number; a decimal comma counts as a point. */
export const parseNum = (text: string) => parseFloat(text.replace(/,/g, '.'));
export const round2 = (v: number) => Math.round(v * 100) / 100;
/** A length in mm as field text in the display unit. */
export const fieldLength = (mm: number, unit: Unit) => String(round2(mm / UNITS[unit]));

/** The message for a field's text, or null when it is a number inside the field's limits. */
export function checkField(id: string, text: string): string | null {
  const f = FIELDS[id], v = parseNum(text);
  if (!Number.isFinite(v)) return 'Enter a number.';
  if (v < f.min || v > f.max) return `Enter a value from ${f.min} to ${f.max}${f.unit ? ' ' + f.unit : ''}.`;
  return null;
}

/** The field's text rounded to its step, or null when that changes nothing. */
export function snapToStep(id: string, text: string): string | null {
  const f = FIELDS[id], v = parseNum(text);
  if (!Number.isFinite(v)) return null;
  const d = String(f.step).split('.')[1]?.length || 0, snapped = +(Math.round(v / f.step) * f.step).toFixed(d);
  return snapped === v ? null : String(snapped);
}

// ---------- output size: width, height and cell size are three views of one pitch ----------
export interface SizeState {
  unit: Unit;
  /** The size the user set last; it stays fixed when columns, rows or the crop change. */
  anchor: SizeAnchor;
  /** The anchored width or height in mm (unused for the pitch anchor, which is read from its field). */
  anchorMm: number;
  /** Height follows width through the picture's proportions (rows follow crop). */
  locked: boolean;
  /** Unlocked only: the height the user entered, which sets the rows. */
  heightTargetMm: number | null;
  /** Tip height / pitch per field while heights scale with the output size; a missing entry is taken from the field. */
  hRatio: Record<string, number>;
}

export const initialSize = (): SizeState => ({ unit: 'mm', anchor: 'width', anchorMm: 144, locked: true, heightTargetMm: null, hRatio: {} });

/** The grid of the last build, which an unlock keeps. */
export interface BuiltGrid { columns: number; rows: number; pitch: number }

/** Typing in width, height or cell size makes it the anchor; unlocked, the height sets the rows instead. */
export function typedSize(size: SizeState, id: 'outW' | 'outH' | 'pitch', text: string): SizeState {
  const mm = parseNum(text) * UNITS[size.unit];
  if (id === 'outH' && !size.locked) return { ...size, heightTargetMm: mm };
  const anchor: SizeAnchor = id === 'outW' ? 'width' : id === 'outH' ? 'height' : 'pitch';
  return { ...size, anchor, anchorMm: anchor === 'pitch' ? size.anchorMm : mm };
}

/**
 * Leaving width, height or cell size: width and height are rounded to two decimals, and the anchored one
 * keeps the rounded value. `text` is the tidied text, or null when it is unchanged.
 */
export function leftSize(size: SizeState, id: string, text: string): { size: SizeState; text: string | null } {
  const v = parseNum(text), tidy = id !== 'pitch' && Number.isFinite(v) && round2(v) !== v ? String(round2(v)) : null;
  const anchored = id === ANCHOR_FIELD[size.anchor] && id !== 'pitch';
  return { size: anchored ? { ...size, anchorMm: parseNum(tidy ?? text) * UNITS[size.unit] } : size, text: tidy };
}

/**
 * Links or unlinks width and height. Unlinked, the height drives the rows, so it can no longer be the
 * anchor; the last build's size is kept.
 */
export function lockSize(size: SizeState, locked: boolean, last: BuiltGrid | null): SizeState {
  if (locked) return { ...size, locked, heightTargetMm: null };
  const valid = !!last && Number.isFinite(last.pitch);
  const toWidth = size.anchor === 'height' && valid;
  return {
    ...size, locked,
    anchor: toWidth ? 'width' : size.anchor,
    anchorMm: toWidth ? last.columns * last.pitch : size.anchorMm,
    heightTargetMm: valid ? last.rows * last.pitch : null,
  };
}

/** Rows typed by hand unlink width and height and drop any height target. */
export const typedRows = (size: SizeState, last: BuiltGrid | null): SizeState =>
  ({ ...(size.locked ? lockSize(size, false, last) : size), heightTargetMm: null });

/** Switches the display unit; returns the width and height text to show in the new unit. */
export function setUnit(size: SizeState, unit: Unit): { size: SizeState; show: Record<string, string> } {
  const show: Record<string, string> = {};
  if (size.anchor === 'width' && size.anchorMm > 0) show.outW = fieldLength(size.anchorMm, unit);
  if (size.anchor === 'height' && size.anchorMm > 0) show.outH = fieldLength(size.anchorMm, unit);
  if (!size.locked && size.heightTargetMm !== null && size.heightTargetMm > 0) show.outH = fieldLength(size.heightTargetMm, unit);
  return { size: { ...size, unit }, show };
}

// ---------- one read of the panel ----------
/** What the panel holds besides the size state. */
export interface Form {
  /** Text of every field in FIELDS, plus outW and outH. */
  values: Record<string, string>;
  /** The field being typed in; it is never rewritten. */
  editing: string;
  /** Plate thickness used while the plate field is hidden and invalid (loose pieces). */
  plateDefault: number;
  shape: Shape;
  mode: PrintMode;
  scaleWithSize: boolean;
  invert: boolean;
  /** Background as #rrggbb. */
  bgHex: string;
  imgW: number;
  imgH: number;
}

export interface Derived {
  settings: Settings;
  /** Values that follow from the others (derived rows, sizes, scaled heights), to write into their fields. */
  show: Record<string, string>;
  hRatio: Record<string, number>;
  /** The note under the relief heights. */
  reliefNote: string;
}

// grid errors from the core, in words; width and height values are shown in the display unit
function gridMessage(e: GridError, pitch: number, unit: Unit, nf: Format): string {
  const f = FIELDS.pitch, len = (mm: number) => nf(mm / UNITS[unit]);
  if (e.code === 'positive') return 'Enter a number greater than 0.';
  if (e.code === 'pitchRange') {
    const what = e.id === 'width' ? 'columns' : 'rows';
    return `With ${e.along} ${what} each cell would be ${nf(e.each)} mm, but cells must be ${f.min} to ${f.max} mm. Enter ${len(e.along * f.min)} to ${len(e.along * f.max)} ${unit}, or change the grid.`;
  }
  return `With ${nf(pitch)} mm cells this height needs ${e.n} rows, but rows must be 1 to ${MAX_GRID}. Enter ${len(pitch)} to ${len(MAX_GRID * pitch)} ${unit}.`;
}

/** Checks the fields and works out the settings of one build, without touching the page. */
export function deriveSettings(form: Form, size: SizeState, nf: Format): Derived {
  const num = (id: string) => parseNum(form.values[id]);
  const errs: FieldError[] = [], err = (id: string, msg: string) => errs.push({ id, msg });
  const field = (id: string) => { const m = checkField(id, form.values[id]); if (m) err(id, m); return !m; };
  const valueIf = (ok: boolean, id: string) => (ok ? Math.round(num(id)) : NaN);
  const show: Record<string, string> = {};

  const heightsOk = ['hMin', 'hMax', 'alpha'].map(field).every(Boolean);
  if (heightsOk && num('hMax') < num('hMin')) err('hMax', 'The tallest tip must be at least the lowest tip.');

  // grid and pitch
  const req = { x: 0, y: 0, width: form.imgW, height: form.imgH };
  const fromHeight = !size.locked && size.heightTargetMm !== null, manualRows = !size.locked && !fromHeight;
  const columns = valueIf(field('columns'), 'columns');
  const grid = resolveGrid({
    columns, rows: manualRows ? valueIf(field('rows'), 'rows') : NaN, locked: size.locked, heightTargetMm: size.heightTargetMm,
    anchor: size.anchor, anchorMm: size.anchorMm, pitch: size.anchor === 'pitch' && field('pitch') ? num('pitch') : NaN,
    pitchMin: FIELDS.pitch.min, pitchMax: FIELDS.pitch.max, imgW: req.width, imgH: req.height,
  });
  const { rows, pitch } = grid;
  if (grid.error) err(ANCHOR_FIELD[grid.error.id], gridMessage(grid.error, pitch, size.unit, nf));
  if (!manualRows && Number.isFinite(rows)) show.rows = String(rows);
  const count = columns * rows * partsPerCell(form.shape), anchorId = ANCHOR_FIELD[size.anchor];
  let gridOk = Number.isFinite(count);
  if (gridOk && count > LIMIT) { err('columns', `This grid makes ${nf(count)} pyramids. The limit is ${nf(LIMIT)}. Reduce columns or rows.`); gridOk = false; }

  // output size: the anchored field and the one being typed in keep what the user entered
  const sized = gridOk && Number.isFinite(pitch);
  if (sized) {
    const put = (id: string, text: string) => { if (anchorId !== id && form.editing !== id) show[id] = text; };
    put('outW', fieldLength(columns * pitch, size.unit));
    put('outH', fieldLength(rows * pitch, size.unit));
    put('pitch', String(round2(pitch)));
    if (form.mode === 'plate' && Math.max(columns, rows) * pitch > MAX_PLATE) err(anchorId, `A plate can be at most ${nf(MAX_PLATE)} mm on each side. Make the output smaller, or print as Loose pieces.`);
  }

  // tips keep their proportion to the cell: a new cell size rescales the heights
  const scales = form.scaleWithSize, exact = sized && heightsOk && scales, hRatio = { ...size.hRatio };
  if (exact) for (const id of ['hMin', 'hMax']) {
    if (!(id in hRatio)) hRatio[id] = num(id) / pitch;
    else show[id] = String(round2(hRatio[id] * pitch));
  }
  // geometry uses the exact scaled heights, so the limits are checked on them; the fields show them rounded
  const hMin = exact ? hRatio.hMin * pitch : num('hMin'), hMax = exact ? hRatio.hMax * pitch : num('hMax');
  if (exact && hMin < MIN_TIP) err('hMin', `With ${nf(pitch)} mm cells the lowest tip scales below ${MIN_TIP} mm. Raise the lowest tip or the cell size.`);
  if (exact && hMax > FIELDS.hMax.max) err('hMax', `With ${nf(pitch)} mm cells the tallest tip scales above ${FIELDS.hMax.max} mm. Lower the tallest tip or the cell size.`);
  const reliefNote = !sized ? '' : scales
    ? `Tips keep their proportion to the cell when the output size changes: the tallest is ${nf(hMax / pitch)} × the cell size.`
    : 'Heights stay the same when the output size changes.';

  const crop = gridOk ? effectiveCrop(req, columns, rows) : null;
  if (crop && (crop.width < 1 || crop.height < 1)) err('columns', 'The picture has too few pixels for this grid. Use fewer columns or rows.');
  for (const id of form.mode === 'pieces' ? ['pieceGap', 'bed'] : ['plate', 'bed']) field(id);
  // the plate field is hidden for loose pieces; the sidecar then records its default, which is always valid
  const plate = checkField('plate', form.values.plate) ? form.plateDefault : num('plate');
  const bg = [1, 3, 5].map(i => parseInt(form.bgHex.slice(i, i + 2), 16) / 255) as Rgb;

  const settings: Settings = {
    errs, columns, rows, count, crop, req, mode: form.mode, gap: num('pieceGap'), bed: num('bed'),
    rowsFollowCrop: size.locked, sizeAnchor: size.anchor, scaleWithSize: scales,
    s: { shape: form.shape, pitch, plate, hMin, hMax, alpha: num('alpha') / 100, invert: form.invert, bg },
  };
  return { settings, show, hRatio, reliefNote };
}
