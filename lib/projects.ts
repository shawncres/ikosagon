import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { SHOW_IKOLEARN_TRAILER } from "@/lib/ikolearn-trailer";

const projectsDir = path.join(process.cwd(), "content", "projects");

/** Lead product slug pinned first in featured homepage cards. */
export const FEATURED_LEAD_SLUG = "ikolearn";

export type ProjectTrack = {
  title: string;
  src: string;
  note?: string;
  artist?: string;
};

export type ProjectMeta = {
  title: string;
  slug: string;
  summary: string;
  /** Optional short meta description (about 160 characters) for search results; the summary is used when absent. */
  description?: string;
  year: number;
  /** ISO timestamp used for homepage / archive ordering (frontmatter or file mtime). */
  updated: string;
  tags: string[];
  cover: string;
  /**
   * How the cover fills the card's 160px-tall image box. "cover" = full-bleed crop for
   * art drawn at the card ratio (≈1.9:1, safe centre band); default "contain".
   */
  coverFit?: "contain" | "cover";
  /** Optional muted autoplay loop shown on the project card (public/ path). */
  coverLoop?: string;
  /** Poster for coverLoop / reduced-motion fallback (public/ path). */
  coverLoopPoster?: string;
  /** Optional 1200x630 social preview (PNG/JPEG under public/). Pages without one use the site image. */
  ogImage?: string;
  featured: boolean;
  /**
   * Unlisted projects keep their content and notes page (reachable by direct URL, noindex) but are left out of
   * every listing: homepage cards, /projects grid, sitemap, prev/next links and the chat knowledge base.
   */
  unlisted?: boolean;
  repo?: string;
  live?: string;
  /**
   * Optional standalone demo URL (a static page in public/, or https://ikolearn.com for IkoLearn's
   * friendly share domain). When set, the card's main link opens it and the case study stays
   * reachable from a secondary "Read the notes" link.
   */
  demo?: string;
  status: string;
  /** Optional ProjectCard CTA label (defaults to "View case study"). */
  linkLabel?: string;
  /** Optional https link to a public post or video (for example an X gameplay clip). */
  watchUrl?: string;
  /** Optional label for watchUrl (defaults to "Watch on X"). */
  watchLabel?: string;
  /** Optional short description shown with the watch poster on the project page. */
  watchDescription?: string;
  tracks?: ProjectTrack[];
};

export type Project = ProjectMeta & {
  content: string;
};

function parseHttpsUrl(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const value = raw.trim();
  try {
    const url = new URL(value);
    if (url.protocol === "https:") return url.toString();
  } catch {
    return undefined;
  }
  return undefined;
}

function parseTracks(raw: unknown): ProjectTrack[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const tracks: ProjectTrack[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;
    const title = record.title ? String(record.title) : "";
    const src = record.src ? String(record.src) : "";
    if (!title || !src) continue;
    const track: ProjectTrack = { title, src };
    if (record.note) track.note = String(record.note);
    if (record.artist) track.artist = String(record.artist);
    tracks.push(track);
  }
  return tracks.length ? tracks : undefined;
}

/** Prefer frontmatter `updated`; otherwise use file mtime. Falls back to year Jan 1. */
function resolveUpdated(raw: unknown, mtimeMs: number, year: number): string {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString();
  }
  if (typeof raw === "string" && raw.trim()) {
    const parsed = new Date(raw.trim());
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }
  if (Number.isFinite(mtimeMs) && mtimeMs > 0) {
    return new Date(mtimeMs).toISOString();
  }
  return new Date(Date.UTC(year || 1970, 0, 1)).toISOString();
}

function byUpdatedDesc(a: ProjectMeta, b: ProjectMeta) {
  const diff = Date.parse(b.updated) - Date.parse(a.updated);
  if (diff !== 0) return diff;
  return b.year - a.year;
}

/** Every project including unlisted ones. Only for direct-URL pages; listings use `getProjects()`. */
export async function getAllProjects(): Promise<Project[]> {
  const entries = await fs.readdir(projectsDir, { withFileTypes: true });
  const mdxFiles = entries.filter((entry) => entry.isFile() && entry.name.endsWith(".mdx"));

  const projects = await Promise.all(
    mdxFiles.map(async (file) => {
      const filePath = path.join(projectsDir, file.name);
      const [source, stat] = await Promise.all([fs.readFile(filePath, "utf8"), fs.stat(filePath)]);
      const { data, content } = matter(source);
      const year = Number(data.year);

      return {
        title: String(data.title),
        slug: String(data.slug),
        summary: String(data.summary),
        description: typeof data.description === "string" && data.description.trim() ? data.description.trim() : undefined,
        year,
        updated: resolveUpdated(data.updated, stat.mtimeMs, year),
        tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
        cover: String(data.cover),
        coverFit: data.coverFit === "cover" ? "cover" : undefined,
        coverLoop:
          SHOW_IKOLEARN_TRAILER && typeof data.coverLoop === "string" && data.coverLoop.startsWith("/")
            ? data.coverLoop
            : undefined,
        coverLoopPoster:
          SHOW_IKOLEARN_TRAILER && typeof data.coverLoopPoster === "string" && data.coverLoopPoster.startsWith("/")
            ? data.coverLoopPoster
            : undefined,
        ogImage: typeof data.ogImage === "string" && data.ogImage.startsWith("/") ? data.ogImage : undefined,
        featured: Boolean(data.featured),
        unlisted: data.unlisted === true ? true : undefined,
        repo: data.repo ? String(data.repo) : undefined,
        live: data.live ? String(data.live) : undefined,
        demo: (() => {
          if (typeof data.demo !== "string") return undefined;
          const d = data.demo.trim();
          // Same-host static demos, or the IkoLearn friendly share domain (redirects to /ikolearn).
          if (d.startsWith("/")) return d;
          if (d === "https://ikolearn.com" || d === "https://ikolearn.com/") return "https://ikolearn.com";
          return undefined;
        })(),
        status: String(data.status ?? "In progress"),
        linkLabel: data.linkLabel ? String(data.linkLabel) : undefined,
        watchUrl: parseHttpsUrl(data.watchUrl),
        watchLabel:
          typeof data.watchLabel === "string" && data.watchLabel.trim()
            ? data.watchLabel.trim()
            : undefined,
        watchDescription:
          typeof data.watchDescription === "string" && data.watchDescription.trim()
            ? data.watchDescription.trim()
            : undefined,
        tracks: parseTracks(data.tracks),
        content,
      } satisfies Project;
    }),
  );

  return projects.sort(byUpdatedDesc);
}

/** Listed projects only (homepage, /projects, sitemap, prev/next). */
export async function getProjects(): Promise<Project[]> {
  return (await getAllProjects()).filter((project) => !project.unlisted);
}

/** Finds any project by slug, including unlisted ones (direct URL). */
export async function getProjectBySlug(slug: string) {
  const projects = await getAllProjects();
  return projects.find((project) => project.slug === slug) ?? null;
}

/**
 * Featured cards for the homepage.
 * IkoLearn (the featured app) stays pinned first (lead slot); remaining featured projects, IkoAgent included, sort by `updated` desc.
 */
export async function getFeaturedProjects() {
  const projects = await getProjects();
  const featured = projects.filter((project) => project.featured);
  const lead = FEATURED_LEAD_SLUG;
  return featured.sort((a, b) => {
    if (a.slug === lead && b.slug !== lead) return -1;
    if (b.slug === lead && a.slug !== lead) return 1;
    return byUpdatedDesc(a, b);
  });
}
