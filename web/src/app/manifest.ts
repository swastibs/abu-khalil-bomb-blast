import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "AtomicTask",
    short_name: "AtomicTask",
    description: "Make room for what matters, one small task at a time.",
    start_url: "/today",
    scope: "/",
    display: "standalone",
    background_color: "#f9fbf8",
    theme_color: "#287b59",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
