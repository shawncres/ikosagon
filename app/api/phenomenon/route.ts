import manifest from "@/public/phenomena/manifest.json";

// Space phenomena for The Infinite End, from public/phenomena/manifest.json (phenomena > stages > clip, label, palette, story).
// GET  whole manifest | GET ?id=maw  one phenomenon | GET ?id=maw&stage=N  one stage. Public and read-only.

type Stage = { stage: number; [k: string]: unknown };
type Phenomenon = { id: string; stages: Stage[]; [k: string]: unknown };
const M = manifest as unknown as { schema: number; phenomena: Phenomenon[] };
const headers = { "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400" };

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, id = q.get("id");
  if (!id) return Response.json(M, { headers });
  const p = M.phenomena.find((x) => x.id === id);
  if (!p) return Response.json({ error: "unknown phenomenon" }, { status: 404 });
  const s = q.get("stage");
  if (s === null) return Response.json({ schema: M.schema, phenomenon: p }, { headers });
  const stage = p.stages.find((x) => x.stage === Number(s));
  return stage ? Response.json({ schema: M.schema, id, stage }, { headers }) : Response.json({ error: "unknown stage" }, { status: 404 });
}
