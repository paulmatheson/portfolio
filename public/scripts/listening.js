const bento = document.getElementById("listen-bento");

if (bento) {
  let shown = false;

  load();
  setInterval(() => load().catch(() => {}), 90000);

  async function load() {
    try {
      const response = await fetch("/.netlify/functions/listening-stats");
      if (!response.ok) throw new Error(`Response status: ${response.status}`);
      const data = await response.json();
      if (data.error) throw new Error(data.error);
      shown = true;
      render(data);
    } catch (error) {
      if (!shown) {
        bento.innerHTML = `<p class="listen-status">Couldn’t load Spotify. ${esc(error.message)}</p>`;
      }
    }
  }

  function render(data) {
    bento.innerHTML = `
      <article class="tile tile-now ${data.now?.isPlaying ? "is-playing" : "is-idle"}" id="live-tile">
        ${renderNow(data.now)}
      </article>
      <article class="tile tile-recent">
        <p class="tile-kicker">Recently played</p>
        ${renderRecent(data.recent)}
      </article>
      <article class="tile tile-artists">
        <p class="tile-kicker">Top artists</p>
        ${renderArtists(data.artists)}
      </article>
      <article class="tile tile-tracks">
        <p class="tile-kicker">Top songs</p>
        ${renderTracks(data.tracks)}
      </article>
      <article class="tile tile-playlists">
        <p class="tile-kicker">Latest playlists</p>
        ${renderPlaylists(data)}
      </article>
    `;
    updateFooter(data.now);
  }

  function renderNow(now) {
    if (!now) return `<p class="listen-status">Nothing playing recently.</p>`;

    const when = formatWhen(now.playedAt);
    const status = now.isPlaying
      ? "Listening now"
      : when
        ? `Last played ${when}`
        : "Last played recently";
    const href = now.url || "https://open.spotify.com";
    const art = now.coverArt
      ? `<img class="live-art" id="live-art" src="${esc(now.coverArt)}" alt="${esc(`${now.title} album art`)}">`
      : `<span class="live-art live-art-empty" id="live-art"></span>`;

    return `
      <span class="live-art-wrap">
        ${art}
        <a class="live-spotify" id="live-spotify" href="${esc(href)}" target="_blank" rel="noopener" aria-label="${esc(`Open ${now.title} by ${now.artist} on Spotify`)}">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path fill="currentColor" fill-rule="evenodd" d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/>
          </svg>
        </a>
      </span>
      <div class="live-copy">
        <p class="tile-kicker" id="live-kicker">${now.isPlaying ? "Now playing" : "Recently played"}</p>
        <a class="live-title" id="live-title" href="${esc(href)}" target="_blank" rel="noopener">${esc(now.title)}</a>
        <p class="live-artist" id="live-artist">${esc(now.artist)}</p>
        <p class="live-status"><span class="live-dot"></span><span id="live-status">${esc(status)}</span></p>
      </div>
      <div class="live-bars" aria-hidden="true">
        <span></span><span></span><span></span><span></span><span></span>
      </div>
    `;
  }

  function renderRecent(items) {
    if (!items?.length) return `<p class="listen-status">No recent plays yet.</p>`;
    return `<ol class="tracks">${items.map((track) => renderTrack(track, ago(track.playedAt))).join("")}</ol>`;
  }

  function renderArtists(artists) {
    if (!artists?.length) return `<p class="listen-status">No top artists yet.</p>`;
    return `<ol class="rank">${artists.map((artist, index) => renderArtist(artist, index)).join("")}</ol>`;
  }

  function renderTracks(tracks) {
    if (!tracks?.length) return `<p class="listen-status">No top songs yet.</p>`;
    return `<ol class="tracks">${tracks.map((track) => renderTrack(track)).join("")}</ol>`;
  }

  function renderPlaylists(data) {
    if (data.playlistsNeedAuth) {
      return `<p class="listen-status">Playlist access needs a new Spotify approval.</p>`;
    }
    if (!data.playlists?.length) return `<p class="listen-status">No playlists yet.</p>`;
    return `<ol class="tracks">${data.playlists.map((playlist) => renderPlaylist(playlist)).join("")}</ol>`;
  }

  function renderPlaylist(playlist) {
    const art = playlist.art
      ? `<img src="${esc(playlist.art)}" alt="">`
      : `<span class="track-art-empty"></span>`;
    const name = playlist.url
      ? `<a href="${esc(playlist.url)}" target="_blank" rel="noopener">${esc(playlist.name)}</a>`
      : esc(playlist.name);
    const detail = playlist.count == null
      ? playlist.owner
      : `${playlist.count} ${playlist.count === 1 ? "track" : "tracks"}`;
    return `
      <li>
        ${art}
        <span class="track-copy">
          <span class="track-title">${name}</span>
          <span class="track-artist">${esc(detail)}</span>
        </span>
      </li>
    `;
  }

  function renderArtist(artist, index) {
    const art = artist.art
      ? `<img src="${esc(artist.art)}" alt="">`
      : `<span class="rank-art-empty"></span>`;
    const name = artist.url
      ? `<a href="${esc(artist.url)}" target="_blank" rel="noopener">${esc(artist.name)}</a>`
      : esc(artist.name);
    return `
      <li>
        <span class="rank-n">${index + 1}</span>
        ${art}
        <span class="rank-name">${name}</span>
      </li>
    `;
  }

  function renderTrack(track, aside = "") {
    const art = track.art || track.coverArt
      ? `<img src="${esc(track.art || track.coverArt)}" alt="">`
      : `<span class="track-art-empty"></span>`;
    const title = track.url
      ? `<a href="${esc(track.url)}" target="_blank" rel="noopener">${esc(track.title)}</a>`
      : esc(track.title);
    const meta = aside ? `<span class="track-plays">${esc(aside)}</span>` : "";
    return `
      <li>
        ${art}
        <span class="track-copy">
          <span class="track-title">${title}</span>
          <span class="track-artist">${esc(track.artist)}</span>
        </span>
        ${meta}
      </li>
    `;
  }

  function updateFooter(now) {
    const player = document.getElementById("player");
    if (!player) return;
    if (!now) {
      player.hidden = true;
      return;
    }

    const coverArt = document.getElementById("album-art");
    const artist = document.getElementById("artist");
    const title = document.getElementById("track");
    const time = document.getElementById("status-text");
    const link = document.getElementById("track-link");
    const spotify = document.getElementById("spotify-link");
    const href = now.url || "https://open.spotify.com";
    const when = formatWhen(now.playedAt);

    if (artist) artist.textContent = now.artist || "";
    if (title) title.textContent = now.title || "";
    if (link) link.href = href;
    if (spotify) {
      spotify.href = href;
      spotify.setAttribute("aria-label", `Open ${now.title} by ${now.artist} on Spotify`);
    }
    if (coverArt && now.coverArt) {
      coverArt.src = now.coverArt;
      coverArt.alt = `${now.title} album art`;
    }
    if (time) {
      time.textContent = now.isPlaying
        ? "Listening now"
        : when
          ? `Last played ${when}`
          : "Last played recently";
    }

    player.classList.remove("playing", "idle");
    player.classList.add(now.isPlaying ? "playing" : "idle");
    player.hidden = false;
  }

  function formatWhen(value) {
    const date = playedDate(value);
    if (!date) return null;
    return date.toLocaleString("en-US", {
      timeZone: "America/Los_Angeles",
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  function ago(value) {
    const date = playedDate(value);
    if (!date) return "";
    const minutes = Math.round((Date.now() - date.getTime()) / 60000);
    if (minutes < 1) return "now";
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h`;
    return `${Math.floor(hours / 24)}d`;
  }

  function playedDate(value) {
    if (!value) return null;
    const numeric = typeof value === "number" || /^\d+$/.test(String(value));
    const date = new Date(numeric ? Number(value) * 1000 : value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function esc(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }
}
