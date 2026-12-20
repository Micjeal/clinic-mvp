"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { WorkspaceDialog } from "@/components/ui/workspace-dialog";
import { InventoryItemForm, EssentialCatalogLoader } from "@/features/inventory/components/inventory-forms";

type Facility = { id: string; name: string };

export function InventoryAddDialog({ facilities }: { facilities: Facility[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn" onClick={() => setOpen(true)} type="button"><Plus aria-hidden="true" />Add item</button>
      <WorkspaceDialog
        description="Add a stock item or load the essential hospital catalog for a facility."
        eyebrow="Operations · Inventory"
        onClose={() => setOpen(false)}
        open={open}
        size="lg"
        title="Add inventory item"
      >
        <div className="workspace-stack">
          <section className="workspace-section">
            <div className="workspace-section__head"><h3>New stock item</h3><span>Track quantity, reorder level and price</span></div>
            <InventoryItemForm facilities={facilities} />
          </section>
          <section className="workspace-section">
            <div className="workspace-section__head"><h3>Quick setup</h3><span>Load common hospital items for a facility</span></div>
            <EssentialCatalogLoader facilities={facilities} />
          </section>
        </div>
      </WorkspaceDialog>
    </>
  );
}
