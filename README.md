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

To jump straight to the far end, open the page with `#conservatory` (or `#statue`) on the URL.
