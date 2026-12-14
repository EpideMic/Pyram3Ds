
# Pyram3D

Pyram3D turns a picture into a 3D-printable relief of small pyramids in a single colour. Each tip leans toward the hue beneath it and rises with its brightness, so the print keeps the picture without any paint.

**[Open Pyram3D →](../)** It runs in your browser: nothing is uploaded, and nothing loads from other sites. The [overview](../README.md#where-things-stand) shows what the application covers today.

New here? Start with the [user guide](07_User_Guide.md). The other documents are the specification behind the application, written so that anyone could rebuild it and get the same STL files.

## Documents

Documentation pack version 1.6.

1. [Product requirements](01_Product_Requirements.md): PR-xx, NF-xx
2. [Interaction specification](02_UX_and_Interaction.md): UX-xx, control table
3. [Colour and geometry specification](03_Colour_and_Geometry.md): GE-xx, normative formulas
4. [Technical architecture](04_Technical_Architecture.md): TA-xx, pipeline, limits, error catalogue
5. [Delivery backlog](05_Delivery_Backlog.md): B-x, build order, acceptance and status
6. [Validation plan](06_Test_and_Validation.md): T-xx, tests and traceability
7. [User guide](07_User_Guide.md)
8. [Glossary and decision log](08_Glossary_and_Decisions.md): D-xx
9. [Engineering handbook](09_Engineering_Handbook.md)

Project overview and change log: [README](../README.md).

## Developer extras

- Schemas: [project.schema.json](project.schema.json), [export-settings.schema.json](export-settings.schema.json), [example.project.json](example.project.json) (settings only, not an openable project)
- Reference generator: [generate_reference.py](generate_reference.py)
- Fixtures: [reference_colours.csv](reference_colours.csv), [reference_extended.csv](reference_extended.csv), [reference_sampling.csv](reference_sampling.csv)
- Golden meshes: [index.csv](golden/index.csv), [G1](golden/G1_square_1x1.stl), [G2](golden/G2_triangle_1x1.stl), [G3](golden/G3_square_3x2.stl), [G4](golden/G4_triangle_3x2.stl)
