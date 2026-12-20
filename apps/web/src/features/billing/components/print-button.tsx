"use client";

import { useState } from "react";
import { Printer } from "lucide-react";

type PaperSize = "a4" | "a5" | "receipt" | "letter";

const SIZES: { value: PaperSize; label: string; css: string }[] = [
  { value: "a4", label: "A4", css: "@media print { @page { size: A4 portrait; margin: 10mm; } }" },
  { value: "a5", label: "A5", css: "@media print { @page { size: A5 portrait; margin: 8mm; } }" },
  { value: "receipt", label: "Receipt (80mm)", css: "@media print { @page { size: 80mm auto; margin: 4mm; } }" },
  { value: "letter", label: "Letter", css: "@media print { @page { size: letter portrait; margin: 10mm; } }" },
];

export function PrintButton({ label = "Print receipt" }: { label?: string }) {
  const [size, setSize] = useState<PaperSize>("a4");

  function handlePrint(e: React.MouseEvent<HTMLButtonElement>) {
    const selected = SIZES.find((s) => s.value === size) ?? SIZES[0];
    const id = "print-size-style";
    let style = document.getElementById(id) as HTMLStyleElement | null;
    if (!style) {
      style = document.createElement("style");
      style.id = id;
      document.head.appendChild(style);
    }
    style.textContent = selected.css;
    document.documentElement.dataset.printSize = size;

    const source = (e.currentTarget.closest(".print-area") as HTMLElement | null) ?? (document.querySelector(".print-area") as HTMLElement | null);
    let mount: HTMLDivElement | null = null;
    let placeholder: HTMLDivElement | null = null;

    if (source) {
      placeholder = document.createElement("div");
      placeholder.style.display = "none";
      placeholder.dataset.printPlaceholder = "true";
      source.parentNode?.insertBefore(placeholder, source);
      mount = document.createElement("div");
      mount.id = "print-mount";
      mount.appendChild(source);
      document.body.appendChild(mount);
      document.body.classList.add("is-printing-document");
    }

    const cleanup = () => {
      document.body.classList.remove("is-printing-document");
      delete document.documentElement.dataset.printSize;
      if (source && placeholder?.parentNode) {
        placeholder.parentNode.insertBefore(source, placeholder);
        placeholder.remove();
      }
      mount?.remove();
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.setTimeout(cleanup, 1500);
    window.print();
  }

  return (
    <div className="print-controls" data-print-hide="true">
      <label className="print-controls__size">
        <span>Paper</span>
        <select aria-label="Paper size" onChange={(ev) => setSize(ev.target.value as PaperSize)} value={size}>
          {SIZES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      <button className="btn btn--compact" onClick={handlePrint} type="button">
        <Printer aria-hidden="true" />
        {label}
      </button>
    </div>
  );
}
