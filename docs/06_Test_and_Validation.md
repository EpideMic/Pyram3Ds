# Pyram3D Validation Plan
Version 1.6 • 14 December 2026 • Quality and engineering • Status: draft for review

This plan defines how Pyram3D is shown to work before a release. Test IDs (T-xx) are referenced by backlog items in document 05. **Auto** tests run in CI for every pull request: core and fixture tests under Node with Vitest, browser tests with Playwright in Chromium, and the cross-browser parts in Chromium, Firefox and WebKit; **Nightly** tests run on the reference machine (TA-14); **Manual** tests follow the procedure given and record evidence. Values marked proposed are confirmed through decisions D-12 and D-13 before they are used as pass criteria.

## Fixtures and golden files

generate_reference.py, run with `--check`, verifies reference_colours.csv, reference_extended.csv, reference_sampling.csv and golden/ in CI. Expected values for the hand-derived cases in the script come from document 03 directly, not from the implementation. Golden STL files (G1 to G4) and golden/index.csv define face order, header and bounds. Header bytes differ by application version, so the application is compared from byte 80 onward, after setting its version to "0.0.0-reference" in test mode.

## What runs today

The plan below is the target. On every pull request and push to main, CI currently runs:
- the type check;
- the Vitest suites `tests/unit/core.test.ts` and `tests/unit/settings.test.ts`: every row of the reference CSVs (T-01, T-06), continuity and neutral tips, the decode table against its formula, crop and grid coupling (T-07, T-30), the four golden meshes byte for byte with validation and unit normals (T-08 to T-10), the grid limits 500 × 1 and 1 × 500, rejection of broken meshes (T-08), loose pieces (T-31), the ZIP writer, schema and runtime grid limits (T-28), and the settings logic: field limits, rounding, anchors, units, unlinking and scaled tip heights (T-04, T-30);
- `generate_reference.py --check`;
- Playwright in Chromium against a fresh build: defaults (T-27), export of a matching STL and settings file (T-14), image loading and rejection, output-size anchors (T-30), field errors and the export summary (T-04), the loose-pieces ZIP (T-31), shape and legend (T-27) and no requests to other hosts (T-23).

Firefox and WebKit runs, axe-core, the error-catalogue coverage script, nightly tests and all manual tests are not yet in place. Fixtures live in `tests/fixtures/` until the asset set below is built.

## Tests

**T-01 Colour mapping (Auto).** Primaries, secondaries, greys, black and white for both shapes and both triangle parts; all rows of reference_colours.csv and reference_extended.csv within 1e-6 mm; continuity within 1e-6 mm on either side of every hue anchor and at 360°; S=0 and alpha=0 centre the tip.

**T-02 Height (Auto).** Both inversion states, height endpoints and equal heights. XY unchanged and hOff+hOn=hMin+hMax within 1e-10. Nonfinite and out-of-range parameters are rejected.

**T-03 Independent implementation (Auto).** The application's mapping reproduces the fixtures without reusing generate_reference.py code.

**T-04 Field validation (Auto, UI).** Each control in the document 02 table: minimum, maximum, one step beyond each, non-numeric input and locale decimal separator; entered values are stored snapped to their step and derived values are not (UX-17); E-FLD-001 to E-FLD-006, E-GRID-004 and E-GRID-005 shown below the field with catalogue wording; the summary above Export names each invalid field in panel order and moves focus to it (UX-09).

**T-05 Image decoding (Auto).** Every image asset gives its expected result. For successful decodes, each listed probe pixel matches the expected sRGB values: exactly for PNG, and within 1/255 per channel for JPEG against libjpeg-turbo (version pinned in the test project). The decoded pixels are identical in Chromium, Firefox and WebKit. Expected error and warning codes match exactly, including E-IMG-006 for every non-sRGB profile, gAMA or cHRM.

**T-06 Sampling and staging (Auto).** Every row of reference_sampling.csv within 1e-9 (linear). Equal black and white areas give encoded 0.735357. Triangle halves differ when their source areas differ. An instrumented counter shows that changing only heights, inversion, plate, pitch or alpha does not run the Sample stage (TA-01).

