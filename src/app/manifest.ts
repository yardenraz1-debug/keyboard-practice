import type { MetadataRoute } from "next";

// Makes the app installable ("Add to home screen" on Android, "הוספה למסך הבית" in Safari on iPhone).
export default function manifest(): MetadataRoute.Manifest & { share_target: unknown } {
  return {
    id: "/",
    // Android: the installed app shows in the Share menu; a shared song page opens "new song".
    share_target: { action: "/songs/new", method: "GET", params: { title: "title", text: "text", url: "url" } },
    name: "יומן נגינה",
    short_name: "יומן נגינה",
    description: "תרגול קלידים: יצירות, קטעים, טיימר ומטרונום",
    lang: "he",
    dir: "rtl",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any", // the player is good in landscape too
    background_color: "#f7f5fb",
    theme_color: "#5b3fa0",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
