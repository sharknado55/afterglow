<p align="center"><a href="https://sharknado55.github.io/afterglow/"><img src="docs/images/poster.jpg" alt="Afterglow. Wallpapers that move like water. Endless wallpapers, liquid glass, your own colours, in 4K"></a></p>

<h1 align="center">Afterglow</h1>

<p align="center">Live abstract wallpapers you can stir, reshape and download in 4K.</p>

<p align="center"><b><a href="https://sharknado55.github.io/afterglow/">Open Afterglow in your browser</a></b></p>

- Thirty-four presets, plus endless new ones made from 25 shapes, 7 bends, 14 finishes (seven of them made of letters) and 28 colour sets, or your own colours
- The pointer pushes the picture around like liquid (switch it off under Tune)
- Antialiasing that only redraws the pixels on an edge (switch it off under Tune for more speed)
- Soft water drops when you touch it (switch them off under Tune or with `M`)
- Downloads as PNG: 4K, 2K, Full HD or phone size
- Downloads as a seamless looping MP4 in the same sizes, at 60 or 30 fps, made in your browser (Chrome or Edge work best)
- A live link for [Lively Wallpaper](https://github.com/rocksdanister/lively) on Windows: a desktop that never repeats, still moves with your mouse, and can make a new wallpaper every 10 minutes

Keys: `N` makes a new wallpaper, the arrow keys change it, `M` turns the sound on or off, `H` hides the controls.

Written in plain JavaScript and WebGL2, with no libraries and no build step. To run it locally, serve this folder, for example with `python -m http.server`, and open the address it prints.

| File | What it holds |
|---|---|
| `scenes.js` | The preset wallpapers |
| `maker.js` | Shapes, bends, finishes and colours for new wallpapers |
| `passes.js` | Liquid distortion, transitions and the glass interface |
| `video.js` | Looping videos and the MP4 file |
| `gallery.html` | The presets as pictures, with a short explanation |
| `sounds.js` | The sound effects |
| `app.js` | Everything else: controls, animation, saving, downloads |

## Licence

Copyright (C) 2026 sharknado55. Afterglow is free software under the [GNU General Public License, version 3](LICENSE). It comes without any warranty.

Made by [sharknado55](https://github.com/sharknado55).
