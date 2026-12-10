import type { MetadataRoute } from "next";

// Lets people add the app to their phone's home screen (PWA).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "WorkerApp",
    short_name: "WorkerApp",
    description: "Chat and personal info for workers in Israel, in your language",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#6d28d9",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
