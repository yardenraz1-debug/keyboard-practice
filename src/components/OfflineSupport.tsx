"use client";

// Registers the service worker and shows a strip when there is no internet.

import { useEffect, useState } from "react";

export function OfflineSupport() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  if (!offline) return null;
  return <div className="sticky top-0 z-50 bg-[#2a2240] px-4 py-2 text-center text-sm text-white">אין חיבור לאינטרנט</div>;
}
