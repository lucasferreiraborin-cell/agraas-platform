/**
 * Cálculos puros do Agraas Gestão: resultado por centro de custo, caixa do mês,
 * vencimentos, alerta de diesel e CSV do pacote do contador. Sem I/O — testável.
 */
import { atividade } from "./atividades";
import { somaDias } from "./format";

export type Periodo = { inicio: string; fim: string };

export type CentroRow = {
  id: string;
  nome: string;
  tipo: string;
  atividade: string;
  cultura: string | null;
  safra: string | null;
  area_ha: number | string | null;
  cabecas: number | string | null;
};

export type TituloRow = {
  tipo: "pagar" | "receber" | string;
  valor: number | string;
  status: "aberto" | "pago" | "cancelado" | "previsto" | string;
  vencimento: string;
  data_baixa: string | null;
  valor_baixa: number | string | null;
  centro_custo_id: string | null;
  /** 'estoque' = compra que vira estoque (ex.: diesel); o custo entra no consumo, não na compra. */
  natureza?: string | null;
  /** Nota de origem: a parte dela que entrou no estoque não é custo (parteDoTitulo). */
  fiscal_invoice_id?: string | null;
  fiscal_note_id?: string | null;
};

/** Saída do estoque com custo, pela data do uso (o mesmo ConsumoDemo do Resultado). */
/**
 * Saída do estoque com custo. `ajuste` = perda achada na conferência ou na
 * contagem (tanque, vencido, quebra): sem centro, vai para a linha própria
 * "Perdas e ajustes do estoque", não para "sem centro" (não há o que classificar).
 */
export type ConsumoRow = { data: string; custo: number; centroId: string | null; ajuste?: boolean };

export type AbastecimentoRow = {
  data: string;
  litros: number | string;
  preco_litro: number | string | null;
  centro_custo_id: string | null;
  /** Custo gravado na saída do tanque ligada ao abastecimento (custo médio do tanque). */
  custo_saida?: number | string | null;
};

export function toNum(v: unknown): number {
  const n = typeof v === "string" ? Number(v) : (v as number);
  return typeof n === "number" && Number.isFinite(n) ? n : 0;
}

