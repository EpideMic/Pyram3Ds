# Pyram3D Interaction Specification
Version 1.6 • 14 December 2026 • Design and frontend engineering • Status: draft for review

This document describes how Pyram3D looks and behaves. UX-xx IDs are referenced by documents 05 and 06. No separate wireframes exist: the application itself has served as the working wireframe and follows this specification, except where document 05 lists a feature as not yet built (crop editor, undo and recovery, save and open).

## Workflow and behaviour

**UX-01 Workflow.** Choose image → crop → choose shape → set detail (grid) → set output size → adjust relief → check printer settings → inspect preview → save or export. The settings panel follows this order with the sections Image (including the colour for transparent areas), Shape, Detail, Output size, Relief, Printer (print mode, plate thickness or gap between pieces, printer bed) and Export.

**UX-02 Layout.** Show settings, monochrome 3D preview and an information panel. The information panel leads with output size (in the display unit of UX-17), cell size, tip heights in millimetres, maximum possible thickness and pyramid count, and keeps them visible; triangle count, build time, the mapping version and the Copy diagnostics button (TA-11) sit in a collapsed "Technical" section, so the window header shows only the product name and status. It then shows warnings, the source with the effective crop and the diagnostic view; the legend lives in the Shape section (UX-06). Window width decides the arrangement: above 1280 px three columns (settings, preview, information); from 1001 to 1280 px the information panel moves below the settings and the preview keeps the full height; at 1000 px and below one column with the preview first, kept in view at about 40 % of the window height while the settings scroll. A separate sampled colour view explains input regions; label it "Diagnostic view — colours are not printed". It shows each footprint polygon, from above, filled with its averaged colour.

**UX-03 Shape.** A segmented control with radio-group semantics: one tab stop, arrow keys move and select. Triangle means three side faces; Square means four. Triangle mode has two pyramids per grid cell. The colour legend changes automatically with shape. No separate colour preset selector is required.

**UX-04 Brightness.** Invert off: light pixels are taller. Invert on: dark pixels are taller. Switching inversion changes only height. Equal minimum and maximum values produce constant height.

**UX-05 Preview.** Provide orbit, zoom, top view, reset and adjustable white light (azimuth, elevation, intensity). The preview toolbar holds Top view, Reset and a Light button that opens the light controls in a popover, labelled as preview only; Escape or a click outside closes it. When the preview has focus, arrow keys orbit in 15° steps, + and − zoom, T selects top view and Home resets; on keyboard focus a visible hint lists these keys. Lighting and camera changes never modify export geometry and are not saved in the project.

**UX-06 Legend.** Below the Shape control, a link button "How colours move the tips" opens the legend as a tooltip over the settings: it appears on hover or keyboard focus, stays open after a click until Escape or a click elsewhere, reports its state with aria-expanded and describes the button for screen readers. The legend follows the selected shape. Show the base polygon of the current shape with each corner labelled by colour name and swatch, and the centre labelled "Neutral (grey, black, white)". In triangle mode show both triangle orientations side by side, labelled "Lower-left half" and "Upper-right half"; green and blue sit at opposite corners in the two halves (GE-13).

**UX-07 Updates.** Retain the last valid preview while rebuilding and show a progress indicator after 300 ms. Cancel superseded work and display only the latest result. Disable export until the current geometry passes validation. While any setting is invalid, dim the preview and show "Preview not updated. Fix the marked settings to refresh it." on it.

**UX-08 Undo and recovery.** Undo (Ctrl+Z / Cmd+Z) and redo (Ctrl+Y / Cmd+Shift+Z) cover every setting and crop change, with at least 50 steps. The oldest step is dropped when the limit is reached. Camera and light are excluded. Every 60 seconds with unsaved changes, write a recovery copy to the browser's storage for this site (IndexedDB); offer it the next time the page opens after the tab or browser closed unexpectedly, and delete it after a successful save or explicit discard. A recovery copy that cannot be read is reported with E-PRJ-001 and moved aside, never deleted silently.

**UX-09 Validation and errors.** Show each error directly below the field it concerns, using the messages in the error catalogue (document 04); mark the field invalid for assistive technology and link the message to it. An error caused by a combination of settings is shown at the field the user is most likely to change: E-GRID-002 and E-GRID-001 at Columns, E-GRID-003 and E-GRID-004 at the anchored size field (UX-17). Above the Export button a summary names every field with an error ("Fix these 2 to export: Columns, Lowest tip"), in panel order; activating a name moves focus to that field. Live regions are updated only when their text changes. Show clear errors for unsupported images and progress for long operations. Preserve valid work after failures. Confirm before discarding unsaved changes, including when the tab is closed or reloaded.

