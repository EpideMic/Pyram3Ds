/** Browser tests: the built app, from loading to exported files (docs/06 T-04, T-23, T-27, T-30 in part). */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { expect, test, type Download, type Page } from '@playwright/test';

const fixture = (name: string) => join(import.meta.dirname, '..', 'fixtures', name);

/** Opens a collapsed settings section by its heading. */
const open = async (page: Page, section: string) => {
  const details = page.locator('details.section', { has: page.getByRole('heading', { name: section, exact: true }) });
  if ((await details.getAttribute('open')) === null) await details.locator('summary').click();
};
const ready = (page: Page) => expect(page.locator('#export')).toBeEnabled();
const downloads = async (page: Page, n: number, action: () => Promise<void>) => {
  const got: Download[] = [];
  const all = new Promise<void>(res => page.on('download', d => { got.push(d); if (got.length === n) res(); }));
  await action();
  await all;
  return got;
};
const bytes = async (d: Download) => readFileSync((await d.path())!);

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await ready(page);
});

test('builds the demo image with the default settings (TA-12)', async ({ page }) => {
  await expect(page.locator('#imgInfo')).toHaveText('demo · 480 × 320 px');
  await expect(page.locator('#sSize')).toHaveText('144 × 96 mm');
  await expect(page.locator('#sCell')).toHaveText('3 mm');
  await expect(page.locator('#sCount')).toHaveText('3,072');
  await expect(page.locator('#view canvas')).toBeVisible();
});

test('exports an STL with a matching settings file', async ({ page }) => {
  const [stl, json] = await downloads(page, 2, () => page.locator('#export').click());
  expect(stl.suggestedFilename()).toBe('demo.stl');
  expect(json.suggestedFilename()).toBe('demo.settings.json');
  const buf = await bytes(stl), meta = JSON.parse((await bytes(json)).toString('utf8'));
  const triangles = buf.readUInt32LE(80);
  expect(buf.length).toBe(84 + 50 * triangles);
  expect(buf.subarray(0, 8).toString('latin1')).toBe('Pyram3D ');
  expect(meta.triangleCount).toBe(triangles);
  expect(meta.meshSha256).toBe(createHash('sha256').update(buf).digest('hex'));
  expect(meta.project.grid).toMatchObject({ columns: 48, rows: 32, pitchMm: 3, sizeAnchor: 'width' });
  expect(meta.pyramidCount).toBe(3072);
  await expect(page.locator('#exportMsg')).toContainText('Exported demo.stl');
});

test('loads a PNG and rejects a file that is not an image', async ({ page }) => {
  await page.locator('#file').setInputFiles(fixture('hues-6x4.png'));
  await expect(page.locator('#imgInfo')).toHaveText('hues-6x4 · 6 × 4 px');
  await ready(page);
  await page.locator('#file').setInputFiles(fixture('not-an-image.png'));
  await expect(page.locator('#imgErr')).toHaveText('This file is not a PNG or JPEG image.');
  await expect(page.locator('#imgInfo')).toHaveText('hues-6x4 · 6 × 4 px');
});

test('width, height and cell size follow the anchor (UX-17)', async ({ page }) => {
  await open(page, 'Output size');
  await page.locator('#outW').fill('288');
  await expect(page.locator('#pitch')).toHaveValue('6');
  await expect(page.locator('#outH')).toHaveValue('192');
  await open(page, 'Detail');
  await page.locator('#columns').fill('96');
  await expect(page.locator('#pitch')).toHaveValue('3');
  await expect(page.locator('#outW')).toHaveValue('288');
  await page.getByRole('radio', { name: 'cm' }).click();
  await expect(page.locator('#outW')).toHaveValue('28.8');
  await expect(page.locator('#sSize')).toHaveText('28.8 × 19.2 cm');
});

test('a value typed just before clicking Export is exported', async ({ page }) => {
  await open(page, 'Output size');
  await page.locator('#outW').fill('240');
  await ready(page);
  const [, json] = await downloads(page, 2, () => page.locator('#export').click());
  expect(JSON.parse((await bytes(json)).toString('utf8')).project.grid.pitchMm).toBe(5);
});

test('an invalid field shows its error, marks the preview and blocks export (UX-09)', async ({ page }) => {
  await open(page, 'Detail');
  await page.locator('#columns').fill('0');
  await expect(page.locator('#err-columns')).toHaveText('Enter a value from 1 to 500.');
  await expect(page.locator('#columns')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#staleBadge')).toBeVisible();
  await expect(page.locator('#export')).toBeDisabled();
  await expect(page.locator('#exportSummary')).toContainText('Fix this to export: Columns');
  await page.locator('#columns').fill('48');
  await ready(page);
  await expect(page.locator('#staleBadge')).toBeHidden();
});

test('loose pieces too large for the bed export as a ZIP of batches', async ({ page }) => {
  await open(page, 'Printer');
  await page.getByRole('radio', { name: 'Loose pieces' }).click();
  await page.locator('#bed').fill('60');
  await expect(page.locator('#export')).toHaveText(/^Export \d+ batches \(ZIP\)$/);
  await ready(page);
  const [zip] = await downloads(page, 1, () => page.locator('#export').click());
  expect(zip.suggestedFilename()).toBe('demo_pieces.zip');
  const buf = await bytes(zip);
  expect(buf.readUInt32LE(0)).toBe(0x04034b50);
  expect(buf.toString('latin1')).toContain('demo_pieces_r1c1.stl');
});

test('switching shape changes the pyramid count and the legend (UX-03, UX-06)', async ({ page }) => {
  await open(page, 'Shape');
  await page.getByRole('radio', { name: 'Square' }).click();
  await expect(page.locator('#sCount')).toHaveText('1,536');
  await page.getByRole('button', { name: 'How colours move the tips' }).hover();
  await expect(page.locator('#legend svg')).toHaveAttribute('aria-label', /^Square legend/);
});

test('makes no requests to other hosts (NF-05)', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin, foreign: string[] = [];
  page.on('request', r => { if (!r.url().startsWith(origin) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) foreign.push(r.url()); });
  await page.reload();
  await ready(page);
  await downloads(page, 2, () => page.locator('#export').click());
  expect(foreign).toEqual([]);
});
