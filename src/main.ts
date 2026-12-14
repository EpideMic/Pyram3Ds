/** Pyram3D UI wiring. Geometry comes only from src/core. */
import './style.css';
import { MAX_GRID, colours, effectiveCrop, partsPerCell, pieceBatches, resolveGrid, sample, buildMesh, buildPieces, type GridError, type Rgb, type Shape, type SizeAnchor } from './core';
import { drawDiag, drawProfile, drawSource, legendSvg } from './ui/draw';
import { exportSnapshot } from './ui/exporter';
import type { FieldError, PrintMode, Settings, Snapshot } from './ui/types';
import { createViewer } from './ui/viewer';

/** Every id used here is in index.html; inputs are the common case, other elements use the same accessors. */
const $ = (id: string) => document.getElementById(id) as HTMLInputElement;
const canvas = (id: string) => document.getElementById(id) as unknown as HTMLCanvasElement;
// open a collapsed section before moving focus into it
const focusField = (id: string) => {
  const d = $(id).closest<HTMLDetailsElement>('details.section');
  if (d) d.open = true;
  $(id).focus();
};
const LIMIT = 100000, MAX_PLATE = 1000, MIN_TIP = 0.2;
const MAX_FILE_MIB = 25, MAX_PIXELS = 16000000, MAX_SIDE = 16384;
// output size is entered in a display unit; geometry, cell size and printer values stay in mm
type Unit = 'mm' | 'cm';
const UNITS: Record<Unit, number> = { mm: 1, cm: 10 };
// text uses the same locale as the number fields, so "0,8" on the left never meets "0.8" on the right
const NUM = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }), nf = (v: number) => NUM.format(v);

interface Field { min: number; max: number; step: number; unit: string }
const fields: Record<string, Field> = {
  columns: { min: 1, max: MAX_GRID, step: 1, unit: '' }, rows: { min: 1, max: MAX_GRID, step: 1, unit: '' },
  pitch: { min: 1, max: 200, step: 0.01, unit: 'mm' }, plate: { min: 0.8, max: 10, step: 0.1, unit: 'mm' },
  hMin: { min: 0.2, max: 400, step: 0.01, unit: 'mm' }, hMax: { min: 0.2, max: 400, step: 0.01, unit: 'mm' },
  alpha: { min: 0, max: 98, step: 1, unit: '%' },
  pieceGap: { min: 0.4, max: 10, step: 0.1, unit: 'mm' }, bed: { min: 50, max: 1000, step: 1, unit: 'mm' },
  az: { min: 0, max: 345, step: 15, unit: '°' }, el: { min: 10, max: 90, step: 5, unit: '°' }, li: { min: 0, max: 100, step: 5, unit: '%' },
};

const state = {
  img: null as ImageData | null, imgId: 0, name: 'demo', shape: 'triangle' as Shape, mode: 'plate' as PrintMode,
  sampleKey: '', linear: null as Float64Array | null,
  // everything one build produced (settings, mesh, colours, image); export reads only this
  snap: null as Snapshot | null, valid: false, exporting: false, lastMs: 0,
  unit: 'mm' as Unit, anchor: 'width' as SizeAnchor, anchorMm: 144,
  // locked: height follows width through the picture's proportions (rows follow crop)
  locked: true, heightTargetMm: null as number | null, editing: '',
  // tip height / pitch per field while "Scale heights with output size" is on; a missing entry is taken from the field
  hRatio: {} as Record<string, number>,
};

// ---------- inputs ----------
const num = (id: string) => parseFloat(String($(id).value).replace(/,/g, '.'));
const numMm = (id: string) => num(id) * UNITS[state.unit];
function checkField(id: string): string | null {
  const f = fields[id], v = num(id);
  if (!Number.isFinite(v)) return 'Enter a number.';
  if (v < f.min || v > f.max) return `Enter a value from ${f.min} to ${f.max}${f.unit ? ' ' + f.unit : ''}.`;
  return null;
}
/** Rounds the field to its step; true when that changed its value. */
function snapToStep(id: string): boolean {
  const f = fields[id], v = num(id);
  if (!Number.isFinite(v)) return false;
  const d = String(f.step).split('.')[1]?.length || 0, snapped = +(Math.round(v / f.step) * f.step).toFixed(d);
  if (snapped === v) return false;
  $(id).value = String(snapped);
  return true;
}
// rewriting live regions with unchanged text makes screen readers announce it again
function setText(id: string, text: string) {
  if ($(id).textContent !== text) $(id).textContent = text;
}

