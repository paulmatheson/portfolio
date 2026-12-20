import dotenv from "dotenv";
import { createServer } from "http";
import { existsSync, readFileSync, writeFileSync } from "fs";

dotenv.config();
dotenv.config({ path: ".env.spotify" });

const id = process.env.SPOTIFY_CLIENT_ID;
const secret = process.env.SPOTIFY_CLIENT_SECRET;
const port = 8888;
const redirect = `http://127.0.0.1:${port}/callback`;
const scopes = [
  "user-read-currently-playing",
  "user-read-recently-played",
  "user-top-read",
  "playlist-read-private",
  "playlist-read-collaborative",
].join(" ");

if (!id || !secret) {
  console.error("Missing SPOTIFY_CLIENT_ID or SPOTIFY_CLIENT_SECRET");
  process.exit(1);
}

const authorize = new URL("https://accounts.spotify.com/authorize");
authorize.searchParams.set("response_type", "code");
authorize.searchParams.set("client_id", id);
authorize.searchParams.set("scope", scopes);
authorize.searchParams.set("redirect_uri", redirect);

const server = createServer(async (req, res) => {
  const requestUrl = new URL(req.url, redirect);
  if (requestUrl.pathname !== "/callback") {
    res.writeHead(404);
    res.end();
    return;
  }

  const error = requestUrl.searchParams.get("error");
  const code = requestUrl.searchParams.get("code");
  if (error || !code) {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Spotify did not authorize the app. You can close this tab.");
    console.error(error || "Spotify did not return a code");
    process.exit(1);
  }

  try {
    const response = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirect,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.refresh_token) {
      throw new Error(data.error_description || data.error || "token exchange failed");
    }

    saveRefresh(data.refresh_token);
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end("<p>Spotify is connected. You can close this tab.</p>");
    console.log("Saved Spotify refresh token.");
    setTimeout(() => process.exit(0), 250);
  } catch (err) {
    res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Could not save the Spotify login. You can close this tab.");
    console.error(err.message);
    process.exit(1);
  }
});

function saveRefresh(token) {
  const line = `SPOTIFY_REFRESH_TOKEN=${token}`;
  let saved = false;

  for (const file of [".env", ".env.spotify"]) {
    try {
      const text = existsSync(file) ? readFileSync(file, "utf8") : "";
      const next = /^SPOTIFY_REFRESH_TOKEN=/m.test(text)
        ? text.replace(/^SPOTIFY_REFRESH_TOKEN=.*$/m, line)
        : `${text.replace(/\n?$/, "\n")}${line}\n`;
      writeFileSync(file, next);
      saved = true;
    } catch {
      // Dropbox can lock .env. The other file is the fallback.
    }
  }

  if (!saved) throw new Error("Could not write the refresh token");
}

server.listen(port, "127.0.0.1", () => {
  console.log(`Add this redirect URI in the Spotify app, then open:\n${authorize}`);
});
