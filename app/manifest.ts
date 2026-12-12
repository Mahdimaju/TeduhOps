import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "TeduhOps: Sistem Operasional & Retensi Kopi Teduh",
    short_name: "TeduhOps",
    description:
      "Standar resep SOP, antrean bar real-time, stok par-level, dan kartu stempel QR tiga cabang Kopi Teduh.",
    start_url: "/",
    display: "standalone",
    background_color: "#F7F4EF",
    theme_color: "#7C3F1C",
    orientation: "any",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