// ---------- three.js preview ----------
const LIGHT = ['az', 'el', 'li'];
const viewer = createViewer($('view'), () => ({ az: num('az'), el: num('el'), li: num('li') }));
$('topView').onclick = () => viewer.resetCamera(true);
$('resetView').onclick = () => viewer.resetCamera(false);
function toggleLight(open: boolean) {
  $('lightPanel').hidden = !open;
  $('lightBtn').setAttribute('aria-expanded', String(open));
  if (open) $('az').focus();
}
$('lightBtn').onclick = () => toggleLight(!!$('lightPanel').hidden);
// colour legend: shows on hover or focus, stays open after a click until Escape or a click elsewhere
let legendPinned = false;
function showLegend(open: boolean) {
  $('legendTip').hidden = !open;
  $('legendBtn').setAttribute('aria-expanded', String(open));
  if (!open) legendPinned = false;
}
$('legendBtn').addEventListener('mouseenter', () => showLegend(true));
$('legendBtn').addEventListener('focus', () => showLegend(true));
$('legendBtn').addEventListener('mouseleave', () => { if (!legendPinned) showLegend(false); });
$('legendBtn').addEventListener('blur', () => { if (!legendPinned) showLegend(false); });
$('legendBtn').onclick = () => { legendPinned = !legendPinned; showLegend(legendPinned); };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('legendTip').hidden) showLegend(false); });
$('lightPanel').addEventListener('keydown', e => {
  if (e.key === 'Escape') { toggleLight(false); $('lightBtn').focus(); }
});
document.addEventListener('pointerdown', e => {
  const t = e.target as Node;
  if (!$('lightPanel').hidden && !$('lightPanel').contains(t) && t !== $('lightBtn')) toggleLight(false);
  if (legendPinned && !$('legendTip').contains(t) && !$('legendBtn').contains(t)) showLegend(false);
});

// the fields table is the only place limits live; the inputs get them from here
for (const [id, f] of Object.entries(fields)) Object.assign($(id), { min: f.min, max: f.max, step: f.step });
for (const id of LIGHT) {
  // lighting only moves the sun; it never rebuilds the model
  $(id).addEventListener('change', () => snapToStep(id));
  $(id).addEventListener('input', () => { if (!LIGHT.some(checkField)) viewer.setLight({ az: num('az'), el: num('el'), li: num('li') }); });
}
for (const id of Object.keys(fields).filter(id => !LIGHT.includes(id))) {
  // typing already scheduled a build; leaving the field (for example by clicking Export) only rebuilds
  // when rounding changed the value, so it does not disable Export under the pointer
  $(id).addEventListener('change', () => { if (snapToStep(id)) schedule(); });
  $(id).addEventListener('input', () => {
    if (id === 'rows') {
      if (state.locked) { setLock(false); setText('rowsNote', 'You set rows by hand, so width and height are no longer linked.'); }
      state.heightTargetMm = null;
    }
    schedule();
  });
}
for (const id of ['invert', 'bg']) $(id).addEventListener('input', schedule);
for (const id of ['hMin', 'hMax']) $(id).addEventListener('input', () => { delete state.hRatio[id]; });
$('reliefScale').addEventListener('input', () => { state.hRatio = {}; schedule(); });
// segmented controls are radio groups: one tab stop, arrow keys move and select
function radios(ids: string[], select: (id: string) => void) {
  const set = (id: string) => ids.forEach(x => { $(x).setAttribute('aria-checked', String(x === id)); $(x).tabIndex = x === id ? 0 : -1; });
  ids.forEach((id, i) => {
    $(id).onclick = () => { set(id); select(id); };
    $(id).addEventListener('keydown', e => {
      const k = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 } as Record<string, number>)[e.key];
      if (!k) return;
      e.preventDefault();
      const next = ids[(i + k + ids.length) % ids.length];
      $(next).focus();
      $(next).click();
    });
  });
  set(ids[0]);
  return set;
}
// tie each unit to its field so screen readers say "3, mm" and not just "3"
document.querySelectorAll('.row').forEach((row, i) => {
  const input = row.querySelector('input'), unit = row.querySelector<HTMLElement>('.unit, select');
  if (input && unit && unit.tagName === 'SPAN') { unit.id = unit.id || 'unit' + i; input.setAttribute('aria-describedby', unit.id); }
});

