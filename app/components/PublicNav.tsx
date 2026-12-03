"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { GESTAO, RASTREIO, RASTREIO_PUBLICO } from "@/lib/site/conteudo";

// 03/12/2026: Rastreio oculto (RASTREIO_PUBLICO). "Gestão" abre a página do produto
// e "Entrar" leva direto ao login do Agraas Gestão.
const ENTRAR = RASTREIO_PUBLICO ? "/entrar" : GESTAO.entrar;
const LINKS = [
  { href: GESTAO.caminho, label: "Gestão" },
  ...(RASTREIO_PUBLICO ? [{ href: RASTREIO.caminho, label: "Rastreio" }] : []),
  { href: "/marketplace", label: "Marketplace" },
  { href: "/guias", label: "Guias" },
  { href: "/sobre", label: "Sobre nós" },
];

const NAV_STYLE = {
  backgroundColor: "#0f3517",
  borderBottom: "1px solid rgba(255,255,255,.08)",
} as const;

const WHITE = { color: "#ffffff" } as const;

export default function PublicNav() {
  const [open, setOpen] = useState(false);

  return (
    <nav className="sticky top-0 z-50" style={NAV_STYLE}>
      <div className="mx-auto flex h-[72px] max-w-[1200px] items-center justify-between px-6">
        <Link href="/" style={WHITE} className="text-[1.4rem] font-semibold tracking-[-.05em]">
          Agraas
        </Link>

        <div className="hidden items-center gap-6 md:flex lg:gap-8">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              style={WHITE}
              className="text-[.875rem] font-medium transition-opacity duration-200 hover:opacity-80"
            >
              {l.label}
            </Link>
          ))}
        </div>

        <div className="hidden items-center gap-3 md:flex">
          <Link
            href={ENTRAR}
            style={{ ...WHITE, border: "1px solid rgba(255,255,255,.4)" }}
            className="rounded-lg px-4 py-2 text-[.8125rem] font-medium transition-all duration-200 hover:opacity-80"
          >
            Entrar
          </Link>
          <Link
            href="/cadastro"
            style={{ ...WHITE, backgroundColor: "var(--primary)" }}
            className="rounded-lg px-4 py-2 text-[.8125rem] font-semibold shadow-[0_2px_8px_rgba(46,139,62,.3)] transition-all duration-200 hover:shadow-[0_4px_16px_rgba(46,139,62,.4)]"
          >
            Criar conta
          </Link>
        </div>

        {/* Celular: "Entrar" sempre à vista, sem precisar abrir o menu. */}
        <div className="flex items-center gap-4 md:hidden">
          <Link
            href={ENTRAR}
            style={{ ...WHITE, border: "1px solid rgba(255,255,255,.4)" }}
            className="rounded-lg px-3.5 py-1.5 text-[.8125rem] font-medium"
          >
            Entrar
          </Link>
          <button
            type="button"
            onClick={() => setOpen(!open)}
            style={WHITE}
            aria-label={open ? "Fechar menu" : "Abrir menu"}
            aria-expanded={open}
          >
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {open && (
        <div
          className="animate-[fadeIn_.2s_ease] px-6 pb-6 pt-4 md:hidden"
          style={{ backgroundColor: "#0f3517", borderTop: "1px solid rgba(255,255,255,.08)" }}
        >
          <div className="flex flex-col gap-4">
            {LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                style={WHITE}
                className="text-[.9375rem] font-medium"
              >
                {l.label}
              </Link>
            ))}
            <div className="mt-2 grid grid-cols-2 gap-3">
              <Link
                href={ENTRAR}
                onClick={() => setOpen(false)}
                style={{ ...WHITE, border: "1px solid rgba(255,255,255,.4)" }}
                className="rounded-lg py-2.5 text-center text-[.875rem] font-medium"
              >
                Entrar
              </Link>
              <Link
                href="/cadastro"
                onClick={() => setOpen(false)}
                style={{ ...WHITE, backgroundColor: "var(--primary)" }}
                className="rounded-lg py-2.5 text-center text-[.875rem] font-semibold"
              >
                Criar conta
              </Link>
            </div>
          </div>
        </div>
      )}
    </nav>
  );
}
