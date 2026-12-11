// "Your gallery": sign in with Spotify or Apple Music, gather what you've been playing over different stretches of time,
// then hang a deliberately varied 24 — one song per artist and per album, mixing favourites, mid-rotation and deep cuts across genres.
import { SPOTIFY_CLIENT_ID, APPLE_MUSIC_DEVELOPER_TOKEN } from "./config.js";

const REDIRECT = location.origin + location.pathname;
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

// ---------- Spotify (Authorization Code with PKCE, entirely in the browser) ----------
export async function connectSpotify() {
  if (!SPOTIFY_CLIENT_ID) throw new Error("Spotify sign-in isn't set up yet: add a Client ID in config.js.");
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  sessionStorage.setItem("lg_verifier", verifier);
  const q = new URLSearchParams({ client_id: SPOTIFY_CLIENT_ID, response_type: "code", redirect_uri: REDIRECT, code_challenge_method: "S256", code_challenge: challenge, scope: "user-top-read user-read-recently-played" });
  location.assign(`https://accounts.spotify.com/authorize?${q}`);
}

// Called on page load: finishes a Spotify sign-in if we've just come back from it.
export async function finishSpotifyLogin() {
  const q = new URLSearchParams(location.search), code = q.get("code"), verifier = sessionStorage.getItem("lg_verifier");
  if (!code || !verifier) return null;
  history.replaceState(null, "", REDIRECT + location.hash);
  sessionStorage.removeItem("lg_verifier");
  const r = await fetch("https://accounts.spotify.com/api/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: SPOTIFY_CLIENT_ID, grant_type: "authorization_code", code, redirect_uri: REDIRECT, code_verifier: verifier }) });
  if (!r.ok) throw new Error("Spotify sign-in didn't complete.");
  const { access_token } = await r.json();
  const get = (path) => fetch(`https://api.spotify.com/v1/${path}`, { headers: { Authorization: `Bearer ${access_token}` } }).then((x) => (x.ok ? x.json() : { items: [] }));

  const [artistsS, artistsM, artistsL] = await Promise.all(["short_term", "medium_term", "long_term"].map((t) => get(`me/top/artists?limit=50&time_range=${t}`)));
  const genresOf = new Map();
  for (const a of [...artistsS.items, ...artistsM.items, ...artistsL.items]) genresOf.set(a.id, a.genres || []);
  const lists = await Promise.all([
    ...["short_term", "medium_term", "long_term"].map((t) => get(`me/top/tracks?limit=50&time_range=${t}`).then((d) => ({ term: t, items: d.items }))),
    get("me/player/recently-played?limit=50").then((d) => ({ term: "recent", items: (d.items || []).map((x) => x.track) })),
  ]);
  const out = [];
  for (const { term, items } of lists) items.forEach((t, rank) => {
    if (!t || t.type !== "track") return;
    const artist = t.artists[0];
    out.push({ song: t.name, artist: t.artists.map((a) => a.name).join(", "), artistId: artist.id, album: t.album.name, albumId: t.album.id,
      cover: t.album.images?.[0]?.url, preview: t.preview_url, term, rank, genres: genresOf.get(artist.id) || [] });
  });
  return out;
}

// ---------- Apple Music (MusicKit JS) ----------
export async function connectApple() {
  if (!APPLE_MUSIC_DEVELOPER_TOKEN) throw new Error("Apple Music sign-in isn't set up yet: add a MusicKit developer token in config.js.");
  if (!window.MusicKit) await new Promise((res, rej) => { const s = document.createElement("script"); s.src = "https://js-cdn.music.apple.com/musickit/v3/musickit.js"; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  if (!window.MusicKit.getInstance?.()) await new Promise((res) => (document.addEventListener("musickitloaded", res, { once: true }), setTimeout(res, 1500)));
  const mk = await window.MusicKit.configure({ developerToken: APPLE_MUSIC_DEVELOPER_TOKEN, app: { name: "The Listening Gallery", build: "1.0" } });
  const userToken = await mk.authorize();
  const get = (path) => fetch(`https://api.music.apple.com/v1/${path}`, { headers: { Authorization: `Bearer ${APPLE_MUSIC_DEVELOPER_TOKEN}`, "Music-User-Token": userToken } }).then((x) => (x.ok ? x.json() : { data: [] }));
  const [heavy, recent, library] = await Promise.all([get("me/history/heavy-rotation?limit=10"), get("me/recent/played/tracks?limit=30"), get("me/library/songs?limit=100")]);
  const out = [];
  const add = (term, songs) => songs.forEach((s, rank) => {
    const a = s.attributes; if (!a || !s.type?.includes("song")) return;
    out.push({ song: a.name, artist: a.artistName, artistId: a.artistName, album: a.albumName, albumId: a.albumName + a.artistName,
      cover: a.artwork?.url?.replace("{w}", "640").replace("{h}", "640"), preview: a.previews?.[0]?.url, term, rank, genres: (a.genreNames || []).filter((g) => g !== "Music") });
  });
  add("recent", recent.data || []);
  add("long_term", library.data || []);
  // heavy rotation returns albums and playlists; pull a track from each album
  for (const item of heavy.data || []) if (item.type === "albums" || item.type === "library-albums") {
    const tracks = await get(`${item.type === "albums" ? "catalog/us" : "me/library"}/albums/${item.id}/tracks?limit=5`);
    add("short_term", (tracks.data || []).slice(0, 3));
  }
  return out;
}

// ---------- The picker: varied, not just the top of the chart ----------
export function pickDiverse(cands, n = 24) {
  const seen = new Set(), pool = [];
  for (const c of cands) { const k = (c.song + "|" + c.artist).toLowerCase(); if (!seen.has(k) && c.cover) { seen.add(k); pool.push(c); } }
  const tierOf = (r) => (r < 10 ? 0 : r < 30 ? 1 : 2);                        // favourite, mid-rotation, deep cut
  const terms = ["short_term", "medium_term", "long_term", "recent"];
  const usedArtists = new Set(), usedAlbums = new Set(), genreCount = new Map(), picks = [];
  for (let slot = 0; slot < n && pool.length; slot++) {
    const wantTier = [0, 1, 2, 0, 1, 2, 1, 0][slot % 8], wantTerm = terms[slot % terms.length];
    let best = null, bestScore = -Infinity;
    for (const c of pool) {
      if (usedArtists.has(c.artistId) || usedAlbums.has(c.albumId)) continue;
      const g = c.genres.length ? c.genres : ["?"];
      const novelty = g.reduce((s, x) => s + 1 / (1 + (genreCount.get(x) || 0)), 0) / g.length;
      const score = (tierOf(c.rank) === wantTier ? 2 : 0) + (c.term === wantTerm ? 1 : 0) + novelty * 2.2 + Math.random() * 0.6;
      if (score > bestScore) { bestScore = score; best = c; }
    }
    if (!best) break;
    picks.push(best); usedArtists.add(best.artistId); usedAlbums.add(best.albumId);
    for (const x of best.genres) genreCount.set(x, (genreCount.get(x) || 0) + 1);
  }
  // spread genres along the walls so neighbours differ
  return picks.sort(() => Math.random() - 0.5);
}

// Fill in any missing 30-second previews from the iTunes Search API (no sign-in, open to browsers).
export async function addPreviews(list) {
  await Promise.all(list.map(async (t) => {
    if (t.preview) return;
    try {
      const r = await fetch(`https://itunes.apple.com/search?${new URLSearchParams({ term: `${t.artist.split(",")[0]} ${t.song}`, entity: "song", limit: "5" })}`).then((x) => x.json());
      const hit = r.results.find((x) => x.trackName?.toLowerCase().startsWith(t.song.toLowerCase().slice(0, 12))) || r.results[0];
      if (hit) t.preview = hit.previewUrl;
    } catch { /* leave it silent */ }
  }));
  return list;
}