// ---------- output size: width, height and cell size are three views of one pitch ----------
const round2 = (v: number) => Math.round(v * 100) / 100;
const fmtLen = (mm: number) => String(round2(mm / UNITS[state.unit])), txtLen = (mm: number) => nf(mm / UNITS[state.unit]);
const ANCHOR_NOTE: Record<SizeAnchor, string> = { width: 'The width', height: 'The height', pitch: 'The cell size' };
const ANCHOR_FIELD: Record<SizeAnchor, string> = { width: 'outW', height: 'outH', pitch: 'pitch' };
const sizeMm = (r: Settings) => [r.columns * r.s.pitch, r.rows * r.s.pitch];
function anchorNote() {
  const fixed = `${ANCHOR_NOTE[state.anchor]} stays the same when columns, rows or the crop change.`;
  setText('anchorNote', state.locked ? fixed
    : `${fixed} Width and height are set separately; the height sets the rows and the picture is trimmed to fit.`);
}
function setAnchor(anchor: SizeAnchor) {
  state.anchor = anchor;
  if (anchor !== 'pitch') state.anchorMm = numMm(ANCHOR_FIELD[anchor]);
  anchorNote();
  schedule();
}
// a field the user is typing in is never rewritten; it is tidied when they leave it
for (const id of ['outW', 'outH', 'pitch']) {
  $(id).addEventListener('input', () => { state.editing = id; });
  $(id).addEventListener('change', () => {
    state.editing = '';
    let changed = false;
    if (id !== 'pitch' && Number.isFinite(num(id)) && round2(num(id)) !== num(id)) {
      $(id).value = String(round2(num(id)));
      changed = true;
    }
    if (id === ANCHOR_FIELD[state.anchor] && id !== 'pitch') state.anchorMm = numMm(id);
    // rebuild to tidy the other size fields; a valid model stays exportable while that runs
    if (changed) schedule();
    else if (state.valid) build();
  });
}
$('outW').addEventListener('input', () => setAnchor('width'));
$('outH').addEventListener('input', () => {
  if (state.locked) return setAnchor('height');
  state.heightTargetMm = numMm('outH');
  schedule();
});
$('pitch').addEventListener('input', () => setAnchor('pitch'));
function setLock(locked: boolean) {
  state.locked = locked;
  $('sizeLock').setAttribute('aria-pressed', String(locked));
  $('sizeLock').title = locked ? "Width and height keep the picture's proportions. Select to set them separately."
    : "Width and height are set separately. Select to link them to the picture's proportions.";
  $('sizePair').classList.toggle('unlocked', !locked);
  const r = state.snap?.r, valid = !!r && Number.isFinite(r.s.pitch);
  if (locked) { state.heightTargetMm = null; setText('rowsNote', ''); }
  else {
    // unlinked, the height drives rows, so it can no longer be the size anchor
    if (state.anchor === 'height' && valid) { state.anchor = 'width'; state.anchorMm = r.columns * r.s.pitch; }
    state.heightTargetMm = valid ? r.rows * r.s.pitch : null;
  }
  anchorNote();
  schedule();
}
$('sizeLock').onclick = () => setLock(!state.locked);
const checkUnit = radios(['unitMm', 'unitCm'], id => setUnit(id === 'unitMm' ? 'mm' : 'cm'));
function setUnit(unit: Unit) {
  state.unit = unit;
  checkUnit(unit === 'mm' ? 'unitMm' : 'unitCm');
  document.querySelectorAll('.sizeUnit').forEach(e => { e.textContent = unit; });
  try { localStorage.setItem('pyram3d.unit', unit); } catch { /* preference only */ }
  if (state.anchor === 'width' && state.anchorMm > 0) $('outW').value = fmtLen(state.anchorMm);
  if (state.anchor === 'height' && state.anchorMm > 0) $('outH').value = fmtLen(state.anchorMm);
  if (!state.locked && state.heightTargetMm !== null && state.heightTargetMm > 0) $('outH').value = fmtLen(state.heightTargetMm);
  schedule();
}
function setShape(shape: Shape) {
  state.shape = shape;
  checkShape(shape === 'triangle' ? 'shapeTri' : 'shapeSq');
  drawLegend();
  schedule();
}
const checkShape = radios(['shapeTri', 'shapeSq'], id => setShape(id === 'shapeTri' ? 'triangle' : 'square'));
function setMode(mode: PrintMode) {
  state.mode = mode;
  checkMode(mode === 'plate' ? 'modePlate' : 'modePieces');
  $('piecesNote').hidden = $('gapOpts').hidden = mode !== 'pieces';
  $('plateNote').hidden = $('plateOpts').hidden = mode !== 'plate';
  schedule();
}
const checkMode = radios(['modePlate', 'modePieces'], id => setMode(id === 'modePlate' ? 'plate' : 'pieces'));

