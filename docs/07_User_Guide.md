# Pyram3D User Guide
Version 1.6 • 14 December 2026 • End users • Status: draft for review

Welcome. This guide takes you from a picture to a file you can print, and it describes Pyram3D as it works today. A short list at the end names what is still on its way.

## What Pyram3D makes

Your picture becomes a surface of small pyramids, all printed in the same colour. Where a tip leans shows the hue and how strong the colour is; how tall it stands shows the brightness. The print itself stays one colour, yet under a single light the picture is still there.

Everything happens in your browser. Your image is not uploaded anywhere, and once the page has loaded it needs no internet connection.

When the page opens, a demo image with a hue gradient and a grey ramp is already loaded, so you can explore every setting before choosing your own picture.

## From picture to print

**1 Choose an image.** In the Image section, choose a PNG or JPEG of up to 25 MiB and 16 000 000 pixels. For predictable colours, use images saved in sRGB; photos from many phones use Display P3, which the browser converts for you for now. The whole image is used, trimmed evenly at the edges where needed so that every cell is square. Transparent areas take the colour under "Transparent areas", white unless you choose another.

**2 Choose the shape.** Triangle uses red, green and blue corners and gives two pyramids per cell. Square uses red, yellow, cyan and blue corners and gives one. Strong colours move the tip toward their corner; greys, black and white keep it centred. Point at "How colours move the tips" below the shape buttons to see the legend for the selected shape.

**3 Set the detail.** Columns set how fine the relief is; rows follow the picture's proportions automatically. You can type rows yourself, which unlinks width and height (see the next step).

**4 Set the output size.** Type the width, the height or the cell size, and the others follow. Choose mm or cm under Units; sizes take up to two decimals. The value you typed last stays fixed when you change columns or rows, so "same size, more detail" simply works. The lock between Width and Height keeps them in the picture's proportions; open it to set the height separately, and the height then sets the number of rows.

For example, a width of 18 cm with 60 columns gives 3 mm cells; with 40 rows the plate is 180 by 120 mm, with 2400 pyramids in square mode or 4800 in triangle mode. The limits are 100 000 pyramids, cells of 1 to 200 mm and plates of up to 1 m per side. If switching shape takes you over the pyramid limit, reduce columns or rows before exporting.

**5 Shape the relief.** Set the lowest and tallest tip in millimetres. The small side view below the fields draws a low and a tall pyramid to scale, so you can see how steep the tips are. "Scale heights with output size" is on by default: make the print twice as large and the tips grow with it, so it keeps its look. Turn it off to keep the heights you typed at any size. Tip displacement sets how far strong colours move the tip toward the corners; lower values give sturdier tips. With "Invert brightness" on, dark areas stand tall; off, light areas do. Inverting never changes where a tip leans.

**6 Choose how to print.** In the Printer section, "Print as" offers two ways:
- **Plate**: one solid plate with all pyramids on it, at most 1 m per side. Set the plate thickness here.
- **Loose pieces**: every pyramid becomes a separate piece without a plate, to glue onto a wall or board. This makes pictures possible that are far larger than your printer. Pieces keep their picture position and orientation, separated by the gap you set, and are split into batches that each fit your printer bed. The information panel shows how many batches there are.

Enter your printer bed size in either mode: it is used for the warning on plates and to size the batches of loose pieces.

**7 Look at the preview.** Drag to rotate and scroll to zoom, or use Top view and Reset. With the preview selected, arrow keys rotate, + and − zoom, T shows the top view and Home resets. Open Light in the preview toolbar to change the light direction and strength; the light is only for the preview. Loose pieces are shown assembled, as they will look on the wall. The diagnostic view in the information panel shows the averaged colours that steer the tips; those colours are not printed.

**8 Check messages.** If a setting is not valid, the message sits directly below that field, the preview is dimmed and the line above Export names every field to fix; select a name to jump to it. Warnings appear below the setting they concern and are counted in the information panel, for example when the plate is larger than your printer bed or when tips may be fragile. A warning never stops you from exporting, and some offer a one-click remedy, such as switching to Loose pieces.

**9 Export.** Select Export STL. Pyram3D checks the model first and then downloads it:
- A plate downloads as two files: `<name>.stl` and `<name>.settings.json`.
- Loose pieces that fit in one batch download as `<name>_pieces.stl` with its settings file. With more than one batch you get `<name>_pieces.zip`; inside, each batch is `<name>_pieces_r<row>c<column>.stl`, counted from the top left, with its own settings file.

Your browser saves the downloads to its download folder. Import the STL into your slicer in millimetres and check the size before printing. Keep the settings file: it records every setting of the export, so you can make the same model again later.

## Good to know

**Start small.** Good first values are 3 mm cells, a 1.2 mm plate and tips from 0.8 to 4 mm, which are also the defaults. Print a small sample first. If tips break, use larger cells, less tip displacement or a lower tallest tip. Loose pieces under 1 mm are hard to pick up, so give them a little more height.

**Your preferences stay.** The display unit (mm or cm) is remembered in this browser. The colours of the page follow your system's light or dark setting.

**Switching shape** resamples the image, so the look and the number of pyramids change.

## Still on its way

Pyram3D is in active development. These features are specified and planned, but not available yet:
- a crop editor, to choose part of the image;
- saving and reopening projects (`.pyram3d` files);
- undo and redo, and recovery of unsaved work after the browser closes;
- a single ZIP for plate exports;
- Pyram3D's own image decoding, which will check that images are sRGB;
- a Copy diagnostics button for bug reports.

Until saving arrives, keep your original image and the exported settings file together; they are all you need to make the same model again.
