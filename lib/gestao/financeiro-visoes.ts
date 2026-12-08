/**
 * Financeiro gerencial do Agraas Gestão (Onda 2) — visões e sugestões puras,
 * sem banco. Testes: __tests__/gestao-financeiro-visoes.test.ts.
 *
 * Datas: tudo em ISO (yyyy-mm-dd) já no fuso de Brasília. "Hoje" vem de
 * hojeISO() (America/Sao_Paulo, lib/gestao/format.ts) e as contas de dia usam
 * somaDias/diasEntre, que não passam por fuso — nada aqui chama new Date()
 * sem argumento, então 22h em Brasília (01h UTC do dia seguinte) não vira
 * "amanhã".
 *
 * Previsão (status 'previsto', migration 183) nunca se mistura com conta real:
 * cada visão devolve os dois separados, e o resultado (lib/gestao/resultado.ts)
 * não a conta.
 */

import { dataBR, diasEntre, somaDias } from "./format";
import { arred, toNum, type Periodo } from "./resultado";

export type Natureza = "custo" | "estoque" | "investimento" | "financeiro";

/** O mínimo de um título para as visões (linha de titulos_financeiros). */
export type TituloVisao = {
  id: string;
  tipo: string;
  valor: number | string;
  vencimento: string;
  status: string;
  data_baixa?: string | null;
  valor_baixa?: number | string | null;
  contraparte_nome?: string | null;
  contraparte_doc?: string | null;
  fornecedor_id?: string | null;
  categoria_id?: string | null;
  created_at?: string | null;
};

export const ehAberto = (t: Pick<TituloVisao, "status">) => t.status === "aberto";
export const ehPrevisto = (t: Pick<TituloVisao, "status">) => t.status === "previsto";
const ehPago = (t: Pick<TituloVisao, "status">) => t.status === "pago";

const dentro = (iso: string | null | undefined, p: Periodo) => !!iso && iso >= p.inicio && iso <= p.fim;
const valorPago = (t: TituloVisao) => toNum(t.valor_baixa ?? t.valor);

function porVencimento(a: TituloVisao, b: TituloVisao): number {
  return a.vencimento.localeCompare(b.vencimento) || toNum(b.valor) - toNum(a.valor) || a.id.localeCompare(b.id);
}

/** Soma do valor (centavos certos). */
export function somaValores(titulos: Array<Pick<TituloVisao, "valor">>): number {
  return arred(titulos.reduce((s, t) => s + toNum(t.valor), 0));
}

/* ───────────────────────────── Prazos ───────────────────────────── */

/** Janela de `dias` dias a partir de hoje, hoje incluído: [hoje, hoje + dias − 1]. */
export function janela(hoje: string, dias: number): Periodo {
  return { inicio: hoje, fim: somaDias(hoje, Math.max(1, Math.floor(dias)) - 1) };
}

/** Contas em aberto que vencem hoje. */
export function vencemHoje<T extends TituloVisao>(titulos: T[], hoje: string): T[] {
  return titulos.filter((t) => ehAberto(t) && t.vencimento === hoje).sort(porVencimento);
}

/** Contas em aberto já vencidas, da mais antiga à mais recente. */
export function vencidos<T extends TituloVisao>(titulos: T[], hoje: string): T[] {
  return titulos.filter((t) => ehAberto(t) && t.vencimento < hoje).sort(porVencimento);
}

/** Previsões cuja data já passou sem ninguém oficializar (nem cancelar). */
export function previsoesAtrasadas<T extends TituloVisao>(titulos: T[], hoje: string): T[] {
  return titulos.filter((t) => ehPrevisto(t) && t.vencimento < hoje).sort(porVencimento);
}

/** Contas em aberto e previsões que vencem nos próximos `dias` dias (hoje incluído). */
export function proximosDias<T extends TituloVisao>(titulos: T[], hoje: string, dias = 15): T[] {
  const j = janela(hoje, dias);
  return titulos.filter((t) => (ehAberto(t) || ehPrevisto(t)) && dentro(t.vencimento, j)).sort(porVencimento);
}

const SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

/** "Hoje · 30/11", "Amanhã · 01/12", "Qua · 02/12" — dia da semana sem passar por fuso. */
export function rotuloDia(iso: string, hoje: string): string {
  const curto = dataBR(iso).slice(0, 5);
  const d = diasEntre(hoje, iso);
  if (d === 0) return `Hoje · ${curto}`;
  if (d === 1) return `Amanhã · ${curto}`;
  const [y, m, dd] = iso.split("-").map(Number);
  return `${SEMANA[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()]} · ${curto}`;
}

export type Dia<T> = { dia: string; itens: T[]; total: number; previsto: number };

/** Agrupa por dia de vencimento; o total real e o previsto ficam separados. */
export function agruparPorDia<T extends TituloVisao>(titulos: T[]): Dia<T>[] {
  const mapa = new Map<string, Dia<T>>();
  for (const t of [...titulos].sort(porVencimento)) {
    let d = mapa.get(t.vencimento);
    if (!d) { d = { dia: t.vencimento, itens: [], total: 0, previsto: 0 }; mapa.set(t.vencimento, d); }
    d.itens.push(t);
    if (ehPrevisto(t)) d.previsto = arred(d.previsto + toNum(t.valor));
    else d.total = arred(d.total + toNum(t.valor));
  }
  return [...mapa.values()];
}

/* ─────────────────────── Fornecedor / contraparte ─────────────────────── */

