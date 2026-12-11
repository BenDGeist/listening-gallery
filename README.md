# The Listening Gallery

A small 3D gallery of 24 favourite records, styled after Frank Lloyd Wright's Darwin D. Martin House in Buffalo. Walk up to a record and look at it to hear one song from that album as a 30-second Spotify preview. Nobody needs to log in.

## Run it

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000. A local server is needed because the page uses JavaScript modules.

The previews play in a plain audio player, so visitors never see a Spotify sign-in prompt.

## Edit the records

Change `albums.js`. Each entry needs the song, artist, album, Spotify track ID, preview clip URL and cover URL. The preview and cover links come from the track's public Spotify embed page.

## Walking around

WASD or the arrow keys walk, Shift strolls faster and Space jumps. Movement runs on [Rapier](https://rapier.rs) (Apache-2.0), so you can hop onto the benches, the hearth and the pool rim.

The sunlight follows the real time of day in Buffalo. Add `?hour=7.5` to preview another hour.

## Look

The gallery renders at a low resolution with crisp pixels and ordered dithering for a retro finish. Add `?hd` to see it at full resolution, or `?fps=1` for a frame counter.

Handy start points: `#fireplace`, `#conservatory`, `#statue` and `#pool`.

## Credits

- Rendering: [three.js](https://threejs.org), [postprocessing](https://github.com/pmndrs/postprocessing) and [n8ao](https://github.com/N8python/n8ao), all MIT.
- Koi: "Koi Fish" by SDPM Esare on Sketchfab, CC-BY 4.0, via Objaverse.
- Lily pads: Kenney Nature Kit, CC0.
- Vase and brass candlesticks by the fireplace: Poly Haven, CC0.
- Everything else (the building, plants, statue and fire) is built in code.
