/**
 * Visão geral do financeiro (Financeiro 2.0): atrasos por faixa, períodos
 * comparados, "para onde vai o dinheiro" e maiores fornecedores/clientes.
 * Puro, sem banco. Testes: __tests__/gestao-financeiro-painel.test.ts.
 *
 * Competência aqui = pelo vencimento, contas em aberto e pagas (previsão e
 * cancelada ficam fora). Caixa = pela data da baixa, valor baixado.
 */

import { chavesDeContraparte, documentoLimpo } from "./financeiro-visoes";
import { inicioDoMes, rotuloMes } from "./caixa-projecao";
import { limitesDoMes, somaDias } from "./format";
import { arred, toNum, type Periodo } from "./resultado";

export type TituloPainel = {
  id: string;
  tipo: string;
  valor: number | string;
  vencimento: string;
  status: string;
  data_baixa?: string | null;
  valor_baixa?: number | string | null;
  categoria_id?: string | null;
  contraparte_nome?: string | null;
  contraparte_doc?: string | null;
  fornecedor_id?: string | null;
};

const dentro = (iso: string | null | undefined, p: Periodo) => !!iso && iso >= p.inicio && iso <= p.fim;
const competencia = (t: TituloPainel) => t.status === "aberto" || t.status === "pago";

/** Variação relativa (0,12 = +12%). null quando a base é zero. */
export function variacao(atual: number, anterior: number): number | null {
  if (!Number.isFinite(atual) || !Number.isFinite(anterior) || Math.abs(anterior) < 0.005) return null;
  return (atual - anterior) / Math.abs(anterior);
}

/** "+12%", "−8%", "0%". */
export function textoVariacao(v: number | null): string {
  if (v == null) return "";
  const pct = Math.round(v * 100);
  if (pct === 0) return "0%";
  return `${pct > 0 ? "+" : "−"}${Math.abs(pct).toLocaleString("pt-BR")}%`;
}

/* ───────────────────────────── Pago e recebido ───────────────────────────── */

/** Baixado (pago ou recebido) no período, pela data da baixa. */
export function baixadoNoPeriodo(titulos: TituloPainel[], tipo: "pagar" | "receber", p: Periodo): { total: number; qtd: number } {
  let total = 0;
  let qtd = 0;
  for (const t of titulos) {
    if (t.tipo !== tipo || t.status !== "pago" || !dentro(t.data_baixa, p)) continue;
    total += toNum(t.valor_baixa ?? t.valor);
    qtd += 1;
  }
  return { total: arred(total), qtd };
}

/** Em aberto que vence no período (pelo vencimento). */
export function abertoNoPeriodo(titulos: TituloPainel[], tipo: "pagar" | "receber", p: Periodo): { total: number; qtd: number } {
  let total = 0;
  let qtd = 0;
  for (const t of titulos) {
    if (t.tipo !== tipo || t.status !== "aberto" || !dentro(t.vencimento, p)) continue;
    total += toNum(t.valor);
    qtd += 1;
  }
  return { total: arred(total), qtd };
}

/** Do 1º dia do mês até hoje, e o mesmo trecho do mês anterior (dia limitado ao fim dele). */
export function mesAteHojeComparado(hoje: string): { atual: Periodo; anterior: Periodo } {
  const atual = { inicio: inicioDoMes(hoje), fim: hoje };
  const ini = inicioDoMes(hoje, -1);
  const fimMesAnterior = limitesDoMes(ini).fim;
  const dia = `${ini.slice(0, 8)}${hoje.slice(8, 10)}`;
  return { atual, anterior: { inicio: ini, fim: dia > fimMesAnterior ? fimMesAnterior : dia } };
}

/* ───────────────────────────── Atrasos por faixa ───────────────────────────── */

export type FaixaChave = "a-vencer" | "1-30" | "31-60" | "61-90" | "90+";
export type Faixa = {
  chave: FaixaChave;
  rotulo: string;
  qtd: number;
  total: number;
  /** Faixa de vencimento (para a lista filtrada); null = sem limite. */
  de: string | null;
  ate: string | null;
};

