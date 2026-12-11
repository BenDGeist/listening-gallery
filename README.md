# The Listening Gallery

A small 3D gallery of 24 favourite records, styled after Frank Lloyd Wright's Darwin D. Martin House in Buffalo. Walk up to a record and look at it to hear one song from that album as a 30-second Spotify preview. Nobody needs to log in.

## Run it

```sh
python3 serve.py
```

Then open http://localhost:8765. A local server is needed because the page uses JavaScript modules.

The previews play in a plain audio player, so visitors never see a Spotify sign-in prompt.

## Edit the records

Change `albums.js`. Each entry needs the song, artist, album, Spotify track ID, preview clip URL and cover URL. The preview and cover links come from the track's public Spotify embed page.

## Hang your own records

The intro page has optional **Spotify** and **Apple Music** choices. Nobody is asked to sign in unless they pick one. After signing in, the walls are re-hung with the visitor's **24 most-played albums of the past year**, each with the song from it they played most.

Neither service has a public Wrapped API, so the ranking is rebuilt from the visitor's top tracks over the past year (Spotify's long-term range), liked songs saved in the past year, and recent plays (or Apple Music's heavy rotation, library and recent plays). Singles are skipped. Missing previews are filled in from the iTunes Search API, and the Guide has a "Back to Ben's records" link.

To switch it on, fill in `config.js`:

- **Spotify:** create an app in the Spotify developer dashboard, add the page URL (for example `http://127.0.0.1:8765/`) as a Redirect URI, and paste the Client ID. Sign-in uses PKCE in the browser, so no secret is needed. Apps in Spotify's development mode only work for users you add to the app's allowlist.
- **Apple Music:** paste a MusicKit developer token.

`?demoown` runs the same picking flow on Ben's own records, which is handy for testing without an account.

## Walking around

WASD or the arrow keys walk, Shift strolls faster and Space jumps. Movement runs on [Rapier](https://rapier.rs) (Apache-2.0), so you can hop onto the benches, the hearth and the pool rim.

The sunlight follows the real time of day in Buffalo. Add `?hour=7.5` to preview another hour.

## Look

The gallery renders at a low resolution with crisp pixels and ordered dithering for a retro finish. Add `?hd` to see it at full resolution, or `?fps=1` for a frame counter.

Handy start points: `#fireplace`, `#conservatory`, `#statue` and `#pool`.

## Credits

- Rendering: [three.js](https://threejs.org), [postprocessing](https://github.com/pmndrs/postprocessing) and [n8ao](https://github.com/N8python/n8ao), all MIT.
- Lily pads: Kenney Nature Kit, CC0.
- Vase and brass candlesticks by the fireplace: Poly Haven, CC0.
- Everything else (the building, plants, statue, koi and fire) is built in code.
