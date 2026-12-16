import type { MetadataRoute } from "next";

/** Lets Liked be added to a phone's home screen, and (on Android) appear in the Share menu. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Liked.",
    short_name: "Liked",
    description: "Everything you like, in one place.",
    start_url: "/feed",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    share_target: {
      action: "/share",
      method: "GET",
      params: { title: "title", text: "text", url: "url" },
    },
  } as MetadataRoute.Manifest;
}
