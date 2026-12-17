"use client";
import { createBrowserClient } from "@supabase/ssr";
import { getPublicEnv } from "@/lib/env";

let client: ReturnType<typeof createBrowserClient> | undefined;
export function createSupabaseBrowserClient() {
  if (!client) {
    const { url, key } = getPublicEnv();
    client = createBrowserClient(url, key);
  }
  return client;
}