// ---------- image ----------
function demoImage(): ImageData {
  const w = 480, h = 320, c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  for (let x = 0; x < w; x++) {
    const grad = g.createLinearGradient(0, 0, 0, h - 40);
    const hue = (x / w) * 360;
    grad.addColorStop(0, `hsl(${hue},100%,88%)`); grad.addColorStop(0.5, `hsl(${hue},100%,50%)`); grad.addColorStop(1, `hsl(${hue},100%,12%)`);
    g.fillStyle = grad;
    g.fillRect(x, 0, 1, h - 40);
  }
  const grey = g.createLinearGradient(0, 0, w, 0);
  grey.addColorStop(0, '#000'); grey.addColorStop(1, '#fff');
  g.fillStyle = grey;
  g.fillRect(0, h - 40, w, 40);
  g.fillStyle = '#000';
  g.fillRect(0, 0, 50, 50);
  return g.getImageData(0, 0, w, h);
}
function setImage(imageData: ImageData, name: string) {
  state.img = imageData;
  state.imgId++;
  state.name = name;
  $('imgInfo').textContent = `${name} · ${imageData.width} × ${imageData.height} px`;
  $('columns').value = '48';
  if (!state.locked) setLock(true);
  setText('rowsNote', '');
  schedule();
}
// full-size canvas of an image, kept for the image last asked for (preview and export PNG)
let canvasCache: { img: ImageData | null; canvas: HTMLCanvasElement | null } = { img: null, canvas: null };
function imageCanvas(img: ImageData): HTMLCanvasElement {
  if (canvasCache.img !== img || !canvasCache.canvas) {
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    c.getContext('2d')!.putImageData(img, 0, 0);
    canvasCache = { img, canvas: c };
  }
  return canvasCache.canvas!;
}
// only the newest pick may set the image, however long an older one takes to decode
let loadSeq = 0;
$('file').addEventListener('change', async e => {
  const input = e.target as HTMLInputElement, f = input.files?.[0], id = ++loadSeq;
  const fail = (msg: string) => { if (id === loadSeq) $('imgErr').textContent = msg; };
  input.value = ''; // picking the same file again fires change again
  $('imgErr').textContent = '';
  if (!f) return;
  if (f.size > MAX_FILE_MIB * 1024 * 1024) return fail(`Images must be ${MAX_FILE_MIB} MiB or smaller.`);
  let bmp: ImageBitmap | undefined;
  try {
    const head = new Uint8Array(await f.slice(0, 4).arrayBuffer());
    const png = head[0] === 0x89 && head[1] === 0x50, jpg = head[0] === 0xff && head[1] === 0xd8;
    if (!png && !jpg) return fail('This file is not a PNG or JPEG image.');
    bmp = await createImageBitmap(f, { imageOrientation: 'from-image', colorSpaceConversion: 'default' });
    if (bmp.width * bmp.height > MAX_PIXELS || bmp.width > MAX_SIDE || bmp.height > MAX_SIDE)
      return fail(`Images can have at most ${nf(MAX_PIXELS)} pixels and ${nf(MAX_SIDE)} pixels per side.`);
    if (id !== loadSeq) return;
    const c = document.createElement('canvas');
    c.width = bmp.width;
    c.height = bmp.height;
    const g = c.getContext('2d', { colorSpace: 'srgb' })!;
    g.drawImage(bmp, 0, 0);
    setImage(g.getImageData(0, 0, c.width, c.height), f.name.replace(/\.[^.]+$/, ''));
  } catch {
    fail('The image could not be read. It may be damaged.');
  } finally {
    bmp?.close();
  }
});

