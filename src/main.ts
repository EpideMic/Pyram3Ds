/**
 * Pyram3D UI wiring: reads and writes the page. Geometry comes only from src/core; what the settings mean
 * (checks, output size, derived values) comes only from src/app/settings.
 */
import './style.css';
import { colours, pieceBatches, sample, buildMesh, buildPieces, type Shape, type SizeAnchor } from './core';
import {
  FIELDS, UNITS, checkField, deriveSettings, initialSize, leftSize, lockSize, setUnit as unitSize, snapToStep, typedRows, typedSize,
  type BuiltGrid, type FieldError, type PrintMode, type Settings, type SizeState, type Unit,
} from './app/settings';
import { drawDiag, drawProfile, drawSource, legendSvg } from './ui/draw';
import { exportSnapshot } from './ui/exporter';
import type { Snapshot } from './ui/types';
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
const MAX_FILE_MIB = 25, MAX_PIXELS = 16000000, MAX_SIDE = 16384;
// text uses the same locale as the number fields, so "0,8" on the left never meets "0.8" on the right
const NUM = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }), nf = (v: number) => NUM.format(v);

const state = {
  img: null as ImageData | null, imgId: 0, name: 'demo', shape: 'triangle' as Shape, mode: 'plate' as PrintMode,
  sampleKey: '', linear: null as Float64Array | null,
  // everything one build produced (settings, mesh, colours, image); export reads only this
  snap: null as Snapshot | null, valid: false, exporting: false, lastMs: 0,
  // output size and tip-height ratios; only replaced as a whole, through setSize or a build
  size: initialSize(),
  // the size field being typed in; it is never rewritten
  editing: '',
};

// ---------- inputs ----------
const num = (id: string) => parseFloat(String($(id).value).replace(/,/g, '.'));
const fieldError = (id: string) => checkField(id, $(id).value);
/** Rounds the field to its step; true when that changed its value. */
function snapField(id: string): boolean {
  const snapped = snapToStep(id, $(id).value);
  if (snapped !== null) $(id).value = snapped;
  return snapped !== null;
}
/** Writes field values that follow from others. */
function showValues(values: Record<string, string>) {
  for (const [id, text] of Object.entries(values)) $(id).value = text;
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
for (const [id, f] of Object.entries(FIELDS)) Object.assign($(id), { min: f.min, max: f.max, step: f.step });
for (const id of LIGHT) {
  // lighting only moves the sun; it never rebuilds the model
  $(id).addEventListener('change', () => snapField(id));
  $(id).addEventListener('input', () => { if (!LIGHT.some(fieldError)) viewer.setLight({ az: num('az'), el: num('el'), li: num('li') }); });
}
for (const id of Object.keys(FIELDS).filter(id => !LIGHT.includes(id))) {
  // typing already scheduled a build; leaving the field (for example by clicking Export) only rebuilds
  // when rounding changed the value, so it does not disable Export under the pointer
  $(id).addEventListener('change', () => { if (snapField(id)) schedule(); });
  $(id).addEventListener('input', () => {
    if (id !== 'rows') return schedule();
    if (state.size.locked) setText('rowsNote', 'You set rows by hand, so width and height are no longer linked.');
    setSize(typedRows(state.size, lastGrid()));
  });
}
for (const id of ['invert', 'bg']) $(id).addEventListener('input', schedule);
for (const id of ['hMin', 'hMax']) $(id).addEventListener('input', () => {
  const hRatio = { ...state.size.hRatio };
  delete hRatio[id];
  state.size = { ...state.size, hRatio };
});
$('reliefScale').addEventListener('input', () => { state.size = { ...state.size, hRatio: {} }; schedule(); });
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
const txtLen = (mm: number) => nf(mm / UNITS[state.size.unit]);
const ANCHOR_NOTE: Record<SizeAnchor, string> = { width: 'The width', height: 'The height', pitch: 'The cell size' };
const sizeMm = (r: Settings) => [r.columns * r.s.pitch, r.rows * r.s.pitch];
const lastGrid = (): BuiltGrid | null => { const r = state.snap?.r; return r ? { columns: r.columns, rows: r.rows, pitch: r.s.pitch } : null; };
/** The one way to change the output size: shows the new state on the lock and the anchor note, then rebuilds. */
function setSize(size: SizeState) {
  state.size = size;
  const { locked, anchor } = size;
  $('sizeLock').setAttribute('aria-pressed', String(locked));
  $('sizeLock').title = locked ? "Width and height keep the picture's proportions. Select to set them separately."
    : "Width and height are set separately. Select to link them to the picture's proportions.";
  $('sizePair').classList.toggle('unlocked', !locked);
  if (locked) setText('rowsNote', '');
  const fixed = `${ANCHOR_NOTE[anchor]} stays the same when columns, rows or the crop change.`;
  setText('anchorNote', locked ? fixed
    : `${fixed} Width and height are set separately; the height sets the rows and the picture is trimmed to fit.`);
  schedule();
}
// a field the user is typing in is never rewritten; it is tidied when they leave it
for (const id of ['outW', 'outH', 'pitch'] as const) {
  $(id).addEventListener('input', () => {
    state.editing = id;
    setSize(typedSize(state.size, id, $(id).value));
  });
  $(id).addEventListener('change', () => {
    state.editing = '';
    const left = leftSize(state.size, id, $(id).value);
    state.size = left.size;
    if (left.text !== null) $(id).value = left.text;
    // rebuild to tidy the other size fields; a valid model stays exportable while that runs
    if (left.text !== null) schedule();
    else if (state.valid) build();
  });
}
$('sizeLock').onclick = () => setSize(lockSize(state.size, !state.size.locked, lastGrid()));
const checkUnit = radios(['unitMm', 'unitCm'], id => setUnit(id === 'unitMm' ? 'mm' : 'cm'));
function setUnit(unit: Unit) {
  const next = unitSize(state.size, unit);
  checkUnit(unit === 'mm' ? 'unitMm' : 'unitCm');
  document.querySelectorAll('.sizeUnit').forEach(e => { e.textContent = unit; });
  try { localStorage.setItem('pyram3d.unit', unit); } catch { /* preference only */ }
  showValues(next.show);
  setSize(next.size);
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
  setText('rowsNote', '');
  setSize(state.size.locked ? state.size : lockSize(state.size, true, null));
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

/** Reads the panel and works out the settings; writes back the values that follow from them (derived rows, sizes, scaled heights). */
function readSettings(img: ImageData): Settings {
  const ids = [...Object.keys(FIELDS), 'outW', 'outH'];
  const d = deriveSettings({
    values: Object.fromEntries(ids.map(id => [id, $(id).value])), editing: state.editing, plateDefault: +$('plate').defaultValue,
    shape: state.shape, mode: state.mode, scaleWithSize: $('reliefScale').checked, invert: $('invert').checked, bgHex: $('bg').value,
    imgW: img.width, imgH: img.height,
  }, state.size, nf);
  state.size = { ...state.size, hRatio: d.hRatio };
  showValues(d.show);
  setText('reliefMm', d.reliefNote);
  return d.settings;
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
  $('sSize').textContent = `${txtLen(W)} × ${txtLen(H)} ${state.size.unit}`;
  $('sizeLock').setAttribute('aria-label', `Link width and height to the picture's proportions (${state.size.locked ? 'linked' : 'not linked'})`);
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
