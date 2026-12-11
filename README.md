# The Listening Gallery

A small 3D gallery of 24 favourite records, styled after Frank Lloyd Wright's Darwin D. Martin House in Buffalo. Walk up to a record and look at it to hear one song from that album through Spotify's embedded player.

## Run it

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000. A local server is needed because the page uses JavaScript modules.

Visitors logged in to Spotify hear full tracks; everyone else hears Spotify's previews.

## Edit the records

Change `albums.js`. Each entry needs the song, artist, album and the Spotify track ID from the song's link.
