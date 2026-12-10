"use client";
// Load who is signed in; send the phone to /login when it isn't. Kept while the app is open (useApi.ts).

import { useEffect } from "react";
import type { Me } from "./api";
import { useApi } from "./useApi";

export function useMe() {
  const { data, error, mutate } = useApi<Me>("/api/me");
  const out = !!data && (!data.configured || !data.user);
  useEffect(() => {
    if (out) location.replace(`/login?next=${encodeURIComponent(location.pathname)}`);
  }, [out]);
  return { me: data && !out ? data : null, setMe: mutate as (m: Me) => void, error };
}
