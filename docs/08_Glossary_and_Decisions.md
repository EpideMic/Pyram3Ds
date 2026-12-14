# Pyram3D Glossary and Decision Log
Version 1.6 • 14 December 2026 • Product and development • Status: draft for review

## Glossary

The words used across the pack, and the decisions behind it.

| Term | Meaning |
|---|---|
| Alpha / tip displacement | Factor 0–0.98 scaling how far saturation moves the apex from the base centroid toward the hue boundary. UI shows 0–98 %; project field tipDisplacement. |
| Apex / tip | Top vertex of a pyramid. |
| Batch | In loose-pieces mode, a block of neighbouring cells whose pieces fit the printer bed; each batch is one STL (GE-23, TA-09). |
| Base vertex A, B, C, D | Named corners of a pyramid base that carry the hue anchors (document 03). |
| Canonical source | The oriented sRGB PNG encoded once at import; its exact bytes are saved, hashed and used for all generation (TA-04). |
| Cell | One square of the grid, pitch × pitch mm. Holds one square pyramid or two triangular pyramids. |
| Cell size | User-interface name for the pitch. |
| Display unit | mm or cm, used to enter and show output width and height (UX-17). A per-browser preference; geometry and files stay in mm. |
| Effective crop | The centred, aspect-corrected rectangle that is actually sampled and saved. |
| Centroid G | Average of a footprint's base vertices; the apex position for neutral colours. |
| Footprint | The base polygon of one pyramid, used for colour averaging. |
| Gap | Smallest distance between two loose pieces in mm (UX-19, GE-23). |
| hMin, hMax | Minimum and maximum tip height above the plate top, in mm. Shown in the user interface as lowest and tallest tip; they can scale with the pitch (UX-18). |
| Loose piece | A single pyramid printed as its own closed solid without a plate, for gluing onto a surface (PR-10). |
| Mapping version | Identifier of the colour-to-geometry rules, currently PYRAMID_MAPPING_V1. |
| Output size | Width and height of the model: columns × pitch by rows × pitch. |
| Part A, part B | Lower-left and upper-right triangle of a cell in triangle mode. |
| Platform | One browser engine on one operating system, for example Firefox on Windows (NF-07, GE-22). |
| Pitch | Edge length of a grid cell in millimetres; shown as Cell size. |
| Plate | Solid base under the pyramids; plate thickness is its height. |
| Print mode | Plate or loose pieces (UX-19); stored in the sidecar as print.mode. |
| Preset | Hue-anchor layout per shape: TRI_RGB_V1 or QUAD_RYCB_V1. |
| Requested crop | The rectangle the user draws, before aspect correction. |
| Rows follow crop | Setting (rowsFollowCrop) under which rows are derived from columns and the requested crop (UX-13). Shown as the closed lock between output width and height. |
| Revision | One complete set of settings submitted for generation. |
| Sidecar | The `<name>.settings.json` file written next to an STL export. |
| Size anchor | Which of output width, output height or pitch stays fixed when the grid changes; the field edited last (sizeAnchor, UX-17). |
| Skirt | Vertical outer wall from the plate top down to Z=0. |

## Decision log

Status is Proposed until the named role confirms it. Add new decisions at the end; never renumber.

| ID | Decision | Status | Owner |
|---|---|---|---|
| D-01 | Working product name Pyram3D; project extension .pyram3d | Proposed | Product owner |
| D-02 | HSL from encoded sRGB, area averaging in linear light (document 03) | Proposed | Engineering lead |
| D-03 | Triangle mode splits square cells on one diagonal | Proposed | Engineering lead |
| D-04 | Platforms: current and previous major versions of Chrome, Edge, Firefox and Safari on desktop with WebGL 2; phones and tablets best effort (NF-01). Replaces Windows 11 and macOS 14 | Decided | Product owner |
| D-05 | Effective crop centred inside requested crop; rows follow columns by default | Proposed | Product owner |
| D-06 | Deterministic binary STL; mesh digest over exact file bytes; byte-identical within one build and platform, 0.001 mm across platforms (GE-22) | Proposed | Engineering lead |
| D-07 | Web application in TypeScript, built with Vite; three.js bundled from npm; Vitest for unit and fixture tests, Playwright for browser tests; the same stack as the sister project CoD3s | Decided | Engineering lead |
| D-08 | PNG and JPEG are decoded in JavaScript, not by the browser, so pixels are identical in every browser. Only sRGB input is accepted; other colour profiles give E-IMG-006 (TA-07). No colour-management library | Decided | Engineering lead |
| D-09 | Mesh validation approach and library. Proposed: the core's own validator (src/core/mesh.ts) with the GE-15 topology checks and the GE-21 proof, no library; a full triangle-triangle test only in CI (T-08) | Proposed | Engineering lead |
| D-10 | No installer or signing: static files on GitHub Pages; a reload loads the new version, so there is no update check | Decided | Engineering lead |
| D-11 | Reference printer and material (B-1); exact PrusaSlicer and Bambu Studio versions (start of B-5) | Open | Maker tester |
| D-12 | Printability warning thresholds (TA-10) and T-20 print tolerances | Proposed, calibrate in B-1 | Maker tester |
| D-13 | Performance targets (NF-02, NF-03) | Proposed, confirm in B-1 | Engineering lead |
| D-14 | Application licence: PolyForm Noncommercial 1.0.0. Models made with Pyram3D belong to their makers | Decided | Product owner |
| D-15 | Update checks are opt-in and off by default (NF-05). Superseded by D-10 and D-20: there are no update checks | Superseded | Product owner |
| D-16 | Stored source is 8-bit unless the input had more than 8 bits per channel; limit source.png to 160 MiB (TA-04, TA-13) | Proposed | Engineering lead |
| D-17 | Export gate uses the structural self-intersection proof (GE-21); full test only in CI | Proposed | Engineering lead |
| D-18 | Output size is set by width, height or cell size with the last edited value as anchor; tip heights stay in millimetres and scale with the cell size by default, with a to-scale side view; output width and height may be shown in mm or cm with two decimals, and are linked by a lock that can be opened to set height separately; inch units stay deferred (UX-14, UX-17, UX-18) | Proposed | Product owner |
| D-19 | Pitch limit raised to 200 mm and stored heights to 0.2–400 mm; optional grid.sizeAnchor and height.scaleWithSize added. The 1.0 project contract is amended in place because no 1.0 files exist outside development; after the first release such changes follow TA-06 | Proposed | Engineering lead |
| D-20 | Desktop-only requirements are replaced for the web (version 1.5): STL and settings are exported as one ZIP instead of an atomic file pair; log files, crash reports and the Help menu are replaced by in-page errors and a Copy diagnostics button; the recovery copy is kept in the browser (IndexedDB); performance and memory are measured in a named browser on one reference laptop; accessibility follows WCAG 2.2 AA for web content | Decided | Engineering lead |
| D-21 | Loose pieces as a second print mode: every pyramid a closed piece without a plate, separated by a gap and split into near-equal bed-sized batches, exported as one ZIP. The 1000 mm plate limit does not apply; the pyramid limit does (PR-10, UX-19, GE-23) | Proposed | Product owner |
