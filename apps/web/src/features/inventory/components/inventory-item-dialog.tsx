"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { WorkspaceDialog } from "@/components/ui/workspace-dialog";
import { getInventoryItemAction, recordMovementAction } from "@/server/actions/inventory.actions";

type InventoryItem = {
  id: string; sku: string; item_name: string; unit: string;
  on_hand_quantity: number; reorder_level: number; cost_price: number; selling_price: number; is_active: boolean;
  facilities?: { name?: string | null } | null;
};
type Movement = { id: string; movement_type: string; quantity: number; batch_number: string | null; created_at: string; profiles?: { full_name?: string | null } | null };
type ItemPayload = { item: InventoryItem; movements: Movement[] };

const MOVEMENT_LABELS: Record<string, string> = { opening: "Opening", purchase: "Purchase", adjustment_in: "Adjustment in", adjustment_out: "Adjustment out", dispense: "Dispense", return: "Return", transfer_in: "Transfer in", transfer_out: "Transfer out", waste: "Waste" };

export function InventoryItemDialog({ itemId, name }: { itemId: string; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState<ItemPayload | null>(null);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const result = await getInventoryItemAction(itemId);
      if ("error" in result) { setError(result.error); setData(null); }
      else setData(result as ItemPayload);
    } catch {
      setError("We couldn't load this item.");
    } finally {
      setLoading(false);
    }
  };

  const openDialog = () => { setOpen(true); setMessage(""); void load(); };
  const item = data?.item;
  const movements = data?.movements ?? [];
  const low = item ? Number(item.on_hand_quantity) <= Number(item.reorder_level) : false;

  return (
    <>
      <button className="workspace-link-trigger workspace-link-trigger--strong" onClick={openDialog} type="button">{name}</button>
      <WorkspaceDialog
        description={item ? `${item.sku} • ${item.facilities?.name ?? "Facility"}` : "Stock details and movements"}
        eyebrow="Operations · Inventory"
        onClose={() => setOpen(false)}
        open={open}
        size="lg"
        title={item?.item_name ?? name}
      >
        {loading ? <p className="workspace-dialog__state" role="status">Loading item…</p> : null}
        {error ? <p className="workspace-message workspace-message--error" role="alert">{error}</p> : null}
        {item ? (
          <div className="workspace-stack">
            <div className="workspace-figures">
              <div className={low ? "is-due" : "is-settled"}><span>On hand</span><strong>{Number(item.on_hand_quantity).toLocaleString()} {item.unit}</strong></div>
              <div><span>Reorder level</span><strong>{Number(item.reorder_level).toLocaleString()} {item.unit}</strong></div>
              <div><span>Selling price</span><strong>{Number(item.selling_price).toLocaleString()}</strong></div>
            </div>

            <section className="workspace-section">
              <div className="workspace-section__head"><h3>Item details</h3><span className={`workspace-status ${item.is_active ? "workspace-status--active" : "workspace-status--void"}`}>{item.is_active ? "Active" : "Inactive"}</span></div>
              <dl className="workspace-detail-grid">
                <div><dt>SKU</dt><dd>{item.sku}</dd></div>
                <div><dt>Unit</dt><dd>{item.unit}</dd></div>
                <div><dt>Facility</dt><dd>{item.facilities?.name ?? "—"}</dd></div>
                <div><dt>Cost price</dt><dd>{Number(item.cost_price).toLocaleString()}</dd></div>
              </dl>
            </section>

            <section className="workspace-pay-panel">
              <div className="workspace-pay-panel__head">
                <div>
                  <p className="billing-section-eyebrow">Stock action</p>
                  <h3>Record a movement</h3>
                  <p>Add stock in, dispense, transfer, or record waste. The on-hand quantity updates automatically.</p>
                </div>
              </div>
              <form action={(formData) => startTransition(async () => {
                setMessage("");
                formData.set("item_id", item.id);
                const result = await recordMovementAction(null, formData);
                if (result.error) { setMessage(result.error); return; }
                setMessage("Movement recorded.");
                await load();
                router.refresh();
              })} className="staff-form-grid">
                <label>Type<select name="movement_type" required defaultValue="purchase">
                  <option value="purchase">Purchase (in)</option><option value="adjustment_in">Adjustment in</option>
                  <option value="return">Return (in)</option><option value="transfer_in">Transfer in</option>
                  <option value="dispense">Dispense (out)</option><option value="adjustment_out">Adjustment out</option>
                  <option value="waste">Waste (out)</option><option value="transfer_out">Transfer out</option>
                </select></label>
                <label>Quantity<input min="0.001" name="quantity" required step="0.001" type="number" placeholder="0" /></label>
                <label>Batch<input name="batch_number" placeholder="Optional" /></label>
                <label>Expiry<input name="expiry_date" type="date" /></label>
                <label className="staff-form-grid__wide">Notes<input name="notes" placeholder="Optional note" /></label>
                <div className="staff-form-actions"><button className="btn" disabled={pending} type="submit">{pending ? "Recording..." : "Record movement"}</button>{message ? <span className="workspace-hint" role="status">{message}</span> : null}</div>
              </form>
            </section>

            <section className="workspace-section">
              <div className="workspace-section__head"><h3>Recent movements</h3><span>{movements.length ? `${movements.length} shown` : "None"}</span></div>
              {movements.length === 0 ? <p className="workspace-empty">No movements recorded yet.</p> : (
                <ul className="workspace-payment-list">
                  {movements.map((movement) => {
                    const inbound = ["opening", "purchase", "adjustment_in", "return", "transfer_in"].includes(movement.movement_type);
                    return (
                      <li key={movement.id}>
                        <div className="workspace-payment-list__main">
                          <strong>{MOVEMENT_LABELS[movement.movement_type] ?? movement.movement_type} · {Number(movement.quantity).toLocaleString()} {item.unit}</strong>
                          <span>{movement.profiles?.full_name ?? "System"}{movement.batch_number ? ` • Batch ${movement.batch_number}` : ""}</span>
                          <small>{new Date(movement.created_at).toLocaleString()}</small>
                        </div>
                        <div className="workspace-payment-list__side">
                          <span className={`workspace-status ${inbound ? "workspace-status--paid" : "workspace-status--issued"}`}>{inbound ? "In" : "Out"}</span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        ) : null}
      </WorkspaceDialog>
    </>
  );
}
