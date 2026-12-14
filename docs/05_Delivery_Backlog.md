# Pyram3D Delivery Backlog
Version 1.6 • 14 December 2026 • Product and development • Status: draft for review

This document sets the order in which Pyram3D is built and how each step is accepted. Each requirement ID belongs to exactly one backlog item, and that item's acceptance tests prove it (traceability in document 06). Estimates are made at planning and recorded here.

## Build order and acceptance

Each item ends with its status on 14 December 2026, so this document is also the honest answer to "how far along is it?".

**B-0 Foundations.** Delivers TA-02 and document 09; records decisions D-07 to D-10 (document 08). Set up the repository, CI pipeline and coding standards on the decided web stack, porting the existing JavaScript core to TypeScript; produce wireframes for document 02; create the test assets (document 06). Acceptance: CI builds, runs the fixture check (`generate_reference.py --check`) and deploys the site; decisions are recorded; wireframes are reviewed by product; test assets are committed. Estimate: TBD.
*Status: mostly done.* The stack, the TypeScript port, CI (type check, unit tests, fixture check, browser tests in Chromium) and deployment to GitHub Pages are in place, and the decisions are recorded. No separate wireframes were made; the application serves as the working wireframe. Open: lint and format checks, schema validation of the example files, the licence scan and the full test asset set (only two image fixtures exist so far).

**B-1 Mapping and mesh core.** Delivers PR-01, PR-03, GE-01, GE-05 to GE-09, GE-12 to GE-17, GE-19, GE-21, GE-22. Implement the headless core from document 03 for given footprint colours, without image import. Run a first benchmark and print swatches. Acceptance: T-01 to T-03, T-08 and T-09 (same-platform part) pass; swatches printed and reviewed (T-20, swatch stage); benchmark results recorded for D-13. Estimate: TBD.
*Status: core complete.* The core lives in `src/core/`, reproduces every row of the reference fixtures and writes the golden STL files byte for byte (with the reference version in the header). Open: swatch prints with recorded results, and a first benchmark for D-13.

**B-2 Import and sampling.** Delivers PR-04, TA-01, TA-07, GE-02 to GE-04, GE-10, GE-11. Implement detection, JavaScript decoding, orientation, the sRGB check, canonical source, staged pipeline and exact area sampling. Acceptance: T-05, T-06, T-24 and T-25 (image parsers) pass. Estimate: TBD.
*Status: in progress.* Content detection, exact area sampling and a cached Sample stage work. The browser still decodes and orients images, so the TA-07 decoders, the sRGB check and the canonical source.png are open, as are T-05, T-24 and T-25.

**B-3 Controls and preview.** Delivers PR-02, PR-05, PR-07, PR-08, PR-09, PR-10, UX-01 to UX-19, TA-03, TA-10, TA-12, GE-23. Implement all controls, crop and grid coupling, output size and scaled tip heights, legend, preview, undo and redo, recovery, warnings and loose pieces. Acceptance: T-04, T-07, T-15 to T-17, T-18 (automated part), T-27, T-30 and T-31 pass. Estimate: TBD.
*Status: in progress.* Shape, grid, output size with the lock and display unit, scaled tip heights with the side view, legend, preview with keyboard control and light popover, field errors with the export summary, warnings with remedies and loose pieces all work. Open: the crop editor (UX-12; the whole image is the requested crop), undo and redo, recovery, generation in a Web Worker with cancellation (TA-03), and axe-core checks.

**B-4 Save and export.** Delivers PR-06, NF-06, NF-07, TA-04 to TA-06, TA-08, TA-09, TA-13, GE-18, GE-20. Implement the project contract, loading order, save as download, the export ZIP, deterministic STL and sidecar. Acceptance: T-09 (cross-platform part), T-10, T-12 to T-14, T-25 (archives), T-28 and T-29 pass. Estimate: TBD.
*Status: started.* Deterministic STL, the sidecar and the ZIP of loose-piece batches work, and every export is validated first. Open: saving and opening projects with the TA-08 loading order, one ZIP for a plate export (it currently downloads as two files), digests of the canonical source, and the cross-browser determinism run.

**B-5 Validate release.** Delivers NF-01 to NF-05, TA-11, TA-14. Run document 06 in full, confirm error wording, and complete the manual tests. Acceptance: T-11, T-18 (manual part), T-19, T-20 (release stage), T-21 to T-23 and T-26 pass; release exit criteria in document 06 are met. Estimate: TBD.
*Status: not started.* The privacy check of T-23 already runs in CI as a browser test.

## Ownership

Pyram3D is a one-person project for now, so these roles describe responsibilities rather than people; the author holds them all until others join.

| Area | Role | Name |
|---|---|---|
| Scope, user wording, error messages, release sign-off | Product owner | TBD |
| Mapping, architecture, performance limits | Engineering lead | TBD |
| Acceptance evidence, defect triage | Quality engineer | TBD |
| Printer and material results | Maker tester | TBD |
| Wireframes and accessibility | Designer | TBD |

## Risks

| ID | Risk | Impact | Mitigation | Owner |
|---|---|---|---|---|
| R-01 | Tips break or print poorly at default settings | Unusable output | Swatches in B-1 before UI work; calibrate TA-10 thresholds | Maker tester |
| R-02 | Exact area sampling too slow at 100 000 pyramids | Misses NF-02 | Benchmark in B-1; parallelise per footprint while keeping GE-04 summation order; lower limits if needed | Engineering lead |
| R-03 | Users' images often carry non-sRGB profiles (for example Display P3 from phones), which E-IMG-006 rejects | Users cannot load common photos | Clear error wording with a fix; measure how often it happens in T-22 and revisit D-08 if it blocks users | Product owner |
| R-04 | Full self-intersection test too slow at scale | Slow export | Export gate uses the GE-21 structural proof; full test only in CI (T-08) | Engineering lead |
| R-05 | Relief does not visibly convey the image | Product value | Print and review swatches and one full image in B-1 | Product owner |
| R-06 | Slicers disagree on STL acceptance | Support load | Test two pinned slicers (T-11) | Quality engineer |
| R-07 | Browser maths differences exceed GE-22 tolerance | Failing cross-browser tests | Decode tables as constants, fixed summation order; CI compares golden outputs in Chromium, Firefox and WebKit | Engineering lead |

## Definition of done

Linked tests pass in CI, errors use catalogue wording, accessibility checks for the touched UI pass, and documentation matches the implemented behaviour. Before release, record supported systems, tested print settings, measured performance and known limitations.

## Deferred

Splitting a plate into joinable tiles, equilateral triangles, custom mappings, 3MF, batch processing, inch units and localisation follow a usable MVP. Physical colour reconstruction would require separate optical design.