// ---------- generation ----------
let timer = 0;
// until the debounced build has run, the last model no longer matches the fields, so it cannot be exported
function schedule() {
  clearTimeout(timer);
  state.valid = false;
  syncExport();
  timer = window.setTimeout(build, 120);
}
function syncExport() { $('export').disabled = !state.valid || state.exporting; }

// grid errors from the core, in words; width and height values are shown in the display unit
function gridMessage(e: GridError, pitch: number): string {
  const f = fields.pitch;
  if (e.code === 'positive') return 'Enter a number greater than 0.';
  if (e.code === 'pitchRange') {
    const along = e.along, what = e.id === 'width' ? 'columns' : 'rows';
    return `With ${along} ${what} each cell would be ${nf(e.each)} mm, but cells must be ${f.min} to ${f.max} mm. Enter ${txtLen(along * f.min)} to ${txtLen(along * f.max)} ${state.unit}, or change the grid.`;
  }
  return `With ${nf(pitch)} mm cells this height needs ${e.n} rows, but rows must be 1 to ${MAX_GRID}. Enter ${txtLen(pitch)} to ${txtLen(MAX_GRID * pitch)} ${state.unit}.`;
}

// reads and checks the fields, and writes back the values that follow from them (derived rows, sizes, scaled heights)
function readSettings(img: ImageData): Settings {
  const errs: FieldError[] = [], err = (id: string, msg: string) => errs.push({ id, msg });
  const field = (id: string) => { const m = checkField(id); if (m) err(id, m); return !m; };
  const valueIf = (ok: boolean, id: string) => (ok ? Math.round(num(id)) : NaN);
  const heightsOk = ['hMin', 'hMax', 'alpha'].map(field).every(Boolean);
  if (heightsOk && num('hMax') < num('hMin')) err('hMax', 'The tallest tip must be at least the lowest tip.');
  const req = { x: 0, y: 0, width: img.width, height: img.height };
  const fromHeight = !state.locked && state.heightTargetMm !== null, manualRows = !state.locked && !fromHeight;
  const columns = valueIf(field('columns'), 'columns');
  const grid = resolveGrid({
    columns, rows: manualRows ? valueIf(field('rows'), 'rows') : NaN, locked: state.locked, heightTargetMm: state.heightTargetMm,
    anchor: state.anchor, anchorMm: state.anchorMm, pitch: state.anchor === 'pitch' && field('pitch') ? num('pitch') : NaN,
    pitchMin: fields.pitch.min, pitchMax: fields.pitch.max, imgW: req.width, imgH: req.height,
  });
  const { rows, pitch } = grid;
  if (grid.error) err(ANCHOR_FIELD[grid.error.id], gridMessage(grid.error, pitch));
  if (!manualRows && Number.isFinite(rows)) $('rows').value = String(rows);
  const count = columns * rows * partsPerCell(state.shape), anchorId = ANCHOR_FIELD[state.anchor];
  let gridOk = Number.isFinite(count);
  if (gridOk && count > LIMIT) { err('columns', `This grid makes ${nf(count)} pyramids. The limit is ${nf(LIMIT)}. Reduce columns or rows.`); gridOk = false; }
  const sized = gridOk && Number.isFinite(pitch);
  if (sized) {
    // the anchored field and the one being typed in keep what the user entered
    const show = (id: string, v: string) => { if (anchorId !== id && state.editing !== id) $(id).value = v; };
    show('outW', fmtLen(columns * pitch));
    show('outH', fmtLen(rows * pitch));
    show('pitch', String(round2(pitch)));
    if (state.mode === 'plate' && Math.max(columns, rows) * pitch > MAX_PLATE) err(anchorId, `A plate can be at most ${nf(MAX_PLATE)} mm on each side. Make the output smaller, or print as Loose pieces.`);
  }
  const scales = $('reliefScale').checked, exact = sized && heightsOk && scales;
  // tips keep their proportion to the cell: a new cell size rescales the heights
  if (exact) for (const id of ['hMin', 'hMax']) {
    if (!(id in state.hRatio)) state.hRatio[id] = num(id) / pitch;
    else $(id).value = String(round2(state.hRatio[id] * pitch));
  }
  // geometry uses the exact scaled heights, so the limits are checked on them; the fields show them rounded
  const hMin = exact ? state.hRatio.hMin * pitch : num('hMin'), hMax = exact ? state.hRatio.hMax * pitch : num('hMax');
  if (exact && hMin < MIN_TIP) err('hMin', `With ${nf(pitch)} mm cells the lowest tip scales below ${MIN_TIP} mm. Raise the lowest tip or the cell size.`);
  if (exact && hMax > fields.hMax.max) err('hMax', `With ${nf(pitch)} mm cells the tallest tip scales above ${fields.hMax.max} mm. Lower the tallest tip or the cell size.`);
  setText('reliefMm', !sized ? '' : scales
    ? `Tips keep their proportion to the cell when the output size changes: the tallest is ${nf(hMax / pitch)} × the cell size.`
    : 'Heights stay the same when the output size changes.');
  const crop = gridOk ? effectiveCrop(req, columns, rows) : null;
  if (crop && (crop.width < 1 || crop.height < 1)) err('columns', 'The picture has too few pixels for this grid. Use fewer columns or rows.');
  for (const id of state.mode === 'pieces' ? ['pieceGap', 'bed'] : ['plate', 'bed']) field(id);
  // the plate field is hidden for loose pieces; the sidecar then records its default, which is always valid
  const plate = checkField('plate') ? +$('plate').defaultValue : num('plate');
  const hex = $('bg').value, bg = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb;
  return {
    errs, columns, rows, count, crop, req, mode: state.mode, gap: num('pieceGap'), bed: num('bed'),
    rowsFollowCrop: state.locked, sizeAnchor: state.anchor, scaleWithSize: scales,
    s: { shape: state.shape, pitch, plate, hMin, hMax, alpha: num('alpha') / 100, invert: $('invert').checked, bg },
  };
}

