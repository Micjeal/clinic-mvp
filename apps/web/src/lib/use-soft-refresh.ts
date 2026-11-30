"use client";

import { useRouter } from "next/navigation";

/** Re-fetches server components in place — no full page reload. */
export function useSoftRefresh() {
  const router = useRouter();
  return () => router.refresh();
}
