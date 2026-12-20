import { config } from "dotenv";
import { readFileSync, writeFileSync } from "fs";

config();
config({ path: ".env.spotify" });

const API = "https://api.spotify.com/v1";
const TOKEN_URL = "https://accounts.spotify.com/api/token";

let cache = { access: "", expiresAt: 0 };

export async function handler() {
  try {
    const token = await accessToken();
    const [current, artists, tracks, recent, playlistResult] = await Promise.all([
      spotify(token, "/me/player/currently-playing?additional_types=episode"),
      spotify(token, "/me/top/artists?time_range=short_term&limit=5"),
      spotify(token, "/me/top/tracks?time_range=short_term&limit=5"),
      spotify(token, "/me/player/recently-played?limit=5"),
      loadPlaylists(token),
    ]);

    const recentItems = (recent?.items || []).map(mapRecent).filter(Boolean);
    const playing = mapCurrent(current);

    return json(200, {
      range: "About the last four weeks",
      now: playing || recentItems[0] || null,
      recent: recentItems,
      artists: (artists?.items || []).slice(0, 5).map(mapArtist).filter(Boolean),
      tracks: (tracks?.items || []).slice(0, 5).map(mapTrack).filter(Boolean),
      playlists: playlistResult.playlists,
      playlistsNeedAuth: playlistResult.needAuth,
    }, "no-store");
  } catch (error) {
    return json(500, { error: error.message });
  }
}

async function accessToken() {
  if (cache.access && cache.expiresAt > Date.now() + 60_000) return cache.access;

  const id = process.env.SPOTIFY_CLIENT_ID;
  const secret = process.env.SPOTIFY_CLIENT_SECRET;
  const refresh = process.env.SPOTIFY_REFRESH_TOKEN;

  if (!id || !secret) throw new Error("Missing Spotify app credentials");
  if (!refresh) {
    throw new Error("Spotify app is saved, but the account has not been authorized yet");
  }

  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refresh,
    }),
    signal: AbortSignal.timeout(8000),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) {
    const reason = data.error_description || data.error || `token refresh failed (${response.status})`;
    throw new Error(`Spotify authorization failed: ${reason}`);
  }

  if (data.refresh_token) rememberRefresh(data.refresh_token);
  cache = {
    access: data.access_token,
    expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000,
  };
  return cache.access;
}

function rememberRefresh(next) {
  if (!next || next === process.env.SPOTIFY_REFRESH_TOKEN) return;
  process.env.SPOTIFY_REFRESH_TOKEN = next;

  for (const file of [".env", ".env.spotify"]) {
    try {
      const text = readFileSync(file, "utf8");
      const line = `SPOTIFY_REFRESH_TOKEN=${next}`;
      const updated = /^SPOTIFY_REFRESH_TOKEN=/m.test(text)
        ? text.replace(/^SPOTIFY_REFRESH_TOKEN=.*$/m, line)
        : `${text.replace(/\n?$/, "\n")}${line}\n`;
      writeFileSync(file, updated);
      return;
    } catch {
      // Dropbox can lock .env. Try the other file.
    }
  }
}

async function spotify(token, path) {
  const response = await fetch(`${API}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 204) return null;

  const data = await response.json().catch(() => ({}));
  if (response.status === 401) {
    cache.access = "";
  }
  if (!response.ok) {
    throw new Error(data.error?.message || `Spotify request failed (${response.status})`);
  }
  return data;
}

function mapCurrent(data) {
  const item = mapItem(data?.item);
  if (!item) return null;
  return { ...item, isPlaying: data.is_playing === true, playedAt: null };
}

function mapRecent(entry) {
  const item = mapItem(entry?.track);
  if (!item) return null;
  return { ...item, isPlaying: false, playedAt: entry.played_at || null };
}

function mapItem(item) {
  if (!item) return null;

  if (item.type === "episode") {
    return {
      title: item.name || "",
      artist: item.show?.name || "",
      url: item.external_urls?.spotify || "",
      coverArt: imageUrl(item.images),
    };
  }

  return {
    title: item.name || "",
    artist: names(item.artists),
    url: item.external_urls?.spotify || "",
    coverArt: imageUrl(item.album?.images),
  };
}

async function loadPlaylists(token) {
  try {
    const me = await spotify(token, "/me");
    const playlists = [];
    let path = "/me/playlists?limit=50";

    while (path && playlists.length < 5) {
      const data = await spotify(token, path);
      for (const item of data?.items || []) {
        if (!item || item.public !== true || item.owner?.id !== me.id) continue;
        const playlist = mapPlaylist(item);
        if (playlist) playlists.push(playlist);
        if (playlists.length === 5) break;
      }
      path = nextPath(data?.next);
    }

    return { playlists, needAuth: false };
  } catch (error) {
    if (/scope|insufficient/i.test(error.message)) {
      return { playlists: [], needAuth: true };
    }
    throw error;
  }
}

function nextPath(next) {
  if (!next) return "";
  const url = new URL(next);
  return `${url.pathname.replace(/^\/v1/, "")}${url.search}`;
}

function mapPlaylist(playlist) {
  if (!playlist?.name) return null;
  const count = playlist.items?.total ?? playlist.tracks?.total;
  return {
    name: playlist.name,
    url: playlist.external_urls?.spotify || "",
    art: imageUrl(playlist.images, "small"),
    owner: playlist.owner?.display_name || "",
    count: Number.isFinite(count) ? count : null,
  };
}

function mapArtist(artist) {
  if (!artist?.name) return null;
  return {
    name: artist.name,
    url: artist.external_urls?.spotify || "",
    art: imageUrl(artist.images, "small"),
  };
}

function mapTrack(track) {
  const item = mapItem(track);
  if (!item?.title) return null;
  return {
    title: item.title,
    artist: item.artist,
    url: item.url,
    art: item.coverArt,
  };
}

function names(artists) {
  if (!Array.isArray(artists)) return "";
  return artists.map((artist) => artist.name).filter(Boolean).join(", ");
}

function imageUrl(images, prefer = "large") {
  if (!Array.isArray(images) || !images.length) return "";
  const sorted = [...images].filter((image) => image?.url).sort((a, b) => (b.width || 0) - (a.width || 0));
  if (!sorted.length) return "";
  return (prefer === "small" ? sorted[sorted.length - 1] : sorted[0]).url;
}

function json(statusCode, data, cacheControl = "no-store") {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": cacheControl,
    },
    body: JSON.stringify(data),
  };
}
