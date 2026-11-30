"use client";

import { Suspense, type FormEvent, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

function SoftGetFormInner({ className, children }: { className?: string; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const params = new URLSearchParams();
    data.forEach((value, key) => {
      if (typeof value === "string" && value.trim() !== "") params.set(key, value);
    });
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  return <form className={className} key={searchParams.toString()} onSubmit={onSubmit}>{children}</form>;
}

/** GET filter/search form that navigates softly — no full page reload.
 *  Falls back to a plain GET form during SSR/prerender. */
export function SoftGetForm({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <Suspense fallback={<form className={className} method="get">{children}</form>}>
      <SoftGetFormInner className={className}>{children}</SoftGetFormInner>
    </Suspense>
  );
}
