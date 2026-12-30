import { ImageResponse } from "next/og";

export const alt = "Neogrounds: THE ULTIMATE GAME FOR A BROWSER";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function NeogroundsOpenGraphImage() {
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
        <div style={{ fontSize: 28, letterSpacing: 8, color: "#3dffe8" }}>NEOGROUNDS</div>
        <div style={{ fontSize: 68, fontWeight: 700, lineHeight: 1.05, marginTop: 18 }}>
          THE ULTIMATE GAME FOR A BROWSER
        </div>
        <div style={{ fontSize: 28, marginTop: 24, color: "#b7cecb" }}>
          Rate the pieces. Crown the best. Build the ultimate game together.
        </div>
      </div>
    ),
    { ...size },
  );
}
