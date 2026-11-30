import type { Metadata } from "next";
import { playSummary } from "@/lib/iePlays";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Song play counts",
  robots: { index: false, follow: false },
};

function Table({
  title,
  rows,
  label,
}: {
  title: string;
  rows: { key: string; n: number }[];
  label: string;
}) {
  return (
    <section className="mb-8">
      <h3 className="mb-2 text-lg font-semibold">{title}</h3>
      {rows.length ? (
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-border text-left text-zinc-400">
              <th className="py-2 pr-3 font-medium">{label}</th>
              <th className="py-2 text-right font-medium">Plays</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-b border-border/60">
                <td className="py-2 pr-3 break-all text-zinc-200">{r.key}</td>
                <td className="py-2 text-right tabular-nums text-zinc-200">{r.n.toLocaleString("en-US")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-sm text-zinc-500">None yet</p>
      )}
    </section>
  );
}

export default async function IePlaysPage() {
  let summary: Awaited<ReturnType<typeof playSummary>> | null = null;
  try {
    summary = await playSummary();
  } catch {
    summary = null;
  }
  if (!summary) {
    return (
      <article className="container-shell section-block">
        <h1 className="mb-3 font-[var(--font-space-grotesk)] text-3xl font-bold">Song play counts</h1>
        <p className="text-zinc-400">Counts are unavailable right now.</p>
      </article>
    );
  }
  const blocks = [
    { title: "ikosagon.com", data: summary.ikosagon },
    { title: "All hosts", data: summary.all },
  ];
  return (
    <article className="container-shell section-block">
      <h1 className="mb-3 font-[var(--font-space-grotesk)] text-3xl font-bold">Song play counts</h1>
      <p className="mb-8 max-w-3xl text-zinc-300">
        Plays of the tracks in <code>/projects/ai-recording-artist/</code>, from Infinite End
        and the IkoArtist playlist. Storage: {summary.storage} (same Neon database as flight
        collection when configured). No IP or personal data is stored. Use the ikosagon.com
        totals to tell whether the game is being played on the site.
      </p>
      {blocks.map((b) => (
        <section key={b.title} className="card-surface neon-border mb-8 rounded-2xl p-5 md:p-6">
          <h2 className="mb-4 text-2xl font-semibold">
            {b.title} · {b.data.total.toLocaleString("en-US")} plays
          </h2>
          <Table title="Songs" label="Song" rows={(b.data.songList as { song: string; n: number }[]).map((r) => ({ key: r.song, n: r.n }))} />
          <Table title="Builds" label="Build" rows={(b.data.builds as { build: string; n: number }[]).map((r) => ({ key: r.build, n: r.n }))} />
          <Table title="Days (UTC)" label="Day" rows={(b.data.days as { day: string; n: number }[]).map((r) => ({ key: r.day, n: r.n }))} />
          <Table title="Hosts" label="Host" rows={(b.data.hosts as { host: string; n: number }[]).map((r) => ({ key: r.host, n: r.n }))} />
        </section>
      ))}
    </article>
  );
}
