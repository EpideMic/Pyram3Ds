import type { Hsl, Mesh, Rect } from '../core';
import type { Settings } from '../app/settings';

export type { FieldError, PrintMode, Settings } from '../app/settings';

/** One completed build. Export reads only this, never the live fields. */
export interface Snapshot {
  r: Settings & { crop: Rect };
  mesh: Mesh;
  hsl: Hsl[];
  img: ImageData;
  name: string;
}
