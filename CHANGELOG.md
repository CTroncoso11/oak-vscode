# Changelog

All notable changes to Oak Diagrams for VS Code.

## [0.2.3] - 2027-01-02

### Fixes

- The card with the data of a packet can go a little farther from it, over or under, to leave the boxes free. Before, it could hide the name of a box.

### Internal

- Built on oak-format 0.13.3.

## [0.2.2] - 2027-01-02

### Highlights

- **New layout engine.** oak-format 0.13.2 places the boxes and the lines with its own engine, written in Rust, and ELK is not used anymore. In the tests of oak-format, drawings have half the line crossings, and a flow of 50 boxes is ready about 6 times sooner.
- **Boxes stay in place while you write.** When the text of a file with its preview open changes, its boxes stay as near as they can to where they were.

### Fixes

- A walkthrough with some brand icons, like the one of Amazon CloudFront, no longer shows an error in place of the drawing.
- The moving lines of a sankey show when you point at its bands.

### Upgrading

- **Your drawings will look different.** The boxes of flow, architecture, ER, class and state diagrams can be in other places, and some drawings are larger. Your `.oak` files need no changes.

### Internal

- The extension for the browser does not ask for `elk.wasm` anymore: the layout comes inside the engine.

## [0.2.1] - 2026-12-31

### Highlights

- **New engine: oak-format 0.10.0.** Large drawings appear sooner: in our tests, a diagram with 150 boxes went from 59 ms to 19 ms.
- **Design your own boxes.** `format 6` adds elements with parts and ports. Write the element once, and connect boxes at an exact point, as in `orders.sql -> base`. See the [guide](https://github.com/CTroncoso11/oak-format/blob/main/docs/en/elements.md).

### Features

- Rename (`F2`), go to definition (`F12`) and find references also work on a box that is named with one of its ports.
- Syntax colors for `part` and `port`.

### Upgrading

- VS Code updates the extension by itself. Your `.oak` files need no changes.

## [0.2.0] - 2026-12-31

First public release. Write a diagram as text and see it drawn beside your code, with nothing sent to the network.

### Highlights

- **Live preview.** The drawing follows your text and the theme of VS Code. Zoom, drag, switch pages and play animations. While the text has an error, you still see the part that can be drawn.
- **From the drawing to the text.** Double-click a piece to jump to the line that defines it.
- **Help while you write.** Suggestions for technologies, properties, colors and more than 3,000 brand logos (`si:`), and errors on the exact word with quick fixes.
- **Diagrams in Markdown.** `oak` blocks are drawn in the built-in Markdown preview. A block can also show a file of your project with `file:` and `page:`, as in [Oak for Obsidian](https://github.com/CTroncoso11/oak-obsidian).
- **Works in the browser.** The extension also runs in VS Code for the Web.

### Features

#### Editor

- Rename a piece everywhere it is used (`F2`), go to its definition (`F12`), find its references, and browse all pieces in the Outline.
- Syntax colors for `.oak` files and for `oak` blocks in Markdown, and a color picker.
- Suggestions, errors and quick fixes also work in blocks inside lists and quotes.

#### Preview and export

- Export to SVG, animated SVG and PNG with **Oak: Export the Drawing…**
- `oak.preview.theme` sets the theme of the drawing: `auto`, `light`, `dark` or `print`.
- Messages in English and Spanish.

### Performance

- A preview that is hidden does no work, and is drawn once when you return to it.
- Each version of a text is analyzed once, and saving a file does not draw it again.
- Markdown drawings are made in a separate thread that skips outdated versions, gives up after 30 seconds, and stops after a minute without use.

### Requirements

- VS Code 1.100 or later, on desktop or on the web.
- Built on [oak-format](https://www.npmjs.com/package/oak-format) 0.9.0.

### Install

From the [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=ctroncoso.oak-diagrams), or with:

```sh
code --install-extension ctroncoso.oak-diagrams
```

The `oak-diagrams.vsix` file of this release is for a manual install.

[0.2.3]: https://github.com/CTroncoso11/oak-vscode/compare/0.2.2...0.2.3
[0.2.2]: https://github.com/CTroncoso11/oak-vscode/compare/0.2.1...0.2.2
[0.2.1]: https://github.com/CTroncoso11/oak-vscode/compare/0.2.0...0.2.1
[0.2.0]: https://github.com/CTroncoso11/oak-vscode/releases/tag/0.2.0
