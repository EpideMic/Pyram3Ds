# Pyram3D Glossary and Decision Log
Version 1.3 • 1 November 2026 • Product and development • Status: draft for review

## Glossary

| Term | Meaning |
|---|---|
| Alpha / tip displacement | Factor 0–0.98 scaling how far saturation moves the apex from the base centroid toward the hue boundary. UI shows 0–98 %; project field tipDisplacement. |
| Apex / tip | Top vertex of a pyramid. |
| Base vertex A, B, C, D | Named corners of a pyramid base that carry the hue anchors (document 03). |
| Canonical source | The oriented sRGB PNG encoded once at import; its exact bytes are saved, hashed and used for all generation (TA-04). |
| Cell | One square of the grid, pitch × pitch mm. Holds one square pyramid or two triangular pyramids. |
| Effective crop | The centred, aspect-corrected rectangle that is actually sampled and saved. |
| Centroid G | Average of a footprint's base vertices; the apex position for neutral colours. |
| Footprint | The base polygon of one pyramid, used for colour averaging. |
| hMin, hMax | Minimum and maximum tip height above the plate top. |
| Mapping version | Identifier of the colour-to-geometry rules, currently PYRAMID_MAPPING_V1. |
| Part A, part B | Lower-left and upper-right triangle of a cell in triangle mode. |
| Pitch | Edge length of a grid cell in millimetres. |
| Plate | Solid base under the pyramids; plate thickness is its height. |
| Preset | Hue-anchor layout per shape: TRI_RGB_V1 or QUAD_RYCB_V1. |
| Requested crop | The rectangle the user draws, before aspect correction. |
| Rows follow crop | Setting (rowsFollowCrop) under which rows are derived from columns and the requested crop (UX-13). |
| Revision | One complete set of settings submitted for generation. |
| Sidecar | The `<name>.settings.json` file written next to an STL export. |
| Skirt | Vertical outer wall from the plate top down to Z=0. |

## Decision log

Status is Proposed until the named role confirms it. Add new decisions at the end; never renumber.

| ID | Decision | Status | Owner |
|---|---|---|---|
| D-01 | Working product name Pyram3D; project extension .pyram3d | Proposed | Product owner |
| D-02 | HSL from encoded sRGB, area averaging in linear light (document 03) | Proposed | Engineering lead |
| D-03 | Triangle mode splits square cells on one diagonal | Proposed | Engineering lead |
| D-04 | Platforms Windows 11 x64 and macOS 14+ Apple silicon; Linux deferred | Proposed | Product owner |
| D-05 | Effective crop centred inside requested crop; rows follow columns by default | Proposed | Product owner |
| D-06 | Deterministic binary STL; mesh digest over exact file bytes; byte-identical within one build and platform, 0.001 mm across platforms (GE-22) | Proposed | Engineering lead |
| D-07 | UI framework and language | Open, decide in B-0 | Engineering lead |
| D-08 | Image decoding and colour-management libraries | Open, decide in B-0 | Engineering lead |
| D-09 | Mesh validation approach and library | Open, decide in B-0 | Engineering lead |
| D-10 | Installer, signing and update mechanism | Open, decide in B-0 | Engineering lead |
| D-11 | Reference printer and material (B-1); exact PrusaSlicer and Bambu Studio versions (start of B-5) | Open | Maker tester |
| D-12 | Printability warning thresholds (TA-10) and T-20 print tolerances | Proposed, calibrate in B-1 | Maker tester |
| D-13 | Performance targets (NF-02, NF-03) | Proposed, confirm in B-1 | Engineering lead |
| D-14 | Application licence | Open | Product owner |
| D-15 | Update checks are opt-in and off by default (NF-05) | Proposed | Product owner |
| D-16 | Stored source is 8-bit unless the input had more than 8 bits per channel; limit source.png to 160 MiB (TA-04, TA-13) | Proposed | Engineering lead |
| D-17 | Export gate uses the structural self-intersection proof (GE-21); full test only in CI | Proposed | Engineering lead |
