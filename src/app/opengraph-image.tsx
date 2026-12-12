import { ImageResponse } from "next/og";
export default function Image() {
  return new ImageResponse(
    <div
      style={{
        background: "#08271e",
        color: "#ffd56a",
        fontSize: 165,
        fontWeight: 900,
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      CLUBION
    </div>,
  );
}