**UX-10 Printability warnings.** Show each non-blocking warning (document 04) in full below the affected field: W-PRN-001 at Printer bed, W-PRN-002 at Tallest tip, W-PRN-003 at Tip displacement, W-PRN-004 at Lowest tip. A warning may carry a button there that applies a one-step remedy: W-PRN-001 offers "Print as Loose pieces". The warnings area of the information panel shows only a count and the affected field names ("1 warning: Printer bed"); each name moves focus to its field and shows the full text as a tooltip. Only the warnings area is a live region. Export remains available.

**UX-11 Accessibility.** Give every control a visible label and associate each unit with its field, so screen readers announce "3, mm". Use button semantics with an explicit type for every button. Support keyboard navigation, visible focus and screen-reader names. Include text labels in the colour legend; do not rely on colour alone. Meet NF-04.

## Crop and grid coupling

**UX-12 Requested and effective crop.** The user draws a requested crop rectangle (rw × rh at rx, ry) on the oriented source; it may have any aspect ratio and is not snapped to whole pixels. The effective crop is the largest rectangle with aspect columns:rows, centred inside the requested crop: if rw·rows >= rh·columns then height = rh and width = rh·columns/rows, otherwise width = rw and height = rw·rows/columns; x = rx + (rw − width)/2, y = ry + (rh − height)/2. Both are saved (requestedCrop, crop). The crop editor shows both; areas outside the effective crop are dimmed. An effective crop smaller than 1 × 1 pixel shows E-GRID-001.

**UX-13 Columns drive rows.** While width and height are linked (the lock between them is closed; rowsFollowCrop), rows = max(1, floor(x + 0.5)) with x = (columns · rh) / rw evaluated in double precision, clamped to 1–500. Changing columns or the requested crop recomputes rows and the effective crop.

**UX-14 Unlinked size.** Opening the lock between width and height, or editing rows directly, unlinks them (rowsFollowCrop off). Editing rows shows the note "You set rows by hand, so width and height are no longer linked." until the lock is closed again or another image is imported. While unlinked, the height is set separately: rows = round(height / pitch), and a result outside 1–500 shows E-GRID-005 at Height. Typing in Height does not change width or cell size; when the user leaves the field it shows the real height, rows × pitch. If the height was the size anchor when unlinking, the width becomes the anchor. The effective crop is refitted inside the requested crop, which itself does not change. Closing the lock recomputes rows by UX-13 and the height follows again. When a project without these fields is opened, requestedCrop equals crop and the lock is open, so nothing changes on open.

**UX-15 Import.** On import, set the requested crop to the full image, columns to 48 and rows by UX-13. The size anchor and its value (UX-17) are kept, so the output size stays what the user chose. Show the effective crop and output dimensions.

**UX-16 Limits.** If the pyramid count exceeds the limit (document 04), whether through grid edits, derived rows or a shape switch, apply the change, show E-GRID-002 on the grid fields, keep the last valid preview and disable export until the count is within the limit. In plate mode, a plate wider or taller than 1000 mm shows E-GRID-003 in the same way, at the anchored size field. In loose-pieces mode a single cell with its gap larger than the printer bed shows E-GRID-006 at Printer bed.

## Output size and relief

**UX-17 Output size.** Width, height and cell size are three views of one stored value, the pitch: width = columns × pitch and height = rows × pitch. A bracket joins Width and Height with a lock on it: closed, the two keep the picture's proportions (UX-13); open, they are set separately (UX-14). The lock is a toggle button whose state is announced and whose tooltip says what selecting it does; the bracket turns dashed when unlinked. The field the user edited last among width, height (while linked) and cell size is the size anchor (sizeAnchor: width, height or pitch) and keeps its value when columns, rows, the crop or the shape change; the others are recomputed. A note below the fields says which value stays the same ("The width stays the same when columns, rows or the crop change.") and, while unlinked, that the height sets the rows. A field the user is typing in is never rewritten; it is tidied when the user leaves it. A derived pitch outside 1–200 mm shows E-GRID-004 at the anchored field, keeps the last valid preview and disables export. Width and height are entered and shown with up to two decimals in a display unit chosen in a Units control above them: mm (default) or cm. The display unit is an application preference, is not saved in the project and never changes geometry; the information panel uses it for output size. Cell size, plate thickness and printer bed are always in mm. A new project anchors width at 144 mm (48 × 3 mm). Projects without sizeAnchor open with pitch as the anchor.

