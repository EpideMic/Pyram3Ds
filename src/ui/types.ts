import type { CellRange, Hsl, Mesh, MeshSettings, Rect, Rgb, SizeAnchor } from '../core';

export type PrintMode = 'plate' | 'pieces';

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

/** One completed build. Export reads only this, never the live fields. */
export interface Snapshot {
  r: Settings & { crop: Rect };
  mesh: Mesh;
  hsl: Hsl[];
  img: ImageData;
  name: string;
}
