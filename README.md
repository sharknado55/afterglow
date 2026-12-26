# Afterglow

Live abstract wallpapers you can stir, reshape and download in 4K.

**Open it: https://sharknado55.github.io/afterglow/**

- Twelve presets, plus endless new ones made from 12 shapes, 7 bends, 7 finishes and your own colours
- The pointer pushes the picture around like liquid (switch it off under Tune)
- Downloads as PNG: 4K, 2K, Full HD or phone size

Keys: `N` makes a new wallpaper, the arrow keys change it, `H` hides the controls.

Written in plain JavaScript and WebGL2, with no libraries and no build step. To run it locally, serve this folder, for example with `python -m http.server`, and open the address it prints.

| File | What it holds |
|---|---|
| `scenes.js` | The preset wallpapers |
| `maker.js` | Shapes, bends, finishes and colours for new wallpapers |
| `passes.js` | Liquid distortion, transitions and the glass interface |
| `app.js` | Everything else: controls, animation, saving, downloads |
