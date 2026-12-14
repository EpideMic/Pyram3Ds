# Pyram3D documentation pack

Version 1.5 — web edition — 8 December 2026. All documents are in English. Markdown is the source of truth; Word versions can be exported from it when needed.

1. Product requirements (PR-xx, NF-xx)
2. Interaction specification (UX-xx, control table)
3. Colour and geometry specification (GE-xx) — normative formulas, coordinates and face table
4. Technical architecture (TA-xx) — pipeline, contracts, loading order, limits and error catalogue
5. Delivery backlog (B-x) — build order, acceptance, ownership and risks
6. Validation plan (T-xx) — tests, assets, defect severity, exit criteria and traceability
7. User guide
8. Glossary and decision log (D-xx)
9. Engineering handbook — repository, CI, standards and release

Triangle mapping is RGB; square mapping is red yellow cyan blue. Brightness inversion is independent of shape. All pyramids use the same material colour.

Developer extras in docs/: project.schema.json, export-settings.schema.json, example.project.json, generate_reference.py and its fixtures: reference_colours.csv (33 core cases), reference_extended.csv (edge hues and parameter variants), reference_sampling.csv (exact area sampling) and golden/ (four reference STL meshes with index.csv). Run `python generate_reference.py` to regenerate the fixtures or `python generate_reference.py --check` to verify them. The script is a reference for document 03, checked against hand-derived values; it is not the application. The example is settings only, not an openable project: its illustrative digest must be replaced and source.png supplied.

Pyram3D is a web application (decisions D-04, D-07, D-08, D-10 and D-20). Defaults, performance targets, print tolerances and runtime limits are proposals; see the decision log in document 08. The application, benchmarks and physical print validation have not been completed. This pack covers the pyramid concept, not the separate shadow sculpture project.

## Change log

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

## Application

The application is a browser app built with TypeScript, Vite and three.js (decision D-07). It is still at prototype scope (backlog B-1): it implements the document 03 core for trying the concept and printing swatches.

```powershell
npm install
```
```powershell
npm run dev
```

| Script | Purpose |
|--------|---------|
| `npm run dev` | Dev server at http://localhost:5173 |
| `npm test` | Core and fixture tests (Vitest): every row of the reference CSVs, and STL output byte for byte against docs/golden |
| `npm run build` | Type check, build the app into `dist/` and add the rendered documents |
| `npm run preview` | Serve `dist/` at http://localhost:4173 |
| `npm run test:e2e` | Browser tests (Playwright) against a fresh build. Set `PW_CHANNEL=msedge` (or `chrome`) to use an installed browser, or run `npx playwright install chromium` once |
| `python docs/generate_reference.py --check` | Fixtures still match the independent Python reference |

```
src/core/   deterministic core, no DOM: colour, geometry, grid, sample, mesh, stl, zip
src/app/    settings.ts: the settings panel without the DOM (limits, checks, output size, derived values)
src/ui/     viewer.ts (three.js preview), draw.ts (2D views), exporter.ts (STL and sidecar)
src/main.ts UI wiring
tests/      unit (Vitest) and e2e (Playwright) suites, fixtures
```

Print as **Loose pieces** (not yet in the documents): every pyramid becomes a closed loose piece without a plate, for gluing onto a wall or board. Pieces keep their picture position and orientation, are separated by the gap, and are split into near-equal batches that fit the printer bed. Each batch is written as `<name>_pieces_r<row>c<column>.stl` (row from the top, column from the left) with its settings file; with more than one batch, all files come as one `<name>_pieces.zip`. The 1000 mm plate limit does not apply in this mode; the 100 000 pyramid limit does.

**Output size** (document 02, UX-17 and UX-18): width, height and cell size are three linked fields for one value, the pitch. The one edited last stays fixed when columns, rows or the crop change, and the others are recomputed. A lock joins width and height; opened, the height sets the rows. Width and height are entered in mm or cm with up to two decimals (a per-browser preference); cell size, plate, gap and bed stay in mm. Cell size is 1–200 mm, so wall-sized pictures are possible with Loose pieces. Tip heights are in mm with a to-scale side view; with "Scale heights with output size" on, they keep their proportion to the cell size when the output is scaled.

**Look and theme**: the same visual language as CoD3s, the sister project: navy panels, amber accent, amber uppercase section headings, brand block with logo, and view buttons at the top right. The light theme follows the operating system's setting; the theme picker in the settings footer is hidden for now.

Not implemented yet: crop editor (the full image is the requested crop), save and open, undo and recovery, the TA-07 decoders (the browser's decoding is used), the single export ZIP of TA-09 (a plate exports as two files), Copy diagnostics, workers and cancellation.

## License & support

Pyram3D is **free for non-commercial use** under the
[PolyForm Noncommercial License 1.0.0](LICENSE): personal, hobby, educational, research and
charitable use are all welcome. Using the code or documents in a commercial product or service is
not allowed. If you would like to do that, please ask.

**Models you make with Pyram3D are yours**, including to print, gift or sell.

Third-party parts keep their own licenses: three.js (MIT), bundled into the application.

Pyram3D costs nothing and never will. If it was useful to you, you can support my work on
[Ko-fi](https://ko-fi.com/T0Q82BXFGL) ☕. Thank you!
