/** The settings panel without the page (docs/02 UX-09, UX-14, UX-17, UX-18; docs/04 TA-12, TA-13). */
import { describe, expect, it } from 'vitest';
import * as A from '../../src/app/settings';
import type { Form, SizeState } from '../../src/app/settings';

const nf = (v: number) => String(Math.round(v * 100) / 100);
/** The page as it loads: the demo image (480 × 320 px) and the TA-12 defaults. */
const form = (values: Record<string, string> = {}, extra: Partial<Form> = {}): Form => ({
  values: {
    columns: '48', rows: '32', outW: '144', outH: '96', pitch: '3', plate: '1.2', hMin: '0.8', hMax: '4', alpha: '95',
    pieceGap: '1', bed: '220', az: '315', el: '45', li: '80', ...values,
  },
  editing: '', plateDefault: 1.2, shape: 'triangle', mode: 'plate', scaleWithSize: true, invert: true, bgHex: '#ffffff',
  imgW: 480, imgH: 320, ...extra,
});
const size = (extra: Partial<SizeState> = {}): SizeState => ({ ...A.initialSize(), ...extra });
const derive = (f: Form, s: SizeState) => A.deriveSettings(f, s, nf);
const errIds = (d: A.Derived) => d.settings.errs.map(e => e.id);

describe('fields (UX-09, TA-13)', () => {
  it('checks numbers and limits', () => {
    expect(A.checkField('columns', '48')).toBeNull();
    expect(A.checkField('columns', '0')).toBe('Enter a value from 1 to 500.');
    expect(A.checkField('pitch', 'abc')).toBe('Enter a number.');
    expect(A.checkField('plate', '1,2')).toBeNull();
    expect(A.checkField('alpha', '99')).toBe('Enter a value from 0 to 98 %.');
  });
  it('rounds to the step', () => {
    expect(A.snapToStep('plate', '1.23')).toBe('1.2');
    expect(A.snapToStep('plate', '1.2')).toBeNull();
    expect(A.snapToStep('az', '20')).toBe('15');
    expect(A.snapToStep('pitch', 'x')).toBeNull();
  });
});

describe('derived settings (TA-12)', () => {
  it('builds the defaults', () => {
    const d = derive(form(), size());
    expect(d.settings.errs).toEqual([]);
    expect(d.settings).toMatchObject({ columns: 48, rows: 32, count: 3072, rowsFollowCrop: true, sizeAnchor: 'width' });
    expect(d.settings.s).toMatchObject({ shape: 'triangle', pitch: 3, plate: 1.2, hMin: 0.8, hMax: 4, alpha: 0.95, invert: true, bg: [1, 1, 1] });
    expect(d.settings.crop).toEqual({ x: 0, y: 0, width: 480, height: 320 });
    // the anchored width keeps what the user typed; the others follow
    expect(d.show).toEqual({ rows: '32', outH: '96', pitch: '3' });
    expect(d.hRatio).toEqual({ hMin: 0.8 / 3, hMax: 4 / 3 });
    expect(d.reliefNote).toContain('the tallest is 1.33 × the cell size');
  });
  it('reports field errors next to their field', () => {
    expect(errIds(derive(form({ columns: '0' }), size()))).toEqual(['columns']);
    expect(derive(form({ hMin: '5' }), size()).settings.errs).toEqual([{ id: 'hMax', msg: 'The tallest tip must be at least the lowest tip.' }]);
    const many = derive(form({ columns: '400' }), size({ anchorMm: 1200 }));
    expect(many.settings.errs[0].msg).toBe('This grid makes 213600 pyramids. The limit is 100000. Reduce columns or rows.');
  });
  it('limits a plate to 1000 mm but not loose pieces', () => {
    const big = size({ anchorMm: 1200 });
    expect(derive(form({ columns: '100' }), big).settings.errs.map(e => e.id)).toEqual(['outW']);
    expect(derive(form({ columns: '100' }, { mode: 'pieces' }), big).settings.errs).toEqual([]);
  });
  it('uses the default plate while the hidden plate field is invalid', () => {
    const d = derive(form({ plate: '50' }, { mode: 'pieces' }), size());
    expect(d.settings.errs).toEqual([]);
    expect(d.settings.s.plate).toBe(1.2);
  });
});

