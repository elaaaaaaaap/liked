import "server-only";
import type { LinkPreview } from "@/lib/types";

/** open.spotify.com/… or spotify.link/… */
export function isSpotifyLink(raw: string): boolean {
  try {
    const host = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).hostname.replace(/^www\./, "");
    return host === "open.spotify.com" || host === "spotify.link";
  } catch {
    return false;
  }
}

/**
 * Spotify's pictures come in sizes coded into their address; ask for the 640px one
 * (shows and episodes: …0000ba8a…, albums and tracks: …0000b273…, artists: …0000e5eb…).
 */
export function biggestSpotifyImage(url: string | null): string | null {
  if (!url) return null;
  return url
    .replace(/(ab676563[0-9a-f]{4})(f68d|5f1f)/, "$1ba8a")
    .replace(/(ab67616d[0-9a-f]{4})(4851|1e02)/, "$1b273")
    .replace(/(ab676161[0-9a-f]{4})(f178|5174)/, "$1e5eb");
}

/** A show, episode, song, album, playlist or artist, from Spotify's own link-preview service. */
export async function spotifyItem(raw: string): Promise<LinkPreview | null> {
  const link = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const res = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(link)}`, { signal: AbortSignal.timeout(7000) });
    if (!res.ok) return null;
    const o = (await res.json()) as { title?: string; thumbnail_url?: string; type?: string; provider_name?: string };
    if (!o.title) return null;
    const path = new URL(res.url.includes("oembed") ? link : res.url).pathname;
    const what = path.match(/\/(show|episode|track|album|playlist|artist)\//)?.[1] ?? "";
    const podcast = what === "show" || what === "episode";
    const image = biggestSpotifyImage(o.thumbnail_url ?? null);
    return {
      url: link,
      title: o.title.slice(0, 300),
      image,
      images: image ? [image] : [],
      description: null,
      site: "Spotify",
      category: "Audio",
      kind: podcast ? (what === "episode" ? "Episode" : "Podcast") : { track: "Song", album: "Album", playlist: "Playlist", artist: "Artist" }[what] ?? "Music",
      brand: null,
      location: null,
      price: null,
    };
  } catch {
    return null;
  }
}
