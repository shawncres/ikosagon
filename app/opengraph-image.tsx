import { ImageResponse } from "next/og";
import { MARK_WEDGES } from "@/lib/ikosagonMark";

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#fff8e7",
          color: "#23302d",
          fontSize: 88,
          fontWeight: 700,
          gap: 56,
          position: "relative",
        }}
      >
        <svg width="300" height="300" viewBox="0 0 200 200">
          {MARK_WEDGES.map((wedge) => (
            <polygon key={wedge.points} points={wedge.points} fill={wedge.fill} stroke="#fff8e7" strokeWidth="2.5" />
          ))}
        </svg>
        IKOSAGON
      </div>
    ),
    { ...size },
  );
}
