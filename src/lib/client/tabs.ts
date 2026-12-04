// The app's three bottom tabs (like the theory app): כלים, השירים שלי, היצירות שלי. Which screens show
// the tab bar (the main lists, not the screens with their own controls at the bottom) and which tab a
// screen belongs to.

export type TabId = "tools" | "songs" | "pieces";

export const TABS: { id: TabId; href: string; icon: string; label: string }[] = [
  { id: "tools", href: "/", icon: "🧰", label: "כלים" },
  { id: "songs", href: "/songs", icon: "🎤", label: "השירים שלי" },
  { id: "pieces", href: "/pieces", icon: "🎼", label: "היצירות שלי" },
];

/** Screens with the tab bar: the three tabs and the lists and tools reached from them. */
export function showsTabBar(path: string): boolean {
  return ["/", "/songs", "/pieces", "/library", "/jam", "/jam/takes"].includes(path) || path.startsWith("/tools/");
}

export function tabOf(path: string): TabId {
  if (path.startsWith("/songs") || path.startsWith("/song/")) return "songs";
  if (path.startsWith("/pieces") || path.startsWith("/p/") || path.startsWith("/library") || path.startsWith("/scan") || path.startsWith("/s/")) return "pieces";
  return "tools";
}
