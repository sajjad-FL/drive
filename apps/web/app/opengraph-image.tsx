import { ImageResponse } from "next/og";

export const alt = "DriveKhom, scooter and bike rental";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        background: "#ffffff",
        color: "#0b1f3a",
        padding: "80px",
      }}
    >
      <div style={{ fontSize: 36, color: "#1d6bff" }}>DriveKhom</div>
      <div style={{ fontSize: 72, fontWeight: 600, marginTop: 16 }}>
        Rent a scooter or bike from a verified shop
      </div>
    </div>,
    { ...size },
  );
}
