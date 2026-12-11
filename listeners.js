// "Your gallery": sign in with Spotify or Apple Music and hang your 24 most-played albums of the past year,
// each with the song from it you've played the most. (Neither service has a public "Wrapped" API, so this rebuilds it
// from your top tracks over the past year, your liked songs from the past year, and your recent plays.)
import { SPOTIFY_CLIENT_ID, APPLE_MUSIC_DEVELOPER_TOKEN } from "./config.js?v=6";

const REDIRECT = location.origin + location.pathname.replace(/index\.html$/, "");
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

// ---------- Spotify (Authorization Code with PKCE, entirely in the browser) ----------
export async function connectSpotify() {
  if (!SPOTIFY_CLIENT_ID) throw new Error("Spotify sign-in isn't set up yet: add a Client ID in config.js.");
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  sessionStorage.setItem("lg_verifier", verifier);
  const q = new URLSearchParams({ client_id: SPOTIFY_CLIENT_ID, response_type: "code", redirect_uri: REDIRECT, code_challenge_method: "S256", code_challenge: challenge, scope: "user-top-read user-read-recently-played user-library-read" });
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

  const yearAgo = Date.now() - 365 * 864e5;
  const out = [];
  const add = (t, weight, rank, source) => {
    if (!t || t.type !== "track" || t.album?.album_type === "single" && t.album.total_tracks < 3) return;   // albums, not singles
    out.push({ song: t.name, artist: t.album.artists?.[0]?.name || t.artists[0].name, album: t.album.name, albumId: t.album.id,
      cover: t.album.images?.[0]?.url, preview: t.preview_url, weight, rank, source });
  };
  // Spotify's "long_term" range covers roughly the past year; ranks 0–98 (two pages)
  const [l1, l2, m1] = await Promise.all([get("me/top/tracks?limit=50&time_range=long_term"), get("me/top/tracks?limit=50&offset=49&time_range=long_term"), get("me/top/tracks?limit=50&time_range=medium_term")]);
  [...l1.items, ...l2.items.slice(1)].forEach((t, r) => add(t, 3 * (1 - r / 120), r, "top"));
  m1.items.forEach((t, r) => add(t, 1.5 * (1 - r / 60), r, "recent-top"));
  // liked songs added in the past year (newest first; stop once they're older than a year)
  for (let off = 0; off < 1000; off += 50) {
    const page = await get(`me/tracks?limit=50&offset=${off}`);
    const items = page.items || [];
    for (const it of items) if (Date.parse(it.added_at) > yearAgo) add(it.track, 1, 999, "liked");
    if (items.length < 50 || Date.parse(items[items.length - 1].added_at) < yearAgo) break;
  }
  const recent = await get("me/player/recently-played?limit=50");
  (recent.items || []).forEach((x) => add(x.track, 0.5, 999, "recent"));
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
  const [heavy, recent, library] = await Promise.all([get("me/history/heavy-rotation?limit=10"), get("me/recent/played/tracks?limit=30"), get("me/library/songs?limit=100&sort=-dateAdded")]);
  const out = [];
  const add = (weightOf, songs) => songs.forEach((s, rank) => {
    const a = s.attributes; if (!a || !s.type?.includes("song")) return;
    out.push({ song: a.name, artist: a.artistName, album: a.albumName, albumId: (a.albumName + "|" + a.artistName).toLowerCase(),
      cover: a.artwork?.url?.replace("{w}", "640").replace("{h}", "640"), preview: a.previews?.[0]?.url, weight: weightOf(rank), rank });
  });
  add(() => 0.6, recent.data || []);
  add(() => 1, library.data || []);
  // heavy rotation returns albums and playlists; pull a track from each album
  for (const item of heavy.data || []) if (item.type === "albums" || item.type === "library-albums") {
    const tracks = await get(`${item.type === "albums" ? "catalog/us" : "me/library"}/albums/${item.id}/tracks?limit=5`);
    add((r) => 3 - r * 0.5, (tracks.data || []).slice(0, 3));
  }
  return out;
}

// ---------- The picker: your top albums of the year, each with its most-played song ----------
export function pickTopAlbums(cands, n = 24) {
  const albums = new Map();
  for (const c of cands) {
    if (!c.cover) continue;
    const al = albums.get(c.albumId) || { score: 0, songs: new Map() };
    al.score += c.weight;
    const so = al.songs.get(c.song) || { ...c, score: 0 };
    so.score += c.weight; if (c.preview && !so.preview) so.preview = c.preview;
    al.songs.set(c.song, so);
    albums.set(c.albumId, al);
  }
  return [...albums.values()].sort((a, b) => b.score - a.score).slice(0, n)
    .map((al) => [...al.songs.values()].sort((a, b) => b.score - a.score)[0]);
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
