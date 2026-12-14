# Pyram3D Colour and Geometry Specification
Version 1.6 • 14 December 2026 • Geometry and test engineering • Status: draft for review

This document is normative: it defines exactly how colours become geometry, so that any implementation produces the same files. "Must" marks a requirement; GE-xx IDs are referenced by document 06. generate_reference.py is an executable reference for GE-02 to GE-18; the application implements the same rules in `src/core/`.

## Colour and apex mapping

**GE-01 Contract.** PYRAMID_MAPPING_V1. Use millimetres, double precision and conventional HSL calculated from encoded sRGB. HSL lightness is not perceptual luminance. Fixtures: reference_colours.csv, reference_extended.csv, reference_sampling.csv and golden/*.stl, all reproduced by generate_reference.py.

**GE-02 Source pixel model.** Generation always reads the canonical source.png (TA-04), never the imported file. Channel values are normalised as v/(2^bits − 1) and treated as encoded sRGB; source.png carries no colour or orientation metadata. Coordinates refer to this image. Origin is the top-left corner; u points right and v points down, in pixels. Pixel (i, j) covers the unit square [i, i+1) × [j, j+1). Crop values are real numbers and must lie inside [0, width] × [0, height].

**GE-03 Background.** backgroundSrgb holds encoded sRGB components in [0, 1]. Decode it to linear light with the formula in GE-04 before compositing.

**GE-04 Sampling.** Decode each sRGB channel c to linear light: c/12.92 if c <= 0.04045; otherwise ((c+0.055)/1.055)^2.4. For 8-bit and 16-bit sources the decode must use a 256- or 65 536-entry table generated from this formula and shipped as constants. Composite unassociated alpha in linear light against the background: u = a·c + (1−a)·bg. Average by exact source pixel overlap area with each output polygon, computed by polygon clipping, not supersampling. Add contributions in source row-major order (v, then u) and divide by the nominal footprint area in pixels. Encode the result, clamped to [0, 1]: 12.92*u if u <= 0.0031308; otherwise 1.055*u^(1/2.4)-0.055. reference_sampling.csv gives expected linear averages, compared within 1e-9.

**GE-05 HSL.** Let M=max(r,g,b), m=min(r,g,b), d=M-m, L=(M+m)/2. If d=0, S=0 and H=0. Otherwise S=min(1, d/(1-abs(2L-1))). Hue is 60*((g-b)/d modulo 6) for red maximum, using floored modulo with a result in [0, 6); 60*((b-r)/d+2) for green; or 60*((r-g)/d+4) for blue. Resolve ties red first, then green; wrap H to [0,360).

**GE-06 Hue anchors.** TRI_RGB_V1 uses (0,A), (120,B), (240,C), (360,A). QUAD_RYCB_V1 uses (0,A), (60,B), (180,C), (240,D), (360,A). Each pair is hue in degrees and base vertex. The square hue intervals intentionally differ.

**GE-07 Boundary position.** For consecutive anchors h0 <= H < h1, t=(H-h0)/(h1-h0) and Q=(1-t)*V0+t*V1. This places yellow halfway between red and green in triangle mode.

**GE-08 Saturation.** With base centroid G, apex XY is P=G+alpha*S*(Q-G). Set 0 <= alpha <= 0.98; proposed default 0.95. This inset prevents collapsed side faces. S=0 centres the tip. The user interface calls alpha "tip displacement"; the project stores it as tipDisplacement.

**GE-09 Height.** hMin and hMax are millimetres; the user interface may scale them with the pitch (document 02, UX-18) and always passes millimetres to the core. With a=hMin and b=hMax: inversion off gives h=a+L*(b-a); inversion on gives h=a+(1-L)*(b-a). Apex Z=plateThickness+h. Inversion preserves X and Y. Black and white are centred, with opposite height extremes.

## Grid and printable surface

**GE-10 Coordinates.** X points right, Y points upward in the image plane, Z points away from the plate. Grid rows count from the bottom. Never mirror the source: the source's top-left corner maps to the model's top-left corner seen from +Z.

**GE-11 Grid to source.** Crop aspect must match: abs(crop.width·rows − crop.height·columns) <= 1e-9 · max(crop.width·rows, crop.height·columns). With su = crop.width/columns and sv = crop.height/rows, a model point (X, Y) maps to source point u = crop.x + (X/p)·su, v = crop.y + crop.height − (Y/p)·sv. This is the only row flip.

**GE-12 Square.** For pitch p, hue vertices are A=(0,p), B=(p,p), C=(p,0), D=(0,0). Thus red is top left, yellow top right, cyan bottom right and blue bottom left. These vertices are clockwise; reverse winding for outward top faces. Centroid G=(p/2,p/2). Cell (c, r) is offset by (c·p, r·p).

**GE-13 Triangles.** Split each square cell on the diagonal from (p,0) to (0,p). First triangle (part A, lower-left half): A=(0,0), B=(p,0), C=(0,p). Second (part B, upper-right half): A=(p,p), B=(0,p), C=(p,0). Both are counterclockwise and rotated 180 degrees relative to one another, so green and blue sit at opposite corners in the two parts; this is intended and shown in the legend (UX-06). Map red, green and blue to A, B and C respectively. Average each triangle separately.

**GE-14 Dimensions.** For Nx by Ny grid cells, width=Nx*p and height=Ny*p. Pyramid count is Nx*Ny for squares or 2*Nx*Ny for triangles. Maximum possible model thickness is plateThickness+hMax; actual thickness depends on the image.

**GE-15 Mesh.** Join each base edge at plate top to its apex. Weld shared endpoints. Add a vertical skirt from every boundary segment of the plate top (one segment per cell edge) down to Z=0. Triangulate the bottom at Z=0 as a grid with a vertex at every cell corner and two triangles per cell, split on the diagonal from (p,0) to (0,p); this avoids T-junctions and zero-area faces. Omit internal caps and duplicate walls. Require one connected closed surface, outward winding, positive signed volume, no zero area faces and no self intersections.

**GE-16 Face counts.** Top faces: 4·Nx·Ny (square) or 6·Nx·Ny (triangle). Skirt: 4·(Nx+Ny). Bottom: 2·Nx·Ny. At the limits (TA-13) the maximum is 602 800 triangles (500 × 200 squares).

**GE-17 Deterministic face table.** Emit faces in this order, each with exactly the vertex order shown (P is the apex; @0 is Z=0, @t is Z=plateThickness).

| Group | Order | Faces |
|---|---|---|
| Square sides | Cells by row r ascending, then column c ascending; edges A→B, B→C, C→D, D→A | A→B: (A, P, B); B→C: (B, P, C); C→D: (C, P, D); D→A: (A, D, P) |
| Triangle sides | As above, part A then part B; edges A→B, B→C, C→A | A→B: (A, B, P); B→C: (B, C, P); C→A: (A, P, C) |
| Skirt | Boundary segments counterclockwise seen from +Z, starting at (0,0): bottom edge left to right, right edge upward, top edge right to left, left edge downward | Segment a→b: (a@0, b@0, b@t), then (a@0, b@t, a@t) |
| Bottom | Cells by row, then column; cell origin (x, y) | (x,y), (x,y+p), (x+p,y), then (x+p,y+p), (x+p,y), (x,y+p) |

**GE-18 STL encoding.** Binary STL, little-endian. Header: the ASCII text "Pyram3D <version> PYRAMID_MAPPING_V1 mm", padded with spaces to 80 bytes and never beginning with "solid"; a version string longer than 40 characters is truncated. Vertices are float32, rounded to nearest. Facet normal n = (v1−v0)×(v2−v0) computed in double precision from the float32 vertices, divided by its Euclidean norm and written as float32. Attribute byte count is 0. Sidecar bounds are taken from the float32 vertices. golden/*.stl and golden/index.csv are the reference encodings for header "Pyram3D 0.0.0-reference …".

**GE-19 Reference cases.** For first triangle, p=3, alpha=0.95, heights 1 to 5 and inversion on: red XY=(0.05,0.05), green=(2.90,0.05), blue=(0.05,2.90), all h=3. Grey RGB128 has XY=(1,1), h=2.9921568627. White h=1; black h=5. Fixture tolerance is 0.000001 mm before STL conversion and 0.001 mm for float32 exports.

**GE-20 Interpretation.** These mappings encode colour geometrically. They do not produce visible source hues or guarantee equal perceptual distances. Preserve mapping version and preset IDs in saved projects.

**GE-21 Self-intersection proof.** The top surface is a height field over the plate: if every apex lies strictly inside its own footprint and every height is positive, the side faces of all pyramids tile the plate without overlap, so the surface cannot self-intersect. The application must verify on the float32 vertices that each apex lies inside its footprint by at least 1e-4 mm and that every face has an area of at least 1e-8 mm². Together with the topology checks of GE-15 this is the export gate. A full triangle-triangle intersection test runs in automated tests only (T-08).

**GE-22 Determinism scope.** The core must not contract floating-point multiply-adds (for example, compile with -ffp-contract=off or equivalent) and must not reorder the summation in GE-04, including when it runs in parallel. Under these rules, the same build on the same platform produces byte-identical STL files. Builds for different platforms must produce the same triangle count and face order, with every coordinate within 0.001 mm.

## Loose pieces

**GE-23 Loose pieces.** In loose-pieces mode (PR-10) every footprint becomes a closed pyramid standing on Z=0, without plate, skirt or shared bottom. Footprints, apex XY and heights are those of GE-08 to GE-13 with plateThickness = 0, so a piece glued at its cell recreates the plate relief without the plate.
- Layout. With gap g, cells are placed on a step of p + g (square) or p + 2g (triangle). Part B of a triangle cell moves by (g, g) relative to part A, so its hypotenuse lies g·√2 from part A and its legs lie g from the neighbouring cells. Positions are relative to the batch's lower-left cell, which sits at the origin.
- Faces. Cells by row r ascending, then column c ascending, part A then part B. Each piece emits its side faces exactly as in GE-17, followed by its base: square (A, B, C), (A, C, D); triangle (A, C, B). Square pieces have 6 faces and triangle pieces 4, so a batch of n cells has 6n (square) or 8n (triangle) faces.
- Batches. The largest number of cells per axis that fits a bed of size b is m = floor((b − e) / step) + 1, with e = p (square) or p + g (triangle). If e > b, no layout exists (E-GRID-006). Columns and rows are each split into k = ceil(n / m) near-equal ranges with boundaries round(i·n / k). Batches are ordered from the top row of the picture downward, then left to right.
- Checks. Each piece must pass the GE-15 topology checks and the GE-21 apex margin; the gap guarantees that no two pieces touch. GE-18 applies unchanged to each batch STL.