/** Minúsculo, sem acento, só letras/dígitos separados por um espaço. */
export function normalizarNome(nome: string | null | undefined): string {
  return (nome ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** CPF/CNPJ sem máscara (o CNPJ novo tem letras); vazio se não houver. */
export function documentoLimpo(doc: string | null | undefined): string {
  return (doc ?? "").toUpperCase().replace(/[^0-9A-Z]/g, "");
}

/**
 * Documento digitado no formulário: "" quando vazio, o documento limpo quando
 * tem formato de CPF (11 dígitos) ou CNPJ (14, as 12 primeiras podendo ser
 * letras), null quando não serve. Mesmo critério de _financeiro_fornecedor (183).
 */
export function documentoContraparte(doc: string | null | undefined): string | null {
  const d = documentoLimpo(doc);
  if (!d) return "";
  return /^([0-9]{11}|[0-9A-Z]{12}[0-9]{2})$/.test(d) ? d : null;
}

type Contraparte = Pick<TituloVisao, "fornecedor_id" | "contraparte_doc" | "contraparte_nome">;

/**
 * Chave de agrupamento por contraparte. Prioridade: documento → fornecedor
 * cadastrado → nome. Título só com nome cai no grupo de um fornecedor com o
 * mesmo nome quando esse nome aponta para UM só grupo (dois fornecedores
 * homônimos com CNPJ diferente não se misturam).
 */
export function chavesDeContraparte<T extends Contraparte>(titulos: T[]): (t: T) => string {
  const docDoFornecedor = new Map<string, string>();
  for (const t of titulos) {
    const d = documentoLimpo(t.contraparte_doc);
    if (t.fornecedor_id && d && !docDoFornecedor.has(t.fornecedor_id)) docDoFornecedor.set(t.fornecedor_id, d);
  }
  const primaria = (t: T): string => {
    const d = documentoLimpo(t.contraparte_doc) || (t.fornecedor_id ? docDoFornecedor.get(t.fornecedor_id) ?? "" : "");
    if (d) return `doc:${d}`;
    return t.fornecedor_id ? `id:${t.fornecedor_id}` : "";
  };
  const gruposDoNome = new Map<string, Set<string>>();
  for (const t of titulos) {
    const k = primaria(t);
    const n = normalizarNome(t.contraparte_nome);
    if (!k || !n) continue;
    if (!gruposDoNome.has(n)) gruposDoNome.set(n, new Set());
    gruposDoNome.get(n)!.add(k);
  }
  return (t: T) => {
    const k = primaria(t);
    if (k) return k;
    const n = normalizarNome(t.contraparte_nome);
    if (!n) return "sem";
    const ks = gruposDoNome.get(n);
    return ks && ks.size === 1 ? [...ks][0] : `nome:${n}`;
  };
}

export type GrupoContraparte<T> = {
  chave: string;
  /** null = sem fornecedor/cliente informado. */
  nome: string | null;
  documento: string | null;
  fornecedorId: string | null;
  /** Em aberto (contas reais), inclui o vencido. */
  aberto: number;
  vencido: number;
  previsto: number;
  /** Pago (ou recebido) com baixa dentro do período. */
  pagoPeriodo: number;
  qtdAberto: number;
  /** Próximo vencimento em aberto a partir de hoje. */
  proximoVencimento: string | null;
  /** Abertas e previsões, por vencimento. */
  titulos: T[];
};

/**
 * Agrupa por fornecedor (a pagar) ou cliente (a receber). Entram as contas
 * em aberto, as previsões e o que foi pago no período; o resto é ignorado.
 * Ordem: o que mais pesa no caixa (aberto + previsto) primeiro.
 */
export function porContraparte<T extends TituloVisao>(
  titulos: T[], hoje: string, periodo: Periodo, nomes?: Map<string, string>,
): GrupoContraparte<T>[] {
  const relevantes = titulos.filter((t) => ehAberto(t) || ehPrevisto(t) || (ehPago(t) && dentro(t.data_baixa, periodo)));
  const chave = chavesDeContraparte(relevantes);
  const mapa = new Map<string, GrupoContraparte<T> & { _nome: { prio: number; nome: string } | null }>();
  for (const t of relevantes) {
    const k = chave(t);
    let g = mapa.get(k);
    if (!g) {
      g = {
        chave: k, nome: null, documento: null, fornecedorId: null, aberto: 0, vencido: 0, previsto: 0, pagoPeriodo: 0,
        qtdAberto: 0, proximoVencimento: null, titulos: [], _nome: null,
      };
      mapa.set(k, g);
    }
    const doc = documentoLimpo(t.contraparte_doc);
    if (!g.documento && doc) g.documento = doc;
    if (!g.fornecedorId && t.fornecedor_id) g.fornecedorId = t.fornecedor_id;
    // Nome: o do cadastro de fornecedores; senão o de um título com fornecedor; senão qualquer um.
    const nome = (t.fornecedor_id && nomes?.get(t.fornecedor_id)) || t.contraparte_nome?.trim() || "";
    const prio = t.fornecedor_id && nomes?.get(t.fornecedor_id) ? 3 : t.fornecedor_id ? 2 : 1;
    if (nome && (!g._nome || prio > g._nome.prio)) g._nome = { prio, nome };

    if (ehPago(t)) { g.pagoPeriodo = arred(g.pagoPeriodo + valorPago(t)); continue; }
    g.titulos.push(t);
    if (ehPrevisto(t)) { g.previsto = arred(g.previsto + toNum(t.valor)); continue; }
    g.aberto = arred(g.aberto + toNum(t.valor));
    g.qtdAberto += 1;
    if (t.vencimento < hoje) g.vencido = arred(g.vencido + toNum(t.valor));
    else if (!g.proximoVencimento || t.vencimento < g.proximoVencimento) g.proximoVencimento = t.vencimento;
  }
  return [...mapa.values()]
    .map(({ _nome, ...g }) => ({ ...g, nome: _nome?.nome ?? null, titulos: g.titulos.sort(porVencimento) }))
    .sort((a, b) => (b.aberto + b.previsto) - (a.aberto + a.previsto) || b.pagoPeriodo - a.pagoPeriodo
      || (a.nome ?? "￿").localeCompare(b.nome ?? "￿", "pt-BR"));
}

/* ───────────────────────────── Categoria ───────────────────────────── */

export type CategoriaInfo = { id: string; nome: string; grupo: string; ordem?: number | null };

export type LinhaCategoria = {
  categoriaId: string | null;
  nome: string;
  aberto: number;
  vencido: number;
  previsto: number;
  pagoPeriodo: number;
  qtd: number;
};
export type GrupoCategorias = Omit<LinhaCategoria, "categoriaId" | "nome" | "qtd"> & { grupo: string; categorias: LinhaCategoria[] };

/**
 * Por categoria gerencial, agrupado como na taxonomia (grupo → categoria). As
 * contas sem categoria (de nota ou anteriores à 183) ficam à parte, nunca num
 * "Outros". Mesmo recorte de porContraparte.
 */
export function porCategoria<T extends TituloVisao>(
  titulos: T[], categorias: CategoriaInfo[], hoje: string, periodo: Periodo,
): { grupos: GrupoCategorias[]; semCategoria: LinhaCategoria | null } {
  const info = new Map(categorias.map((c) => [c.id, c]));
  const linhas = new Map<string, LinhaCategoria>();
  const vazia = (id: string | null, nome: string): LinhaCategoria =>
    ({ categoriaId: id, nome, aberto: 0, vencido: 0, previsto: 0, pagoPeriodo: 0, qtd: 0 });
  for (const t of titulos) {
    const pagoNoPeriodo = ehPago(t) && dentro(t.data_baixa, periodo);
    if (!ehAberto(t) && !ehPrevisto(t) && !pagoNoPeriodo) continue;
    const id = t.categoria_id ?? null;
    const k = id ?? "";
    let l = linhas.get(k);
    if (!l) { l = vazia(id, id ? info.get(id)?.nome ?? "Categoria" : "Sem categoria"); linhas.set(k, l); }
    l.qtd += 1;
    if (pagoNoPeriodo) l.pagoPeriodo = arred(l.pagoPeriodo + valorPago(t));
    else if (ehPrevisto(t)) l.previsto = arred(l.previsto + toNum(t.valor));
    else {
      l.aberto = arred(l.aberto + toNum(t.valor));
      if (t.vencimento < hoje) l.vencido = arred(l.vencido + toNum(t.valor));
    }
  }
  const semCategoria = linhas.get("") ?? null;
  linhas.delete("");

  const grupos = new Map<string, GrupoCategorias & { _ordem: number }>();
  for (const l of linhas.values()) {
    const c = l.categoriaId ? info.get(l.categoriaId) : undefined;
    const nomeGrupo = c?.grupo ?? "Categorias";
    let g = grupos.get(nomeGrupo);
    if (!g) {
      g = { grupo: nomeGrupo, aberto: 0, vencido: 0, previsto: 0, pagoPeriodo: 0, categorias: [], _ordem: Number.MAX_SAFE_INTEGER };
      grupos.set(nomeGrupo, g);
    }
    g.categorias.push(l);
    g.aberto = arred(g.aberto + l.aberto);
    g.vencido = arred(g.vencido + l.vencido);
    g.previsto = arred(g.previsto + l.previsto);
    g.pagoPeriodo = arred(g.pagoPeriodo + l.pagoPeriodo);
    g._ordem = Math.min(g._ordem, c?.ordem ?? Number.MAX_SAFE_INTEGER);
  }
  const peso = (x: { aberto: number; previsto: number; pagoPeriodo: number }) => x.aberto + x.previsto + x.pagoPeriodo;
  return {
    grupos: [...grupos.values()]
      .sort((a, b) => peso(b) - peso(a) || a._ordem - b._ordem || a.grupo.localeCompare(b.grupo, "pt-BR"))
      .map((g) => ({
        grupo: g.grupo, aberto: g.aberto, vencido: g.vencido, previsto: g.previsto, pagoPeriodo: g.pagoPeriodo,
        categorias: g.categorias.sort((a, b) => peso(b) - peso(a) || a.nome.localeCompare(b.nome, "pt-BR")),
      })),
    semCategoria,
  };
}

/* ───────────────────────────── Projeção ───────────────────────────── */

export type Fluxo = {
  receber: number;
  pagar: number;
  receberPrevisto: number;
  pagarPrevisto: number;
  /** receber − pagar, só contas reais. */
  saldo: number;
  /** saldo + previsões a receber − previsões a pagar. */
  saldoComPrevistos: number;
};
export type SemanaProjecao = Fluxo & {
  inicio: string;
  fim: string;
  /** Em atraso + Σ saldo das semanas até esta. */
  acumulado: number;
  acumuladoComPrevistos: number;
};
export type Projecao = {
  semanas: SemanaProjecao[];
  /** Vencido e não baixado (e previsão com data passada): entra no acumulado da 1ª semana. */
  atraso: Fluxo;
  /** Soma das semanas (sem o atraso). */
  totais: Fluxo;
  inicio: string;
  fim: string;
};

export const SEMANAS_MIN = 8;
export const SEMANAS_MAX = 12;

const fluxoVazio = (): Fluxo => ({ receber: 0, pagar: 0, receberPrevisto: 0, pagarPrevisto: 0, saldo: 0, saldoComPrevistos: 0 });
function fechar(f: Fluxo): Fluxo {
  const receber = arred(f.receber), pagar = arred(f.pagar);
  const receberPrevisto = arred(f.receberPrevisto), pagarPrevisto = arred(f.pagarPrevisto);
  const saldo = arred(receber - pagar);
  return { receber, pagar, receberPrevisto, pagarPrevisto, saldo, saldoComPrevistos: arred(saldo + receberPrevisto - pagarPrevisto) };
}
function somar(f: Fluxo, t: TituloVisao) {
  const v = toNum(t.valor);
  const prev = ehPrevisto(t);
  if (t.tipo === "receber") { if (prev) f.receberPrevisto += v; else f.receber += v; }
  else if (t.tipo === "pagar") { if (prev) f.pagarPrevisto += v; else f.pagar += v; }
}

/**
 * Projeção de caixa semanal: o que vence para receber − o que vence para
 * pagar, em blocos de 7 dias a partir de hoje (de 8 a 12 semanas). Contas em
 * aberto e previsões ficam em colunas separadas. Não sabe o saldo do banco
 * (não há integração bancária): o acumulado parte de zero + o que está em
 * atraso.
 */
export function projecaoCaixa(titulos: TituloVisao[], hoje: string, semanas = SEMANAS_MAX): Projecao {
  const n = Math.min(SEMANAS_MAX, Math.max(SEMANAS_MIN, Math.floor(Number.isFinite(semanas) ? semanas : SEMANAS_MAX)));
  const brutas = Array.from({ length: n }, (_, i) => ({ inicio: somaDias(hoje, i * 7), fim: somaDias(hoje, i * 7 + 6), f: fluxoVazio() }));
  const fim = brutas[n - 1].fim;
  const atraso = fluxoVazio();
  for (const t of titulos) {
    if (!(ehAberto(t) || ehPrevisto(t)) || (t.tipo !== "pagar" && t.tipo !== "receber")) continue;
    if (t.vencimento < hoje) { somar(atraso, t); continue; }
    if (t.vencimento > fim) continue;
    const i = Math.floor(diasEntre(hoje, t.vencimento) / 7);
    somar(brutas[Math.min(n - 1, Math.max(0, i))].f, t);
  }
  const at = fechar(atraso);
  let acc = at.saldo;
  let accPrev = at.saldoComPrevistos;
  const lista: SemanaProjecao[] = brutas.map((b) => {
    const f = fechar(b.f);
    acc = arred(acc + f.saldo);
    accPrev = arred(accPrev + f.saldoComPrevistos);
    return { inicio: b.inicio, fim: b.fim, ...f, acumulado: acc, acumuladoComPrevistos: accPrev };
  });
  const tot = fluxoVazio();
  for (const s of lista) {
    tot.receber += s.receber; tot.pagar += s.pagar; tot.receberPrevisto += s.receberPrevisto; tot.pagarPrevisto += s.pagarPrevisto;
  }
  return { semanas: lista, atraso: at, totais: fechar(tot), inicio: hoje, fim };
}

/** "30/11 a 06/12". */
export function rotuloSemana(s: { inicio: string; fim: string }): string {
  return `${dataBR(s.inicio).slice(0, 5)} a ${dataBR(s.fim).slice(0, 5)}`;
}

/* ──────────────────────── Sugestões para o formulário ──────────────────────── */

export const NATUREZAS: Natureza[] = ["custo", "estoque", "investimento", "financeiro"];
export const NATUREZA_ROTULO: Record<Natureza, string> = {
  custo: "Custo do mês",
  estoque: "Estoque (o custo entra no consumo)",
  investimento: "Investimento (fora do custo do mês)",
  financeiro: "Financeiro (juros e tarifas, fora do custo)",
};

/**
 * Natureza sugerida pela categoria (só vale a pagar). Grupo/tipo Investimentos
 * → investimento; Financeiro → financeiro; diesel → estoque, porque o custo do
 * diesel entra no abastecimento (como na nota de diesel, lib/gestao/titulos.ts)
 * e lançar a compra como custo contaria duas vezes; o resto → custo.
 * Espelha natureza_da_categoria() da migration 183 (o teste confere).
 */
export function naturezaSugerida(c: { grupo?: string | null; nome?: string | null; tipo?: string | null }): Natureza {
  const g = normalizarNome(c.grupo);
  const n = normalizarNome(c.nome);
  if (c.tipo === "investimento" || g === "investimento" || g === "investimentos") return "investimento";
  if (c.tipo === "financeiro" || g === "financeiro" || g === "financeiros") return "financeiro";
  if (/^(oleo )?diesel( |$)/.test(n)) return "estoque";
  return "custo";
}

/* ───────────── Classificar uma conta (categoria + centro) ───────────── */

/** A categoria serve para a conta? Receber ↔ receita; pagar ↔ despesa, investimento ou financeiro. */
export function categoriaServeParaConta(tipoConta: string, tipoCategoria: string | null | undefined): boolean {
  if (tipoConta === "receber") return tipoCategoria === "receita";
  if (tipoConta === "pagar") return tipoCategoria === "despesa" || tipoCategoria === "investimento" || tipoCategoria === "financeiro";
  return false;
}

/**
 * Natureza da conta depois de classificar: investimento e financeiro saem do
 * custo do mês pela categoria (mesma regra de naturezaSugerida); despesa
 * mantém a conta da nota como estava — a compra de diesel continua 'estoque',
 * o resto vira 'custo'.
 */
export function naturezaAoClassificar(
  atual: string | null | undefined, categoria: { grupo?: string | null; nome?: string | null; tipo?: string | null },
): Natureza {
  const sugerida = naturezaSugerida(categoria);
  if (sugerida === "investimento" || sugerida === "financeiro") return sugerida;
  return atual === "estoque" ? "estoque" : "custo";
}

export type ErroClassificacao = "nao-encontrado" | "categoria" | "centro";

/**
 * Validação do "Classificar" (categoria + centro de custo de uma conta que
 * veio de nota ou de lançamento). A categoria e o centro precisam ser do
 * próprio cliente (quem chama só os acha filtrando client_id) e estar ativos.
 */
export function validarClassificacao(o: {
  conta: { tipo: string; status: string } | null;
  categoria: { tipo: string | null; ativo: boolean } | null;
  centro: { ativo: boolean } | null;
}): ErroClassificacao | null {
  if (!o.conta || o.conta.status === "cancelado") return "nao-encontrado";
  if (!o.categoria || !o.categoria.ativo || !categoriaServeParaConta(o.conta.tipo, o.categoria.tipo)) return "categoria";
  if (!o.centro || !o.centro.ativo) return "centro";
  return null;
}

export type HistoricoCategoria = Contraparte & Pick<TituloVisao, "categoria_id" | "created_at" | "tipo"> & { vencimento?: string | null };

/** Chaves de busca de uma contraparte, da mais forte para a mais fraca. */
export function chavesDeBusca(a: { fornecedorId?: string | null; doc?: string | null; nome?: string | null }): string[] {
  const ks: string[] = [];
  if (a.fornecedorId) ks.push(`id:${a.fornecedorId}`);
  const d = documentoLimpo(a.doc);
  if (d) ks.push(`doc:${d}`);
  const n = normalizarNome(a.nome);
  if (n) ks.push(`nome:${n}`);
  return ks;
}

/**
 * "Fornecedor → categoria do último lançamento dele", para o formulário
 * sugerir (sempre revisável). Último = criado por último (vencimento
 * desempata). Só entra categoria ativa, quando a lista de ativas é dada.
 */
export function mapaDeSugestoes(
  historico: HistoricoCategoria[], opcoes: { ativas?: Set<string>; tipo?: string } = {},
): Record<string, string> {
  const ordenado = historico
    .filter((h) => h.categoria_id && (!opcoes.ativas || opcoes.ativas.has(h.categoria_id)) && (!opcoes.tipo || h.tipo === opcoes.tipo))
    .sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? "") || (b.vencimento ?? "").localeCompare(a.vencimento ?? ""));
  const mapa: Record<string, string> = {};
  for (const h of ordenado) {
    for (const k of chavesDeBusca({ fornecedorId: h.fornecedor_id, doc: h.contraparte_doc, nome: h.contraparte_nome })) {
      if (!(k in mapa)) mapa[k] = h.categoria_id as string;
    }
  }
  return mapa;
}

