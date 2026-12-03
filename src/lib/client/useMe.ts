"use client";
// Load who is signed in; send the phone to /login when it isn't.

import { useEffect, useState } from "react";
import { api, type Me } from "./api";

export function useMe() {
  const [me, setMe] = useState<Me | null>(null);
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
