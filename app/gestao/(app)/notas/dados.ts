import { tabelaAusente, type GestaoContexto } from "@/lib/gestao/contexto";
import { JANELA_CONFERENCIA_DIAS, statusPendente, type SituacaoNota } from "@/lib/gestao/estoque-entrada";
import { hojeISO, somaDias } from "@/lib/gestao/format";
import { carregarNotasComSituacao } from "../estoque/entrada/dados";

type Db = GestaoContexto["supabase"];

export type TomSelo = "neutro" | "verde" | "alerta" | "perigo";

export type NotaUnificada = {
  id: string;
  origem: "canonica" | "legado";
  numero: string | null;
  serie: string | null;
  chave: string | null;
  emitente: string | null;
  emitenteCnpj: string | null;
  data: string | null; // yyyy-mm-dd
  valor: number | null;
  statusRotulo: string;
  statusTom: TomSelo;
  aConferir: boolean;
  funrural: number | null;
};

export type TitulosDaNota = { qtd: number; valor: number; abertos: number };

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const STATUS_CANONICO: Record<string, { rotulo: string; tom: TomSelo; aConferir: boolean }> = {
  pending_review: { rotulo: "A conferir", tom: "alerta", aConferir: true },
  reviewed: { rotulo: "Conferida", tom: "verde", aConferir: false },
  rejected: { rotulo: "Rejeitada", tom: "perigo", aConferir: false },
  archived: { rotulo: "Arquivada", tom: "neutro", aConferir: false },
};
const STATUS_LEGADO: Record<string, { rotulo: string; tom: TomSelo; aConferir: boolean }> = {
  pendente: { rotulo: "A conferir", tom: "alerta", aConferir: true },
  validada: { rotulo: "Conferida", tom: "verde", aConferir: false },
  erro: { rotulo: "Com erro", tom: "perigo", aConferir: true },
};

export function statusDaNota(origem: "canonica" | "legado", status: string | null) {
  const mapa = origem === "canonica" ? STATUS_CANONICO : STATUS_LEGADO;
  return mapa[status ?? ""] ?? { rotulo: status ?? "—", tom: "neutro" as TomSelo, aConferir: false };
}

export type ListaNotas = {
  notas: NotaUnificada[];
  /** Uma das tabelas falhou por motivo que não é "ausente" — a lista pode estar incompleta. */
  parcial: boolean;
  /** Nenhuma das duas tabelas existe. */
  ausente: boolean;
};

/**
 * Rótulo da nota pelo critério único de conferência (notaAConferir) — o mesmo
 * que conta "notas a conferir" no Início, no Fechamento e no Estoque. Compra
 * com todos os itens no estoque está conferida, mesmo com o status gravado
 * ainda "pendente" (entradas anteriores a 08/12/2026 não mudavam o status).
 */
export function situacaoDaNota(n: SituacaoNota & { aConferir: boolean }): { rotulo: string; tom: TomSelo; aConferir: boolean } {
  const base = statusDaNota(n.origem, n.status);
  if (n.aConferir) return { rotulo: base.aConferir ? base.rotulo : "A conferir", tom: base.aConferir ? base.tom : "alerta", aConferir: true };
  if (n.compra && n.itens > 0 && n.pendentes === 0 && statusPendente(n.origem, n.status)) {
    return { rotulo: "Conferida", tom: "verde", aConferir: false };
  }
  return { ...base, aConferir: false };
}

/** Notas do cliente em fiscal_invoices e fiscal_notes, sem duplicar (id compartilhado ou chave de acesso). */
export async function listarNotas(supabase: Db, clientId: string, limite = 300): Promise<ListaNotas> {
  const janela = somaDias(hojeISO(), -JANELA_CONFERENCIA_DIAS);
  const r = await carregarNotasComSituacao(supabase, clientId, { desde: null, janela, limite });

  const notas = r.notas.map<NotaUnificada>((n) => {
    const s = situacaoDaNota(n);
    // Na venda a contraparte que importa é o comprador; vendas antigas registradas
    // sem NF-e (backfill de sales) não têm número de nota real.
    const venda = !n.compra;
    const backfill = /^VENDA-BACKFILL/i.test(n.numero ?? "");
    return {
      id: n.id, origem: n.origem, numero: backfill ? null : n.numero, serie: backfill ? null : n.serie, chave: n.chave,
      emitente: venda && n.origem === "canonica" ? (n.destinatario || (backfill ? "Venda de gado (registro manual)" : n.emitente)) : n.emitente,
      emitenteCnpj: venda && n.origem === "canonica" ? null : n.emitenteDoc, data: n.data, valor: n.valor,
      statusRotulo: s.rotulo, statusTom: s.tom, aConferir: s.aConferir, funrural: n.funrural,
    };
  });

  return {
    notas: notas.filter((n) => n.valor != null || n.data != null),
    parcial: r.parcial,
    ausente: r.ausente,
  };
}

/** Títulos gerados por nota (chave = id da nota). `null` quando a tabela de títulos ainda não existe. */
export async function titulosPorNota(supabase: Db, clientId: string): Promise<Map<string, TitulosDaNota> | null> {
  const { data, error } = await supabase
    .from("titulos_financeiros")
    .select("fiscal_invoice_id, fiscal_note_id, valor, status")
    .eq("client_id", clientId)
    .or("fiscal_invoice_id.not.is.null,fiscal_note_id.not.is.null")
    .neq("status", "cancelado")
    .limit(3000);
  if (error) {
    if (!tabelaAusente(error)) console.error("[gestao/notas] titulos:", error.message);
    return null;
  }
  const mapa = new Map<string, TitulosDaNota>();
  for (const t of (data ?? []) as unknown as Array<{ fiscal_invoice_id: string | null; fiscal_note_id: string | null; valor: number | string; status: string }>) {
    const id = t.fiscal_invoice_id ?? t.fiscal_note_id;
    if (!id) continue;
    const atual = mapa.get(id) ?? { qtd: 0, valor: 0, abertos: 0 };
    atual.qtd += 1;
    atual.valor += Number(t.valor) || 0;
    if (t.status === "aberto") atual.abertos += 1;
    mapa.set(id, atual);
  }
  return mapa;
}
