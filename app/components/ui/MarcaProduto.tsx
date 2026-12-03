import { ArrowUpRight } from "lucide-react";
import { RASTREIO_PUBLICO } from "@/lib/site/conteudo";

// Assinatura única da marca nas barras laterais (03/12/2026): "Agraas" + nome do
// produto, mesma escala e mesmas cores nas duas plataformas. Antes cada barra tinha
// o seu rótulo ("Plataforma", "Mini ERP do agro") e tamanhos diferentes.

export const PRODUTOS = {
  gestao: {
    nome: "Gestão",
    descricao: "Mini ERP da fazenda",
    href: "/gestao",
    completo: "Agraas Gestão",
  },
  rastreio: {
    nome: "Rastreio",
    descricao: "Passaporte digital do rebanho",
    href: "/painel",
    completo: "Agraas Rastreio",
  },
} as const;

/** Cabeçalho da barra lateral (fundo verde-escuro). */
export function MarcaProduto({ produto, descricao }: { produto?: string; descricao: string }) {
  return (
    <div className="border-b border-white/10 px-7 py-7">
      <p className="text-[1.9rem] font-semibold leading-none tracking-[-0.06em] text-white">
        Agraas
        {produto && <span className="font-normal text-white/60"> {produto}</span>}
      </p>
      <p className="mt-2 text-[.75rem] text-white/55">{descricao}</p>
    </div>
  );
}

const FOCO =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

/**
 * Atalho para o outro produto, no mesmo lugar (topo da navegação) e no mesmo
 * formato nas duas barras. <a> e não <Link>: Gestão e Rastreio têm layout raiz
 * diferente, então a navegação precisa ser completa.
 */
export function TrocarProduto({ para }: { para: keyof typeof PRODUTOS }) {
  // 03/12/2026: o atalho para o Rastreio some do Gestão enquanto o Rastreio estiver
  // oculto (RASTREIO_PUBLICO). O atalho do Rastreio para o Gestão fica.
  if (para === "rastreio" && !RASTREIO_PUBLICO) return null;
  const p = PRODUTOS[para];
  return (
    <a
      href={p.href}
      className={`mb-4 flex items-center justify-between rounded-2xl border border-white/15 bg-white/[0.08] px-3.5 py-3 text-white transition hover:bg-white/[0.14] ${FOCO}`}
    >
      <span className="flex flex-col">
        <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/55">Ir para</span>
        <span className="text-[15px] font-semibold tracking-[-0.02em]">{p.completo}</span>
      </span>
      <ArrowUpRight size={16} className="text-white/70" aria-hidden />
    </a>
  );
}
