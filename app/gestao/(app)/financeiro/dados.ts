import { colunaAusente, recursoAusente, tabelaAusente, type GestaoContexto } from "@/lib/gestao/contexto";
import { hojeISO } from "@/lib/gestao/format";
import type { HistoricoCategoria } from "@/lib/gestao/financeiro-visoes";
import type { Responsavel, Titulo } from "./LinhaTitulo";

/**
 * Leituras do financeiro (172 + 183). Toda consulta filtra client_id: a conta
 * demo é admin e a RLS sozinha não a isola.
 *
 * Degradação: sem a 183 (colunas novas ausentes → 42703) a leitura refaz o
 * select só com as colunas da 172 e avisa `gerencial: false` — a tela de
 * Contas funciona como antes e as partes novas mostram "em ativação". Sem a
 * 181, categorias e auditoria voltam vazias.
 */

type Db = GestaoContexto["supabase"];
type ErroPg = { code?: string; message?: string } | null;
type Resposta = { data: unknown; error: ErroPg };
type Registro = Record<string, unknown>;

const COLS_172 =
  "id, tipo, descricao, contraparte_nome, contraparte_doc, numero_parcela, valor, vencimento, status, data_baixa, valor_baixa, forma_pagamento, bank_account_id, origem, natureza, centro_custo_id, fiscal_invoice_id, fiscal_note_id, notas, created_at, centros_custo(nome)";
const COLS_183 = `${COLS_172}, categoria_id, fornecedor_id, recorrencia_id, criado_por`;

export type Leitura = {
  linhas: Titulo[];
  /** 'ausente' = tabela da 172 não existe; 'falha' = outro erro. */
  erro: "ausente" | "falha" | null;
  /** Colunas da 183 presentes. */
  gerencial: boolean;
};

const texto = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);

function paraTitulo(r: Registro): Titulo {
  const cc = r.centros_custo as { nome?: string } | Array<{ nome?: string }> | null | undefined;
  const c = Array.isArray(cc) ? cc[0] : cc;
  return {
    id: String(r.id),
    tipo: r.tipo === "receber" ? "receber" : "pagar",
    descricao: String(r.descricao ?? ""),
    contraparte_nome: texto(r.contraparte_nome),
    contraparte_doc: texto(r.contraparte_doc),
    numero_parcela: texto(r.numero_parcela),
    valor: r.valor as number | string,
    vencimento: String(r.vencimento ?? "").slice(0, 10),
    status: String(r.status ?? "aberto"),
    data_baixa: texto(r.data_baixa)?.slice(0, 10) ?? null,
    valor_baixa: (r.valor_baixa ?? null) as number | string | null,
    forma_pagamento: texto(r.forma_pagamento),
    origem: String(r.origem ?? "manual"),
    natureza: texto(r.natureza),
    centro_custo_id: texto(r.centro_custo_id),
    bank_account_id: texto(r.bank_account_id),
    fiscal_invoice_id: texto(r.fiscal_invoice_id),
    fiscal_note_id: texto(r.fiscal_note_id),
    notas: texto(r.notas),
    created_at: texto(r.created_at),
    centro: c?.nome ?? null,
    categoria_id: texto(r.categoria_id),
    fornecedor_id: texto(r.fornecedor_id),
    recorrencia_id: texto(r.recorrencia_id),
    criado_por: texto(r.criado_por),
  };
}

/** Lê com as colunas da 183; sem elas, com as da 172. */
async function lerTitulos(montar: (colunas: string) => PromiseLike<Resposta>, rotulo: string): Promise<Leitura> {
  let r = await montar(COLS_183);
  let gerencial = true;
  if (r.error && colunaAusente(r.error)) {
    r = await montar(COLS_172);
    gerencial = false;
  }
  if (r.error) {
    const ausente = tabelaAusente(r.error);
    if (!ausente) console.error(`[gestao/financeiro] ${rotulo}:`, r.error.code, r.error.message);
    return { linhas: [], erro: ausente ? "ausente" : "falha", gerencial: false };
  }
  return { linhas: ((r.data ?? []) as Registro[]).map(paraTitulo), erro: null, gerencial };
}

export type Filtros = { centro?: string; de?: string; ate?: string };

export const LIMITE_ABERTOS = 500;

