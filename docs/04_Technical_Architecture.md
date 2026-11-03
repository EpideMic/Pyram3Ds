# Pyram3D Technical Architecture
Version 1.4 • 2 November 2026 • Development team • Status: draft for review

TA-xx IDs are referenced by documents 05 and 06. Engineering practices are in document 09; decisions are logged in document 08.

## Decisions and contracts

**TA-01 Structure and pipeline.** Use a local application with separate UI, deterministic processing core and persistence modules. The core runs headless so it can be tested without the UI, and builds an indexed mesh; STL (and later 3MF) serialisers sit on top of it. Stages:

| Stage | Runs when | Inputs (cache key) | Output |
|---|---|---|---|
| Import | Once per imported image | File bytes | Canonical source.png bytes, its digest, decoded integer pixels |
| Sample | Crop, grid, shape or background changes | Source digest, crop, columns, rows, shape, background | Linear average per footprint |
| Map | Additionally on pitch, plate, heights, invert or alpha changes | Sample output plus those settings, with heights in mm | Apex per pyramid |
| Mesh and validate | After Map | Map output | Immutable indexed mesh and validation result |

Changing only heights or inversion must not resample. Changing the output size changes the pitch and, while heights scale with the output size (UX-18), the heights; it reruns Map but not Sample. The display unit (UX-17) is outside the pipeline. Preview and export share the same mesh. Exports serialise an immutable mesh snapshot of the active revision.

**TA-02 Technology selection.** Choose the UI framework, language, image and colour-management libraries and mesh validator in backlog item B-0, recorded as decisions in document 08. Selection criteria: deterministic double-precision core testable from the command line and able to meet GE-22; GPU preview of 650 000 triangles (above the GE-16 maximum) at 30 frames per second on the reference machine; ICC profile support; signed installers for both platforms (NF-01); licences compatible with distribution (document 09); active maintenance of image decoders.

**TA-03 State and concurrency.** Each generation request carries a revision ID and all settings. At most one generation job runs at a time; a newer revision cancels it at cooperative checkpoints no more than 100 ms apart. Stale results are discarded. Export requires successful validation of the active revision. Undo snapshots contain all saved settings including requestedCrop, rowsFollowCrop and sizeAnchor, not geometry. Save, recovery write and export are serialised through one file-operation queue. The application holds no lock on project files; on save it compares the file's modification time with the time of opening and asks before overwriting a file changed by another program.

**TA-04 Project file and canonical source.** Extension `.pyram3d`. ZIP (deflate or stored; no encryption, ZIP64, symbolic links or directories) with exactly project.json and source.png at the archive root. At import the image is decoded, oriented and converted to sRGB once, then encoded as PNG: 8 bits per channel unless the input had more than 8 bits per channel, in which case 16 bits; alpha only when the input had transparency. The PNG must carry no iCCP, sRGB, gAMA, cHRM or eXIf chunks. These exact bytes are kept for the session and reused for save, recovery and digests. Validate settings and verify source dimensions and digest on open. Keep pixels as integers in memory; linear values come from the decode table (GE-04).

**TA-05 Digests.** source.sha256 is the lowercase hex SHA-256 of the canonical source.png bytes, also for exports of a project that was never saved. The sidecar's meshSha256 is the SHA-256 of the exact STL file bytes.

**TA-06 Version compatibility.** schemaVersion is "major.minor". Minor versions add optional fields only, and never fields that change geometry; geometry changes need a new mapping ID or major version. The application reads every minor version of its own major. Unknown properties are tolerated only when the file's minor version is newer than the application's; saving such a file warns first (W-PRJ-001) because those fields are dropped. Older files are upgraded on save. A newer major version fails with E-PRJ-002. mappingVersion and preset IDs are never changed silently.

**TA-07 Image input scope.** The file type is detected from its content; the extension is ignored. PNG: 8 or 16 bits, greyscale, RGB, palette (including tRNS transparency), with or without alpha, interlaced or not; honour iCCP, sRGB, gAMA and cHRM chunks; APNG uses the default image with warning W-IMG-002. JPEG: baseline and progressive, 8-bit, greyscale or RGB (YCbCr), with optional embedded ICC profile and EXIF orientation. Reject CMYK, YCCK, 12-bit and arithmetic-coded JPEG (E-IMG-005). Missing profile: assume sRGB. Invalid profile: assume sRGB with warning W-IMG-001. Convert with relative colorimetric intent and black point compensation; clip out-of-gamut values.

