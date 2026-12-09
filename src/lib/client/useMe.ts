"use client";
// Load who is signed in; send the phone to /login when it isn't.

import { useEffect, useState } from "react";
import { api, type Me } from "./api";

// The last answer, kept while the app is open: a screen shows at once when she comes back to it (and the
// screen transition shows the real screen, not a spinner), then refreshes.
let last: Me | null = null;

export function useMe() {
  const [me, setMeState] = useState<Me | null>(last);
  const setMe = (m: Me | null) => {
    last = m;
    setMeState(m);
  };
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<Me>("/api/me")
      .then((m) => {
        if (!m.configured || !m.user) location.replace(`/login?next=${encodeURIComponent(location.pathname)}`);
        else setMe(m);
      })
      .catch((e) => setError((e as Error).message));
  }, []);
  return { me, setMe, error };
}
