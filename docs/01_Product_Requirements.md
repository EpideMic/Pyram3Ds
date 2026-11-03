# Pyram3D Product Requirements
Version 1.4 • 2 November 2026 • Product and engineering • Status: draft for review

Requirement IDs (PR-xx functional, NF-xx non-functional) are referenced by documents 05 and 06. Terms are defined in document 08. "Proposed" marks a decision that is not yet confirmed; see the decision log in document 08.

## Scope and requirements

**PR-01 Purpose.** Convert an uploaded image into a printable relief. Every pyramid has the same material colour. Apex position encodes hue and saturation; height encodes lightness. The result remains monochrome.

**PR-02 Required controls.** Shape (three or four side faces), image crop, grid columns and rows, output size (width, height or cell size, UX-17), plate thickness, lowest and tallest tip height with the option to scale them with the output size (UX-18), tip displacement, printer bed size, transparency background colour, an independent Invert brightness switch and a 3D preview. Ranges and steps are defined in document 02.

**PR-03 Colour mapping.** Triangle: red, green and blue corners. Square: red, yellow, cyan and blue corners. Neutral colours have centred tips. Exact coordinates and formulas are defined only in document 03.

**PR-04 Image preparation.** Accept PNG and JPEG within the input scope of document 04, apply orientation, convert supported profiles to sRGB and composite transparency against the selected background colour (default white). Crop without stretching. Average source colours independently over each pyramid footprint.

**PR-05 Grid behaviour.** Square mode creates one pyramid per grid cell; triangle mode creates two. Display total count and physical dimensions. The user sets the output size directly; the relief can scale with it. Switching shape preserves source, crop and common settings, then resamples the image. Crop, columns and rows follow the coupling rules in document 02. A shape switch that exceeds the pyramid limit is applied, shows E-GRID-002 and disables export until the grid is reduced.

**PR-06 Output.** Save an editable project (`.pyram3d`) containing source image and settings. Export a connected watertight binary STL in millimetres, with a settings sidecar. The preview and export use the same generated geometry. Export output is deterministic (document 03).

**PR-07 Editing safety.** Provide undo and redo for setting changes, confirm before discarding unsaved changes and offer recovery of unsaved work after an unexpected exit.

**PR-08 Printability warnings.** Warn, without blocking export, when the plate exceeds the configured printer bed or when tips are likely to be fragile (rules in document 04).

**PR-09 MVP boundary.** One material, rectangular plate, local processing, English user interface. Geometry, files and printer settings are in millimetres; output width and height can also be shown in centimetres (UX-17). Exclude physical colour reconstruction, coloured lighting, equilateral layouts, automatic tiling, batch processing, inch units and localisation.

## Non-functional requirements

All targets are proposed and must be confirmed by benchmarks on the reference machine (document 04) during backlog item B-1.

**NF-01 Platforms.** Proposed: Windows 11 (x64) and macOS 14 or later (Apple silicon). Linux is deferred.

**NF-02 Responsiveness.** Preview rebuild of a 48 × 32 triangle grid within 0.5 s; 100 000 pyramids (316 × 316 squares or 500 × 100 triangle cells) within 5 s; export at those grids within 10 s. During rebuilds, input reaches the UI within 100 ms. Preview renders at least 30 frames per second at the maximum grid. Each figure is the median of 5 runs after one warm-up on the reference machine (TA-14).

**NF-03 Resources.** Peak memory (peak working set on Windows, maximum resident set size on macOS) below 2 GiB at maximum limits. Cold start, from launch until the main window accepts input, below 3 s.

**NF-04 Accessibility.** Meet WCAG 2.2 level AA criteria that apply to desktop applications: keyboard operation, visible focus, labelled controls, 4.5:1 text contrast, no information by colour alone.

**NF-05 Privacy.** No network access is required and none happens unless the user turns on update checks, which are off by default. No telemetry. Images, projects, logs and crash reports stay on the user's machine.

**NF-06 Reliability.** No data loss on failed save or export; existing files remain intact.

**NF-07 Determinism.** Identical inputs produce byte-identical STL files with the same build on the same platform. Across platforms, triangle count and order are identical and coordinates agree within 0.001 mm (GE-22).

## Readiness

User requirements are fixed above. HSL mapping, split triangle grid, file contract, defaults, platforms and NFR targets are proposed implementation decisions. Confirm platforms and print parameters before release. Start development with a geometry prototype and small print samples.
