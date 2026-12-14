# Pyram3D Product Requirements
Version 1.5 • 8 December 2026 • Product and engineering • Status: draft for review

Requirement IDs (PR-xx functional, NF-xx non-functional) are referenced by documents 05 and 06. Terms are defined in document 08. "Proposed" marks a decision that is not yet confirmed; see the decision log in document 08.

## Scope and requirements

**PR-01 Purpose.** Convert an uploaded image into a printable relief. Every pyramid has the same material colour. Apex position encodes hue and saturation; height encodes lightness. The result remains monochrome.

**PR-02 Required controls.** Shape (three or four side faces), image crop, grid columns and rows, output size (width, height or cell size, UX-17), plate thickness, lowest and tallest tip height with the option to scale them with the output size (UX-18), tip displacement, printer bed size, transparency background colour, an independent Invert brightness switch and a 3D preview. Ranges and steps are defined in document 02.

**PR-03 Colour mapping.** Triangle: red, green and blue corners. Square: red, yellow, cyan and blue corners. Neutral colours have centred tips. Exact coordinates and formulas are defined only in document 03.

**PR-04 Image preparation.** Accept PNG and JPEG within the input scope of document 04, apply orientation, convert supported profiles to sRGB and composite transparency against the selected background colour (default white). Crop without stretching. Average source colours independently over each pyramid footprint.

**PR-05 Grid behaviour.** Square mode creates one pyramid per grid cell; triangle mode creates two. Display total count and physical dimensions. The user sets the output size directly; the relief can scale with it. Switching shape preserves source, crop and common settings, then resamples the image. Crop, columns and rows follow the coupling rules in document 02. A shape switch that exceeds the pyramid limit is applied, shows E-GRID-002 and disables export until the grid is reduced.

**PR-06 Output.** Save an editable project (`.pyram3d`) containing source image and settings; the browser downloads it, and it is opened again by choosing or dropping the file. Export a connected watertight binary STL in millimetres, with a settings sidecar, downloaded together as one ZIP (TA-09). The preview and export use the same generated geometry. Export output is deterministic (document 03).

**PR-07 Editing safety.** Provide undo and redo for setting changes, confirm before discarding unsaved changes and offer recovery of unsaved work after the tab or browser closed unexpectedly (UX-08).

**PR-08 Printability warnings.** Warn, without blocking export, when the plate exceeds the configured printer bed or when tips are likely to be fragile (rules in document 04).

**PR-09 MVP boundary.** One material, rectangular plate, processing in the browser on the user's device, English user interface. Geometry, files and printer settings are in millimetres; output width and height can also be shown in centimetres (UX-17). Exclude physical colour reconstruction, coloured lighting, equilateral layouts, automatic tiling, batch processing, inch units and localisation.

## Non-functional requirements

All targets are proposed and must be confirmed by benchmarks on the reference machine (document 04) during backlog item B-1.

**NF-01 Platforms.** A web application served as static files (D-07, D-10). Supported: the current and previous major versions of Chrome, Edge, Firefox and Safari on desktop operating systems with WebGL 2. Phones and tablets are best effort: the application must load and work there, but performance targets and release tests do not apply to them.

**NF-02 Responsiveness.** Preview rebuild of a 48 × 32 triangle grid within 0.5 s; 100 000 pyramids (316 × 316 squares or 500 × 100 triangle cells) within 5 s; export at those grids within 10 s. During rebuilds, input reaches the UI within 100 ms. Preview renders at least 30 frames per second at the maximum grid. Each figure is the median of 5 runs after one warm-up on the reference machine (TA-14).

**NF-03 Resources.** Peak JavaScript heap (as reported by the browser's memory tools for the page) below 2 GiB at maximum limits. Start, from navigation until the page accepts input with the application files already in the browser cache, below 3 s.

**NF-04 Accessibility.** Meet WCAG 2.2 level AA for web content, including keyboard operation, visible focus, labelled controls, 4.5:1 text contrast, no information by colour alone.

**NF-05 Privacy.** After the page has loaded, no network access is required and none happens. All code, styles and fonts are served from the application's own site; no CDN or third-party requests. No telemetry, accounts or uploads. Images, projects, recovery copies and diagnostics stay in the user's browser and on their device.

**NF-06 Reliability.** A failed save or export loses no work: the open project and its recovery copy stay intact, and no partial file is offered for download. The STL and its settings file are always delivered together (TA-09).

**NF-07 Determinism.** Identical inputs produce byte-identical STL files with the same build on the same platform; a platform is one browser engine on one operating system. Across platforms, triangle count and order are identical and coordinates agree within 0.001 mm (GE-22).

## Readiness

User requirements are fixed above. HSL mapping, split triangle grid, file contract, defaults and NFR targets are proposed implementation decisions; the web platform is decided (D-04, D-07). Confirm browser versions and print parameters before release. Start development with a geometry prototype and small print samples.