describe('output size (UX-14, UX-17)', () => {
  it('keeps the anchored width when columns change', () => {
    const s = A.typedSize(size(), 'outW', '288');
    expect(derive(form({ outW: '288' }), s).show).toMatchObject({ pitch: '6', outH: '192' });
    const d = derive(form({ outW: '288', columns: '96' }), s);
    expect(d.settings.s.pitch).toBe(3);
    expect(d.show.outW).toBeUndefined();
  });
  it('anchors on height while linked', () => {
    const s = A.typedSize(size(), 'outH', '64');
    expect(s).toMatchObject({ anchor: 'height', anchorMm: 64 });
    const d = derive(form({ outH: '64' }), s);
    expect(d.settings.s.pitch).toBe(2);
    expect(d.show).toMatchObject({ outW: '96', rows: '32' });
  });
  it('anchors on the cell size', () => {
    const s = A.typedSize(size(), 'pitch', '5');
    expect(s).toMatchObject({ anchor: 'pitch', anchorMm: 144 });
    expect(derive(form({ pitch: '5' }), s).show).toMatchObject({ outW: '240', outH: '160' });
  });
  it('never rewrites the field being typed in', () => {
    const d = derive(form({ pitch: '5' }, { editing: 'outH' }), A.typedSize(size(), 'pitch', '5'));
    expect(d.show.outH).toBeUndefined();
    expect(d.show.outW).toBe('240');
  });
  it('words a cell size out of range in the display unit', () => {
    const d = derive(form(), size({ unit: 'cm', anchorMm: 10 }));
    expect(d.settings.errs).toEqual([{ id: 'outW', msg: 'With 48 columns each cell would be 0.21 mm, but cells must be 1 to 200 mm. Enter 4.8 to 960 cm, or change the grid.' }]);
  });
  it('switches the display unit', () => {
    const next = A.setUnit(size(), 'cm');
    expect(next.size.unit).toBe('cm');
    expect(next.show).toEqual({ outW: '14.4' });
    expect(derive(form({ outW: '14.4' }), next.size).show).toMatchObject({ outH: '9.6' });
    expect(A.typedSize(next.size, 'outW', '28.8').anchorMm).toBe(288);
  });
  it('tidies a width to two decimals when the field is left', () => {
    const s = A.typedSize(size(), 'outW', '150.456');
    const left = A.leftSize(s, 'outW', '150.456');
    expect(left.text).toBe('150.46');
    expect(left.size.anchorMm).toBe(150.46);
    expect(A.leftSize(s, 'outH', '96.111').size).toBe(s);
    expect(A.leftSize(s, 'outW', '150').text).toBeNull();
  });
  it('unlinking keeps the size and moves a height anchor to the width', () => {
    const last = { columns: 48, rows: 32, pitch: 2 };
    const s = A.lockSize(size({ anchor: 'height', anchorMm: 64 }), false, last);
    expect(s).toMatchObject({ locked: false, anchor: 'width', anchorMm: 96, heightTargetMm: 64 });
    expect(A.lockSize(s, true, last)).toMatchObject({ locked: true, heightTargetMm: null });
    expect(A.lockSize(size(), false, null)).toMatchObject({ locked: false, anchor: 'width', heightTargetMm: null });
  });
  it('an unlinked height sets the rows', () => {
    const s = A.typedSize(A.lockSize(size(), false, { columns: 48, rows: 32, pitch: 3 }), 'outH', '60');
    expect(s).toMatchObject({ anchor: 'width', heightTargetMm: 60 });
    const d = derive(form({ outH: '60' }), s);
    expect(d.settings).toMatchObject({ rows: 20, rowsFollowCrop: false });
    expect(d.settings.crop).toEqual({ x: 0, y: 60, width: 480, height: 200 });
    expect(errIds(derive(form(), A.typedSize(s, 'outH', '3000')))).toEqual(['outH']);
  });
  it('rows typed by hand unlink width and height', () => {
    const s = A.typedRows(size(), { columns: 48, rows: 32, pitch: 3 });
    expect(s).toMatchObject({ locked: false, heightTargetMm: null });
    const d = derive(form({ rows: '10' }), s);
    expect(d.settings.rows).toBe(10);
    expect(d.show.rows).toBeUndefined();
    expect(errIds(derive(form({ rows: '0' }), s))).toEqual(['rows']);
  });
});

describe('tip heights (UX-18)', () => {
  it('scale with the cell size', () => {
    const first = derive(form(), size());
    const s = { ...A.typedSize(size(), 'outW', '288'), hRatio: first.hRatio };
    const d = derive(form({ outW: '288' }), s);
    expect(d.settings.s).toMatchObject({ pitch: 6, hMin: 1.6, hMax: 8 });
    expect(d.show).toMatchObject({ hMin: '1.6', hMax: '8' });
  });
  it('are checked after scaling', () => {
    const s = { ...A.typedSize(size(), 'outW', '48'), hRatio: { hMin: 0.1, hMax: 4 / 3 } };
    expect(derive(form({ outW: '48' }), s).settings.errs).toEqual([{ id: 'hMin', msg: 'With 1 mm cells the lowest tip scales below 0.2 mm. Raise the lowest tip or the cell size.' }]);
  });
  it('stay in mm when scaling is off', () => {
    const d = derive(form({ outW: '288' }, { scaleWithSize: false }), A.typedSize(size(), 'outW', '288'));
    expect(d.settings.s).toMatchObject({ pitch: 6, hMin: 0.8, hMax: 4 });
    expect(d.reliefNote).toBe('Heights stay the same when the output size changes.');
    expect(d.show.hMin).toBeUndefined();
  });
});
