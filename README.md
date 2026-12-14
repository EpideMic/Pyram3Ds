# Pyram3D

Pyram3D turns a picture into a 3D-printable relief made of small pyramids, all printed in one colour. The colours of the picture are not lost: each pyramid leans its tip toward the hue of the area it stands on, and its height follows the brightness. Under a single light, the print still carries the picture.

It started from a simple question: can a print in one colour still hold the colours of an image? Pyram3D is my attempt at an answer, built carefully and in the open. It runs entirely in your browser; your images never leave your device.

**[Open Pyram3D](https://epidemic.github.io/Pyram3Ds/)** · [Read the documentation](docs/index.md) · [Support it on Ko-fi](https://ko-fi.com/T0Q82BXFGL)

## Where things stand

Version 0.1.0 of the application, documentation pack 1.6 (14 December 2026).

The geometry core is complete and tested against the reference data in `docs/`. The application around it already covers most of the everyday workflow; some of the safety nets described in the specification are still to come.

| Available now | Still to come |
|---|---|
| PNG and JPEG import, with a demo image on first load | Crop editor (today the whole image is used) |
| Triangle and square mapping, with a legend | Save and open projects (`.pyram3d`) |
| Columns and rows; output size by width, height or cell size, in mm or cm | Undo, redo and recovery of unsaved work |
| Tip heights in mm with a to-scale side view, optionally scaling with the size | Pyram3D's own image decoders and the sRGB check (TA-07); the browser decodes images for now |
| 3D preview with orbit, zoom, top view and adjustable light | One ZIP per export (TA-09); a plate currently downloads as two files |
| Print as one plate, or as loose pieces split into bed-sized batches | Copy diagnostics, background builds in a Web Worker and cancellation |
| Errors next to each field, a summary above Export, printability warnings | Firefox and WebKit in CI, lint, licence scan, performance benchmarks |
| Binary STL export with a settings file, validated before download | Physical print validation of the defaults |

The specification in `docs/` describes the complete product. Where the application differs, this table and the backlog (document 05) say so.

## Running it locally

You need Node 22 or later. Python 3 is only needed for the fixture check.

```powershell
npm install
```
```powershell
npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev` | Development server at http://localhost:5173 |
| `npm test` | Core and settings tests (Vitest), including every row of the reference CSVs and the golden STL files byte for byte |
| `npm run build` | Type check, build the app into `dist/` and render the documents next to it |
| `npm run preview` | Serve `dist/` at http://localhost:4173 |
| `npm run test:e2e` | Browser tests (Playwright) against a fresh build. Set `PW_CHANNEL=msedge` or `chrome` to use an installed browser, or run `npx playwright install chromium` once |
| `python docs/generate_reference.py --check` | Confirm the fixtures still match the independent Python reference |

```
src/core/   deterministic core without DOM: colour, geometry, grid, sample, mesh, stl, zip
src/app/    settings.ts: the settings panel as pure logic (limits, checks, output size, derived values)
src/ui/     viewer.ts (three.js preview), draw.ts (2D views), exporter.ts (STL and settings file)
src/main.ts wiring between the page and the modules above
tests/      unit (Vitest) and e2e (Playwright) suites, with their fixtures
docs/       the documentation pack, schemas, reference script and fixtures
```

Every push to `main` runs the checks and, when they pass, publishes the application and the rendered documents to GitHub Pages.

## The documentation pack

The documents are written in English, and Markdown is the source of truth.

1. [Product requirements](docs/01_Product_Requirements.md): what Pyram3D must do (PR-xx, NF-xx)
2. [Interaction specification](docs/02_UX_and_Interaction.md): how it behaves (UX-xx, control table)
3. [Colour and geometry specification](docs/03_Colour_and_Geometry.md): the normative formulas, coordinates and face order (GE-xx)
4. [Technical architecture](docs/04_Technical_Architecture.md): pipeline, file contracts, limits and error catalogue (TA-xx)
5. [Delivery backlog](docs/05_Delivery_Backlog.md): build order, acceptance and current status (B-x)
6. [Validation plan](docs/06_Test_and_Validation.md): tests, assets, exit criteria and traceability (T-xx)
7. [User guide](docs/07_User_Guide.md): how to make your first print
8. [Glossary and decision log](docs/08_Glossary_and_Decisions.md): terms and decisions (D-xx)
9. [Engineering handbook](docs/09_Engineering_Handbook.md): repository, CI, standards and release

A few facts hold everywhere: triangle mapping uses red, green and blue corners; square mapping uses red, yellow, cyan and blue. Inverting brightness is independent of the shape. Every pyramid has the same material colour.

`docs/` also holds the developer extras: `project.schema.json`, `export-settings.schema.json`, `example.project.json` (settings only, not an openable project: its digest is illustrative and it has no `source.png`), and `generate_reference.py` with its fixtures: `reference_colours.csv` (33 core cases), `reference_extended.csv` (edge hues and parameter variants), `reference_sampling.csv` (exact area sampling) and `golden/` (four reference STL meshes with `index.csv`). Run `python docs/generate_reference.py` to regenerate the fixtures, or add `--check` to verify them. The script is an independent reference for document 03, checked against hand-derived values; it is not the application.

Defaults, performance targets, print tolerances and runtime limits are proposals until confirmed; the decision log in document 08 tracks each one. This pack covers the pyramid relief only, not the separate shadow sculpture project.

## Change log

**1.6 (14 December 2026).** Documentation brought in line with the application.
- Loose pieces are now specified: print mode and gap (PR-10, UX-19), piece geometry and bed-sized batches (GE-23), export naming (TA-09), warning W-PRN-004 and error E-GRID-006, test T-31 and decision D-21. The 1000 mm plate limit applies to plates only.
- The backlog records the status of each item, and the validation plan describes what CI runs today.
- The engineering handbook matches the repository layout (`src/app/`, `tests/fixtures/`) and the current CI; the licence decision D-14 is recorded as PolyForm Noncommercial 1.0.0.
- The user guide describes the application as it is today, with a short list of what is still to come.
- README rewritten as an introduction to the project.

**1.5 (8 December 2026).** Pyram3D becomes a web application.
- Platforms are the current and previous Chrome, Edge, Firefox and Safari on desktop; phones and tablets are best effort (NF-01, D-04). The stack is TypeScript, Vite, three.js from npm, Vitest and Playwright, as in CoD3s (D-07, TA-02). Static hosting on GitHub Pages; no installer, signing or update checks (D-10, D-15 superseded).
- Images are decoded in JavaScript so every browser gets the same pixels, and only sRGB input is accepted; other profiles give the new E-IMG-006 (TA-07, D-08). JavaScript meets GE-22 without compiler settings; decode tables ship as constants.
- Export is one ZIP holding the STL and its settings file, replacing the atomic file pair (TA-09, NF-06). Save and export are downloads; the recovery copy lives in the browser (UX-08).
- Log files, crash reports and the Help menu are replaced by in-page errors and a Copy diagnostics button (TA-11). Privacy now means no requests after the page has loaded and no third-party hosts (NF-05).
- Memory and start time are measured in the browser on one reference laptop with Chrome (NF-03, TA-14). Accessibility follows WCAG 2.2 AA for web content (NF-04).
- Tests: CI runs on Linux with Chromium, plus Firefox and WebKit for decoding and determinism (T-05, T-09); axe-core replaces the platform accessibility tools (T-18); T-21 becomes a browser check, T-23 and T-26 are rewritten for the browser; new image assets for sRGB and non-sRGB profiles. Decision D-20 records the desktop-to-web replacements.

**1.4 (2 November 2026).** Output size and UX review.
- Output size is set by width, height or cell size; the value edited last stays fixed when the grid changes (UX-17). Width and height can be shown in mm or cm with two decimals; geometry and files stay in millimetres. A lock between width and height replaces the "Rows follow crop" checkbox; opened, the height sets the rows (UX-14).
- Tip heights stay in millimetres, with a to-scale side view of a low and a tall tip and an option, on by default, to scale them with the output size (UX-18); project.json gains the optional height.scaleWithSize.
- Pitch is now 1–200 mm and stored heights 0.2–400 mm; the 1000 mm plate limit stays. project.json gains the optional grid.sizeAnchor and height.scaleWithSize; the 1.0 contract is amended before release (D-19).
- Settings follow the workflow (Image, Shape, Detail, Output size, Relief, Printer, Export); light controls move to a preview popover; the information panel leads with size, cell and tip heights; responsive layouts for medium and narrow windows.
- Errors appear below their field with a summary above Export and a dimmed, marked preview; warnings also appear below their field.
- Accessibility: radio-group segmented controls, units associated with fields, a visible keyboard hint for the preview and a note when manual rows unlink width and height.
- Readability: one locale-aware number format in every panel, warnings in full only below their field with a linked count in the information panel, and the mapping version moved from the header to Technical; the colour legend moved into a tooltip in the Shape section (UX-06).
- New codes E-FLD-004 to E-FLD-006, E-GRID-004 and E-GRID-005; new test T-30; decisions D-18 and D-19.

**1.3 (1 November 2026).** Review by architecture, development and QA.
- Determinism is now byte-identical within one build and platform and within 0.001 mm across platforms. Achieved with a decode table, no floating-point contraction and a fixed summation order.
- The face order and vertex order are now fully specified, with golden STL files.
- STL normals, byte order and header truncation are defined.
- The vertical grid scale uses rows, and saturation is clamped.
- Versioning follows a defined loading order. The schema accepts 1.x, and new codes W-PRJ-001, E-IO-002 and E-GRID-003 were added.
- Requested crop and "Rows follow crop" are now saved, with exact crop formulas.
- Over-limit shape switches have defined behaviour, and plate size is limited to 1000 mm.
- The canonical source is encoded once without metadata. The source.png limit is 160 MiB, and limits are checked when saving.
- The pipeline is staged with cache keys, and only one job runs at a time.
- Exports write the STL and settings file as a pair, with rollback.
- Archive and image parser hardening, and a structural self-intersection proof as the export gate.
- Measurable performance definitions, and opt-in update checks.
- The test plan now has 29 tests with full traceability, procedures and criteria for manual tests, an expanded asset list, fuzzing, defect severities and release exit criteria.
- Every requirement belongs to exactly one backlog item.
- New sampling fixtures and golden meshes, plus a check mode.

**1.2 (1 November 2026).** Gap analysis: IDs, non-functional requirements, UX rules, error catalogue, glossary, decision log and engineering handbook.

**1.1 (1 November 2026).** Lean edition.

## License and support

Pyram3D is **free for non-commercial use** under the [PolyForm Noncommercial License 1.0.0](LICENSE). Personal, hobby, educational, research and charitable use are all welcome. Using the code or documents in a commercial product or service is not allowed; if that is what you have in mind, please ask me first.

**The models you make with Pyram3D are yours**, to print, gift or sell.

Third-party parts keep their own licences: three.js (MIT) is bundled into the application.

Pyram3D costs nothing and always will. If it gave you something you enjoyed, you can support my work on [Ko-fi](https://ko-fi.com/T0Q82BXFGL) ☕. Thank you, it genuinely helps.
