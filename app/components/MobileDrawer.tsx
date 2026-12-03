"use client";

import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import SidebarNav from "./SidebarNav";
import { Menu, X } from "lucide-react";

export default function MobileDrawer() {
  const [open, setOpen] = useState(false);
  const [montado, setMontado] = useState(false);
  const pathname = usePathname();

  // O botão mora no cabeçalho, que tem backdrop-blur: backdrop-filter vira o
  // "containing block" de todo descendente position:fixed, e a gaveta ficava presa
  // nos 80 px do cabeçalho (itens vazando transparentes sobre a página — visto em
  // 390 px, 03/12/2026). Overlay e gaveta vão por portal direto no <body>.
  useEffect(() => { setMontado(true); }, []);

  // Close on route change
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Lock body scroll when open
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-white text-[var(--text-secondary)] shadow-[var(--shadow-soft)] transition hover:bg-[var(--surface-soft)]"
        aria-label="Abrir menu"
      >
        <Menu size={20} />
      </button>

      {montado && createPortal(<>
      {/* Overlay */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      {/* Drawer */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Menu do Agraas Rastreio"
        aria-hidden={!open}
        className={`fixed inset-y-0 left-0 z-50 w-[85vw] max-w-[320px] transform bg-[linear-gradient(180deg,var(--sidebar)_0%,var(--sidebar-2)_100%)] text-white transition-transform duration-300 ease-in-out lg:hidden ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-5">
          <p className="text-xl font-semibold tracking-[-0.04em] text-white">
            Agraas <span className="font-normal text-white/70">Rastreio</span>
          </p>
          <button
            onClick={() => setOpen(false)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/8 text-white/70 transition hover:bg-white/15"
            aria-label="Fechar menu"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto" style={{ maxHeight: "calc(100vh - 72px)" }}>
          <SidebarNav />
        </div>
      </div>
      </>, document.body)}
    </>
  );
}