export const FAIXAS: Array<{ chave: FaixaChave; rotulo: string }> = [
  { chave: "a-vencer", rotulo: "A vencer" },
  { chave: "1-30", rotulo: "1 a 30 dias" },
  { chave: "31-60", rotulo: "31 a 60 dias" },
  { chave: "61-90", rotulo: "61 a 90 dias" },
  { chave: "90+", rotulo: "Mais de 90 dias" },
];

function limitesDaFaixa(chave: FaixaChave, hoje: string): { de: string | null; ate: string | null } {
  switch (chave) {
    case "a-vencer": return { de: hoje, ate: null };
    case "1-30": return { de: somaDias(hoje, -30), ate: somaDias(hoje, -1) };
    case "31-60": return { de: somaDias(hoje, -60), ate: somaDias(hoje, -31) };
    case "61-90": return { de: somaDias(hoje, -90), ate: somaDias(hoje, -61) };
    case "90+": return { de: null, ate: somaDias(hoje, -91) };
  }
}

/** Contas em aberto por faixa de atraso (dias desde o vencimento), a pagar e a receber. */
export function faixasDeAtraso(titulos: TituloPainel[], hoje: string): { pagar: Faixa[]; receber: Faixa[] } {
  const montar = (): Faixa[] => FAIXAS.map((f) => ({ ...f, qtd: 0, total: 0, ...limitesDaFaixa(f.chave, hoje) }));
  const r = { pagar: montar(), receber: montar() };
  for (const t of titulos) {
    if (t.status !== "aberto" || (t.tipo !== "pagar" && t.tipo !== "receber")) continue;
    const lado = r[t.tipo];
    const f = lado.find((x) => (x.de == null || t.vencimento >= x.de) && (x.ate == null || t.vencimento <= x.ate));
    if (!f) continue;
    f.qtd += 1;
    f.total = arred(f.total + toNum(t.valor));
  }
  return r;
}

/* ───────────────────────────── Períodos comparados ───────────────────────────── */

export type ChavePeriodo = "mes" | "anterior" | "trimestre" | "ano";
export const PERIODOS: Array<{ chave: ChavePeriodo; rotulo: string }> = [
  { chave: "mes", rotulo: "Este mês" },
  { chave: "anterior", rotulo: "Mês passado" },
  { chave: "trimestre", rotulo: "3 meses" },
  { chave: "ano", rotulo: "12 meses" },
];
export const PERIODO_PADRAO: ChavePeriodo = "anterior";

export function lerPeriodo(v: string | undefined): ChavePeriodo {
  return PERIODOS.some((p) => p.chave === v) ? (v as ChavePeriodo) : PERIODO_PADRAO;
}

export type Comparacao = { atual: Periodo; anterior: Periodo; rotulo: string; rotuloAnterior: string };

const faixaMeses = (hoje: string, de: number, ate: number): Periodo =>
  ({ inicio: inicioDoMes(hoje, de), fim: limitesDoMes(inicioDoMes(hoje, ate)).fim });

/**
 * Período escolhido e o anterior de mesmo tamanho. "Este mês" compara com o
 * mesmo trecho do mês passado (1º dia até o dia de hoje), para não comparar
 * dois dias com um mês inteiro.
 */