**TA-08 Loading and security.** Open a project in this order, stopping at the first failure:
1. Archive structure: reject encryption, ZIP64, symbolic links, directories, absolute, drive-letter or traversal paths, names differing only in case, duplicate entries, local and central header mismatches and CRC errors (E-PRJ-001).
2. Read project.json of at most 1 MiB; reject duplicate keys, NaN and nesting deeper than 16 (E-PRJ-001).
3. schemaVersion major newer than supported → E-PRJ-002.
4. Unknown mappingVersion or preset ID → E-PRJ-004.
5. Schema validation → E-PRJ-001.
6. Semantic rules: crop inside source bounds, effective crop at least 1 × 1 pixel, crop aspect (GE-11), hMax >= hMin, pyramid and plate size limits (TA-13) → E-PRJ-001.
7. Read source.png header and check dimensions against TA-13 before inflating; cap actual inflated bytes, not sizes declared in headers; ICC and other ancillary chunks at most 4 MiB in total (E-PRJ-001).
8. Decode, then compare digest and dimensions → E-PRJ-003.

The same pixel, size and chunk limits apply to imported images. Decoders run with these limits enforced before allocation.

**TA-09 Export.** Binary STL per GE-17 and GE-18, in millimetres. The sidecar is written next to the STL as `<name>.settings.json` and validates against export-settings.schema.json. Both files are written as a pair:
1. Write both to temporary files in the target folder and flush them.
2. Rename any existing targets to `.bak`.
3. Rename both temporary files to their final names, using an atomic replace where the platform offers one (ReplaceFileW on Windows, rename on macOS).
4. On success delete the `.bak` files; on any failure restore them and delete the temporary files.

The end state is always either both old files or both new files. Confirm before overwriting. STL alone does not retain mapping semantics.

**TA-10 Printability warnings.** Proposed rules, to be calibrated with physical samples: W-PRN-001 when plate width or height exceeds the printer bed (Printer section, stored as an application preference, default 220 × 220 mm); W-PRN-002 when hMax > 1.5 × pitch, that is a tallest tip above 1.5 × the cell size; W-PRN-003 when pitch < 2 mm and tip displacement > 90 %. Warnings never block export.

**TA-11 Logging and diagnostics.** Local rotating log in the application data folder (5 files of up to 5 MiB). Log operations, timings, errors and settings; log file names but not full paths or image content. No telemetry or crash upload. A crash writes a local report to the same folder, under the same content rules, which the user may attach to a support request.

**TA-12 Proposed defaults.** Triangle RGB; inversion on; output width 144 mm as the size anchor, giving pitch 3 mm at 48 columns; display unit mm; plate 1.2 mm; tip heights 0.8 to 4 mm, scaling with the output size; alpha 0.95; background white; 48 columns on import; rows follow crop; printer bed 220 mm. Validate against physical samples before release.

**TA-13 Limits.** Input file <=25 MiB; <=16 000 000 pixels; each axis <=16384. Imported images and stored source.png share the pixel and axis limits; the 25 MiB file limit applies to imported files only. project.json <=1 MiB; source.png <=160 MiB. Grid axes 1 to 500; <=100000 pyramids (so triangle mode allows at most 50000 cells); plate width and height <=1000 mm. Pitch 1 to 200 mm; plate 0.8 to 10 mm; tip heights 0.2 to 400 mm; alpha 0 to 0.98; printer bed 50 to 1000 mm. The same limits are checked when saving. Schema and runtime must agree. These limits require benchmark review.

**TA-14 Reference machine.** For NF-02 and NF-03: Windows: 4-core x64 CPU, 8 GiB RAM, integrated GPU with OpenGL 3.3 or Direct3D 11. macOS: Apple M1, 8 GiB RAM.

## Error catalogue

Messages are user-facing wording; product confirms them (document 05). Placeholders are in braces; {reason} is the operating system's error text.

