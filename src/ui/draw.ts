/** 2D views: tip side view, source with crop, diagnostic colours and the colour legend. */
import { partsPerCell, type Rect, type Shape } from '../core';

const PREVIEW_W = 560;

export interface ProfileInput {
  pitch: number;
  /** 0 for loose pieces. */
  plate: number;
  hMin: number;
  hMax: number;
}

/** Side view of a lowest and a tallest pyramid on their cells, to scale (UX-18). */
export function drawProfile(el: Element, { pitch: p, plate: t, hMin: lo, hMax: hi }: ProfileInput, nf: (v: number) => string) {
  const k = Math.min(74 / (t + hi), 80 / p), base = 96, x0 = 30, w = p * k, gap = 16, top = base - t * k;
  const mm = (v: number) => `${nf(v)} mm`, x1 = x0 + w + gap, right = x1 + w;
  // each height is written above its own apex, the cell width under a dimension line with end ticks
  const tip = (x: number, h: number) => `<polygon class="tip" points="${x},${top} ${x + w / 2},${top - h * k} ${x + w},${top}"/>`
    + `<text x="${x + w / 2}" y="${top - h * k - 5}" text-anchor="middle">${mm(h)}</text>`;
  const dy = base + 8, tick = (x: number) => `<line class="dim" x1="${x}" y1="${dy - 4}" x2="${x}" y2="${dy + 4}"/>`;
  el.innerHTML = (t ? `<rect class="plate" x="${x0}" y="${top}" width="${right - x0}" height="${t * k}"/>`
      + `<text class="name" x="${right + 6}" y="${top + (t * k) / 2 + 4}">plate ${mm(t)}</text>` : '')
    + tip(x0, lo) + tip(x1, hi)
    + `<line class="dim" x1="${x0}" y1="${dy}" x2="${x0 + w}" y2="${dy}"/>` + tick(x0) + tick(x0 + w)
    + `<text class="name" x="${x0 + w / 2}" y="${dy + 16}" text-anchor="middle">cell ${mm(p)}</text>`;
  el.setAttribute('aria-label', `Side view to scale: cell ${mm(p)}, lowest tip ${mm(lo)}, tallest tip ${mm(hi)}${t ? `, plate ${mm(t)}` : ''}.`);
}

/** The source image, scaled down, with everything outside the effective crop dimmed. */
export function drawSource(c: HTMLCanvasElement, source: HTMLCanvasElement, crop: Rect) {
  const scale = Math.min(1, PREVIEW_W / source.width);
  c.width = Math.round(source.width * scale);
  c.height = Math.round(source.height * scale);
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = true;
  g.drawImage(source, 0, 0, c.width, c.height);
  const x = crop.x * scale, y = crop.y * scale, w = crop.width * scale, h = crop.height * scale;
  g.fillStyle = 'rgba(0,0,0,0.55)';
  g.fillRect(0, 0, c.width, y);
  g.fillRect(0, y + h, c.width, c.height - y - h);
  g.fillRect(0, y, x, h);
  g.fillRect(x + w, y, c.width - x - w, h);
  g.strokeStyle = '#f5a524';
  g.lineWidth = 2;
  g.strokeRect(x + 1, y + 1, w - 2, h - 2);
}

/** Each footprint from above, filled with its averaged colour (UX-02 diagnostic view). */
export function drawDiag(c: HTMLCanvasElement, columns: number, rows: number, shape: Shape, enc: ArrayLike<number>) {
  const cell = Math.max(2, Math.floor(PREVIEW_W / Math.max(columns, rows)));
  c.width = columns * cell;
  c.height = rows * cell;
  const g = c.getContext('2d')!, per = partsPerCell(shape);
  const col = (i: number) => `rgb(${[0, 1, 2].map(k => Math.round(enc[3 * i + k] * 255)).join(',')})`;
  for (let row = 0; row < rows; row++) for (let cc = 0; cc < columns; cc++) {
    const x = cc * cell, y = (rows - 1 - row) * cell, i = (row * columns + cc) * per;
    if (per === 1) {
      g.fillStyle = col(i);
      g.fillRect(x, y, cell, cell);
      continue;
    }
    g.fillStyle = col(i);
    g.beginPath(); g.moveTo(x, y + cell); g.lineTo(x + cell, y + cell); g.lineTo(x, y); g.closePath(); g.fill();
    g.fillStyle = col(i + 1);
    g.beginPath(); g.moveTo(x + cell, y); g.lineTo(x, y); g.lineTo(x + cell, y + cell); g.closePath(); g.fill();
  }
}

/** Legend SVG for the shape (UX-06). */
export function legendSvg(shape: Shape): string {
  const sw = (x: number, y: number, fill: string, label: string, anchor: string, dy: number) =>
    `<circle cx="${x}" cy="${y}" r="7" fill="${fill}" stroke="currentColor" stroke-width="1"/><text x="${x}" y="${y + dy}" text-anchor="${anchor}">${label}</text>`;
  const neutral = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="5" fill="#888"/><text x="${x}" y="${y + 18}" text-anchor="middle">Neutral</text>`;
  if (shape === 'square') {
    return `<svg viewBox="0 0 260 170" role="img" aria-label="Square legend: red top left, yellow top right, cyan bottom right, blue bottom left, neutral centre">
      <rect x="70" y="25" width="120" height="120" fill="none" stroke="currentColor"/>
      ${sw(70, 25, '#f00', 'Red', 'end', -10)}${sw(190, 25, '#ff0', 'Yellow', 'start', -10)}
      ${sw(190, 145, '#0ff', 'Cyan', 'start', 20)}${sw(70, 145, '#00f', 'Blue', 'end', 20)}${neutral(130, 85)}</svg>`;
  }
  return `<svg viewBox="0 0 280 175" role="img" aria-label="Triangle legend. Lower-left half: red bottom left, green bottom right, blue top left. Upper-right half: red top right, green top left, blue bottom right. Neutral at centres.">
      <polygon points="20,135 120,135 20,35" fill="none" stroke="currentColor"/>
      ${sw(20, 135, '#f00', 'Red', 'start', 20)}${sw(120, 135, '#0f0', 'Green', 'middle', 20)}${sw(20, 35, '#00f', 'Blue', 'start', -11)}${neutral(53, 102)}
      <text x="20" y="170" text-anchor="start">Lower-left half</text>
      <polygon points="260,35 160,35 260,135" fill="none" stroke="currentColor"/>
      ${sw(260, 35, '#f00', 'Red', 'end', -11)}${sw(160, 35, '#0f0', 'Green', 'middle', -11)}${sw(260, 135, '#00f', 'Blue', 'end', 20)}${neutral(227, 68)}
      <text x="260" y="170" text-anchor="end">Upper-right half</text></svg>`;
}
