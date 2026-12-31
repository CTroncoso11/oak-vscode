# Oak Diagrams for VS Code

Write a diagram as text and see it drawn, and moving, while you write.

![An .oak file in VS Code with its drawing beside it](media/screenshot.png)

## Start

1. Run **Oak: New Diagram** from the Command Palette, or open an `.oak` file.
2. The button at the top right of the editor opens the drawing to the side (`Ctrl+Shift+V`, or `Cmd+Shift+V` on a Mac).

```oak
architecture right format 4
web "Web shop" [tech: react]
api "Orders" [tech: nestjs]
db "Data" [tech: postgres]
web -> api -> db
```

You never say where things go: the engine places them. [Learn the language](https://openarchkit.dev/docs/).

## What it does

- **Live preview.** It follows the text and the theme of VS Code. Zoom, drag, play the animation, touch the pieces and change of page. While the text has an error, you see the part that can be drawn.
- **Suggestions.** Technologies, properties, colors and the names of your diagram. `Ctrl+Space` opens the list.
- **Errors on the exact word**, with a quick fix (`Ctrl+.`).
- **Colors** for the language, and a color picker.
- **Export** to SVG, to SVG that moves and to PNG: **Oak: Export the Drawing…**
- **Markdown.** The `oak` blocks of your notes are drawn in the preview of VS Code, and have suggestions and errors too. Write `oak animated` to make one move.

The messages are in English or in Spanish, like your VS Code.

## Setting

`oak.preview.theme`: `auto` (like VS Code), `light`, `dark` or `print`.

## Private

Everything happens in your computer. The engine and all its icons come with the extension: it asks nothing of the network and sends no data.

## Work on it

You need Node 22, Yarn 4 and VS Code.

```sh
yarn install
yarn check          # types, build and tests, also inside VS Code
yarn package        # makes the .vsix
```

`yarn test:vscode` opens the VS Code of your computer with a profile of its own. If it is in another place, say it in `VSCODE_PATH`.

## Licence

Apache-2.0: see `LICENSE`. The parts made by other people keep their own: see `dist/THIRD_PARTY.md` in the extension.
