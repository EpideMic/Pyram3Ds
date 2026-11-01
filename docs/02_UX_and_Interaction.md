# Pyram3D Interaction Specification
Version 1.3 • 1 November 2026 • Design and frontend engineering • Status: draft for review

UX-xx IDs are referenced by documents 05 and 06. Wireframes are not yet produced; they are a deliverable of backlog item B-0 and must follow this specification.

## Workflow and behaviour

**UX-01 Workflow.** Choose image → crop → set grid and size → choose shape → adjust heights → inspect preview → save or export.

**UX-02 Layout.** Show source crop, monochrome 3D preview and settings. Keep pyramid count, width, height and maximum possible thickness visible. A separate sampled colour view explains input regions; label it "Diagnostic view — colours are not printed". It shows each footprint polygon, from above, filled with its averaged colour.

**UX-03 Shape.** Triangle means three side faces; Square means four. Triangle mode has two pyramids per grid cell. The colour legend changes automatically with shape. No separate colour preset selector is required.

**UX-04 Brightness.** Invert off: light pixels are taller. Invert on: dark pixels are taller. Switching inversion changes only height. Equal minimum and maximum values produce constant height.

**UX-05 Preview.** Provide orbit, zoom, top view, reset and adjustable white light (azimuth, elevation, intensity). When the preview has focus, arrow keys orbit in 15° steps, + and − zoom, T selects top view and Home resets. Lighting and camera changes never modify export geometry and are not saved in the project.

**UX-06 Legend.** Show the base polygon of the current shape with each corner labelled by colour name and swatch, and the centre labelled "Neutral (grey, black, white)". In triangle mode show both triangle orientations side by side, labelled "Lower-left half" and "Upper-right half"; green and blue sit at opposite corners in the two halves (GE-13).

**UX-07 Updates.** Retain the last valid preview while rebuilding and show a progress indicator after 300 ms. Cancel superseded work and display only the latest result. Disable export until the current geometry passes validation.

**UX-08 Undo and recovery.** Undo (Ctrl+Z / Cmd+Z) and redo (Ctrl+Y / Cmd+Shift+Z) cover every setting and crop change, with at least 50 steps. The oldest step is dropped when the limit is reached. Camera and light are excluded. Every 60 seconds with unsaved changes, write a recovery copy to the application data folder; offer it at the next start after an unexpected exit, and delete it after a successful save or explicit discard. A recovery copy that cannot be read is reported with E-PRJ-001 and moved aside, never deleted silently.

**UX-09 Validation and errors.** Show field-specific errors next to the field, using the messages in the error catalogue (document 04). Show clear errors for unsupported images and progress for long operations. Preserve valid work after failures. Confirm before discarding unsaved changes and before overwriting files.

**UX-10 Printability warnings.** Show non-blocking warnings (document 04) in a warnings area and next to the affected field. Export remains available.

**UX-11 Accessibility.** Label every control and unit. Support keyboard navigation, visible focus and screen-reader names. Include text labels in the colour legend; do not rely on colour alone. Meet NF-04.

## Crop and grid coupling

**UX-12 Requested and effective crop.** The user draws a requested crop rectangle (rw × rh at rx, ry) on the oriented source; it may have any aspect ratio and is not snapped to whole pixels. The effective crop is the largest rectangle with aspect columns:rows, centred inside the requested crop: if rw·rows >= rh·columns then height = rh and width = rh·columns/rows, otherwise width = rw and height = rw·rows/columns; x = rx + (rw − width)/2, y = ry + (rh − height)/2. Both are saved (requestedCrop, crop). The crop editor shows both; areas outside the effective crop are dimmed. An effective crop smaller than 1 × 1 pixel shows E-GRID-001.

**UX-13 Columns drive rows.** While "Rows follow crop" is on (rowsFollowCrop), rows = max(1, floor(x + 0.5)) with x = (columns · rh) / rw evaluated in double precision, clamped to 1–500. Changing columns or the requested crop recomputes rows and the effective crop.

**UX-14 Manual rows.** Editing rows directly turns off "Rows follow crop" (a visible checkbox). The effective crop is then refitted inside the requested crop, which itself does not change. Turning the checkbox on again recomputes rows. When a project without these fields is opened, requestedCrop equals crop and "Rows follow crop" is off, so nothing changes on open.

**UX-15 Import.** On import, set the requested crop to the full image, columns to 48 and rows by UX-13. Show the effective crop and output dimensions.

**UX-16 Limits.** If the pyramid count exceeds the limit (document 04), whether through grid edits, derived rows or a shape switch, apply the change, show E-GRID-002 on the grid fields, keep the last valid preview and disable export until the count is within the limit. A plate wider or taller than 1000 mm shows E-GRID-003 in the same way.

## Controls

| Control | Range | Step | Default | Notes |
|---|---|---|---|---|
| Shape | Triangle, Square | – | Triangle | Segmented control |
| Columns | 1–500 | 1 | 48 on import | Integer field and stepper |
| Rows | 1–500 | 1 | Derived (UX-13) | Integer field and stepper |
| Cell pitch | 1–20 mm | 0.1 mm | 3 mm | |
| Plate thickness | 0.8–10 mm | 0.1 mm | 1.2 mm | |
| Minimum tip height | 0.2–30 mm | 0.1 mm | 0.8 mm | Above plate |
| Maximum tip height | 0.2–30 mm | 0.1 mm | 4 mm | Must be ≥ minimum |
| Tip displacement | 0–98 % | 1 % | 95 % | Stored as alpha 0–0.98 |
| Invert brightness | On, Off | – | On | |
| Background colour | sRGB colour | – | White | Applies to transparent pixels only |
| Light azimuth | 0–345° | 15° | 315° | Preview only |
| Light elevation | 10–90° | 5° | 45° | Preview only |
| Light intensity | 0–100 % | 5 % | 80 % | Preview only |

Values are stored snapped to their step (for example round(v / 0.1) × 0.1, rounded to one decimal place), so stepping never stores values such as 3.0000000000000004. Numeric fields accept the operating system's decimal separator, show the unit after the field and support arrow keys for one step. Sliders, where used, always have an adjacent numeric field.
