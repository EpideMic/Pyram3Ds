/* Pyram3D prototype UI. Geometry comes only from pyram3d-core.js. */
(function () {
  'use strict';
  const P = window.Pyram3D, $ = id => document.getElementById(id);
  // open a collapsed section before moving focus into it
  const focusField = id => { const d = $(id).closest('details.section'); if (d) d.open = true; $(id).focus(); };
  const VERSION = '0.1.0-prototype', LIMIT = 100000, MAX_PLATE = 1000, MIN_TIP = 0.2, PREVIEW_W = 560;
  const MAX_FILE_MIB = 25, MAX_PIXELS = 16000000, MAX_SIDE = 16384;
  // output size is entered in a display unit; geometry, cell size and printer values stay in mm
  const UNITS = { mm: 1, cm: 10 };
  // text uses the same locale as the number fields, so "0,8" on the left never meets "0.8" on the right
  const NUM = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }), nf = v => NUM.format(v);
  const fields = {
    columns: { min: 1, max: P.MAX_GRID, step: 1, unit: '' }, rows: { min: 1, max: P.MAX_GRID, step: 1, unit: '' },
    pitch: { min: 1, max: 200, step: 0.01, unit: 'mm' }, plate: { min: 0.8, max: 10, step: 0.1, unit: 'mm' },
    hMin: { min: 0.2, max: 400, step: 0.01, unit: 'mm' }, hMax: { min: 0.2, max: 400, step: 0.01, unit: 'mm' },
    alpha: { min: 0, max: 98, step: 1, unit: '%' },
    pieceGap: { min: 0.4, max: 10, step: 0.1, unit: 'mm' }, bed: { min: 50, max: 1000, step: 1, unit: 'mm' },
    az: { min: 0, max: 345, step: 15, unit: '°' }, el: { min: 10, max: 90, step: 5, unit: '°' }, li: { min: 0, max: 100, step: 5, unit: '%' },
  };
  // snap: everything one build produced (settings, mesh, colours, image); export reads only this
  const state = { img: null, imgId: 0, name: 'demo', shape: 'triangle', mode: 'plate', sampleKey: '', linear: null, snap: null, valid: false, exporting: false,
    unit: 'mm', anchor: 'width', anchorMm: 144,
    // locked: height follows width through the picture's proportions (rows follow crop)
    locked: true, heightTargetMm: null, editing: '',
    // tip height / pitch per field while "Scale heights with output size" is on; a missing entry is taken from the field
    hRatio: {} };

  // ---------- three.js preview ----------
  const view = $('view');
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  view.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 20000);
  camera.up.set(0, 0, 1);
  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 0.35));
  const sun = new THREE.DirectionalLight(0xffffff, 0.8);
  scene.add(sun, sun.target);
  const material = new THREE.MeshStandardMaterial({ color: 0xd9d5cc, roughness: 0.75, metalness: 0, flatShading: true });
  const meshObj = new THREE.Mesh(new THREE.BufferGeometry(), material);
  scene.add(meshObj);
  let modelSize = [100, 100, 5];

  function resize() {
    const w = view.clientWidth, h = view.clientHeight;
    renderer.setSize(w, h, false); renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
    camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(view);
  function themeBackground() { scene.background = new THREE.Color(getComputedStyle(document.documentElement).getPropertyValue('--view').trim()); }
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', themeBackground);
  themeBackground();

  function resetCamera(top) {
    const fit = Math.max(modelSize[1], modelSize[0] / camera.aspect) / (2 * Math.tan(camera.fov * Math.PI / 360));
    const D = fit * 1.15;
    controls.target.set(0, 0, 0);
    if (top) camera.position.set(0, -0.001, D); else camera.position.set(0, -D * 0.75, D * 0.75);
    controls.update();
  }
  function updateLight() {
    const az = num('az') * Math.PI / 180, el = num('el') * Math.PI / 180, R = Math.max(...modelSize) * 2;
    sun.position.set(Math.sin(az) * Math.cos(el) * R, Math.cos(az) * Math.cos(el) * R, Math.sin(el) * R);
    sun.intensity = 1.1 * num('li') / 100;
  }
  (function loop() { controls.update(); renderer.render(scene, camera); requestAnimationFrame(loop); })();

  view.addEventListener('keydown', e => {
    const off = camera.position.clone().sub(controls.target), sph = new THREE.Spherical().setFromVector3(new THREE.Vector3(off.x, off.z, -off.y));
    const step = Math.PI / 12;
    if (e.key === 'ArrowLeft') sph.theta -= step; else if (e.key === 'ArrowRight') sph.theta += step;
    else if (e.key === 'ArrowUp') sph.phi = Math.max(0.01, sph.phi - step); else if (e.key === 'ArrowDown') sph.phi = Math.min(Math.PI / 2, sph.phi + step);
    else if (e.key === '+' || e.key === '=') sph.radius *= 0.85; else if (e.key === '-') sph.radius /= 0.85;
    else if (e.key.toLowerCase() === 't') return resetCamera(true); else if (e.key === 'Home') return resetCamera(false);
    else return;
    e.preventDefault();
    const v = new THREE.Vector3().setFromSpherical(sph);
    camera.position.set(v.x, -v.z, v.y).add(controls.target);
  });
  $('topView').onclick = () => resetCamera(true);
  function toggleLight(open) {
    $('lightPanel').hidden = !open; $('lightBtn').setAttribute('aria-expanded', open);
    if (open) $('az').focus();
  }
  $('lightBtn').onclick = () => toggleLight($('lightPanel').hidden);
  // colour legend: shows on hover or focus, stays open after a click until Escape or a click elsewhere
  let legendPinned = false;
  function showLegend(open) {
    $('legendTip').hidden = !open; $('legendBtn').setAttribute('aria-expanded', open);
    if (!open) legendPinned = false;
  }
  $('legendBtn').addEventListener('mouseenter', () => showLegend(true));
  $('legendBtn').addEventListener('focus', () => showLegend(true));
  $('legendBtn').addEventListener('mouseleave', () => { if (!legendPinned) showLegend(false); });
  $('legendBtn').addEventListener('blur', () => { if (!legendPinned) showLegend(false); });
  $('legendBtn').onclick = () => { legendPinned = !legendPinned; showLegend(legendPinned); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('legendTip').hidden) showLegend(false); });
  $('lightPanel').addEventListener('keydown', e => { if (e.key === 'Escape') { toggleLight(false); $('lightBtn').focus(); } });
  document.addEventListener('pointerdown', e => {
    if (!$('lightPanel').hidden && !$('lightPanel').contains(e.target) && e.target !== $('lightBtn')) toggleLight(false);
    if (legendPinned && !$('legendTip').contains(e.target) && !$('legendBtn').contains(e.target)) showLegend(false);
  });
  $('resetView').onclick = () => resetCamera(false);

  // ---------- inputs ----------
  const num = id => parseFloat(String($(id).value).replace(/,/g, '.'));
  const numMm = id => num(id) * UNITS[state.unit];
  function checkField(id) {
    const f = fields[id], v = num(id);
    if (!Number.isFinite(v)) return 'Enter a number.';
    if (v < f.min || v > f.max) return `Enter a value from ${f.min} to ${f.max}${f.unit ? ' ' + f.unit : ''}.`;
    return null;
  }
  function snap(id) {
    const f = fields[id], v = num(id);
    if (Number.isFinite(v)) { const d = String(f.step).split('.')[1]?.length || 0; $(id).value = +(Math.round(v / f.step) * f.step).toFixed(d); }
  }
  // the fields table is the only place limits live; the inputs get them from here
  const LIGHT = ['az', 'el', 'li'];
  for (const [id, f] of Object.entries(fields)) Object.assign($(id), { min: f.min, max: f.max, step: f.step });
  for (const id of LIGHT) {
    // lighting only moves the sun; it never rebuilds the model
    $(id).addEventListener('change', () => snap(id));
    $(id).addEventListener('input', () => { if (!LIGHT.some(checkField)) updateLight(); });
  }
  for (const id of Object.keys(fields).filter(id => !LIGHT.includes(id))) {
    $(id).addEventListener('change', () => { snap(id); schedule(); });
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
  function radios(ids, select) {
    const set = id => ids.forEach(x => { $(x).setAttribute('aria-checked', x === id); $(x).tabIndex = x === id ? 0 : -1; });
    ids.forEach((id, i) => {
      $(id).onclick = () => { set(id); select(id); };
      $(id).addEventListener('keydown', e => {
        const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!k) return;
        e.preventDefault();
        const next = ids[(i + k + ids.length) % ids.length]; $(next).focus(); $(next).click();
      });
    });
    set(ids[0]);
    return set;
  }
  // tie each unit to its field so screen readers say "3, mm" and not just "3"
  document.querySelectorAll('.row').forEach((row, i) => {
    const input = row.querySelector('input'), unit = row.querySelector('.unit, select');
    if (input && unit && unit.tagName === 'SPAN') { unit.id = unit.id || 'unit' + i; input.setAttribute('aria-describedby', unit.id); }
  });

  // ---------- output size: width, height and cell size are three views of one pitch ----------
  const round2 = v => Math.round(v * 100) / 100;
  const fmtLen = mm => String(round2(mm / UNITS[state.unit])), txtLen = mm => nf(mm / UNITS[state.unit]);
  const ANCHOR_NOTE = { width: 'The width', height: 'The height', pitch: 'The cell size' };
  const ANCHOR_FIELD = { width: 'outW', height: 'outH', pitch: 'pitch' };
  const sizeMm = r => [r.columns * r.s.pitch, r.rows * r.s.pitch];
  function anchorNote() {
    const fixed = `${ANCHOR_NOTE[state.anchor]} stays the same when columns, rows or the crop change.`;
    setText('anchorNote', state.locked ? fixed
      : `${fixed} Width and height are set separately; the height sets the rows and the picture is trimmed to fit.`);
  }
  function setAnchor(anchor) {
    state.anchor = anchor;
    if (anchor !== 'pitch') state.anchorMm = numMm(ANCHOR_FIELD[anchor]);
    anchorNote(); schedule();
  }
  // a field the user is typing in is never rewritten; it is tidied when they leave it
  for (const id of ['outW', 'outH', 'pitch']) {
    $(id).addEventListener('input', () => { state.editing = id; });
    $(id).addEventListener('change', () => {
      state.editing = '';
      if (id !== 'pitch' && Number.isFinite(num(id))) $(id).value = round2(num(id));
      if (id === ANCHOR_FIELD[state.anchor] && id !== 'pitch') state.anchorMm = numMm(id);
      schedule();
    });
  }
  $('outW').addEventListener('input', () => setAnchor('width'));
  $('outH').addEventListener('input', () => {
    if (state.locked) return setAnchor('height');
    state.heightTargetMm = numMm('outH'); schedule();
  });
  $('pitch').addEventListener('input', () => setAnchor('pitch'));
  function setLock(locked) {
    state.locked = locked;
    $('sizeLock').setAttribute('aria-pressed', locked);
    $('sizeLock').title = locked ? 'Width and height keep the picture\'s proportions. Select to set them separately.'
      : 'Width and height are set separately. Select to link them to the picture\'s proportions.';
    $('sizePair').classList.toggle('unlocked', !locked);
    const r = state.snap && state.snap.r, valid = r && Number.isFinite(r.s.pitch);
    if (locked) { state.heightTargetMm = null; setText('rowsNote', ''); }
    else {
      // unlinked, the height drives rows, so it can no longer be the size anchor
      if (state.anchor === 'height' && valid) { state.anchor = 'width'; state.anchorMm = r.columns * r.s.pitch; }
      state.heightTargetMm = valid ? r.rows * r.s.pitch : null;
    }
    anchorNote(); schedule();
  }
  $('sizeLock').onclick = () => setLock(!state.locked);
  const checkUnit = radios(['unitMm', 'unitCm'], id => setUnit(id === 'unitMm' ? 'mm' : 'cm'));
  function setUnit(unit) {
    state.unit = unit; checkUnit(unit === 'mm' ? 'unitMm' : 'unitCm');
    document.querySelectorAll('.sizeUnit').forEach(e => { e.textContent = unit; });
    try { localStorage.setItem('pyram3d.unit', unit); } catch (e) { /* preference only */ }
    if (state.anchor === 'width' && state.anchorMm > 0) $('outW').value = fmtLen(state.anchorMm);
    if (state.anchor === 'height' && state.anchorMm > 0) $('outH').value = fmtLen(state.anchorMm);
    if (!state.locked && state.heightTargetMm > 0) $('outH').value = fmtLen(state.heightTargetMm);
    schedule();
  }
  function setShape(shape) {
    state.shape = shape;
    checkShape(shape === 'triangle' ? 'shapeTri' : 'shapeSq');
    drawLegend(); schedule();
  }
  const checkShape = radios(['shapeTri', 'shapeSq'], id => setShape(id === 'shapeTri' ? 'triangle' : 'square'));
  function setMode(mode) {
    state.mode = mode;
    checkMode(mode === 'plate' ? 'modePlate' : 'modePieces');
    $('piecesNote').hidden = $('gapOpts').hidden = mode !== 'pieces';
    $('plateNote').hidden = $('plateOpts').hidden = mode !== 'plate';
    schedule();
  }
  const checkMode = radios(['modePlate', 'modePieces'], id => setMode(id === 'modePlate' ? 'plate' : 'pieces'));

  // ---------- image ----------
  function demoImage() {
    const w = 480, h = 320, c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    for (let x = 0; x < w; x++) {
      const grad = g.createLinearGradient(0, 0, 0, h - 40);
      const hue = x / w * 360;
      grad.addColorStop(0, `hsl(${hue},100%,88%)`); grad.addColorStop(0.5, `hsl(${hue},100%,50%)`); grad.addColorStop(1, `hsl(${hue},100%,12%)`);
      g.fillStyle = grad; g.fillRect(x, 0, 1, h - 40);
    }
    const grey = g.createLinearGradient(0, 0, w, 0); grey.addColorStop(0, '#000'); grey.addColorStop(1, '#fff');
    g.fillStyle = grey; g.fillRect(0, h - 40, w, 40);
    g.fillStyle = '#000'; g.fillRect(0, 0, 50, 50);
    return g.getImageData(0, 0, w, h);
  }
  function setImage(imageData, name) {
    state.img = imageData; state.imgId++; state.name = name;
    $('imgInfo').textContent = `${name} · ${imageData.width} × ${imageData.height} px`;
    $('columns').value = 48; if (!state.locked) setLock(true); setText('rowsNote', '');
    schedule();
  }
  // full-size canvas of an image, kept for the image last asked for (preview and export PNG)
  let canvasCache = { img: null, canvas: null };
  function imageCanvas(img) {
    if (canvasCache.img !== img) {
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').putImageData(img, 0, 0);
      canvasCache = { img, canvas: c };
    }
    return canvasCache.canvas;
  }
  // only the newest pick may set the image, however long an older one takes to decode
  let loadSeq = 0;
  $('file').addEventListener('change', async e => {
    const f = e.target.files[0], id = ++loadSeq, fail = msg => { if (id === loadSeq) $('imgErr').textContent = msg; };
    e.target.value = ''; // picking the same file again fires change again
    $('imgErr').textContent = '';
    if (!f) return;
    if (f.size > MAX_FILE_MIB * 1024 * 1024) return fail(`Images must be ${MAX_FILE_MIB} MiB or smaller.`);
    let bmp;
    try {
      const head = new Uint8Array(await f.slice(0, 4).arrayBuffer());
      const png = head[0] === 0x89 && head[1] === 0x50, jpg = head[0] === 0xff && head[1] === 0xd8;
      if (!png && !jpg) return fail('This file is not a PNG or JPEG image.');
      bmp = await createImageBitmap(f, { imageOrientation: 'from-image', colorSpaceConversion: 'default' });
      if (bmp.width * bmp.height > MAX_PIXELS || bmp.width > MAX_SIDE || bmp.height > MAX_SIDE)
        return fail(`Images can have at most ${nf(MAX_PIXELS)} pixels and ${nf(MAX_SIDE)} pixels per side.`);
      if (id !== loadSeq) return;
      const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
      const g = c.getContext('2d', { colorSpace: 'srgb' }); g.drawImage(bmp, 0, 0);
      setImage(g.getImageData(0, 0, c.width, c.height), f.name.replace(/\.[^.]+$/, ''));
    } catch (err) { fail('The image could not be read. It may be damaged.'); }
    finally { if (bmp) bmp.close(); }
  });

  // ---------- generation ----------
  let timer = 0;
  // until the debounced build has run, the last model no longer matches the fields, so it cannot be exported
  function schedule() { clearTimeout(timer); state.valid = false; syncExport(); timer = setTimeout(build, 120); }
  function syncExport() { $('export').disabled = !state.valid || state.exporting; }

  // grid errors from the core, in words; width and height values are shown in the display unit
  function gridMessage(e, pitch) {
    const f = fields.pitch;
    if (e.code === 'positive') return 'Enter a number greater than 0.';
    if (e.code === 'pitchRange') {
      const along = e.along, what = e.id === 'width' ? 'columns' : 'rows';
      return `With ${along} ${what} each cell would be ${nf(e.each)} mm, but cells must be ${f.min} to ${f.max} mm. Enter ${txtLen(along * f.min)} to ${txtLen(along * f.max)} ${state.unit}, or change the grid.`;
    }
    return `With ${nf(pitch)} mm cells this height needs ${e.n} rows, but rows must be 1 to ${P.MAX_GRID}. Enter ${txtLen(pitch)} to ${txtLen(P.MAX_GRID * pitch)} ${state.unit}.`;
  }

  // reads and checks the fields, and writes back the values that follow from them (derived rows, sizes, scaled heights)
  function readSettings() {
    const errs = [], err = (id, msg) => errs.push({ id, msg }), field = id => { const m = checkField(id); if (m) err(id, m); return !m; };
    const valueIf = (ok, id) => ok ? Math.round(num(id)) : NaN;
    const heightsOk = ['hMin', 'hMax', 'alpha'].map(field).every(Boolean);
    if (heightsOk && num('hMax') < num('hMin')) err('hMax', 'The tallest tip must be at least the lowest tip.');
    const req = { x: 0, y: 0, width: state.img.width, height: state.img.height };
    const fromHeight = !state.locked && state.heightTargetMm !== null, manualRows = !state.locked && !fromHeight;
    const columns = valueIf(field('columns'), 'columns');
    const grid = P.resolveGrid({
      columns, rows: manualRows ? valueIf(field('rows'), 'rows') : NaN, locked: state.locked, heightTargetMm: state.heightTargetMm,
      anchor: state.anchor, anchorMm: state.anchorMm, pitch: state.anchor === 'pitch' && field('pitch') ? num('pitch') : NaN,
      pitchMin: fields.pitch.min, pitchMax: fields.pitch.max, imgW: req.width, imgH: req.height,
    });
    const { rows, pitch } = grid;
    if (grid.error) err(ANCHOR_FIELD[grid.error.id], gridMessage(grid.error, pitch));
    if (!manualRows && Number.isFinite(rows)) $('rows').value = rows;
    const count = columns * rows * P.partsPerCell(state.shape), anchorId = ANCHOR_FIELD[state.anchor];
    let gridOk = Number.isFinite(count);
    if (gridOk && count > LIMIT) { err('columns', `This grid makes ${nf(count)} pyramids. The limit is ${nf(LIMIT)}. Reduce columns or rows.`); gridOk = false; }
    const sized = gridOk && Number.isFinite(pitch);
    if (sized) {
      // the anchored field and the one being typed in keep what the user entered
      const show = (id, v) => { if (anchorId !== id && state.editing !== id) $(id).value = v; };
      show('outW', fmtLen(columns * pitch));
      show('outH', fmtLen(rows * pitch));
      show('pitch', round2(pitch));
      if (state.mode === 'plate' && Math.max(columns, rows) * pitch > MAX_PLATE) err(anchorId, `A plate can be at most ${nf(MAX_PLATE)} mm on each side. Make the output smaller, or print as Loose pieces.`);
    }
    const scales = $('reliefScale').checked, exact = sized && heightsOk && scales;
    // tips keep their proportion to the cell: a new cell size rescales the heights
    if (exact) for (const id of ['hMin', 'hMax']) {
      if (!(id in state.hRatio)) state.hRatio[id] = num(id) / pitch;
      else $(id).value = round2(state.hRatio[id] * pitch);
    }
    // geometry uses the exact scaled heights, so the limits are checked on them; the fields show them rounded
    const hMin = exact ? state.hRatio.hMin * pitch : num('hMin'), hMax = exact ? state.hRatio.hMax * pitch : num('hMax');
    if (exact && hMin < MIN_TIP) err('hMin', `With ${nf(pitch)} mm cells the lowest tip scales below ${MIN_TIP} mm. Raise the lowest tip or the cell size.`);
    if (exact && hMax > fields.hMax.max) err('hMax', `With ${nf(pitch)} mm cells the tallest tip scales above ${fields.hMax.max} mm. Lower the tallest tip or the cell size.`);
    setText('reliefMm', !sized ? '' : scales
      ? `Tips keep their proportion to the cell when the output size changes: the tallest is ${nf(hMax / pitch)} × the cell size.`
      : 'Heights stay the same when the output size changes.');
    const crop = gridOk ? P.effectiveCrop(req, columns, rows) : null;
    if (crop && (crop.width < 1 || crop.height < 1)) err('columns', 'The picture has too few pixels for this grid. Use fewer columns or rows.');
    for (const id of state.mode === 'pieces' ? ['pieceGap', 'bed'] : ['plate', 'bed']) field(id);
    // the plate field is hidden for loose pieces; the sidecar then records its default, which is always valid
    const plate = checkField('plate') ? +$('plate').defaultValue : num('plate');
    const hex = $('bg').value, bg = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
    return {
      errs, columns, rows, count, crop, req, mode: state.mode, gap: num('pieceGap'), bed: num('bed'),
      rowsFollowCrop: state.locked, sizeAnchor: state.anchor, scaleWithSize: scales,
      s: { shape: state.shape, pitch, plate, hMin, hMax, alpha: num('alpha') / 100, invert: $('invert').checked, bg },
    };
  }

  // ---------- errors: next to the field, summarised above Export ----------
  const ERR_FIELDS = ['columns', 'rows', 'outW', 'outH', 'pitch', 'hMin', 'hMax', 'alpha', 'plate', 'pieceGap', 'bed'];
  for (const id of ERR_FIELDS) {
    const row = $(id).closest('.row'), box = document.createElement('div');
    const warn = document.createElement('div');
    box.className = 'err'; box.id = 'err-' + id; warn.id = 'warn-' + id; row.after(box, warn);
    const sync = () => { box.hidden = warn.hidden = row.hidden; };
    new MutationObserver(sync).observe(row, { attributes: true, attributeFilter: ['hidden'] }); sync();
    $(id).setAttribute('aria-describedby', [$(id).getAttribute('aria-describedby'), box.id].filter(Boolean).join(' '));
  }
  let summaryKey = '';
  function showErrors(errs) {
    for (const id of ERR_FIELDS) {
      const mine = errs.filter(e => e.id === id).map(e => e.msg).join(' ');
      setText('err-' + id, mine);
      if (mine) $(id).setAttribute('aria-invalid', 'true'); else $(id).removeAttribute('aria-invalid');
    }
    const ids = ERR_FIELDS.filter(id => errs.some(e => e.id === id)), key = ids.join('|');
    $('view').classList.toggle('stale', ids.length > 0); $('staleBadge').hidden = !ids.length;
    if (key === summaryKey) return;
    summaryKey = key;
    const box = $('exportSummary'); box.textContent = '';
    if (!ids.length) return;
    box.append(`Fix ${ids.length === 1 ? 'this' : `these ${ids.length}`} to export: `, ...jumpList(ids.map(id => ({ id }))));
  }
  // comma-separated buttons named after each field's label; a click opens its section and focuses the field
  function jumpList(items) {
    return items.flatMap(({ id, title }, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'jump';
      b.textContent = $(id).labels[0].textContent; if (title) b.title = title; b.onclick = () => focusField(id);
      return i ? [', ', b] : [b];
    });
  }

  // rewriting live regions with unchanged text makes screen readers announce it again
  function setText(id, text) { if ($(id).textContent !== text) $(id).textContent = text; }

  function build() {
    if (!state.img) return;
    const r = readSettings();
    if (!r.errs.length && r.mode === 'pieces') {
      r.batches = P.pieceBatches(r.s, r.columns, r.rows, r.gap, r.bed);
      if (!r.batches) r.errs.push({ id: 'bed', msg: 'A single cell with its gap is larger than the printer bed.' });
    }
    showErrors(r.errs);
    if (r.errs.length) { state.valid = false; syncExport(); return; }
    if (state.lastMs > 300) $('busy').textContent = 'Building…';
    setTimeout(() => {
      const t0 = performance.now();
      const key = [state.imgId, r.crop.x, r.crop.y, r.crop.width, r.crop.height, r.columns, r.rows, r.s.shape, r.s.bg].join('|');
      if (key !== state.sampleKey) { state.linear = P.sample(state.img, r.crop, r.columns, r.rows, r.s.shape, r.s.bg); state.sampleKey = key; }
      const { enc, hsl } = P.colours(state.linear);
      const mesh = r.mode === 'pieces' ? P.buildPieces(r.s, r.columns, r.rows, i => hsl[i], 0) : P.buildMesh(r.s, r.columns, r.rows, i => hsl[i]);
      const ms = performance.now() - t0; state.lastMs = ms;
      state.snap = { r, mesh, hsl, img: state.img, name: state.name }; state.valid = true; syncExport();
      showMesh(mesh, r); drawProfile(r); drawSource(r); drawDiag(r, enc); stats(r, mesh, ms); warnings(r);
      $('busy').textContent = '';
    }, 0);
  }

  function showMesh(mesh, r) {
    const [W, H] = sizeMm(r), first = !meshObj.geometry.attributes.position;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
    g.computeVertexNormals();
    meshObj.geometry.dispose(); meshObj.geometry = g;
    meshObj.position.set(-W / 2, -H / 2, 0);
    const changed = Math.abs(modelSize[0] - W) > 1e-6 || Math.abs(modelSize[1] - H) > 1e-6;
    modelSize = [W, H, thickness(r)];
    updateLight();
    if (first || changed) resetCamera(false);
  }

  function stats(r, mesh, ms) {
    const [W, H] = sizeMm(r);
    $('sCount').textContent = nf(r.count);
    $('sRelief').textContent = `${nf(r.s.hMin)} – ${nf(r.s.hMax)} mm`;
    $('sSize').textContent = `${txtLen(W)} × ${txtLen(H)} ${state.unit}`;
    $('sizeLock').setAttribute('aria-label', `Link width and height to the picture's proportions (${state.locked ? 'linked' : 'not linked'})`);
    $('sCell').textContent = `${nf(r.s.pitch)} mm`;
    $('sThick').textContent = `${nf(thickness(r))} mm`;
    $('sBatchLabel').hidden = $('sBatch').hidden = r.mode !== 'pieces';
    if (r.mode === 'pieces') $('sBatch').textContent = nf(r.batches.length);
    setText('export', r.mode === 'pieces' && r.batches.length > 1 ? `Export ${r.batches.length} batches (ZIP)` : 'Export STL');
    $('sTris').textContent = nf(mesh.triangles);
    $('sTime').textContent = `${Math.round(ms)} ms`;
  }
  const thickness = r => (r.mode === 'pieces' ? 0 : r.s.plate) + r.s.hMax;

  let warnKey = '';
  function warnings(r) {
    const [W, H] = sizeMm(r), out = [];
    if (r.mode === 'plate' && (W > r.bed || H > r.bed))
      out.push({ id: 'bed', msg: `The plate (${nf(W)} × ${nf(H)} mm) is larger than your printer bed (${nf(r.bed)} × ${nf(r.bed)} mm).`, fix: ['Print as Loose pieces', () => setMode('pieces')] });
    if (r.mode === 'pieces' && r.s.hMin < 1) out.push({ id: 'hMin', msg: 'Pieces lower than 1 mm are hard to pick up and glue. Consider a higher lowest tip.' });
    if (r.s.hMax > 1.5 * r.s.pitch) out.push({ id: 'hMax', msg: 'Tips taller than 1.5 × the cell size may break. Consider a lower tallest tip.' });
    if (r.s.pitch < 2 && r.s.alpha > 0.9) out.push({ id: 'alpha', msg: 'Small cells with strong tip displacement may print poorly.' });
    const key = out.map(w => w.msg).join('|');
    if (key === warnKey) return;
    warnKey = key;
    const render = w => {
      const p = document.createElement('p'); p.className = 'warn'; p.textContent = '⚠ ' + w.msg;
      if (w.fix) { const b = document.createElement('button'); b.type = 'button'; b.className = 'fix'; b.textContent = w.fix[0]; b.onclick = w.fix[1]; p.append(' ', b); }
      return p;
    };
    for (const id of ERR_FIELDS) $('warn-' + id).replaceChildren(...out.filter(w => w.id === id).map(render));
    const summary = document.createElement('p'); summary.className = 'warn';
    if (out.length) summary.append(`⚠ ${out.length === 1 ? '1 warning' : out.length + ' warnings'}: `, ...jumpList(out.map(w => ({ id: w.id, title: w.msg }))));
    $('warnings').replaceChildren(...(out.length ? [summary] : []));
  }

  // ---------- 2D views ----------
  // side view of a lowest and a tallest pyramid on their cells, to scale
  function drawProfile(r) {
    const p = r.s.pitch, t = r.mode === 'plate' ? r.s.plate : 0, lo = r.s.hMin, hi = r.s.hMax;
    const k = Math.min(74 / (t + hi), 80 / p), base = 96, x0 = 30, w = p * k, gap = 16, top = base - t * k;
    const mm = v => `${nf(v)} mm`, x1 = x0 + w + gap, right = x1 + w;
    // each height is written above its own apex, the cell width under a dimension line with end ticks
    const tip = (x, h) => `<polygon class="tip" points="${x},${top} ${x + w / 2},${top - h * k} ${x + w},${top}"/>`
      + `<text x="${x + w / 2}" y="${top - h * k - 5}" text-anchor="middle">${mm(h)}</text>`;
    const dy = base + 8, tick = x => `<line class="dim" x1="${x}" y1="${dy - 4}" x2="${x}" y2="${dy + 4}"/>`;
    $('profile').innerHTML = (t ? `<rect class="plate" x="${x0}" y="${top}" width="${right - x0}" height="${t * k}"/>`
        + `<text class="name" x="${right + 6}" y="${top + t * k / 2 + 4}">plate ${mm(t)}</text>` : '')
      + tip(x0, lo) + tip(x1, hi)
      + `<line class="dim" x1="${x0}" y1="${dy}" x2="${x0 + w}" y2="${dy}"/>` + tick(x0) + tick(x0 + w)
      + `<text class="name" x="${x0 + w / 2}" y="${dy + 16}" text-anchor="middle">cell ${mm(p)}</text>`;
    $('profile').setAttribute('aria-label', `Side view to scale: cell ${mm(p)}, lowest tip ${mm(lo)}, tallest tip ${mm(hi)}${t ? `, plate ${mm(t)}` : ''}.`);
  }
  function drawSource(r) {
    const c = $('src'), img = state.img, scale = Math.min(1, PREVIEW_W / img.width);
    c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.drawImage(imageCanvas(img), 0, 0, c.width, c.height);
    const k = r.crop, x = k.x * scale, y = k.y * scale, w = k.width * scale, h = k.height * scale;
    g.fillStyle = 'rgba(0,0,0,0.55)';
    g.fillRect(0, 0, c.width, y); g.fillRect(0, y + h, c.width, c.height - y - h); g.fillRect(0, y, x, h); g.fillRect(x + w, y, c.width - x - w, h);
    g.strokeStyle = '#f5a524'; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, w - 2, h - 2);
  }
  function drawDiag(r, enc) {
    const c = $('diag'), cell = Math.max(2, Math.floor(PREVIEW_W / Math.max(r.columns, r.rows)));
    c.width = r.columns * cell; c.height = r.rows * cell;
    const g = c.getContext('2d'), per = P.partsPerCell(r.s.shape);
    const col = i => `rgb(${[0, 1, 2].map(k => Math.round(enc[3 * i + k] * 255)).join(',')})`;
    for (let row = 0; row < r.rows; row++) for (let cc = 0; cc < r.columns; cc++) {
      const x = cc * cell, y = (r.rows - 1 - row) * cell, i = (row * r.columns + cc) * per;
      if (per === 1) { g.fillStyle = col(i); g.fillRect(x, y, cell, cell); continue; }
      g.fillStyle = col(i); g.beginPath(); g.moveTo(x, y + cell); g.lineTo(x + cell, y + cell); g.lineTo(x, y); g.closePath(); g.fill();
      g.fillStyle = col(i + 1); g.beginPath(); g.moveTo(x + cell, y); g.lineTo(x, y); g.lineTo(x + cell, y + cell); g.closePath(); g.fill();
    }
  }
  function drawLegend() {
    const sw = (x, y, fill, label, anchor, dy) =>
      `<circle cx="${x}" cy="${y}" r="7" fill="${fill}" stroke="currentColor" stroke-width="1"/><text x="${x}" y="${y + dy}" text-anchor="${anchor}">${label}</text>`;
    const neutral = (x, y) => `<circle cx="${x}" cy="${y}" r="5" fill="#888"/><text x="${x}" y="${y + 18}" text-anchor="middle">Neutral</text>`;
    let svg;
    if (state.shape === 'square') {
      svg = `<svg viewBox="0 0 260 170" role="img" aria-label="Square legend: red top left, yellow top right, cyan bottom right, blue bottom left, neutral centre">
        <rect x="70" y="25" width="120" height="120" fill="none" stroke="currentColor"/>
        ${sw(70, 25, '#f00', 'Red', 'end', -10)}${sw(190, 25, '#ff0', 'Yellow', 'start', -10)}
        ${sw(190, 145, '#0ff', 'Cyan', 'start', 20)}${sw(70, 145, '#00f', 'Blue', 'end', 20)}${neutral(130, 85)}</svg>`;
    } else {
      svg = `<svg viewBox="0 0 280 175" role="img" aria-label="Triangle legend. Lower-left half: red bottom left, green bottom right, blue top left. Upper-right half: red top right, green top left, blue bottom right. Neutral at centres.">
        <polygon points="20,135 120,135 20,35" fill="none" stroke="currentColor"/>
        ${sw(20, 135, '#f00', 'Red', 'start', 20)}${sw(120, 135, '#0f0', 'Green', 'middle', 20)}${sw(20, 35, '#00f', 'Blue', 'start', -11)}${neutral(53, 102)}
        <text x="20" y="170" text-anchor="start">Lower-left half</text>
        <polygon points="260,35 160,35 260,135" fill="none" stroke="currentColor"/>
        ${sw(260, 35, '#f00', 'Red', 'end', -11)}${sw(160, 35, '#0f0', 'Green', 'middle', -11)}${sw(260, 135, '#00f', 'Blue', 'end', 20)}${neutral(227, 68)}
        <text x="260" y="170" text-anchor="end">Upper-right half</text></svg>`;
    }
    $('legend').innerHTML = svg;
    $('legend').style.color = 'var(--muted)';
  }

  // ---------- export (TA-09 shape, prototype) ----------
  const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');  // minimal ZIP writer (stored, no compression): one download instead of two per batch
  const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
  const crc32 = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
  function zip(entries) {
    const utf8 = new TextEncoder(), parts = [], dir = [], d = new Date();
    const time = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, date = (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate();
    let off = 0;
    for (const [name, data] of entries) {
      const n = utf8.encode(name), crc = crc32(data), h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(10, time, true); h.setUint16(12, date, true);
      h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, n.length, true);
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(12, time, true); c.setUint16(14, date, true);
      c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, n.length, true); c.setUint32(42, off, true);
      parts.push(h, n, data); dir.push(c, n); off += 30 + n.length + data.length;
    }
    const size = dir.reduce((a, x) => a + x.byteLength, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, entries.length, true); e.setUint16(10, entries.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...dir, e], { type: 'application/zip' });
  }
  function download(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const sha256 = async data => hex(await crypto.subtle.digest('SHA-256', data));
  // TA-09 sidecar for one STL, from the build snapshot only
  async function sidecar(snap, batch, buf, mesh, pyramids, pngHash) {
    const { r, img } = snap, b = P.bounds(mesh);
    return {
      schemaVersion: '1.0', format: 'STL_BINARY', units: 'mm', applicationVersion: VERSION, exportedAtUtc: new Date().toISOString(),
      sourceSha256: pngHash, meshSha256: await sha256(buf),
      boundsMm: { min: b.min, max: b.max }, pyramidCount: pyramids, triangleCount: mesh.triangles,
      project: {
        schemaVersion: '1.0', mappingVersion: 'PYRAMID_MAPPING_V1',
        source: { path: 'source.png', sha256: pngHash, width: img.width, height: img.height },
        crop: r.crop, requestedCrop: r.req, rowsFollowCrop: r.rowsFollowCrop, backgroundSrgb: r.s.bg,
        grid: { columns: r.columns, rows: r.rows, pitchMm: r.s.pitch, sizeAnchor: r.sizeAnchor }, shape: r.s.shape,
        presets: P.PRESETS,
        height: { minMm: r.s.hMin, maxMm: r.s.hMax, invert: r.s.invert, scaleWithSize: r.scaleWithSize }, plateThicknessMm: r.s.plate, tipDisplacement: r.s.alpha,
        print: r.mode === 'pieces'
          ? { mode: 'pieces', bedMm: r.bed, gapMm: r.gap, batch: { columnStart: batch.c0, rowStart: batch.r0, columnEnd: batch.c1, rowEnd: batch.r1 } }
          : { mode: 'plate', bedMm: r.bed },
      },
    };
  }
  // validates every batch, then writes them all; returns the message to show
  async function exportSnapshot(snap) {
    const { r, name: base } = snap, per = P.partsPerCell(r.s.shape);
    // one STL per batch; the plate is a single batch whose mesh is already built
    const batches = r.mode === 'pieces' ? r.batches : [null];
    const across = batches.filter(b => b && b.r0 === batches[0].r0).length;
    const png = await new Promise(res => imageCanvas(snap.img).toBlob(res, 'image/png'));
    if (!png) throw new Error('png');
    const pngHash = await sha256(await png.arrayBuffer());
    const files = [];
    for (let i = 0; i < batches.length; i++) {
      $('exportMsg').textContent = batches.length > 1 ? `Validating batch ${i + 1} of ${batches.length}…` : 'Validating…';
      await new Promise(res => setTimeout(res, 0));
      const b = batches[i], mesh = b ? P.buildPieces(r.s, r.columns, r.rows, k => snap.hsl[k], r.gap, b) : snap.mesh;
      const bad = P.validate(mesh);
      if (bad) return `The model failed the ${bad} check, so it was not exported. Please report this problem.`;
      const buf = P.stl(mesh, VERSION), pyramids = b ? (b.c1 - b.c0) * (b.r1 - b.r0) * per : r.count;
      const name = !b ? base : batches.length === 1 ? base + '_pieces' : `${base}_pieces_r${Math.floor(i / across) + 1}c${i % across + 1}`;
      files.push([name, buf, await sidecar(snap, b, buf, mesh, pyramids, pngHash)]);
    }
    // all batches passed validation before anything is written (TA-09 pairs)
    const json = meta => new TextEncoder().encode(JSON.stringify(meta, null, 2));
    const mib = NUM.format(Math.round(files.reduce((a, f) => a + f[1].byteLength, 0) / 104857.6) / 10);
    if (files.length === 1) {
      const [name, buf, meta] = files[0];
      download(new Blob([buf], { type: 'model/stl' }), name + '.stl');
      download(new Blob([json(meta)], { type: 'application/json' }), name + '.settings.json');
      return `Exported ${name}.stl (${mib} MiB) and ${name}.settings.json`;
    }
    const archive = base + '_pieces.zip';
    download(zip(files.flatMap(([name, buf, meta]) => [[name + '.stl', new Uint8Array(buf)], [name + '.settings.json', json(meta)]])), archive);
    return `Exported ${archive} with ${files.length} batches (${mib} MiB of STL): r = batch row from the top, c = batch column from the left.`;
  }
  $('export').onclick = async () => {
    if (!state.valid || state.exporting) return;
    state.exporting = true; syncExport();
    try { $('exportMsg').textContent = await exportSnapshot(state.snap); }
    catch (e) { $('exportMsg').textContent = 'The export could not be written. Try again, or reload the page.'; console.error(e); }
    finally { state.exporting = false; syncExport(); }
  };

  // theme: System follows prefers-color-scheme, Light and Dark override it (per-browser preference)
  const THEMES = { themeSystem: '', themeLight: 'light', themeDark: 'dark' };
  const checkTheme = radios(Object.keys(THEMES), id => setTheme(THEMES[id]));
  function setTheme(t) {
    if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
    checkTheme(Object.keys(THEMES).find(id => THEMES[id] === t));
    try { if (t) localStorage.setItem('pyram3d.theme', t); else localStorage.removeItem('pyram3d.theme'); } catch (e) { /* preference only */ }
    themeBackground();
  }
  setTheme(document.documentElement.dataset.theme || '');

  drawLegend();
  try { const u = localStorage.getItem('pyram3d.unit'); if (UNITS[u]) setUnit(u); } catch (e) { /* default mm */ }
  setImage(demoImage(), 'demo');
})();
