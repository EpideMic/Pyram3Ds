# Pyram3D User Guide
Version 1.3 • 1 November 2026 • End users • Status: draft for review

## Create a printable relief

**What it does.** Your image becomes a surface of uniformly coloured pyramids. Tip position represents hue and saturation; tip height represents lightness. The print remains monochrome. Everything happens on your computer; nothing is uploaded. The only optional network use is checking for updates, which is off unless you turn it on.

**1 Choose and crop.** Load a PNG or JPEG (up to 25 MiB and 16 000 000 pixels). Check orientation and draw the area you want. The application trims your crop slightly, keeping it centred, so that every cell is square; the trimmed area is shown dimmed. Transparent areas use the background colour, white unless you choose another.

**2 Set detail and size.** Choose grid columns and cell pitch; rows follow your crop automatically. To set rows yourself, clear "Rows follow crop". For example, 60 by 40 cells at 3 mm pitch makes a 180 by 120 mm plate. Square mode creates 2400 pyramids; triangle mode creates 4800. The limit is 100 000 pyramids and 1000 mm per side; if switching shape takes you over the limit, reduce columns or rows before exporting.

**3 Choose shape.** Triangle uses red, green and blue corners. Square uses red, yellow, cyan and blue corners. Strongly saturated colours move the tip toward the boundary; greys centre it. Use the legend to understand the mapping.

**4 Adjust depth and tips.** Set minimum and maximum tip height above the plate. Invert brightness on makes dark areas tall; off makes light areas tall. The switch does not change sideways tip position. Tip displacement sets how far saturated colours move the tip toward the corners; lower values give sturdier tips.

**5 Preview.** Rotate and zoom, then change the light direction. Compare the monochrome relief with the source. The diagnostic view shows the sampled colours that drive the tips; those colours are not printed.

**6 Check warnings.** A warning appears if the plate is larger than your printer bed (set it in Preferences) or if tips may be fragile. You can still export.

**7 Save and export.** Save the project (a .pyram3d file) to keep the image and editable settings. Export STL after validation; a matching .settings.json file is written next to it. Import into your slicer as millimetres and confirm size and layers before printing.

**Undo and recovery.** Undo and redo any setting change with Ctrl+Z and Ctrl+Y (Cmd+Z and Cmd+Shift+Z on Mac). If the application closes unexpectedly, it offers to restore your unsaved work next time.

**Start small.** Suggested starting values are 3 mm pitch, 1.2 mm plate and 0.8 to 4 mm tip heights. Print a small sample first. If tips are fragile, increase cell size or reduce tip displacement or height.

**Keep the project.** STL stores the printable surface only. Reopen the project to change the image crop, grid or settings later. Switching shape resamples the image, so the appearance and pyramid count change.
