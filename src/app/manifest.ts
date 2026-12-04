import type { MetadataRoute } from "next";

// Lets the site be installed on a phone or laptop and opened like an app (public/sw.js and the icons in public/ complete it).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CloudCert Prep",
    short_name: "CloudCert",
    description: "Practice certification exam questions: cloud, security, project management and more",
    // Signed-out visitors are sent from /dashboard to the sign-in page, signed-in ones land on their progress.
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#111827",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
