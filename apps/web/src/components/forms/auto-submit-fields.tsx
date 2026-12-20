"use client";

import { useRef, type ReactNode } from "react";

/** Select that submits its parent GET form as soon as the value changes. */
export function AutoSubmitSelect({ name, defaultValue, children }: { name: string; defaultValue?: string; children: ReactNode }) {
  return (
    <select name={name} defaultValue={defaultValue} onChange={(event) => event.currentTarget.form?.requestSubmit()}>
      {children}
    </select>
  );
}

/** Search input that submits its parent GET form shortly after typing stops. */
export function AutoSubmitSearchInput({ name, defaultValue, placeholder }: { name: string; defaultValue?: string; placeholder?: string }) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  return (
    <input
      name={name}
      defaultValue={defaultValue}
      placeholder={placeholder}
      onChange={(event) => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => event.currentTarget.form?.requestSubmit(), 500);
      }}
    />
  );
}