**UX-18 Tip heights.** Lowest tip and tallest tip are entered in millimetres with up to two decimals. Below them a side view drawn to scale shows a lowest and a tallest pyramid on their cells, on the plate in plate mode, labelled with tip heights, cell size and plate thickness, and with a text alternative giving the same values; it shows how steep the tips are without any arithmetic. "Scale heights with output size" (on by default; height.scaleWithSize) keeps each tip height in proportion to the cell size: when the pitch changes through UX-17, both heights are multiplied by new pitch / old pitch, and a caption states the ratio ("the tallest is 1.33 × the cell size"). Editing a height sets its proportion from the current pitch. The fields show the scaled values rounded to 0.01 mm; geometry uses the exact values. A scaled lowest tip below 0.2 mm shows E-FLD-004, and a scaled tallest tip above 400 mm shows E-FLD-006. With the option off, heights stay as entered when the output size changes. Projects without scaleWithSize open with it off.

## Print mode

**UX-19 Plate or loose pieces.** At the top of the Printer section a segmented control "Print as" offers Plate (default) and Loose pieces (PR-10). Plate shows Plate thickness and the note "One solid plate with all pyramids on it. At most 1 m per side." Loose pieces hides Plate thickness, shows Gap between pieces and a note explaining that every pyramid becomes a loose piece to glue onto a wall or board, keeping its picture position and orientation, and that batches that fit the bed are exported top left first. The preview shows the pieces assembled, without gaps, so the picture stays readable; the side view (UX-18) draws them without a plate; maximum thickness in the information panel is the tallest tip. With more than one batch, the information panel shows the number of print batches and the Export button reads "Export {n} batches (ZIP)". The plate thickness entered before switching is kept and comes back when Plate is selected again.

## Controls

| Control | Range | Step | Default | Notes |
|---|---|---|---|---|
| Shape | Triangle, Square | – | Triangle | Segmented control, radio group |
| Columns | 1–500 | 1 | 48 on import | Integer field and stepper |
| Rows | 1–500 | 1 | Derived (UX-13) | Integer field and stepper |
| Output width | columns × 1 mm to columns × 200 mm | 0.01 in the display unit | 144 mm | Anchor by default (UX-17) |
| Output height | rows × 1 mm to rows × 200 mm | 0.01 in the display unit | Derived | Sets rows while unlinked (UX-14) |
| Width–height lock | Linked, Unlinked | – | Linked | Toggle button on a bracket joining Width and Height; stored as rowsFollowCrop |
| Size unit | mm, cm | – | mm | Segmented control above Width and Height, aligned with the fields; the unit is shown inside both fields; application preference; display only |
| Cell size | 1–200 mm | 0.01 mm | 3 mm | Stored as pitch; derived values are not snapped (UX-17) |
| Lowest tip | 0.2–400 mm | 0.01 mm | 0.8 mm | Above plate (UX-18) |
| Tallest tip | 0.2–400 mm | 0.01 mm | 4 mm | Must be ≥ lowest tip |
| Scale heights with output size | On, Off | – | On | Checkbox below the side view (UX-18) |
| Plate thickness | 0.8–10 mm | 0.1 mm | 1.2 mm | Printer section; plate mode only |
| Print as | Plate, Loose pieces | – | Plate | Segmented control, radio group (UX-19) |
| Gap between pieces | 0.4–10 mm | 0.1 mm | 1 mm | Loose pieces only; replaces Plate thickness (UX-19) |
| Printer bed | 50–1000 mm | 1 mm | 220 mm | Printer section; application preference; square bed |
| Tip displacement | 0–98 % | 1 % | 95 % | Stored as alpha 0–0.98 |
| Invert brightness | On, Off | – | On | |
| Background colour | sRGB colour | – | White | Applies to transparent pixels only |
| Light azimuth | 0–345° | 15° | 315° | Preview only |
| Light elevation | 10–90° | 5° | 45° | Preview only |
| Light intensity | 0–100 % | 5 % | 80 % | Preview only |

All numbers shown as text (information panel, captions, side view, messages) use the same decimal separator and grouping as the numeric fields, which follow the operating system's locale, with at most two decimals. Entered values are stored snapped to their step (for example round(v / 0.1) × 0.1, rounded to one decimal place), so stepping never stores values such as 3.0000000000000004. Values derived from another field are not snapped: a pitch derived from an anchored width or height is stored unrounded and shown with two decimals, and scaled tip heights follow UX-18. Numeric fields accept the operating system's decimal separator, show the unit after the field and support arrow keys for one step. Sliders, where used, always have an adjacent numeric field.