export function periodosComparados(chave: ChavePeriodo, hoje: string): Comparacao {
  switch (chave) {
    case "mes": {
      const { atual, anterior } = mesAteHojeComparado(hoje);
      return { atual, anterior, rotulo: `${rotuloMes(hoje, true)} até ${hoje.slice(8, 10)}/${hoje.slice(5, 7)}`, rotuloAnterior: `mesmo trecho de ${rotuloMes(anterior.inicio)}` };
    }
    case "anterior": {
      const atual = faixaMeses(hoje, -1, -1);
      return { atual, anterior: faixaMeses(hoje, -2, -2), rotulo: rotuloMes(atual.inicio, true), rotuloAnterior: rotuloMes(inicioDoMes(hoje, -2), true) };
    }
    case "trimestre": {
      const atual = faixaMeses(hoje, -3, -1);
      return {
        atual, anterior: faixaMeses(hoje, -6, -4),
        rotulo: `${rotuloMes(atual.inicio, true)} a ${rotuloMes(atual.fim, true)}`,
        rotuloAnterior: `${rotuloMes(inicioDoMes(hoje, -6), true)} a ${rotuloMes(inicioDoMes(hoje, -4), true)}`,
      };
    }
    case "ano": {
      const atual = faixaMeses(hoje, -12, -1);
      return {
        atual, anterior: faixaMeses(hoje, -24, -13),
        rotulo: `${rotuloMes(atual.inicio, true)} a ${rotuloMes(atual.fim, true)}`,
        rotuloAnterior: `os 12 meses antes`,
      };
    }
  }
}

/* ───────────────────────────── Para onde vai o dinheiro ───────────────────────────── */

export type CategoriaPainel = { id: string; nome: string; grupo: string; ordem?: number | null };

export type LinhaGasto = {
  categoriaId: string | null;
  nome: string;
  valor: number;
  anterior: number;
  variacao: number | null;
  qtd: number;
};
export type GrupoGasto = Omit<LinhaGasto, "categoriaId" | "nome" | "qtd"> & { grupo: string; categorias: LinhaGasto[] };

/**
 * Contas a pagar do período (competência: vencimento, em aberto e pagas),
 * por grupo e categoria, com o período anterior ao lado. Toda natureza entra
 * (estoque, investimento e juros também são dinheiro saindo). Sem categoria
 * fica à parte, nunca num "Outros".
 */
export function gastosPorGrupo(
  titulos: TituloPainel[], categorias: CategoriaPainel[], atual: Periodo, anterior: Periodo,
): { grupos: GrupoGasto[]; semCategoria: LinhaGasto | null; total: number; totalAnterior: number } {
  const info = new Map(categorias.map((c) => [c.id, c]));
  const linhas = new Map<string, LinhaGasto>();
  for (const t of titulos) {
    if (t.tipo !== "pagar" || !competencia(t)) continue;
    const noAtual = dentro(t.vencimento, atual);
    const noAnterior = dentro(t.vencimento, anterior);
    if (!noAtual && !noAnterior) continue;
    const id = t.categoria_id && info.has(t.categoria_id) ? t.categoria_id : null;
    const k = id ?? "";
    let l = linhas.get(k);
    if (!l) {
      l = { categoriaId: id, nome: id ? info.get(id)!.nome : "Sem categoria", valor: 0, anterior: 0, variacao: null, qtd: 0 };
      linhas.set(k, l);
    }
    if (noAtual) { l.valor += toNum(t.valor); l.qtd += 1; }
    else l.anterior += toNum(t.valor);
  }
  for (const l of linhas.values()) {
    l.valor = arred(l.valor);
    l.anterior = arred(l.anterior);
    l.variacao = variacao(l.valor, l.anterior);
  }
  const sem = linhas.get("") ?? null;
  linhas.delete("");

  const grupos = new Map<string, GrupoGasto & { _ordem: number }>();
  for (const l of linhas.values()) {
    const c = info.get(l.categoriaId as string);
    const nomeGrupo = c?.grupo?.trim() || "Categorias";
    let g = grupos.get(nomeGrupo);
    if (!g) { g = { grupo: nomeGrupo, valor: 0, anterior: 0, variacao: null, categorias: [], _ordem: Number.MAX_SAFE_INTEGER }; grupos.set(nomeGrupo, g); }
    g.categorias.push(l);
    g.valor = arred(g.valor + l.valor);
    g.anterior = arred(g.anterior + l.anterior);
    g._ordem = Math.min(g._ordem, c?.ordem ?? Number.MAX_SAFE_INTEGER);
  }
  const ordem = (g: { _ordem: number }) => g._ordem;
  const lista: GrupoGasto[] = [...grupos.values()]
    .filter((g) => g.valor > 0 || g.anterior > 0)
    .sort((a, b) => b.valor - a.valor || b.anterior - a.anterior || ordem(a) - ordem(b) || a.grupo.localeCompare(b.grupo, "pt-BR"))
    .map((g) => ({
      grupo: g.grupo, valor: g.valor, anterior: g.anterior,
      variacao: variacao(g.valor, g.anterior),
      categorias: g.categorias.sort((a, b) => b.valor - a.valor || b.anterior - a.anterior || a.nome.localeCompare(b.nome, "pt-BR")),
    }));
  const semCategoria = sem && (sem.valor > 0 || sem.anterior > 0) ? sem : null;
  const total = arred(lista.reduce((s, g) => s + g.valor, 0) + (semCategoria?.valor ?? 0));
  const totalAnterior = arred(lista.reduce((s, g) => s + g.anterior, 0) + (semCategoria?.anterior ?? 0));
  return { grupos: lista, semCategoria, total, totalAnterior };
}

