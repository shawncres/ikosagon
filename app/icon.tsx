import { ImageResponse } from "next/og";
import { MARK_WEDGES } from "@/lib/ikosagonMark";

export const size = {
  width: 64,
  height: 64,
};

export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "transparent",
        }}
      >
        <svg width="60" height="60" viewBox="0 0 200 200">
          {MARK_WEDGES.map((wedge) => (
            <polygon key={wedge.points} points={wedge.points} fill={wedge.fill} stroke="#fff8e7" strokeWidth="0" />
          ))}
        </svg>
      </div>
    ),
    { ...size },
  );
}