/** Em aberto e previstos de um tipo (previsto só existe com a 183; antes, o filtro não acha nada). */
export function carregarAbertos(db: Db, clientId: string, tipo: "pagar" | "receber", f: Filtros = {}): Promise<Leitura> {
  return lerTitulos((cols) => {
    let q = db.from("titulos_financeiros").select(cols)
      .eq("client_id", clientId).eq("tipo", tipo).in("status", ["aberto", "previsto"])
      .order("vencimento").limit(LIMITE_ABERTOS);
    if (f.centro) q = q.eq("centro_custo_id", f.centro);
    if (f.de) q = q.gte("vencimento", f.de);
    if (f.ate) q = q.lte("vencimento", f.ate);
    return q;
  }, "abertos");
}

/** Pagos (ou recebidos) com baixa no período. */
export function carregarPagos(db: Db, clientId: string, tipo: "pagar" | "receber", inicio: string, fim: string, centro?: string): Promise<Leitura> {
  return lerTitulos((cols) => {
    let q = db.from("titulos_financeiros").select(cols)
      .eq("client_id", clientId).eq("tipo", tipo).eq("status", "pago")
      .gte("data_baixa", inicio).lte("data_baixa", fim)
      .order("data_baixa", { ascending: false }).limit(200);
    if (centro) q = q.eq("centro_custo_id", centro);
    return q;
  }, "pagos");
}

const NENHUM = "00000000-0000-0000-0000-000000000000";

export type FiltroLancamentos = {
  tipo?: "pagar" | "receber";
  status: Array<"aberto" | "pago" | "previsto">;
  /** Data que o período filtra: vencimento ou baixa. */
  base: "venc" | "baixa";
  de?: string;
  ate?: string;
  /** Ids de categoria, ou "sem" (sem categoria). */
  categorias?: string[] | "sem";
  natureza?: string;
  /** Ids de centro, ou "sem" (sem centro de custo). */
  centros?: string[] | "sem";
  conta?: string;
  limite: number;
};

/** Lista filtrada (detalhamento dos números da visão geral e do resultado). */
export function carregarLancamentos(db: Db, clientId: string, f: FiltroLancamentos): Promise<Leitura> {
  const col = f.base === "baixa" ? "data_baixa" : "vencimento";
  return lerTitulos((cols) => {
    let q = db.from("titulos_financeiros").select(cols).eq("client_id", clientId).in("status", f.status);
    if (f.tipo) q = q.eq("tipo", f.tipo);
    if (f.de) q = q.gte(col, f.de);
    if (f.ate) q = q.lte(col, f.ate);
    if (f.categorias === "sem") q = q.is("categoria_id", null);
    else if (f.categorias) q = q.in("categoria_id", f.categorias.length ? f.categorias : [NENHUM]);
    if (f.natureza) q = q.eq("natureza", f.natureza);
    if (f.centros === "sem") q = q.is("centro_custo_id", null);
    else if (f.centros) q = q.in("centro_custo_id", f.centros.length ? f.centros : [NENHUM]);
    if (f.conta) q = q.eq("bank_account_id", f.conta);
    return q.order(col, { ascending: true }).order("id").limit(f.limite);
  }, "lançamentos");
}

/** Os dois tipos, em aberto e previstos, com vencimento até `ate` (inclui os atrasados). */
export function carregarParaProjecao(db: Db, clientId: string, ate: string): Promise<Leitura> {
  return lerTitulos((cols) => db.from("titulos_financeiros").select(cols)
    .eq("client_id", clientId).in("status", ["aberto", "previsto"]).lte("vencimento", ate)
    .order("vencimento").limit(3000), "projeção");
}

export type CategoriaFin = { id: string; grupo: string; nome: string; tipo: string; ativo: boolean; ordem: number };

/** Categorias gerenciais (181). `ausente` = a 181 ainda não foi aplicada. */
export async function carregarCategorias(db: Db, clientId: string): Promise<{ categorias: CategoriaFin[]; ausente: boolean }> {
  const { data, error } = await db.from("categorias_gerenciais").select("id, grupo, nome, tipo, ativo, ordem")
    .eq("client_id", clientId).order("ordem").order("nome").limit(500);
  if (error) {
    const ausente = recursoAusente(error);
    if (!ausente) console.error("[gestao/financeiro] categorias:", error.code, error.message);
    return { categorias: [], ausente };
  }
  return {
    ausente: false,
    categorias: ((data ?? []) as Registro[]).map((c) => ({
      id: String(c.id), grupo: String(c.grupo ?? ""), nome: String(c.nome ?? ""), tipo: String(c.tipo ?? "despesa"),
      ativo: c.ativo !== false, ordem: Number(c.ordem ?? 0),
    })),
  };
}

export type FornecedorOpcao = { id: string; nome: string; doc: string | null };

