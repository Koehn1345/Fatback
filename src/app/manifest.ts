import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Fattrack",
    short_name: "Fattrack",
    description: "Calorie and macro tracker",
    start_url: "/",
    display: "standalone",
    background_color: "#eef2ef",
    theme_color: "#14663f",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
