# Pyram3D prototype

Throwaway browser prototype of the document 03 core, for trying the concept and printing swatches (backlog B-1, risk R-05). It is not a stack decision (D-07).

Run: `python -m http.server 8137 --bind 127.0.0.1 --directory prototype` from the repository root, then open http://localhost:8137. Three.js 0.128.0 loads from cdn.jsdelivr.net, so an internet connection is needed.

Test the core against the docs fixtures: `node prototype/test-core.js`. It checks every row of the reference CSVs and that STL output matches docs/golden byte for byte from offset 80.

Print as **Loose pieces** (prototype extension, not yet in the docs): every pyramid becomes a closed loose piece without a plate, for gluing onto a wall or board. Pieces keep their picture position and orientation, are separated by the gap, and are split into near-equal batches that fit the printer bed. Each batch is written as `<name>_pieces_r<row>c<column>.stl` (row from the top, column from the left) with its settings file; with more than one batch, all files come as one `<name>_pieces.zip`. The 1000 mm plate limit does not apply in this mode; the 100 000 pyramid limit does.

**Output size** (document 02, UX-17 and UX-18): width, height and cell size are three linked fields for one value, the pitch. The one edited last stays fixed when columns, rows or the crop change, and the others are recomputed. A lock joins width and height; opened, the height sets the rows. Width and height are entered in mm or cm with up to two decimals (a per-browser preference); cell size, plate, gap and bed stay in mm. Cell size is 1–200 mm, so wall-sized pictures are possible with Loose pieces. Tip heights are in mm with a to-scale side view; with "Scale heights with output size" on, they keep their proportion to the cell size when the output is scaled.

**Look and theme**: the prototype uses the same visual language as CoD3s, the sister project: navy panels, amber accent, amber uppercase section headings, brand block with logo, and view buttons at the top right. The footer of the settings panel has a Theme switch (System, Light, Dark; a per-browser preference, applied before first paint) and a Ko-fi support link. System follows the operating system's light or dark setting. CoD3s itself is dark only; the light theme here is its counterpart, with a darker amber for text so it stays readable on white.

Not implemented: crop editor (the full image is the requested crop), save and open, undo and recovery, the TA-07 colour pipeline (the browser's decoding is used), workers and cancellation.