/* ───────────────────────────── Maiores fornecedores e clientes ───────────────────────────── */

export type Contraparte = {
  /** Chave de chavesDeContraparte (doc:…, id:…, nome:… ou "sem"). */
  chave: string;
  nome: string | null;
  documento: string | null;
  total: number;
  /** Participação no total do período (0–1). */
  pct: number;
  qtd: number;
};

/**
 * Os `n` maiores fornecedores (a pagar) ou clientes (a receber) do período,
 * pela competência, com a participação no total. O resto vira "demais"
 * (só número, nunca uma linha de categoria).
 */
export function maioresContrapartes(
  titulos: TituloPainel[], tipo: "pagar" | "receber", periodo: Periodo, n = 5,
): { itens: Contraparte[]; total: number; demais: number; qtdDemais: number } {
  const relevantes = titulos.filter((t) => t.tipo === tipo && competencia(t) && dentro(t.vencimento, periodo));
  const chave = chavesDeContraparte(relevantes);
  const mapa = new Map<string, Contraparte & { _nomes: Map<string, number> }>();
  let total = 0;
  for (const t of relevantes) {
    const k = chave(t);
    let c = mapa.get(k);
    if (!c) { c = { chave: k, nome: null, documento: null, total: 0, pct: 0, qtd: 0, _nomes: new Map() }; mapa.set(k, c); }
    const v = toNum(t.valor);
    c.total += v;
    c.qtd += 1;
    total += v;
    const doc = documentoLimpo(t.contraparte_doc);
    if (!c.documento && doc) c.documento = doc;
    const nome = t.contraparte_nome?.trim();
    if (nome) c._nomes.set(nome, (c._nomes.get(nome) ?? 0) + v);
  }
  const todos = [...mapa.values()].map(({ _nomes, ...c }) => {
    const nome = [..._nomes.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR"))[0]?.[0] ?? null;
    return { ...c, nome, total: arred(c.total) };
  }).sort((a, b) => b.total - a.total || (a.nome ?? "￿").localeCompare(b.nome ?? "￿", "pt-BR"));
  const tot = arred(total);
  const itens = todos.slice(0, n).map((c) => ({ ...c, pct: tot > 0 ? c.total / tot : 0 }));
  const resto = todos.slice(n);
  return { itens, total: tot, demais: arred(resto.reduce((s, c) => s + c.total, 0)), qtdDemais: resto.length };
}

/**
 * Títulos de uma contraparte (para a lista filtrada). A chave depende do
 * conjunto (um título só com nome cai no grupo do CNPJ de mesmo nome), então
 * a lista deve carregar o mesmo recorte de maioresContrapartes: tipo,
 * competência e período.
 */
export function filtrarPorContraparte<T extends TituloPainel>(titulos: T[], chaveAlvo: string): T[] {
  const chave = chavesDeContraparte(titulos);
  return titulos.filter((t) => chave(t) === chaveAlvo);
}
