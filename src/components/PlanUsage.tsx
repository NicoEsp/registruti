"use client";

import { useEffect, useRef, useState } from "react";
import { capture } from "@/lib/analytics";
import {
  FREE_CLIENT_LIMIT,
  FREE_INVOICE_LIMIT,
  LIFETIME_PRICE_ARS,
  fetchPlanStatus,
  type PlanStatus,
} from "@/lib/plan";
import Modal from "@/components/Modal";

export type UpgradeNudgeTrigger = "last_invoice" | "clients_full";

/** Plan gratis confirmado. Un error de `is_pro_self` no cuenta: no es Lifetime ni free. */
export function isConfirmedFree(status: PlanStatus | null): status is PlanStatus {
  return status !== null && status.entitlementKnown && !status.pro;
}

/**
 * Lee el plan cuando `revision` pasa de 0 (la página ya recargó sus listas).
 * El 0 inicial no dispara una consulta extra antes de ese primer load.
 */
export function usePlanStatus(revision = 0): {
  status: PlanStatus | null;
  /** Revisión cuya respuesta ya llegó. Si es menor, el conteo del plan todavía es el anterior. */
  syncedRevision: number;
} {
  const [status, setStatus] = useState<PlanStatus | null>(null);
  const [syncedRevision, setSyncedRevision] = useState(0);
  useEffect(() => {
    if (revision === 0) return;
    let cancelled = false;
    fetchPlanStatus().then((next) => {
      if (cancelled) return;
      setStatus(next);
      setSyncedRevision(revision);
    });
    return () => {
      cancelled = true;
    };
  }, [revision]);
  return { status, syncedRevision };
}

const priceLabel = `ARS ${LIFETIME_PRICE_ARS.toLocaleString("es-AR")}`;

/**
 * Medidor del plan gratis. Visible en mobile y desktop. No se muestra si la
 * cuenta es Lifetime o si no se pudo confirmar el plan.
 * `usage_meter_viewed` sale una vez por montaje de la página.
 */
export function UsageMeter({
  status,
  clientsUsed,
  invoicesUsed,
  clientsPending = false,
  invoicesPending = false,
  onUpgrade,
  className = "mt-2",
}: {
  status: PlanStatus | null;
  /** Si la página ya tiene el conteo cargado, pisa el del plan. */
  clientsUsed?: number;
  invoicesUsed?: number;
  /** true mientras la página todavía puede pasar un conteo propio. */
  clientsPending?: boolean;
  invoicesPending?: boolean;
  onUpgrade: () => void;
  className?: string;
}) {
  const viewed = useRef(false);
  const clients = typeof clientsUsed === "number" ? clientsUsed : (status?.activeClients ?? null);
  const invoices = typeof invoicesUsed === "number" ? invoicesUsed : (status?.invoices ?? null);
  const visible = isConfirmedFree(status);
  // Pendiente: el número que ya tenemos es de la recarga anterior. No se muestra
  // como si fuera el actual. Un null sin pendiente es un conteo que falló.
  const clientsReady = !clientsPending && (typeof clients === "number" || clients === null);
  const invoicesReady = !invoicesPending && (typeof invoices === "number" || invoices === null);

  useEffect(() => {
    if (!visible || !clientsReady || !invoicesReady || viewed.current) return;
    viewed.current = true;
    capture("usage_meter_viewed", { clients_used: clients, invoices_used: invoices });
  }, [visible, clientsReady, invoicesReady, clients, invoices]);

  if (!visible) return null;

  const parts = [
    clientsReady
      ? clients === null
        ? "no pudimos contar los clientes"
        : `${clients} de ${FREE_CLIENT_LIMIT} clientes`
      : null,
    invoicesReady
      ? invoices === null
        ? "no pudimos contar los invoices"
        : `${invoices} de ${FREE_INVOICE_LIMIT} invoices`
      : null,
  ].filter((part): part is string => part !== null);
  if (parts.length === 0) parts.push("actualizando");

  return (
    <p className={`text-sm leading-relaxed text-slate-600 ${className}`}>
      Plan gratis · {parts.join(" · ")}
      {" · "}
      <button
        type="button"
        onClick={onUpgrade}
        className="font-medium text-indigo-600 underline-offset-2 hover:underline"
      >
        Pasá a Lifetime
      </button>
    </p>
  );
}

/**
 * Aviso antes del último invoice, o al intentar un cliente cuando ya están
 * los tres en uso. No bloquea: "Seguir gratis" sigue el camino de siempre.
 */
export function UpgradeNudge({
  trigger,
  onUpgrade,
  onContinue,
  onClose,
}: {
  trigger: UpgradeNudgeTrigger;
  onUpgrade: () => void;
  /** "Seguir gratis": en invoices abre el alta; en clientes cierra sin crear. */
  onContinue: () => void;
  onClose: () => void;
}) {
  const shown = useRef(false);
  useEffect(() => {
    if (shown.current) return;
    shown.current = true;
    capture("upgrade_nudge_shown", { trigger });
  }, [trigger]);

  const copy =
    trigger === "last_invoice"
      ? `Te queda 1 invoice del plan gratis. Con Lifetime tenés clientes e invoices ilimitados para siempre, pago único de ${priceLabel}.`
      : `Ya usás los ${FREE_CLIENT_LIMIT} clientes del plan gratis. Con Lifetime tenés clientes e invoices ilimitados para siempre, pago único de ${priceLabel}.`;

  return (
    <Modal title="Plan gratis" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm leading-relaxed text-slate-700">{copy}</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={() => {
              capture("upgrade_nudge_clicked", { trigger });
              onUpgrade();
            }}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Desbloquear Lifetime
          </button>
          <button
            type="button"
            onClick={onContinue}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Seguir gratis
          </button>
        </div>
      </div>
    </Modal>
  );
}