/** Fornecedores ativos do cliente (para escolher no lançamento). */
export async function carregarFornecedores(db: Db, clientId: string): Promise<FornecedorOpcao[]> {
  const { data, error } = await db.from("suppliers").select("id, name, cnpj")
    .eq("client_id", clientId).eq("active", true).order("name").limit(2000);
  if (error) {
    if (!recursoAusente(error)) console.error("[gestao/financeiro] fornecedores:", error.code, error.message);
    return [];
  }
  return ((data ?? []) as Registro[])
    .map((s) => ({ id: String(s.id), nome: String(s.name ?? "").trim(), doc: texto(s.cnpj) }))
    .filter((s) => s.nome.length > 0);
}

/** Títulos recentes com categoria, para sugerir a categoria pelo fornecedor. */
export async function carregarHistoricoCategorias(db: Db, clientId: string): Promise<HistoricoCategoria[]> {
  const { data, error } = await db.from("titulos_financeiros")
    .select("tipo, fornecedor_id, contraparte_doc, contraparte_nome, categoria_id, created_at, vencimento")
    .eq("client_id", clientId).not("categoria_id", "is", null)
    .order("created_at", { ascending: false }).limit(800);
  if (error) {
    if (!recursoAusente(error)) console.error("[gestao/financeiro] histórico de categorias:", error.code, error.message);
    return [];
  }
  return ((data ?? []) as Registro[]).map((h) => ({
    tipo: String(h.tipo ?? ""), fornecedor_id: texto(h.fornecedor_id), contraparte_doc: texto(h.contraparte_doc),
    contraparte_nome: texto(h.contraparte_nome), categoria_id: texto(h.categoria_id), created_at: texto(h.created_at),
    vencimento: texto(h.vencimento),
  }));
}

/** A 183 está aplicada? (coluna nova em titulos_financeiros) */
export async function financeiroGerencialAtivo(db: Db, clientId: string): Promise<boolean> {
  const { error } = await db.from("titulos_financeiros").select("categoria_id").eq("client_id", clientId).limit(1);
  if (!error) return true;
  if (!recursoAusente(error)) console.error("[gestao/financeiro] sonda 183:", error.code, error.message);
  return false;
}

type Evento = { usuario: string | null; em: string; acao: string };

/**
 * Último evento de baixa/estorno por título (auditoria da 181). null quando a
 * tabela ainda não existe. Lê os eventos recentes do cliente de uma vez (uma
 * lista de ids na URL estouraria o tamanho do pedido).
 */
export async function carregarEventosDeBaixa(db: Db, clientId: string): Promise<Map<string, Evento> | null> {
  const { data, error } = await db.from("auditoria_eventos").select("registro_id, acao, usuario, criado_em")
    .eq("client_id", clientId).eq("tabela", "titulos_financeiros").in("acao", ["baixa", "estorno"])
    .order("criado_em", { ascending: false }).limit(1500);
  if (error) {
    if (!recursoAusente(error)) console.error("[gestao/financeiro] auditoria:", error.code, error.message);
    return null;
  }
  const mapa = new Map<string, Evento>();
  for (const e of (data ?? []) as Registro[]) {
    const id = texto(e.registro_id);
    if (!id || mapa.has(id)) continue;
    mapa.set(id, { usuario: texto(e.usuario), em: String(e.criado_em ?? ""), acao: String(e.acao ?? "") });
  }
  return mapa;
}

/** "você" ou "outra pessoa da conta". */
function quem(usuario: string, userId: string): string {
  return usuario === userId ? "você" : "outra pessoa da conta";
}
const diaCurto = (ts: string | null | undefined) => {
  if (!ts) return "";
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? "" : ` em ${hojeISO(d).split("-").reverse().slice(0, 2).join("/")}`;
};

/**
 * Texto de responsável da linha. "Lançada por" só quando criado_por existe
 * (183): NULL é anterior a ela ou gravação sem sessão — não dá para afirmar.
 * Baixa: o evento mais recente da auditoria (181), se for de baixa.
 */
export function responsavelDoTitulo(t: Titulo, eventos: Map<string, Evento> | null, userId: string): Responsavel | null {
  const lancou = t.criado_por ? `${quem(t.criado_por, userId)}${diaCurto(t.created_at)}` : null;
  const ev = eventos?.get(t.id);
  const oQue = t.tipo === "pagar" ? "Pagamento" : "Recebimento";
  const baixou = t.status === "pago" && ev?.acao === "baixa"
    ? ev.usuario
      ? `${oQue} registrado por ${quem(ev.usuario, userId)}${diaCurto(ev.em)}`
      : `${oQue} registrado pelo sistema${diaCurto(ev.em)}`
    : null;
  return lancou || baixou ? { lancou, baixou } : null;
}
