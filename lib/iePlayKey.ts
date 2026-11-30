/** Canonical key for a stored IkoArtist track: the public path under /projects/ai-recording-artist/. */
export const SONG_PREFIX = "/projects/ai-recording-artist/";

export function songKey(src: string): string {
  const raw = String(src || "").trim();
  if (!raw) return "";
  let path = raw;
  try {
    path = new URL(raw, "https://ikosagon.com").pathname;
  } catch {
    path = raw.split(/[?#]/)[0];
    if (path && !path.startsWith("/")) path = `/${path}`;
  }
  const i = path.indexOf(SONG_PREFIX);
  if (i < 0) return "";
  return decodeURIComponent(path.slice(i)).replace(/\/+$/, "");
}

export function isIkosagonHost(host: string): boolean {
  const h = cleanHost(host);
  return h === "ikosagon.com" || h === "www.ikosagon.com";
}

export function cleanHost(host: string): string {
  return String(host || "")
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/:\d+$/, "")
    .replace(/\/.*$/, "")
    .replace(/[^a-z0-9.-]/g, "")
    .slice(0, 80);
}

export function cleanBuild(build: string): string {
  let p = String(build || "").trim();
  try {
    p = new URL(p, "https://ikosagon.com").pathname;
  } catch {
    /* keep p */
  }
  p = p.replace(/\/index\.html$/i, "").replace(/\/+$/, "") || "/";
  p = p.replace(/[^\w/.-]/g, "");
  if (!p.startsWith("/")) p = `/${p}`;
  return p.slice(0, 80) || "/";
}

export function formatPlays(n: number): string {
  const c = Math.max(0, Math.floor(n));
  return `${c.toLocaleString("en-US")} play${c === 1 ? "" : "s"}`;
}

export function hostFromRequest(req: Request): string {
  const ref = req.headers.get("origin") || req.headers.get("referer") || "";
  if (ref) {
    try {
      return cleanHost(new URL(ref).hostname);
    } catch {
      /* fall through */
    }
  }
  const xf = req.headers.get("x-forwarded-host");
  if (xf) return cleanHost(xf.split(",")[0] || "");
  const raw = req.headers.get("host") || "";
  return cleanHost(raw);
}

export function buildFromRequest(req: Request, fallback = ""): string {
  const ref = req.headers.get("referer") || "";
  if (ref) {
    try {
      return cleanBuild(new URL(ref).pathname);
    } catch {
      /* fall through */
    }
  }
  return cleanBuild(fallback);
}
