# Pyram3D User Guide
Version 1.5 • 8 December 2026 • End users • Status: draft for review

## Create a printable relief

**What it does.** Your image becomes a surface of uniformly coloured pyramids. Tip position represents hue and saturation; tip height represents lightness. The print remains monochrome. Everything happens in your browser; nothing is uploaded, and once the page has loaded it needs no internet connection.

**1 Choose and crop.** Load a PNG or JPEG in sRGB (up to 25 MiB and 16 000 000 pixels). Photos with another colour profile, such as Display P3 from many phones, must be saved as sRGB first. Check orientation and draw the area you want. The application trims your crop slightly, keeping it centred, so that every cell is square; the trimmed area is shown dimmed. Transparent areas use the background colour, white unless you choose another.

**2 Set detail and size.** Columns set the detail; rows follow your crop automatically. Then set how big the print should be: type the width, the height or the cell size, and the others follow. Choose mm or cm under Units; sizes take up to two decimals. The value you typed last stays fixed when you change columns, rows or the crop, so "same size, more detail" just works. The lock on the bracket between Width and Height keeps them in the picture's proportions. Open it to set the height separately: the height then sets the number of rows and the picture is trimmed to fit. Typing a number of rows yourself opens the lock too. For example, a width of 18 cm with 60 by 40 cells gives 3 mm cells and a 180 by 120 mm plate. Square mode creates 2400 pyramids; triangle mode creates 4800. The limits are 100 000 pyramids, cells of 1 to 200 mm and plates of up to 1 m per side; if switching shape takes you over the limit, reduce columns or rows before exporting.

**3 Choose shape.** Triangle uses red, green and blue corners. Square uses red, yellow, cyan and blue corners. Strongly saturated colours move the tip toward the boundary; greys centre it. Point at "How colours move the tips" below the shape buttons to see the legend for the selected shape.

**4 Adjust the relief.** Set the lowest and tallest tip in millimetres. The small side view under the fields draws a low and a tall pyramid on one cell, to scale, so you can see how steep the tips are. "Scale heights with output size" is on by default: make the print twice as big and the tips become twice as tall, so it keeps its look. Turn it off to keep the heights you typed whatever the size. Invert brightness on makes dark areas tall; off makes light areas tall. The switch does not change sideways tip position. Tip displacement sets how far saturated colours move the tip toward the corners; lower values give sturdier tips.

**5 Preview.** Rotate and zoom, then open Light in the preview toolbar to change the light direction. Compare the monochrome relief with the source. The diagnostic view shows the sampled colours that drive the tips; those colours are not printed.

**6 Check warnings.** A warning appears below the setting it concerns and in the information panel, for example if the plate is larger than your printer bed (set it in the Printer section) or if tips may be fragile. You can still export. If a setting is invalid, the message sits below that field, the preview is dimmed and the line above Export names every field to fix; select a name to jump to it.

**7 Save and export.** Save the project (a .pyram3d file) to keep the image and editable settings. Export after validation: you get one ZIP file containing the STL and its matching .settings.json file. Your browser saves both downloads to its download folder. Import into your slicer as millimetres and confirm size and layers before printing.

**Undo and recovery.** Undo and redo any setting change with Ctrl+Z and Ctrl+Y (Cmd+Z and Cmd+Shift+Z on Mac). If the tab or browser closes unexpectedly, the page offers to restore your unsaved work the next time you open it in the same browser.

**Start small.** Suggested starting values are 3 mm cells, 1.2 mm plate and 0.8 to 4 mm tip heights. Print a small sample first. If tips are fragile, increase cell size or reduce tip displacement or height.

**Keep the project.** STL stores the printable surface only. Reopen the project to change the image crop, grid or settings later. Switching shape resamples the image, so the appearance and pyramid count change.