**T-07 Crop and grid coupling (Auto, UI).** UX-12 formula for wide, tall and exact-aspect requested crops; rows derived by UX-13, including a .5 case; manual rows refit without changing the requested crop; reopening a project without requestedCrop changes nothing; import defaults (UX-15).

**T-08 Geometry (Auto).** One cell, 1 × 500, 500 × 1, 316 × 316 squares and 500 × 100 triangle cells, alpha 0 and 0.98, equal heights. Counts match GE-16; bounds match; one connected component; each directed edge has exactly one opposite; positive volume; no face below 1e-8 mm²; GE-21 checks pass; a full triangle-triangle intersection test finds none.

**T-09 Determinism (Auto).** Same build, same platform: two exports of each golden project are byte-identical and match golden/*.stl from byte 80. Cross-platform: the golden corpus and the 316 × 316 case are exported in Chromium, Firefox and WebKit; identical triangle count and order, coordinates within 0.001 mm. The GE-04 decode tables are constants in the source, and a test checks them against the formula.

**T-10 STL format (Auto).** Header length 80, not starting with "solid", truncation of a long version; little-endian triangle count equals the number of facets; every normal has length 1 within 1e-6 and points the same way as the winding.

**T-11 Slicer acceptance (Manual).** Open G3, G4 and a 160 × 160 export of each shape in the two reference slicers (exact versions recorded in D-11). Pass: no repair prompt or warning; reported dimensions within 0.01 mm of sidecar bounds; slicing completes.

**T-12 Persistence (Auto).** Save and reopen: source bytes, digest, settings including requestedCrop and rowsFollowCrop, and mesh bytes are identical; mapping version and preset IDs are preserved. Loading order (TA-08): a 2.0 file gives E-PRJ-002; an unknown mapping gives E-PRJ-004; a 1.1 file with an unknown field opens and shows W-PRJ-001 on save; schema and semantic failures give E-PRJ-001; digest mismatch gives E-PRJ-003.

**T-13 Failure safety (Auto).** Inject a failure into each step of save, recovery write and the TA-09 export: building the ZIP, serialising the STL, validating the sidecar, starting the download, and writing the recovery copy, including a full browser storage quota. Pass: no download is offered after a failure; the open project, its undo history and its recovery copy are unchanged; E-IO-001 is shown. A successful export ZIP contains exactly the STL and its sidecar.

**T-14 Sidecar (Auto).** Every sidecar validates against export-settings.schema.json; sourceSha256, meshSha256, counts and bounds match the STL and source.

**T-15 Interaction and concurrency (Auto).** Switch shape and inversion during generation; undo during a rebuild; save and export during generation; a recovery write racing a save. Pass: only the current revision reaches preview or export; file operations do not interleave; the page accepts input within 100 ms while the worker generates; camera and light never alter mesh bytes; the progress indicator appears only for rebuilds over 300 ms.

**T-16 Undo and recovery (Auto).** 51 changes drop the oldest; undo and redo restore every setting; a recovery copy appears within 60 s of a change; it is deleted after save or discard; closing the tab, or ending the browser process, and opening the page again offers recovery; a corrupt recovery file is reported and kept aside; discard and overwrite confirmations appear.

**T-17 Warnings (Auto).** Each W-PRN rule triggers exactly at its threshold, not one step below, appears in full below its field and as a field link in the warnings count (UX-10), and never blocks export. With a decimal-comma locale, the information panel, captions and side view show the same separator as the fields (UX controls).

**T-18 Accessibility (Auto and Manual).** Auto: axe-core, run through Playwright on every panel state of T-27, reports no WCAG 2.2 A or AA violations. Manual: complete import to export using only the keyboard, including orbiting the preview, then repeat with NVDA in Chrome or Firefox on Windows and VoiceOver in Safari on macOS. Criteria: WCAG 2.2 success criteria 1.3.1, 1.4.1, 1.4.3, 1.4.10, 1.4.11, 2.1.1, 2.1.2, 2.4.3, 2.4.7, 2.5.8, 3.3.1, 3.3.2 and 4.1.2.

**T-19 Performance (Nightly).** On the reference machine (TA-14): 48 × 32 triangle, 160 × 160 square, 316 × 316 square and 500 × 100 triangle grids. Measure preview rebuild, export, input latency during rebuild, preview frame rate while orbiting, peak JavaScript heap and start time as defined in NF-02 and NF-03; median of 5 runs after one warm-up. Results are kept to show trends.

**T-20 Physical sample (Manual).** Swatch stage (B-1): a 20 × 20 mm hue wheel and grey ramp per shape. Release stage (B-5): two 60 × 40 mm prints per shape at the defaults on the reference printer and material. Record nozzle, layer height, slicer profile and orientation. Proposed pass criteria: XY dimensions within ±0.3 mm; plate warp at most 0.5 mm; no detached pyramids; at most 1 % of tips broken or missing; photos under two light directions archived.

**T-21 Browser support (Manual).** Before each release, in the current Firefox and Safari (CI covers Chromium for Chrome and Edge): import the sRGB PNG and JPEG assets, set the size, preview, save, reopen and export; the exported G3 project matches golden from byte 80. Repeat on the previous major version of each supported browser. Load the page on one phone and one tablet and record any issue; they are best effort and do not block release (NF-01).

**T-22 First-time users (Manual).** Five participants who have not seen the application follow document 07 from import to exported STL. Pass: at least four finish within 20 minutes without help; every issue is logged with a severity; no S1 or S2 usability issue remains open.

**T-23 Privacy (Auto and Manual).** Auto: Playwright records every request during the full workflow, including save, reopen, export and a forced error. Pass: every request goes to the application's own origin and none happens after the page has loaded. Manual: repeat with the network panel of Firefox and Safari before each release.

**T-24 Orientation and mirroring (Auto).** An asymmetric marker image (a red square top left, an arrow pointing right) with every EXIF orientation 1–8. The red square's footprints lie at the model's top left seen from +Z in the mesh and in the golden-format STL.

**T-25 Parser robustness (Auto and Nightly).** Auto: every adversarial asset is rejected with the expected code and no crash. Nightly: coverage-guided fuzzing of the ZIP, JSON, PNG, JPEG, ICC and EXIF readers, at least 4 CPU-hours per parser per week, seeded with the asset set. Pass: no crash, hang over 10 s or memory above 2 GiB; findings are filed as S1.

**T-26 Diagnostics (Auto).** The operation record keeps at most 200 entries; Copy diagnostics puts the application version, browser, operating system, record and settings on the clipboard; neither the record nor the copied text contains file paths or pixel data; a forced unexpected error is shown in the page with its code.

**T-27 UI behaviour and defaults (Auto, UI).** Import shows the TA-12 defaults; the workflow, layout elements and diagnostic-view label of UX-01 to UX-03 are present; the legend tooltip opens on hover and on keyboard focus, stays open after a click, closes on Escape and on a click elsewhere, sets aria-expanded accordingly, switches with the shape and shows both triangle halves (UX-06); invert changes only heights (UX-04); preview controls including keyboard, the visible key hint and the light popover (UX-05); the panel arrangement at window widths of 1400, 1200 and 800 px (UX-02); geometry, cell size, plate and bed are shown in mm, output size in the display unit, and all text is English (PR-09).

**T-28 Schema and runtime agreement (Auto).** For every limit in TA-13, the schema bounds and the runtime constants are equal; example.project.json validates; projects at each limit save and reopen.

**T-30 Output size and tip heights (Auto, UI).** For each anchor (width, height, pitch): changing columns, rows with width and height unlinked, the crop and the shape keeps the anchored value and recomputes the others (UX-17). Editing a field makes it the anchor and updates the note. A derived pitch of 0.99 and 200.01 mm gives E-GRID-004 at the anchored field; 1 and 200 mm pass. Width and height accept two decimals. The lock: closing it derives rows from the crop; opening it, or typing rows, unlinks; while unlinked a height sets rows = round(height / pitch), shows rows × pitch after leaving the field, and gives E-GRID-005 below 1 or above 500 rows; unlinking while height is the anchor moves the anchor to width (UX-14). Switching the display unit between mm and cm changes no stored setting and no mesh byte, and the anchored value round-trips without loss. With "Scale heights with output size" on, doubling the pitch doubles both heights in the mesh exactly and the fields show them rounded to 0.01 mm; editing a height and then changing the pitch keeps the edited proportion; a scaled lowest tip below 0.2 mm gives E-FLD-004 and a scaled tallest tip above 400 mm gives E-FLD-006. With it off, changing the pitch leaves the heights unchanged. The side view matches the current cell size, heights and plate, and its text alternative states them (UX-18). A project without sizeAnchor opens with pitch as anchor, and one without scaleWithSize opens with scaling off. Import keeps the anchor (UX-15).

**T-31 Loose pieces (Auto, UI).** For both shapes and several gaps and bed sizes: every batch is a set of closed solids that passes the GE-15 and GE-21 checks; the batches together cover every cell exactly once; each batch fits the bed; each apex equals the plate apex moved by its cell's share of the gaps (GE-23); a bed that fits m cells per axis receives batches of at most m cells per axis, split near-equally. In the UI: switching to Loose pieces hides Plate thickness and shows Gap between pieces (UX-19); E-GRID-003 is not shown for a plate larger than 1000 mm; E-GRID-006 appears when one cell with its gap exceeds the bed; W-PRN-004 appears below 1 mm lowest tip; several batches export as `<name>_pieces.zip` with files named by batch row and column, each with a sidecar that records its batch.

**T-29 Error catalogue coverage (Auto).** Every code in the document 04 catalogue is triggered by at least one test with the catalogue wording; E-MESH-001 is triggered through the fault-injection hook; a CI script fails if a catalogue code has no test.

## Test assets

Kept under `tests/fixtures`, each with an expected-result entry (probe pixels or error code).

**Images.** sRGB PNG 8-bit and 16-bit; 16-bit PNG with alpha; greyscale PNG; palette PNG with and without tRNS; interlaced PNG; PNG with alpha including fully transparent areas; APNG; PNG with an sRGB iCCP profile, version 2 and version 4; PNG with a Display P3 iCCP profile; PNG with a corrupt iCCP profile; PNG with gAMA 45455 only; PNG with gAMA 100000 only; JPEG with each EXIF orientation 1–8; JPEG with EXIF orientation and an Adobe RGB profile; JPEG with an embedded sRGB profile; progressive JPEG; CMYK, YCCK, 12-bit and arithmetic-coded JPEG; JPEG with a corrupt profile; truncated PNG and JPEG; a text file named .png; a PNG named .jpg; 1 × 1, 16384 × 1, 4000 × 4000 and 4000 × 4001 pixel images; a file exactly 25 MiB and one 1 byte larger; the asymmetric marker image; the diagonal two-colour chart; a hue wheel; a greyscale ramp.

**Projects.** Valid 1.0 project; 1.0 project without requestedCrop; 1.0 project without sizeAnchor or scaleWithSize; 1.1 project with an unknown field; 2.0 project; unknown mapping ID; schema failure; each semantic failure; digest mismatch; encrypted, ZIP64 and symbolic-link entries; traversal, absolute and drive-letter paths; duplicate and case-variant names; local and central header mismatch; CRC error; a ZIP bomb expanding beyond the TA-13 limits; project.json over 1 MiB, with duplicate keys, NaN and deep nesting; source.png declaring 100000 × 100000 pixels; oversized ancillary chunks.

## Reference environment

Reference slicers: PrusaSlicer and Bambu Studio, exact versions pinned in D-11 at the start of B-5. Reference printer and material are chosen and recorded by the maker tester in B-1 (D-11).

## Defect severity

| Level | Definition | Examples |
|---|---|---|
| S1 Critical | Data loss, unsafe file handling, or wrong output that passes validation | Mirrored or wrongly mapped model; corrupt project after save; parser crash on crafted file; network traffic after the page has loaded |
| S2 Major | A requirement fails with no reasonable workaround | Export blocked for a valid project; wrong error code; accessibility blocker; performance target missed by more than 50 % |
| S3 Minor | A requirement fails but a workaround exists | Performance target missed by up to 50 %; confusing message |
| S4 Cosmetic | No effect on function | Alignment, spelling |

## Release exit criteria

No open S1 or S2 defects. Each open S3 has a written waiver from the product owner. Every requirement ID in the traceability table has a passing test or an approved waiver. D-11 to D-13 are confirmed, so no proposed value is used as a pass criterion. Release evidence is complete. The product owner, engineering lead and quality engineer sign off.

## Release evidence

Record automated results, slicer checks, sample findings with photos, browser checks (T-21), timings and peak memory, fuzzing hours and findings, open defects with waivers, and known limitations. generate_reference.py checks mapping, sampling and mesh invariants for small reference cases only; it does not validate the application.

## Traceability

| Requirement | Tests | Backlog |
|---|---|---|
| PR-01 | T-08, T-20 | B-1 |
| PR-02 | T-04 | B-3 |
| PR-03 | T-01, T-03 | B-1 |
| PR-04 | T-05, T-06 | B-2 |
| PR-05 | T-07, T-04 | B-3 |
| PR-06 | T-09 to T-12 | B-4 |
| PR-07 | T-16 | B-3 |
| PR-08 | T-17 | B-3 |
| PR-09 | T-27 | B-3 |
| PR-10 | T-31 | B-3 |
| NF-01 | T-21 | B-5 |
| NF-02, NF-03 | T-19 | B-5 |
| NF-04 | T-18 | B-5 |
| NF-05 | T-23 | B-5 |
| NF-06 | T-13 | B-4 |
| NF-07 | T-09 | B-4 |
| UX-01 to UX-03 | T-27 | B-3 |
| UX-04 | T-27, T-02 | B-3 |
| UX-05 | T-27, T-15 | B-3 |
| UX-06 | T-27, T-18 | B-3 |
| UX-07 | T-15 | B-3 |
| UX-08 | T-16 | B-3 |
| UX-09 | T-04, T-29 | B-3 |
| UX-10 | T-17 | B-3 |
| UX-11 | T-18 | B-3 |
| UX-12 to UX-15 | T-07 | B-3 |
| UX-16 | T-04, T-29 | B-3 |
| UX-17, UX-18 | T-30, T-04 | B-3 |
| UX-19 | T-31 | B-3 |
| GE-01 | T-01, T-03 | B-1 |
| GE-02 to GE-04 | T-06 | B-2 |
| GE-05 to GE-08 | T-01 | B-1 |
| GE-09 | T-02 | B-1 |
| GE-10 | T-24 | B-2 |
| GE-11 | T-06, T-24 | B-2 |
| GE-12 to GE-16 | T-08 | B-1 |
| GE-17 | T-09 | B-1 |
| GE-18 | T-10 | B-4 |
| GE-19 | T-01 | B-1 |
| GE-20 | T-12 | B-4 |
| GE-21 | T-08 | B-1 |
| GE-22 | T-09 | B-1 |
| GE-23 | T-31 | B-3 |
| TA-01 | T-06 | B-2 |
| TA-02 | Decision review (D-07 to D-10), T-19 | B-0 |
| TA-03 | T-15, T-16 | B-3 |
| TA-04, TA-05 | T-12, T-14 | B-4 |
| TA-06 | T-12 | B-4 |
| TA-07 | T-05, T-24, T-25 | B-2 |
| TA-08 | T-12, T-25 | B-4 |
| TA-09 | T-13, T-14 | B-4 |
| TA-10 | T-17 | B-3 |
| TA-11 | T-26 | B-5 |
| TA-12 | T-27 | B-3 |
| TA-13 | T-28, T-05 | B-4 |
| TA-14 | T-19 | B-5 |
