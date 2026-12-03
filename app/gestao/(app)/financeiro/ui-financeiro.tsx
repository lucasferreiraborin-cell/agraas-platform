import Link from "next/link";
import type { ReactNode } from "react";
import { brl, dataBR } from "@/lib/gestao/format";
import type { GrupoCategorias, GrupoContraparte, LinhaCategoria } from "@/lib/gestao/financeiro-visoes";
import { Selo } from "../ui";
import type { Titulo } from "./LinhaTitulo";

/** Peças visuais do financeiro que o ui.tsx compartilhado não tem. Sem estado no cliente. */

export type Visao =
  | "geral" | "todas" | "hoje" | "15dias" | "vencidos" | "fornecedor" | "categoria" | "projecao" | "resultado" | "lancamentos";
/** Abas na ordem da tela. "lancamentos" (lista filtrada dos números) não é aba. */
const ABAS: Visao[] = ["geral", "todas", "hoje", "15dias", "vencidos", "fornecedor", "categoria", "projecao", "resultado"];
const VISOES: Visao[] = [...ABAS, "lancamentos"];

/** Sem ?visao (ou inválida): a visão geral, a primeira aba. */
export function lerVisao(v: string | undefined): Visao {
  return VISOES.includes(v as Visao) ? (v as Visao) : "geral";
}

/** Visões que mostram as duas pontas (pagar e receber) e não usam o seletor A pagar / A receber. */
export const VISOES_SEM_TIPO: Visao[] = ["geral", "projecao", "resultado", "lancamentos"];

function rotuloDaVisao(v: Visao, tipo: "pagar" | "receber"): string {
  switch (v) {
    case "geral": return "Visão geral";
    case "resultado": return "Resultado";
    case "lancamentos": return "Lançamentos";
    case "todas": return "Todas";
    case "hoje": return "Hoje";
    case "15dias": return "15 dias";
    case "vencidos": return "Vencidos";
    case "fornecedor": return tipo === "pagar" ? "Por fornecedor" : "Por cliente";
    case "categoria": return "Por categoria";
    case "projecao": return "Projeção";
  }
}

