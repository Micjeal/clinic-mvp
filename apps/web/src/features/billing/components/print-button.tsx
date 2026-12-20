"use client";

export function PrintButton() {
  return (
    <button className="btn btn--compact" onClick={() => window.print()} type="button">
      Print receipt
    </button>
  );
}
