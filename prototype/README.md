# Pyram3D prototype

Throwaway browser prototype of the document 03 core, for trying the concept and printing swatches (backlog B-1, risk R-05). It is not a stack decision (D-07).

Run: `python -m http.server 8137 --bind 127.0.0.1 --directory prototype` from the repository root, then open http://localhost:8137. Three.js 0.128.0 loads from cdn.jsdelivr.net, so an internet connection is needed.

Test the core against the docs fixtures: `node prototype/test-core.js`. It checks every row of the reference CSVs and that STL output matches docs/golden byte for byte from offset 80.

Export as **Single pyramids** (prototype extension, not yet in the docs): every pyramid becomes a closed loose piece without a plate, for gluing onto a wall or board. Pieces keep their picture position and orientation, are separated by the gap, and are split into near-equal batches that fit the printer bed. Each batch is written as `<name>_pieces_r<row>c<column>.stl` (row from the top, column from the left) with its settings file. The 1000 mm plate limit does not apply in this mode; the 100 000 pyramid limit does.

Not implemented: crop editor (the full image is the requested crop), save and open, undo and recovery, the TA-07 colour pipeline (the browser's decoding is used), workers and cancellation.
