import { colunaAusente, recursoAusente, tabelaAusente, type GestaoContexto } from "@/lib/gestao/contexto";
import { lerTodas } from "@/lib/gestao/exportar-leitura";
import type { ContaBancaria } from "@/lib/gestao/caixa-projecao";
import { toNum } from "@/lib/gestao/resultado";

// Consumo do estoque e diesel: regra única em lib/gestao/custo-leitura.ts (08/12/2026).
export { carregarConsumo, type LeituraConsumo } from "@/lib/gestao/custo-leitura";

/**
 * Leituras do Financeiro 2.0 (visão geral, resultado, projeção, contas
 * bancárias). Sessão do usuário (RLS) e SEMPRE .eq("client_id"): a conta demo
 * é admin e a RLS deixa o admin ver todos os clientes. Paginadas (o PostgREST
 * corta em 1.000 linhas por chamada).
 *
 * Degradação: sem a 183, os títulos vêm sem categoria/fornecedor
 * (gerencial = false); sem a 186, as contas vêm sem saldo (comSaldo = false).
 */

type Db = GestaoContexto["supabase"];
type Registro = Record<string, unknown>;

const texto = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
const contagem = (contar: boolean) => (contar ? { count: "exact" as const } : undefined);

/* ───────────────────────────── Títulos ───────────────────────────── */

export type TituloFin = {
  id: string;
  tipo: "pagar" | "receber";
  descricao: string;
  valor: number;
  vencimento: string;
  status: string;
  data_baixa: string | null;
  valor_baixa: number | null;
  natureza: string | null;
  centro_custo_id: string | null;
  contraparte_nome: string | null;
  contraparte_doc: string | null;
  bank_account_id: string | null;
  categoria_id: string | null;
  fornecedor_id: string | null;
  /** Nota de origem: base da separação custo × compra para o estoque (parteDoTitulo). */
  fiscal_invoice_id: string | null;
  fiscal_note_id: string | null;
};

const COLS_BASE =
  "id, tipo, descricao, valor, vencimento, status, data_baixa, valor_baixa, natureza, centro_custo_id, contraparte_nome, contraparte_doc, bank_account_id, fiscal_invoice_id, fiscal_note_id";
const COLS_183 = `${COLS_BASE}, categoria_id, fornecedor_id`;

function paraTitulo(r: Registro): TituloFin {
  return {
    id: String(r.id),
    tipo: r.tipo === "receber" ? "receber" : "pagar",
    descricao: String(r.descricao ?? ""),
    valor: toNum(r.valor),
    vencimento: String(r.vencimento ?? "").slice(0, 10),
    status: String(r.status ?? "aberto"),
    data_baixa: texto(r.data_baixa)?.slice(0, 10) ?? null,
    valor_baixa: r.valor_baixa == null ? null : toNum(r.valor_baixa),
    natureza: texto(r.natureza),
    centro_custo_id: texto(r.centro_custo_id),
    contraparte_nome: texto(r.contraparte_nome),
    contraparte_doc: texto(r.contraparte_doc),
    bank_account_id: texto(r.bank_account_id),
    categoria_id: texto(r.categoria_id),
    fornecedor_id: texto(r.fornecedor_id),
    fiscal_invoice_id: texto(r.fiscal_invoice_id),
    fiscal_note_id: texto(r.fiscal_note_id),
  };
}

export type LeituraTitulos = { linhas: TituloFin[]; erro: "ausente" | "falha" | null; gerencial: boolean; truncado: boolean };

/**
 * Títulos não cancelados que tocam o período a partir de `desde`: vencimento
 * ou baixa desde a data, mais TODO o que está em aberto ou previsto (o atraso
 * antigo entra nas faixas e na projeção).
 */
export async function carregarTitulosFin(db: Db, clientId: string, desde: string): Promise<LeituraTitulos> {
  const ler = (cols: string) => lerTodas<Registro>((de, ate, c) => db.from("titulos_financeiros").select(cols, contagem(c))
    .eq("client_id", clientId).neq("status", "cancelado")
    .or(`vencimento.gte.${desde},data_baixa.gte.${desde},status.in.(aberto,previsto)`)
    .order("id").range(de, ate));
  let r = await ler(COLS_183);
  let gerencial = true;
  if (r.erro && colunaAusente(r.erro)) {
    r = await ler(COLS_BASE);
    gerencial = false;
  }
  if (r.erro) {
    const ausente = tabelaAusente(r.erro);
    if (!ausente) console.error("[gestao/financeiro] títulos do painel:", r.erro.code, r.erro.message);
    return { linhas: [], erro: ausente ? "ausente" : "falha", gerencial: false, truncado: false };
  }
  return { linhas: r.linhas.map(paraTitulo), erro: null, gerencial, truncado: r.truncado };
}

/* ───────────────────────────── Contas bancárias ───────────────────────────── */

export type LeituraContas = {
  contas: ContaBancaria[];
  /** Colunas da 186 presentes (saldo informado disponível). */
  comSaldo: boolean;
  /** Tabela ausente ou leitura falhou: a tela segue sem contas. */
  indisponivel: boolean;
};

const COLS_CONTA = "id, banco_codigo, banco_nome, agencia, conta, tipo, descricao, ativo";

export async function carregarContasBancarias(db: Db, clientId: string): Promise<LeituraContas> {
  const ler = (cols: string) => db.from("bank_accounts").select(cols).eq("client_id", clientId).order("created_at").limit(200);
  let { data, error } = await ler(`${COLS_CONTA}, saldo_inicial, saldo_em`);
  let comSaldo = true;
  if (error && colunaAusente(error)) {
    ({ data, error } = await ler(COLS_CONTA));
    comSaldo = false;
  }
  if (error) {
    if (!recursoAusente(error)) console.error("[gestao/financeiro] contas bancárias:", error.code, error.message);
    return { contas: [], comSaldo: false, indisponivel: true };
  }
  const contas = ((data ?? []) as unknown as Registro[]).map((c) => ({
    id: String(c.id),
    banco_codigo: String(c.banco_codigo ?? ""),
    banco_nome: String(c.banco_nome ?? ""),
    agencia: String(c.agencia ?? ""),
    conta: String(c.conta ?? ""),
    tipo: texto(c.tipo),
    descricao: texto(c.descricao),
    ativo: c.ativo !== false,
    saldo_inicial: c.saldo_inicial == null ? null : toNum(c.saldo_inicial),
    saldo_em: texto(c.saldo_em)?.slice(0, 10) ?? null,
  }));
  return { contas, comSaldo, indisponivel: false };
}

/* ───────────────────────────── Centros ───────────────────────────── */

export type CentroFin = { id: string; nome: string; atividade: string; ativo: boolean };

export async function carregarCentrosFin(db: Db, clientId: string): Promise<CentroFin[]> {
  const { data, error } = await db.from("centros_custo").select("id, nome, atividade, ativo").eq("client_id", clientId).order("nome").limit(500);
  if (error) {
    if (!recursoAusente(error)) console.error("[gestao/financeiro] centros:", error.code, error.message);
    return [];
  }
  return ((data ?? []) as Registro[]).map((c) => ({
    id: String(c.id), nome: String(c.nome ?? ""), atividade: String(c.atividade ?? ""), ativo: c.ativo !== false,
  }));
}