/** Arredonda para centavos. */
export function arred(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function noPeriodo(iso: string | null | undefined, p: Periodo): boolean {
  return !!iso && iso >= p.inicio && iso <= p.fim;
}

/**
 * Custo de UM abastecimento — regra única de todas as telas (Início, Atividades,
 * Fechamento, Resultado, Máquinas, pacote do contador): o custo gravado na
 * saída do tanque (custo médio do estoque); sem saída, litros × preço do
 * litro. Arredondado em centavos aqui, uma vez por abastecimento; as telas só
 * somam. null = sem saída e sem preço (fica fora do custo; os litros contam).
 * Antes cada tela fazia a sua conta (04/12: R$ 4.168,83 × 4.168,82 × 4.214).
 */
export function custoDoAbastecimento(a: { litros: number | string; preco_litro: number | string | null; custo_saida?: number | string | null }): number | null {
  const saida = toNum(a.custo_saida);
  if (saida > 0) return arred(saida);
  const preco = toNum(a.preco_litro);
  if (preco > 0) return arred(toNum(a.litros) * preco);
  return null;
}

export function valorDiesel(a: Pick<AbastecimentoRow, "litros" | "preco_litro" | "custo_saida">): number {
  return custoDoAbastecimento(a) ?? 0;
}

/* ------------------- Compra que entrou no estoque ------------------- */

/**
 * Quanto de uma nota passou pelo estoque gerencial, em R$ (pela entrada de
 * cada item): `estoque` = itens que entraram num almoxarifado; `direto` =
 * itens lançados como aplicação direta (máquina ou centro); `total` = valor
 * da nota.
 */
export type ParteNota = { total: number; estoque: number; direto: number };

/** Movimento de estoque gravado a partir de uma nota (reference_table = a nota). */
export type MovimentoDeNota = {
  notaId: string;
  destinoTipo?: string | null;
  movementType?: string | null;
  custoTotal?: number | string | null;
  /** Para a entrada antiga sem custo gravado (aprovação na controladoria): quantidade × custo do lote. */
  quantidade?: number | string | null;
  custoUnitLote?: number | string | null;
};

/** +1 entra, −1 sai (mesma regra de sinalDoMovimento em lib/gestao/estoque.ts). */
const sinalMov = (m: { destinoTipo?: string | null; movementType?: string | null }) =>
  m.destinoTipo ? (m.destinoTipo === "entrada" ? 1 : -1) : m.movementType === "entry" ? 1 : -1;

export function partesDasNotas(movs: MovimentoDeNota[], totais: Map<string, number>): Map<string, ParteNota> {
  const acc = new Map<string, { estoque: number; direto: number }>();
  for (const m of movs) {
    const v = m.custoTotal != null && m.custoTotal !== "" ? toNum(m.custoTotal) : toNum(m.quantidade) * toNum(m.custoUnitLote);
    if (!(v > 0)) continue;
    const a = acc.get(m.notaId) ?? { estoque: 0, direto: 0 };
    if (sinalMov(m) > 0) a.estoque += v;
    else a.direto += v;
    acc.set(m.notaId, a);
  }
  const partes = new Map<string, ParteNota>();
  for (const [id, a] of acc) {
    const total = toNum(totais.get(id));
    partes.set(id, { total: total > 0 ? total : arred(a.estoque + a.direto), estoque: arred(a.estoque), direto: arred(a.direto) });
  }
  return partes;
}

const fracao = (parte: number, total: number) => (total > 0 ? Math.min(1, Math.max(0, parte / total)) : parte > 0 ? 1 : 0);

/**
 * Que parte de uma conta a pagar é custo do período e que parte é compra para
 * o estoque (fora do resultado). Regra: a compra que entrou no estoque não é
 * custo — o custo é a saída (consumo); a parte da nota em aplicação direta
 * continua custo na compra.
 * - natureza 'custo' (ou vazia) ligada a nota: sai do custo a fração da nota
 *   que entrou no estoque (estoque ÷ total da nota); o resto — aplicação
 *   direta, frete, imposto, item ainda não conferido — continua custo.
 * - natureza 'estoque' (compra só de diesel): fica fora do custo (entra no
 *   abastecimento), menos a fração lançada como aplicação direta.
 * - Sem nota, sem entrada no estoque, receita, investimento ou financeiro: a
 *   conta inteira segue a natureza dela, como antes.
 * Proporcional por parcela: cada parcela leva a mesma fração.
 */
export function parteDoTitulo(
  t: { tipo?: string; natureza?: string | null; fiscal_invoice_id?: string | null; fiscal_note_id?: string | null },
  valor: number,
  partes?: Map<string, ParteNota> | null,
): { custo: number; estoque: number } {
  const nat = t.natureza ?? "custo";
  if (t.tipo === "receber" || (nat !== "custo" && nat !== "estoque")) return { custo: valor, estoque: 0 };
  const p = partes ? (t.fiscal_invoice_id ? partes.get(t.fiscal_invoice_id) : undefined) ?? (t.fiscal_note_id ? partes.get(t.fiscal_note_id) : undefined) : undefined;
  if (nat === "estoque") {
    const custo = p ? arred(valor * fracao(p.direto, p.total)) : 0;
    return { custo, estoque: arred(valor - custo) };
  }
  if (!p || p.estoque <= 0) return { custo: valor, estoque: 0 };
  const estoque = arred(valor * fracao(p.estoque, p.total));
  return { custo: arred(valor - estoque), estoque };
}

/**
 * Como um movimento de estoque entra no custo:
 * - 'consumo': saída com custo (uso de insumo, peça, ajuste de perda) — custo pela data do uso;
 * - 'abastecimento': saída do tanque ligada a um abastecimento — entra como diesel, pelo abastecimento;
 * - 'nota': aplicação direta lançada na entrada da nota — o custo já está na conta da nota;
 * - null: entrada (compra) ou saída sem custo.
 */
export function papelDoMovimento(m: {
  destinoTipo?: string | null; movementType?: string | null; referenciaTabela?: string | null; custoTotal?: number | string | null;
}): "consumo" | "abastecimento" | "nota" | null {
  if (sinalMov(m) > 0) return null;
  if (m.referenciaTabela === "abastecimentos") return "abastecimento";
  if (m.referenciaTabela === "fiscal_invoices" || m.referenciaTabela === "fiscal_notes") return "nota";
  return toNum(m.custoTotal) > 0 ? "consumo" : null;
}

/* ------------------------------ Mês ------------------------------ */

/** "2026-11" válido → "2026-11-01"; qualquer outra coisa → mês de `hoje`. */
export function mesDaQuery(param: string | string[] | undefined, hoje: string): string {
  const v = Array.isArray(param) ? param[0] : param;
  const m = v ? /^(\d{4})-(0[1-9]|1[0-2])$/.exec(v) : null;
  if (m && Number(m[1]) >= 2000 && Number(m[1]) <= 2100) return `${m[1]}-${m[2]}-01`;
  return `${hoje.slice(0, 7)}-01`;
}

/** Mês vizinho (delta ±1) a partir de um "yyyy-mm-01"; devolve "yyyy-mm". */
export function mesVizinho(primeiroDia: string, delta: number): string {
  const [y, m] = primeiroDia.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

/* ------------------------- Resultado por centro ------------------------- */

export type LinhaResultado = {
  centro: CentroRow;
  custoTitulos: number;
  /** Saídas do estoque com custo (insumo usado, peça, perda), pela data do uso. */
  custoConsumo: number;
  custoDiesel: number;
  custo: number;
  receita: number;
  margem: number;
  /** Custo por hectare ou por cabeça, conforme a base do centro; null sem base. */
  porBase: { unidade: "ha" | "cabeça"; valor: number } | null;
};

export type ResultadoGeral = {
  linhas: LinhaResultado[];
  semCentro: { custoTitulos: number; custoConsumo: number; custoDiesel: number; custo: number; receita: number };
  /** Perdas e ajustes do estoque sem centro (conferência do tanque, contagem). Entram no total. */
  ajustes: number;
  total: { custo: number; receita: number; margem: number };
};

/**
 * Custo = parte custo das contas a pagar (parteDoTitulo) + consumo do estoque
 * + diesel abastecido (custoDoAbastecimento). Receita = contas a receber. A
 * MESMA regra do Resultado (montarDemonstrativo, competência): contas pelo
 * vencimento no período; consumo e diesel pela data do uso. Canceladas e
 * previsões (183) ficam de fora. Compra que entrou no estoque NÃO é custo:
 * vira custo na saída (consumo) — sem isso o insumo contava duas vezes. Sem
 * `extras`, nada de consumo nem de separação por nota (como antes da 08/12).
 */
export function resultadoPorCentro(
  centros: CentroRow[],
  titulos: TituloRow[],
  abastecimentos: AbastecimentoRow[],
  periodo: Periodo,
  extras: { consumos?: ConsumoRow[]; partesNotas?: Map<string, ParteNota> | null } = {},
): ResultadoGeral {
  type Acc = { pagar: number; receber: number; consumo: number; diesel: number };
  const vazio = (): Acc => ({ pagar: 0, receber: 0, consumo: 0, diesel: 0 });
  const acc = new Map<string, Acc>();
  const sem: Acc = vazio();
  const pega = (id: string | null): Acc => {
    if (!id) return sem;
    let a = acc.get(id);
    if (!a) { a = vazio(); acc.set(id, a); }
    return a;
  };
  const conhecidos = new Set(centros.map((c) => c.id));
  const alvo = (id: string | null) => pega(id && conhecidos.has(id) ? id : null);

  for (const t of titulos) {
    if (t.status === "cancelado" || t.status === "previsto" || !noPeriodo(t.vencimento, periodo)) continue;
    if (t.tipo === "pagar") {
      const nat = t.natureza ?? "custo";
      if (nat !== "custo" && nat !== "estoque") continue; // investimento e financeiro: fora do custo do mês
      const { custo } = parteDoTitulo(t, toNum(t.valor), extras.partesNotas);
      if (custo !== 0) alvo(t.centro_custo_id).pagar += custo;
    } else if (t.tipo === "receber") alvo(t.centro_custo_id).receber += toNum(t.valor);
  }
  let ajustes = 0;
  for (const c of extras.consumos ?? []) {
    if (!noPeriodo(c.data, periodo)) continue;
    // Perda sem centro: linha própria (não é "para classificar").
    if (c.ajuste && !(c.centroId && conhecidos.has(c.centroId))) { ajustes += toNum(c.custo); continue; }
    alvo(c.centroId).consumo += toNum(c.custo);
  }
  for (const ab of abastecimentos) {
    if (!noPeriodo(ab.data, periodo)) continue;
    alvo(ab.centro_custo_id).diesel += valorDiesel(ab);
  }

  const linhas: LinhaResultado[] = centros.map((centro) => {
    const a = acc.get(centro.id) ?? vazio();
    const custo = arred(a.pagar + a.consumo + a.diesel);
    const receita = arred(a.receber);
    const base = atividade(centro.atividade).base;
    let porBase: LinhaResultado["porBase"] = null;
    if (base === "hectares" && toNum(centro.area_ha) > 0) {
      porBase = { unidade: "ha", valor: arred(custo / toNum(centro.area_ha)) };
    } else if (base === "cabecas" && toNum(centro.cabecas) > 0) {
      porBase = { unidade: "cabeça", valor: arred(custo / toNum(centro.cabecas)) };
    }
    return {
      centro,
      custoTitulos: arred(a.pagar),
      custoConsumo: arred(a.consumo),
      custoDiesel: arred(a.diesel),
      custo,
      receita,
      margem: arred(receita - custo),
      porBase,
    };
  });

  const semCusto = arred(sem.pagar + sem.consumo + sem.diesel);
  const custoAjustes = arred(ajustes);
  const custoTotal = arred(linhas.reduce((s, l) => s + l.custo, 0) + semCusto + custoAjustes);
  const receitaTotal = arred(linhas.reduce((s, l) => s + l.receita, 0) + sem.receber);
  return {
    linhas,
    semCentro: {
      custoTitulos: arred(sem.pagar), custoConsumo: arred(sem.consumo), custoDiesel: arred(sem.diesel),
      custo: semCusto, receita: arred(sem.receber),
    },
    ajustes: custoAjustes,
    total: { custo: custoTotal, receita: receitaTotal, margem: arred(receitaTotal - custoTotal) },
  };
}

/* ------------------------------ Caixa ------------------------------ */

/** Entradas/saídas efetivas: títulos pagos com baixa dentro do período. */
export function resumoCaixa(titulos: TituloRow[], periodo: Periodo) {
  let entradas = 0;
  let saidas = 0;
  for (const t of titulos) {
    if (t.status !== "pago" || !noPeriodo(t.data_baixa, periodo)) continue;
    const v = t.valor_baixa != null ? toNum(t.valor_baixa) : toNum(t.valor);
    if (t.tipo === "receber") entradas += v;
    else if (t.tipo === "pagar") saidas += v;
  }
  return { entradas: arred(entradas), saidas: arred(saidas), saldo: arred(entradas - saidas) };
}

/* ---------------------------- Vencimentos ---------------------------- */

export type GrupoVenc = { qtd: number; total: number };
export type Vencimentos = {
  pagar: { vencidos: GrupoVenc; aVencer: GrupoVenc };
  receber: { vencidos: GrupoVenc; aVencer: GrupoVenc };
};

/** Títulos em aberto: vencidos (antes de hoje) e a vencer nos próximos `dias` dias. */
export function classificarVencimentos(titulos: TituloRow[], hoje: string, dias = 7): Vencimentos {
  const limite = somaDias(hoje, dias);
  const vazio = (): GrupoVenc => ({ qtd: 0, total: 0 });
  const r: Vencimentos = {
    pagar: { vencidos: vazio(), aVencer: vazio() },
    receber: { vencidos: vazio(), aVencer: vazio() },
  };
  for (const t of titulos) {
    if (t.status !== "aberto" || (t.tipo !== "pagar" && t.tipo !== "receber")) continue;
    const lado = r[t.tipo];
    const g = t.vencimento < hoje ? lado.vencidos : t.vencimento <= limite ? lado.aVencer : null;
    if (!g) continue;
    g.qtd += 1;
    g.total = arred(g.total + toNum(t.valor));
  }
  return r;
}

/* ------------------------------ Diesel ------------------------------ */

export type AlertaDiesel = {
  litrosUltimos7: number;
  mediaSemanalAnterior: number;
  /** true quando o consumo dos últimos 7 dias passa de `fator` × a média semanal dos 28 dias anteriores. */
  acima: boolean;
};

/** Consumo fora do padrão: últimos 7 dias vs média semanal dos 28 dias anteriores. */
export function alertaDiesel(abastecimentos: AbastecimentoRow[], hoje: string, fator = 1.5): AlertaDiesel {
  const ini7 = somaDias(hoje, -6);
  const ini28 = somaDias(ini7, -28);
  let recente = 0;
  let anterior = 0;
  for (const a of abastecimentos) {
    const l = toNum(a.litros);
    if (a.data >= ini7 && a.data <= hoje) recente += l;
    else if (a.data >= ini28 && a.data < ini7) anterior += l;
  }
  const media = anterior / 4;
  return {
    litrosUltimos7: arred(recente),
    mediaSemanalAnterior: arred(media),
    acima: media > 0 && recente > media * fator,
  };
}

/* ------------------------------ Saudação ------------------------------ */

export function saudacao(agora: Date = new Date()): string {
  const h = Number(new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Sao_Paulo", hour: "2-digit", hour12: false,
  }).format(agora)) % 24;
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

/* -------------------------------- CSV -------------------------------- */

export const CSV_BOM = "﻿";

/**
 * Texto seguro para CSV ';' — aspas quando preciso e neutraliza fórmulas de planilha.
 * Toda quebra vira espaço: CRLF, LF e também o CR solto, que o Excel lê como fim
 * de registro (desalinhava as colunas). Caracteres de controle saem.
 */
export function csvTexto(v: string | null | undefined): string {
  let s = (v ?? "").replace(/[\r\n]+/g, " ").replace(/[^\t\x20-\u{10FFFF}]/gu, "").trim();
  if (/^[=+\-@\t]/.test(s)) s = `'${s}`;
  return /[";]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Número com vírgula decimal e sem separador de milhar. */
export function csvNumero(v: number | string | null | undefined, casas = 2): string {
  if (v == null || v === "") return "";
  const n = toNum(v);
  return n.toFixed(casas).replace(".", ",");
}

export function csvLinha(colunas: string[]): string {
  return colunas.join(";");
}