/** Categoria sugerida para a contraparte escolhida/digitada, ou null. */
export function sugestaoDoMapa(
  mapa: Record<string, string>, alvo: { fornecedorId?: string | null; doc?: string | null; nome?: string | null },
): string | null {
  for (const k of chavesDeBusca(alvo)) if (mapa[k]) return mapa[k];
  return null;
}

export function sugerirCategoria(
  historico: HistoricoCategoria[],
  alvo: { fornecedorId?: string | null; doc?: string | null; nome?: string | null },
  opcoes: { ativas?: Set<string>; tipo?: string } = {},
): string | null {
  return sugestaoDoMapa(mapaDeSugestoes(historico, opcoes), alvo);
}

export type ModoLancamento = "unico" | "parcelado" | "recorrente";

/** Frase que o formulário mostra antes de salvar ("12 meses de R$ 5.000,00: ..."). */
export function resumoDoLancamento(i: { modo: ModoLancamento; n: number; valor: number; previsto: boolean }): string {
  const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const ok = Number.isFinite(i.valor) && i.valor > 0;
  const n = Math.floor(i.n);
  if (i.modo === "recorrente") {
    if (!(n >= 2 && n <= 60)) return "Repete de 2 a 60 meses.";
    const cada = ok ? ` de ${brl(i.valor)}` : "";
    return i.previsto
      ? `${n} meses${cada}, todos como previsão: entram na projeção de caixa e você oficializa quando a conta chegar.`
      : `${n} meses${cada}: o primeiro entra como conta e os outros ${n - 1} como previsão, oficializados quando a conta chegar.`;
  }
  if (i.modo === "parcelado") {
    if (!(n >= 2 && n <= 60)) return "Parcela de 2 a 60 vezes.";
    return ok
      ? `${n} parcelas mensais de cerca de ${brl(Math.floor((i.valor * 100) / n) / 100)} (a última acerta os centavos).`
      : `${n} parcelas mensais; o valor total é dividido entre elas.`;
  }
  return i.previsto ? "Entra como previsão na projeção de caixa, fora das contas a pagar até ser oficializada." : "Uma conta, um vencimento.";
}