| Code | Condition | Message |
|---|---|---|
| E-IMG-001 | Content is not PNG or JPEG | This file is not a PNG or JPEG image. |
| E-IMG-002 | Decoding failed | The image could not be read. It may be damaged. |
| E-IMG-003 | File larger than 25 MiB | Images must be 25 MiB or smaller. |
| E-IMG-004 | Pixel or axis limit exceeded | Images can have at most 16 000 000 pixels and 16 384 pixels per side. |
| E-IMG-005 | CMYK, YCCK, 12-bit or arithmetic-coded JPEG | This kind of image is not supported. Save it as an RGB PNG or standard JPEG and try again. |
| E-FLD-001 | Value out of range | Enter a value from {min} to {max} {unit}. |
| E-FLD-002 | hMax < hMin | The tallest tip must be at least the lowest tip. |
| E-FLD-003 | Not a number | Enter a number. |
| E-FLD-004 | Scaled lowest tip below 0.2 mm (UX-18) | With {pitch} mm cells the lowest tip scales to {height} mm, but tips need at least 0.2 mm. Raise the lowest tip or the cell size. |
| E-FLD-005 | Output width or height not greater than 0 | Enter a number greater than 0. |
| E-FLD-006 | Scaled tallest tip above 400 mm (UX-18) | With {pitch} mm cells the tallest tip scales to {height} mm, but the maximum is 400 mm. Lower the tallest tip or the cell size. |
| E-GRID-001 | Effective crop smaller than 1 × 1 source pixel | The crop area is too small. Draw a larger crop. |
| E-GRID-002 | Pyramid limit exceeded, including after a shape switch | This grid makes {count} pyramids. The limit is 100 000. Reduce columns or rows. |
| E-GRID-003 | Plate wider or taller than 1000 mm | A plate can be at most 1000 mm (1 m) on each side. Make the output smaller. |
| E-GRID-004 | Pitch derived from the anchored width or height outside 1–200 mm (UX-17) | With {count} {columns or rows} each cell would be {pitch} mm, but cells must be 1 to 200 mm. Enter {min} to {max} {unit}, or change the grid. |
| E-GRID-005 | Unlinked height gives fewer than 1 or more than 500 rows (UX-14) | With {pitch} mm cells this height needs {count} rows, but rows must be 1 to 500. Enter {min} to {max} {unit}. |
| E-PRJ-001 | Archive, JSON, schema or semantic failure | This file is not a valid Pyram3D project. |
| E-PRJ-002 | Newer major schema version | This project needs a newer version of Pyram3D ({version}). |
| E-PRJ-003 | Source digest or dimensions mismatch | The project's image does not match its settings. The file may be damaged. |
| E-PRJ-004 | Unknown mapping or preset ID | This project uses a colour mapping that this version does not support ({id}). |
| E-IO-001 | Save, export or recovery write failed | Could not save {file}. Your previous file was not changed. {reason} |
| E-IO-002 | File cannot be opened or read | Could not open {file}. {reason} |
| E-MESH-001 | Generated mesh failed a GE-15 or GE-21 check: closed, winding, volume, degenerate, apex-inside | The model failed the {check} check, so export is disabled. Please report this problem. |
| W-IMG-001 | Invalid colour profile | The image's colour profile could not be used; sRGB was assumed. |
| W-IMG-002 | Animated PNG | Only the first frame of this animated image is used. |
| W-PRJ-001 | Saving a file from a newer minor version | This project was made with a newer version. Saving here removes settings this version does not know. |
| W-PRN-001 | Larger than printer bed | The plate ({width} × {height} mm) is larger than your printer bed ({bed} × {bed} mm). |
| W-PRN-002 | Tall tips | Tips taller than 1.5 × the cell size may break. Consider a lower tallest tip. |
| W-PRN-003 | Fine, strongly displaced tips | Small cells with strong tip displacement may print poorly. |

E-MESH-001 indicates a defect; it is tested through a fault-injection hook in the core.

## Open decisions

Technology stack (TA-02), confirmation of platforms (NF-01), performance targets after measurement, printability thresholds after physical samples, and reference printer and slicer versions (document 06). No server upload or account is required.