// ---------- errors: next to the field, summarised above Export ----------
const ERR_FIELDS = ['columns', 'rows', 'outW', 'outH', 'pitch', 'hMin', 'hMax', 'alpha', 'plate', 'pieceGap', 'bed'];
for (const id of ERR_FIELDS) {
  const row = $(id).closest<HTMLElement>('.row')!, box = document.createElement('div'), warn = document.createElement('div');
  box.className = 'err';
  box.id = 'err-' + id;
  warn.id = 'warn-' + id;
  row.after(box, warn);
  const sync = () => { box.hidden = warn.hidden = row.hidden; };
  new MutationObserver(sync).observe(row, { attributes: true, attributeFilter: ['hidden'] });
  sync();
  $(id).setAttribute('aria-describedby', [$(id).getAttribute('aria-describedby'), box.id].filter(Boolean).join(' '));
}
let summaryKey = '';
function showErrors(errs: FieldError[]) {
  for (const id of ERR_FIELDS) {
    const mine = errs.filter(e => e.id === id).map(e => e.msg).join(' ');
    setText('err-' + id, mine);
    if (mine) $(id).setAttribute('aria-invalid', 'true');
    else $(id).removeAttribute('aria-invalid');
  }
  const ids = ERR_FIELDS.filter(id => errs.some(e => e.id === id)), key = ids.join('|');
  $('view').classList.toggle('stale', ids.length > 0);
  $('staleBadge').hidden = !ids.length;
  if (key === summaryKey) return;
  summaryKey = key;
  const box = $('exportSummary');
  box.textContent = '';
  if (!ids.length) return;
  box.append(`Fix ${ids.length === 1 ? 'this' : `these ${ids.length}`} to export: `, ...jumpList(ids.map(id => ({ id }))));
}
// comma-separated buttons named after each field's label; a click opens its section and focuses the field
function jumpList(items: { id: string; title?: string }[]): (string | HTMLButtonElement)[] {
  return items.flatMap(({ id, title }, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'jump';
    b.textContent = $(id).labels?.[0].textContent ?? id;
    if (title) b.title = title;
    b.onclick = () => focusField(id);
    return i ? [', ', b] : [b];
  });
}

