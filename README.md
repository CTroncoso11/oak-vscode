# Oak Diagrams for VS Code

Write a diagram as text and see it drawn, and moving, while you write.

![An .oak file in VS Code with its drawing beside it](media/screenshot.png)

## Install

Look for **Oak Diagrams** in the Extensions view, or take it from the [Marketplace](https://marketplace.visualstudio.com/items?itemName=ctroncoso.oak-diagrams).

Without the Marketplace, download `oak-diagrams.vsix` from the [last release](https://github.com/CTroncoso11/oak-vscode/releases/latest) and run `code --install-extension oak-diagrams.vsix`.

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
- **From the drawing to the text.** Double click a piece, and the editor goes to its line.
- **Suggestions.** Technologies, properties, colors, the logos of more than 3000 brands (`si:`) and the names of your diagram. `Ctrl+Space` opens the list.
- **Errors on the exact word**, with a quick fix (`Ctrl+.`).
- **Names.** Rename a piece in all its places (`F2`), go to its definition (`F12`), find where it is used, and see all of them in the Outline.
- **Colors** for the language, and a color picker.
- **Export** to SVG, to SVG that moves and to PNG: **Oak: Export the Drawing…**
- **Markdown.** The `oak` blocks of your notes are drawn in the preview of VS Code, and have suggestions and errors too. Write `oak animated` to make one move.
- **In the browser too**: it works in vscode.dev.

A block can also show a file of your project, as in [Oak for Obsidian](https://community.obsidian.md/plugins/oak-diagrams). `page` is optional:

````markdown
```oak
file: maps/shop.oak
page: plan
```
````

The messages are in English or in Spanish, like your VS Code.

## Setting

`oak.preview.theme`: `auto` (like VS Code), `light`, `dark` or `print`.

## Private

Everything happens in your computer. The engine and all its icons come with the extension: it asks nothing of the network and sends no data.

## Work on it

You need Node 22, Yarn 4 and VS Code.

```sh
yarn install
yarn playwright install chromium --only-shell   # once, for the tests in the browser
yarn check          # types, build and tests, also inside VS Code and in the browser
yarn package        # makes the .vsix
```

`yarn test:vscode` opens the VS Code of your computer with a profile of its own. If it is in another place, say it in `VSCODE_PATH`; `VSCODE_VERSION` downloads another version.

## Publish

A tag with the version of `package.json`, like `0.2.0`, makes the release in GitHub, with its notes from `CHANGELOG.md`. It also goes to the Marketplace, where the publisher has a Trusted Publishing policy for `release.yml`.

## Licence

Apache-2.0: see `LICENSE`. The parts made by other people keep their own: see `dist/THIRD_PARTY.md` in the extension.
