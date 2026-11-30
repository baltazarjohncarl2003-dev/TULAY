import { ImageResponse } from "next/og";
import { LOGO_PATH } from "@/components/logo";

// Default link-preview image for every page that does not set its own (product pages use the product photo).
export const alt = "BUYSON: Philippine B2B marketplace.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
          background: "#dc2626",
          color: "#ffffff",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 36, fontSize: 132, fontWeight: 800, letterSpacing: -4 }}>
          <svg width="141" height="170" viewBox="0 0 377 455">
            <path d={LOGO_PATH} fill="#ffffff" />
          </svg>
          BUYSON
        </div>
        <div style={{ fontSize: 48, lineHeight: 1.25 }}>
          Find verified Philippine suppliers, manufacturers and wholesalers. Request quotes and order in one place.
        </div>
      </div>
    ),
    size,
  );
}
