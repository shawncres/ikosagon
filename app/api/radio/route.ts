import { getProjectBySlug } from "@/lib/projects";

export const revalidate = 300;

const ORIGIN = "https://ikosagon.com";

// The game radio asks for ?vocals=0: only instrumental tracks, some under a shorter title for the station.
const INSTRUMENTAL: Record<string, string> = {
  "/projects/ai-recording-artist/after-the-chaos-distress-signal.mp3": "After the chaos",
};

export async function GET(req: Request) {
  const noVocals = new URL(req.url).searchParams.get("vocals") === "0";
  const project = await getProjectBySlug("ikoartist");
  const tracks = (project?.tracks ?? [])
    .filter((t) => !noVocals || t.src in INSTRUMENTAL)
    .map((t) => ({
      title: noVocals ? INSTRUMENTAL[t.src] : t.title,
      url: t.src.startsWith("http") ? t.src : `${ORIGIN}${t.src}`,
      ...(t.artist ? { artist: t.artist } : {}),
    }));
  return Response.json(tracks, {
    headers: { "Access-Control-Allow-Origin": ORIGIN },
  });
}
