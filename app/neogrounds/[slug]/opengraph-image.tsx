import { ImageResponse } from "next/og";
import { getLiveGameBySlug, getLiveGames } from "@/lib/neogrounds/games";

export const alt = "Neogrounds game";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export function generateStaticParams() {
  return getLiveGames().map((game) => ({ slug: game.slug }));
}

export default async function GameOpenGraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const game = getLiveGameBySlug(slug);
  const title = game?.title ?? "Neogrounds";
  const creator = game?.creator ?? "Catalog";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          background: "#05070b",
          color: "#e7f6f4",
          padding: 72,
          border: "16px solid #3dffe8",
        }}
      >
        <div style={{ fontSize: 26, letterSpacing: 8, color: "#3dffe8" }}>NEOGROUNDS</div>
        <div style={{ fontSize: 72, fontWeight: 700, lineHeight: 1.05, marginTop: 18 }}>{title}</div>
        <div style={{ fontSize: 28, marginTop: 24, color: "#b7cecb" }}>{creator}</div>
      </div>
    ),
    { ...size },
  );
}