/** Visões do financeiro. No celular a fileira rola sozinha, sem empurrar a página. */
export function AbasFinanceiro({ ativo, tipo, hoje, vencidos }: {
  ativo: Visao; tipo: "pagar" | "receber"; hoje?: number; vencidos?: number;
}) {
  return (
    <nav aria-label="Visões das contas" className="-mx-4 mb-6 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
      <ul className="flex w-max gap-2">
        {ABAS.map((v) => {
          const on = v === ativo;
          const n = v === "hoje" ? hoje : v === "vencidos" ? vencidos : undefined;
          const href = v === "geral"
            ? `/gestao/financeiro${tipo === "receber" ? "?tipo=receber" : ""}`
            : `/gestao/financeiro?tipo=${tipo}&visao=${v}`;
          return (
            <li key={v}>
              <Link
                href={href}
                aria-current={on ? "page" : undefined}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-[.82rem] font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] ${
                  on
                    ? "bg-[var(--primary)] text-white"
                    : "border border-[var(--border-strong)] bg-white text-[var(--text-secondary)] hover:bg-[var(--surface-soft)]"
                }`}
              >
                {rotuloDaVisao(v, tipo)}
                {n !== undefined && n > 0 && (
                  <span
                    className={`rounded-full px-1.5 text-[.7rem] tabular-nums ${
                      on ? "bg-white/25 text-white" : v === "vencidos" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"
                    }`}
                    aria-label={v === "vencidos" ? `${n} ${n === 1 ? "conta vencida" : "contas vencidas"}` : `${n} ${n === 1 ? "conta vence" : "contas vencem"} hoje`}
                  >
                    {n}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Rótulo + valor em elementos de frase (cabem dentro de <summary>). */
function Numero({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <span className="flex flex-col items-end">
      <span className="text-[.7rem] text-[var(--text-muted)]">{rotulo}</span>
      {children}
    </span>
  );
}

/** Valor real com a previsão logo abaixo, mais apagada. */
function Valor({ real, previsto, tom }: { real: number; previsto?: number; tom?: "perigo" | "verde" }) {
  const cor = tom === "perigo" && real > 0 ? "text-[var(--danger)]" : tom === "verde" && real > 0 ? "text-[var(--primary)]" : "text-[var(--text-primary)]";
  return (
    <span className="inline-flex flex-col items-end leading-tight">
      <span className={`font-semibold tabular-nums ${cor}`}>{brl(real)}</span>
      {previsto ? <span className="text-[.74rem] italic tabular-nums text-[var(--text-muted)]">+ {brl(previsto)} previsto</span> : null}
    </span>
  );
}

/** Lista curta (só leitura) de contas dentro de um grupo. */
function ListaCompacta({ titulos, hoje }: { titulos: Titulo[]; hoje: string }) {
  return (
    <ul className="divide-y divide-[var(--border)]">
      {titulos.map((t) => {
        const previsto = t.status === "previsto";
        const vencido = !previsto && t.vencimento < hoje;
        return (
          <li key={t.id} className="flex items-start justify-between gap-3 py-2.5 text-[.84rem]">
            <div className="min-w-0">
              <p className="text-[var(--text-primary)] [overflow-wrap:anywhere]">
                {t.descricao}
                {t.numero_parcela && !/parcela/i.test(t.descricao) && <span className="text-[var(--text-muted)]"> · {t.numero_parcela}</span>}
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[.76rem] text-[var(--text-muted)]">
                <span className={vencido ? "font-semibold text-[var(--danger)]" : ""}>{dataBR(t.vencimento)}</span>
                {previsto && <Selo tom="alerta">Previsão</Selo>}
                {vencido && <Selo tom="perigo">Vencida</Selo>}
              </p>
            </div>
            <span className={`shrink-0 tabular-nums ${previsto ? "italic text-[var(--text-secondary)]" : "font-semibold"}`}>{brl(t.valor)}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Um fornecedor (ou cliente): resumo e, ao abrir, as contas dele. */
export function CartaoContraparte({ g, tipo, hoje, mes }: {
  g: GrupoContraparte<Titulo>; tipo: "pagar" | "receber"; hoje: string; mes: string;
}) {
  const nome = g.nome ?? (tipo === "pagar" ? "Fornecedor não informado" : "Cliente não informado");
  const doc = g.documento && /^\d{14}$/.test(g.documento)
    ? g.documento.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5")
    : g.documento && /^\d{11}$/.test(g.documento)
      ? g.documento.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4")
      : g.documento;
  return (
    <li className="rounded-3xl border border-[var(--border)] bg-white shadow-[var(--shadow-soft)]">
      <details className="group">
        <summary className="flex cursor-pointer list-none flex-col gap-3 rounded-3xl p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] sm:flex-row sm:items-start sm:justify-between sm:p-5 [&::-webkit-details-marker]:hidden">
          <span className="block min-w-0">
            <span className="block text-[.95rem] font-semibold text-[var(--text-primary)] [overflow-wrap:anywhere]">{nome}</span>
            <span className="mt-0.5 block text-[.78rem] text-[var(--text-muted)]">
              {doc ? `${doc} · ` : ""}
              {g.qtdAberto} {g.qtdAberto === 1 ? "conta em aberto" : "contas em aberto"}
              {g.proximoVencimento ? ` · próxima em ${dataBR(g.proximoVencimento)}` : ""}
            </span>
          </span>
          <span className="grid shrink-0 grid-cols-3 gap-3 text-right text-[.8rem] sm:gap-5">
            <Numero rotulo="Em aberto"><Valor real={g.aberto} previsto={g.previsto} /></Numero>
            <Numero rotulo="Vencido"><Valor real={g.vencido} tom="perigo" /></Numero>
            <Numero rotulo={`${tipo === "pagar" ? "Pago" : "Recebido"} em ${mes}`}><Valor real={g.pagoPeriodo} /></Numero>
          </span>
        </summary>
        <div className="border-t border-[var(--border)] px-4 pb-3 sm:px-5">
          {g.titulos.length === 0
            ? <p className="py-3 text-[.84rem] text-[var(--text-muted)]">Nada em aberto. Só baixas em {mes}.</p>
            : <ListaCompacta titulos={g.titulos} hoje={hoje} />}
        </div>
      </details>
    </li>
  );
}

function LinhaCat({ l, destaque = false }: { l: LinhaCategoria; destaque?: boolean }) {
  return (
    <tr className={destaque ? "bg-[var(--surface-soft)]" : undefined}>
      <td className="border-b border-[var(--border)] py-2.5 pr-3 text-[.86rem] text-[var(--text-primary)] [overflow-wrap:anywhere]">{l.nome}</td>
      <td className="border-b border-[var(--border)] py-2.5 pl-3 text-right text-[.84rem]"><Valor real={l.aberto} previsto={l.previsto} /></td>
      <td className="border-b border-[var(--border)] py-2.5 pl-3 text-right text-[.84rem]"><Valor real={l.vencido} tom="perigo" /></td>
      <td className="border-b border-[var(--border)] py-2.5 pl-3 text-right text-[.84rem]"><Valor real={l.pagoPeriodo} /></td>
    </tr>
  );
}

/** Um grupo da taxonomia com as categorias dele. */
export function TabelaCategorias({ grupo, tipo, mes }: { grupo: GrupoCategorias; tipo: "pagar" | "receber"; mes: string }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <table className="w-full min-w-[480px] text-left">
        <caption className="sr-only">{grupo.grupo}: em aberto, vencido e {tipo === "pagar" ? "pago" : "recebido"} em {mes}</caption>
        <thead>
          <tr className="text-[.7rem] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
            <th scope="col" className="border-b border-[var(--border)] pb-2 pr-3 font-semibold">Categoria</th>
            <th scope="col" className="border-b border-[var(--border)] pb-2 pl-3 text-right font-semibold">Em aberto</th>
            <th scope="col" className="border-b border-[var(--border)] pb-2 pl-3 text-right font-semibold">Vencido</th>
            <th scope="col" className="border-b border-[var(--border)] pb-2 pl-3 text-right font-semibold">{tipo === "pagar" ? "Pago" : "Recebido"} em {mes}</th>
          </tr>
        </thead>
        <tbody>
          {grupo.categorias.map((l) => <LinhaCat key={l.categoriaId ?? "sem"} l={l} />)}
        </tbody>
      </table>
    </div>
  );
}

export function TabelaSemCategoria({ linha, tipo, mes }: { linha: LinhaCategoria; tipo: "pagar" | "receber"; mes: string }) {
  return (
    <TabelaCategorias grupo={{ grupo: "Sem categoria", aberto: linha.aberto, vencido: linha.vencido, previsto: linha.previsto, pagoPeriodo: linha.pagoPeriodo, categorias: [linha] }} tipo={tipo} mes={mes} />
  );
}