function build() {
  const img = state.img;
  if (!img) return;
  const r = readSettings(img);
  if (!r.errs.length && r.mode === 'pieces') {
    r.batches = pieceBatches(r.s, r.columns, r.rows, r.gap, r.bed) ?? undefined;
    if (!r.batches) r.errs.push({ id: 'bed', msg: 'A single cell with its gap is larger than the printer bed.' });
  }
  showErrors(r.errs);
  if (r.errs.length || !r.crop) { state.valid = false; syncExport(); return; }
  const rc = { ...r, crop: r.crop };
  if (state.lastMs > 300) $('busy').textContent = 'Building…';
  setTimeout(() => {
    const t0 = performance.now();
    const key = [state.imgId, rc.crop.x, rc.crop.y, rc.crop.width, rc.crop.height, rc.columns, rc.rows, rc.s.shape, rc.s.bg].join('|');
    if (key !== state.sampleKey || !state.linear) { state.linear = sample(img, rc.crop, rc.columns, rc.rows, rc.s.shape, rc.s.bg); state.sampleKey = key; }
    const { enc, hsl } = colours(state.linear);
    const mesh = rc.mode === 'pieces' ? buildPieces(rc.s, rc.columns, rc.rows, i => hsl[i], 0) : buildMesh(rc.s, rc.columns, rc.rows, i => hsl[i]);
    const ms = performance.now() - t0;
    state.lastMs = ms;
    state.snap = { r: rc, mesh, hsl, img, name: state.name };
    state.valid = true;
    syncExport();
    const [W, H] = sizeMm(rc);
    viewer.show(mesh.positions, W, H, thickness(rc));
    drawProfile($('profile'), { pitch: rc.s.pitch, plate: rc.mode === 'plate' ? rc.s.plate : 0, hMin: rc.s.hMin, hMax: rc.s.hMax }, nf);
    drawSource(canvas('src'), imageCanvas(img), rc.crop);
    drawDiag(canvas('diag'), rc.columns, rc.rows, rc.s.shape, enc);
    stats(rc, mesh.triangles, ms);
    warnings(rc);
    $('busy').textContent = '';
  }, 0);
}

function stats(r: Settings, triangles: number, ms: number) {
  const [W, H] = sizeMm(r);
  $('sCount').textContent = nf(r.count);
  $('sRelief').textContent = `${nf(r.s.hMin)} – ${nf(r.s.hMax)} mm`;
  $('sSize').textContent = `${txtLen(W)} × ${txtLen(H)} ${state.unit}`;
  $('sizeLock').setAttribute('aria-label', `Link width and height to the picture's proportions (${state.locked ? 'linked' : 'not linked'})`);
  $('sCell').textContent = `${nf(r.s.pitch)} mm`;
  $('sThick').textContent = `${nf(thickness(r))} mm`;
  $('sBatchLabel').hidden = $('sBatch').hidden = r.mode !== 'pieces';
  const batches = r.batches?.length ?? 1;
  if (r.mode === 'pieces') $('sBatch').textContent = nf(batches);
  setText('export', r.mode === 'pieces' && batches > 1 ? `Export ${batches} batches (ZIP)` : 'Export STL');
  $('sTris').textContent = nf(triangles);
  $('sTime').textContent = `${Math.round(ms)} ms`;
}
const thickness = (r: Settings) => (r.mode === 'pieces' ? 0 : r.s.plate) + r.s.hMax;

