import Link from "next/link";
import { ArrowUpRight, Play } from "lucide-react";
import type { ProjectMeta } from "@/lib/projects";
import { ProjectCardCover } from "@/components/ProjectCardCover";

type ProjectCardProps = {
  project: ProjectMeta;
};

export function ProjectCard({ project }: ProjectCardProps) {
  const linkLabel = project.linkLabel ?? "View case study";

  return (
    <article className="card-surface group relative rounded-2xl p-5 transition hover:-translate-y-1 hover:border-accent/50">
      {project.cover ? (
        <div className="relative mb-4 overflow-hidden rounded-xl border border-border/80 bg-black/40">
          <ProjectCardCover
            cover={project.cover}
            coverFit={project.coverFit}
            coverLoop={project.coverLoop}
            coverLoopPoster={project.coverLoopPoster}
            title={project.title}
          />
          {project.watchUrl ? (
            <a
              href={project.watchUrl}
              target="_blank"
              rel="noreferrer"
              className="absolute inset-0 z-10 flex items-center justify-center bg-black/20 transition hover:bg-black/35"
              aria-label={project.watchLabel ?? `Watch ${project.title} on X`}
            >
              <span className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-black/70 px-3 py-2 text-sm text-white">
                <Play className="h-4 w-4 fill-current" aria-hidden />
                {project.watchLabel ?? "Watch on X"}
              </span>
            </a>
          ) : null}
        </div>
      ) : null}
      <div className="mb-3 flex items-center justify-between text-xs font-mono text-zinc-400">
        <span>{project.year}</span>
        <span>{project.status}</span>
      </div>
      <h3 className="mb-2 text-xl font-semibold">{project.title}</h3>
      <p className="mb-4 text-sm text-zinc-300">{project.summary}</p>
      <div className="mb-6 flex flex-wrap gap-2">
        {project.tags.map((tag) => (
          <span key={tag} className="rounded-full border border-border px-2 py-1 text-xs text-zinc-300">
            {tag}
          </span>
        ))}
      </div>
      {project.demo ? (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {/* Plain anchors: the demo is a static page outside the Next router. The overlay anchor makes the whole card open it. */}
          <a
            href={project.demo}
            className="inline-flex items-center gap-2 text-sm text-accent after:absolute after:inset-0 after:rounded-2xl after:content-['']"
            aria-label={`${linkLabel}: ${project.title}`}
          >
            <span className="relative z-10 inline-flex items-center gap-2">
              {linkLabel}
              <ArrowUpRight className="h-4 w-4 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </span>
          </a>
          <Link
            href={`/projects/${project.slug}`}
            className="relative z-10 text-sm text-zinc-300 underline-offset-4 hover:text-accent hover:underline"
            aria-label={`Read the notes: ${project.title}`}
          >
            Read the notes
          </Link>
          {project.watchUrl ? (
            <a
              href={project.watchUrl}
              target="_blank"
              rel="noreferrer"
              className="relative z-10 text-sm text-zinc-300 underline-offset-4 hover:text-accent hover:underline"
            >
              {project.watchLabel ?? "Watch on X"}
            </a>
          ) : null}
        </div>
      ) : (
        <Link
          href={`/projects/${project.slug}`}
          className="inline-flex items-center gap-2 text-sm text-accent after:absolute after:inset-0 after:rounded-2xl after:content-['']"
          aria-label={`${linkLabel}: ${project.title}`}
        >
          <span className="relative z-10 inline-flex items-center gap-2">
            {linkLabel}
            <ArrowUpRight className="h-4 w-4 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </span>
        </Link>
      )}
    </article>
  );
}
