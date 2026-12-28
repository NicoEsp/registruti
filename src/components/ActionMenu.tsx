"use client";

import { useEffect, useId, useRef, useState } from "react";

export interface ActionMenuItem {
  label: string;
  onSelect: () => void;
  /** Acción destructiva: va en rojo y separada del resto. */
  danger?: boolean;
}

/**
 * Botón "⋯" con las acciones secundarias de una pantalla. Sigue el patrón de
 * menú de teclado: flechas, Home/End, Escape, y el foco vuelve al botón.
 */
export default function ActionMenu({
  label,
  items,
  className = "",
}: {
  label: string;
  items: ActionMenuItem[];
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const menuItems = () =>
    Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);

  useEffect(() => {
    if (!open) return;
    menuItems()[0]?.focus({ preventScroll: true });
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function close() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  function onMenuKeyDown(e: React.KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    // Con el menú abierto no corren los atajos globales de una letra (T, F).
    e.stopPropagation();
    if (e.key === "Tab") {
      // Desde el botón, Tab sigue al próximo control de la página.
      close();
      return;
    }
    const all = menuItems();
    const current = all.indexOf(document.activeElement as HTMLElement);
    let next: number;
    if (e.key === "ArrowDown") next = (current + 1) % all.length;
    else if (e.key === "ArrowUp") next = (current - 1 + all.length) % all.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = all.length - 1;
    else if (e.key === "Escape") {
      close();
      return;
    } else return;
    e.preventDefault();
    all[next]?.focus();
  }

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        className={`flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50 sm:h-[34px] sm:w-[34px] ${
          open ? "bg-slate-100" : "bg-white"
        }`}
      >
        <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5" aria-hidden>
          <circle cx="4.5" cy="10" r="1.5" />
          <circle cx="10" cy="10" r="1.5" />
          <circle cx="15.5" cy="10" r="1.5" />
        </svg>
      </button>
      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKeyDown}
          className="absolute right-0 top-full z-30 mt-1 w-52 rounded-lg border border-slate-200 bg-white p-1 shadow-lg"
        >
          {items.map((item) => (
            <div
              key={item.label}
              role="none"
              className={item.danger ? "mt-1 border-t border-slate-100 pt-1" : undefined}
            >
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => {
                  // Primero el foco al botón: si la acción abre un modal, al
                  // cerrarse lo devuelve ahí.
                  close();
                  item.onSelect();
                }}
                className={`block w-full rounded-md px-3 py-2.5 text-left text-sm focus:outline-none sm:py-2 ${
                  item.danger
                    ? "text-red-600 hover:bg-red-50 focus:bg-red-50"
                    : "text-slate-700 hover:bg-slate-50 focus:bg-slate-100"
                }`}
              >
                {item.label}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
