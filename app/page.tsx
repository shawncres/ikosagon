import type { Metadata } from "next";
import Link from "next/link";
import { Hero } from "@/components/Hero";
import { ProjectCard } from "@/components/ProjectCard";
import { ProjectCardCover } from "@/components/ProjectCardCover";
import { StartSmall } from "@/components/StartSmall";
import { SHOW_IKOLEARN_TRAILER } from "@/lib/ikolearn-trailer";
import { getFeaturedProjects } from "@/lib/projects";

/** Title and description come from the root layout; the home page only sets its own canonical. */
export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

const HOW_WE_WORK = [
  {
    title: "Understand",
    body: "We learn your business the way an expert in your field would: your customers, your team, and where the day gets stuck.",
  },
  {
    title: "Connect",
    body: "We find the right technology to tie your tools and data together, so information flows instead of being typed in twice.",
  },
  {
    title: "Improve",
    body: "We simplify the steps that slow people down, and shape the software around how your team actually works.",
  },
  {
    title: "Deliver",
    body: "You get results you can measure, like time saved, fewer manual steps and fewer mistakes to fix later.",
  },
  {
    title: "Grow safely",
    body: "We bring in new AI where it truly helps, and test it carefully, so the systems, data and processes that already work stay protected.",
  },
];

export default async function Home() {
  const featured = await getFeaturedProjects();

  return (
    <>
      <Hero />
      <section className="section-block border-y border-border/80 py-10 md:py-12">
        <div className="container-shell">
          <article className="card-surface neon-border grid items-center gap-6 rounded-2xl p-6 md:grid-cols-[1fr_1.1fr] md:p-8">
            <div>
              <p className="mb-2 font-mono text-sm text-accent">Featured app</p>
              <h2 className="mb-3 text-3xl font-semibold">IkoLearn</h2>
              <p className="mb-4 max-w-3xl text-zinc-300">
                A calm learning app for curious learners. Say what you enjoy, and Iko grows a learning
                cloud of subjects and topics in a sensible order, with short lessons that teach, then check.
                Follow as many or as few threads as you like.
              </p>
              <p className="mb-5 max-w-3xl text-sm text-zinc-400">
                Cards fill in as the learning sticks. No account needed. Export your lessons as an EPUB themed like IkoLearn, read
                it on any e-reader (Kindle-friendly option included), then come back to answer checks and earn cards.
              </p>
              <div className="flex flex-wrap gap-3">
                <a href="/ikolearn" className="rounded-xl bg-accent px-5 py-2.5 text-lg font-semibold text-black shadow-[0_0_24px_rgba(255,255,255,0.08)] transition hover:brightness-110">
                  Try now →
                </a>
                <a href="https://ikolearn.com" className="rounded-xl border border-border px-4 py-2 transition hover:border-accent">
                  Open IkoLearn
                </a>
                <Link href="/projects/ikolearn" className="rounded-xl border border-border px-4 py-2 transition hover:border-accent">
                  About the project
                </Link>
              </div>
            </div>
            {SHOW_IKOLEARN_TRAILER ? (
              <a href="https://ikolearn.com" aria-label="Open IkoLearn" className="group block overflow-hidden rounded-xl border border-border transition hover:border-accent">
                <ProjectCardCover
                  cover="/projects/ikolearn/cover.png"
                  coverFit="cover"
                  coverLoop="/projects/ikolearn/card-loop.mp4"
                  coverLoopPoster="/projects/ikolearn/card-loop-poster.jpg"
                  title="IkoLearn"
                  className="aspect-[1600/840] h-auto w-full"
                  alt="IkoLearn: a short lesson with its card, a few cards to pick up next, and a learning cloud with subjects like Ocean Life, Astronomy, Music, Cooking and History."
                />
              </a>
            ) : (
              <figure className="m-0 overflow-hidden rounded-xl border border-border bg-black/40">
                <video
                  className="block aspect-video h-auto w-full object-contain"
                  src="/projects/ikolearn/tutorial.mp4"
                  poster="/projects/ikolearn/tutorial-poster.jpg"
                  width={1920}
                  height={1080}
                  autoPlay
                  muted
                  loop
                  playsInline
                  controls
                  preload="metadata"
                  aria-label="IkoLearn quick tutorial: a 52-second walkthrough"
                />
                <figcaption className="flex items-center justify-between gap-3 px-3 py-2 font-mono text-xs text-zinc-400">
                  <span className="text-accent">Quick tutorial</span>
                  <span>52s walkthrough</span>
                </figcaption>
              </figure>
            )}
          </article>
        </div>
      </section>
      <section className="section-block border-y border-border/80">
        <div className="container-shell">
          <h2 className="mb-6 text-3xl font-semibold">Featured Projects</h2>
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {featured.slice(0, 6).map((project) => (
              <ProjectCard key={project.slug} project={project} />
            ))}
          </div>
          <div className="mt-8">
            <Link href="/projects" className="text-accent">
              See all projects →
            </Link>
          </div>
        </div>
      </section>
      <section className="section-block border-b border-border/80">
        <div className="container-shell">
          <article className="card-surface rounded-2xl p-6 md:p-8">
            <h2 className="mb-2 text-3xl font-semibold">How we work</h2>
            <p className="mb-6 max-w-3xl text-zinc-300">
              We follow the same five steps on every project, big or small.
            </p>
            <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {HOW_WE_WORK.map((step, i) => (
                <li key={step.title} className="rounded-xl border border-border p-4">
                  <p className="mb-1 font-mono text-sm text-accent">{String(i + 1).padStart(2, "0")}</p>
                  <h3 className="mb-2 font-semibold text-zinc-100">{step.title}</h3>
                  <p className="text-sm text-zinc-300">{step.body}</p>
                </li>
              ))}
            </ol>
          </article>
        </div>
      </section>
      <section className="section-block border-b border-border/80">
        <div className="container-shell">
          <StartSmall />
        </div>
      </section>
      <section className="section-block">
        <div className="container-shell grid gap-6 md:grid-cols-2">
          <article className="card-surface rounded-2xl p-6">
            <h3 className="mb-3 text-2xl font-semibold">What we do</h3>
            <p className="mb-2 text-zinc-300">
              We build and improve software for small businesses through to larger teams:
              web apps, links between the tools you already use (like the system that holds your
              customer records), and AI assistants that answer from your own documents.
            </p>
            <p className="text-zinc-300">
              We also write software for connected devices, such as sensors and small on-site
              computers, and we test everything carefully before your customers see it. It can run on
              your own servers or in the cloud.
            </p>
          </article>
          <article className="card-surface rounded-2xl p-6">
            <h3 className="mb-3 text-2xl font-semibold">Work with us</h3>
            <p className="mb-4 text-zinc-300">
              Have a process that takes too long, or tools that don&apos;t talk to each other? Tell us
              about it. We&apos;re also open to freelance, contract and selected full-time roles, working
              remotely from anywhere.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/contact?topic=project#build" className="rounded-xl bg-accent px-4 py-2 font-semibold text-black">
                Book a short intro call
              </Link>
              <Link href="/contact#hiring" className="rounded-xl border border-border px-4 py-2 transition hover:border-accent">
                Hiring? Get in touch
              </Link>
            </div>
          </article>
        </div>
      </section>
    </>
  );
}