interface Warning { id: string; msg: string; fix?: [string, () => void] }
let warnKey = '';
function warnings(r: Settings) {
  const [W, H] = sizeMm(r), out: Warning[] = [];
  if (r.mode === 'plate' && (W > r.bed || H > r.bed))
    out.push({ id: 'bed', msg: `The plate (${nf(W)} × ${nf(H)} mm) is larger than your printer bed (${nf(r.bed)} × ${nf(r.bed)} mm).`, fix: ['Print as Loose pieces', () => setMode('pieces')] });
  if (r.mode === 'pieces' && r.s.hMin < 1) out.push({ id: 'hMin', msg: 'Pieces lower than 1 mm are hard to pick up and glue. Consider a higher lowest tip.' });
  if (r.s.hMax > 1.5 * r.s.pitch) out.push({ id: 'hMax', msg: 'Tips taller than 1.5 × the cell size may break. Consider a lower tallest tip.' });
  if (r.s.pitch < 2 && r.s.alpha > 0.9) out.push({ id: 'alpha', msg: 'Small cells with strong tip displacement may print poorly.' });
  const key = out.map(w => w.msg).join('|');
  if (key === warnKey) return;
  warnKey = key;
  const render = (w: Warning) => {
    const p = document.createElement('p');
    p.className = 'warn';
    p.textContent = '⚠ ' + w.msg;
    if (w.fix) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'fix';
      b.textContent = w.fix[0];
      b.onclick = w.fix[1];
      p.append(' ', b);
    }
    return p;
  };
  for (const id of ERR_FIELDS) $('warn-' + id).replaceChildren(...out.filter(w => w.id === id).map(render));
  const summary = document.createElement('p');
  summary.className = 'warn';
  if (out.length) summary.append(`⚠ ${out.length === 1 ? '1 warning' : out.length + ' warnings'}: `, ...jumpList(out.map(w => ({ id: w.id, title: w.msg }))));
  $('warnings').replaceChildren(...(out.length ? [summary] : []));
}

function drawLegend() {
  $('legend').innerHTML = legendSvg(state.shape);
  $('legend').style.color = 'var(--muted)';
}

// ---------- export ----------
$('export').onclick = async () => {
  const snap = state.snap;
  if (!state.valid || state.exporting || !snap) return;
  state.exporting = true;
  syncExport();
  try {
    $('exportMsg').textContent = await exportSnapshot(snap, imageCanvas(snap.img), msg => { $('exportMsg').textContent = msg; }, NUM);
  } catch (e) {
    $('exportMsg').textContent = 'The export could not be written. Try again, or reload the page.';
    console.error(e);
  } finally {
    state.exporting = false;
    syncExport();
  }
};

// theme: System follows prefers-color-scheme, Light and Dark override it (per-browser preference)
const THEMES: Record<string, string> = { themeSystem: '', themeLight: 'light', themeDark: 'dark' };
const checkTheme = radios(Object.keys(THEMES), id => setTheme(THEMES[id]));
function setTheme(t: string) {
  if (t) document.documentElement.dataset.theme = t;
  else delete document.documentElement.dataset.theme;
  checkTheme(Object.keys(THEMES).find(id => THEMES[id] === t)!);
  try {
    if (t) localStorage.setItem('pyram3d.theme', t);
    else localStorage.removeItem('pyram3d.theme');
  } catch { /* preference only */ }
  viewer.themeBackground();
}
setTheme(document.documentElement.dataset.theme || '');

drawLegend();
try {
  const u = localStorage.getItem('pyram3d.unit');
  if (u === 'mm' || u === 'cm') setUnit(u);
} catch { /* default mm */ }
setImage(demoImage(), 'demo');
