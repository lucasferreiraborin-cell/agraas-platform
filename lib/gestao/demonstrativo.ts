/**
 * Resultado gerencial (demonstrativo) do Agraas Gestão — Financeiro 2.0.
 * Mês a mês (até 12), com total e % da receita, em regime de caixa (pela
 * baixa) ou de competência (pelo vencimento). Puro, sem banco.
 * Testes: __tests__/gestao-demonstrativo.test.ts.
 *
 *   1  Receitas                        por categoria
 *   2  Custos operacionais             por grupo e categoria (natureza 'custo')
 *        Consumo do estoque            saídas com custo + diesel nas máquinas
 *   =  Resultado operacional
 *   3  Investimentos                   natureza 'investimento'
 *   4  Financeiro                      natureza 'financeiro' (juros, tarifas)
 *   =  Resultado do período
 *   Memória: compras para o estoque — FORA do resultado: a conta de natureza
 *   'estoque' (diesel) e, nas contas de nota, a parte da nota que entrou no
 *   estoque (parteDoTitulo). O custo entra quando o item é usado (consumo),
 *   nunca na compra; a parte da nota em aplicação direta é custo na compra.
 *
 * Previsão e conta cancelada nunca entram. O consumo do estoque e o diesel
 * entram pela data do uso nos dois regimes (não têm baixa). Com filtro de
 * centro, só entra o que tem centro de custo dentro do filtro.
 */

import { limitesDoMes } from "./format";
import { inicioDoMes, rotuloMes } from "./caixa-projecao";
import { arred, parteDoTitulo, toNum, type ParteNota } from "./resultado";
import { colunaLetra, type Celula, type PlanilhaXlsx } from "@/lib/planilha/xlsx-writer";

export type Regime = "caixa" | "competencia";

export type TituloDemo = {
  id: string;
  tipo: string;
  valor: number | string;
  vencimento: string;
  status: string;
  data_baixa?: string | null;
  valor_baixa?: number | string | null;
  natureza?: string | null;
  categoria_id?: string | null;
  centro_custo_id?: string | null;
  fiscal_invoice_id?: string | null;
  fiscal_note_id?: string | null;
};
/** Saída do estoque com custo (não inclui a saída ligada a abastecimento). */
export type ConsumoDemo = { data: string; custo: number; categoriaId: string | null; centroId: string | null; ajuste?: boolean };
/** Abastecimento pelo custo (custo da saída do tanque, ou litros × preço). */
export type DieselDemo = { data: string; custo: number; centroId: string | null };
export type CategoriaDemo = { id: string; grupo: string; nome: string; tipo: string; ordem?: number | null };

export type Secao = "receitas" | "custos" | "investimentos" | "financeiro";

/** De onde vem o número (para abrir os lançamentos). */
export type Drill =
  | { fonte: "titulos"; tipo: "pagar" | "receber"; natureza?: "custo" | "investimento" | "financeiro" | "estoque"; categoria?: string; grupo?: string }
  | { fonte: "estoque"; categoria?: string }
  | { fonte: "diesel" };

export type LinhaDemo = {
  id: string;
  tipo: "secao" | "grupo" | "conta" | "resultado" | "memoria";
  nivel: 0 | 1 | 2;
  codigo: string | null;
  rotulo: string;
  valores: number[];
  total: number;
  /** total ÷ receita total; null sem receita no período. */
  pctReceita: number | null;
  drill: Drill | null;
  /** Ids das linhas que somam nesta (seção e grupo). */
  soma?: string[];
  /** Resultado: ids somados e subtraídos. */
  formula?: { mais: string[]; menos: string[] };
};

export type Demonstrativo = {
  meses: string[];
  regime: Regime;
  linhas: LinhaDemo[];
  receitaTotal: number;
  /** Nada no período (nem título, nem consumo). */
  vazio: boolean;
};

/** Os `n` meses que terminam no mês de `ate` ("yyyy-mm"), do mais antigo ao mais novo. */
export function mesesAte(ate: string, n: number): string[] {
  const k = Math.min(12, Math.max(1, Math.floor(n)));
  return Array.from({ length: k }, (_, i) => inicioDoMes(`${ate.slice(0, 7)}-01`, i - k + 1).slice(0, 7));
}

/** Período coberto pelos meses. */
export function periodoDosMeses(meses: string[]): { inicio: string; fim: string } {
  return { inicio: `${meses[0]}-01`, fim: limitesDoMes(`${meses[meses.length - 1]}-01`).fim };
}

const SECOES: Array<{ secao: Secao; codigo: string; rotulo: string; tipoCategoria: string }> = [
  { secao: "receitas", codigo: "1", rotulo: "Receitas", tipoCategoria: "receita" },
  { secao: "custos", codigo: "2", rotulo: "Custos operacionais", tipoCategoria: "despesa" },
  { secao: "investimentos", codigo: "3", rotulo: "Investimentos", tipoCategoria: "investimento" },
  { secao: "financeiro", codigo: "4", rotulo: "Financeiro", tipoCategoria: "financeiro" },
];

type Codigos = { grupo: Map<string, string>; categoria: Map<string, string> };

const porOrdem = (a: CategoriaDemo, b: CategoriaDemo) =>
  (a.ordem ?? Number.MAX_SAFE_INTEGER) - (b.ordem ?? Number.MAX_SAFE_INTEGER) || a.nome.localeCompare(b.nome, "pt-BR");

/**
 * Códigos estáveis pelo cadastro de categorias (não pelo que tem valor no
 * mês): grupos na ordem da taxonomia, categorias na ordem dentro do grupo.
 * Receitas, investimentos e financeiro não têm nível de grupo (1.1, 3.1, 4.1);
 * custos têm (2.1 grupo, 2.1.1 categoria).
 */
export function codigosDasCategorias(categorias: CategoriaDemo[]): Codigos {
  const grupo = new Map<string, string>();
  const categoria = new Map<string, string>();
  for (const s of SECOES) {
    const doTipo = categorias.filter((c) => c.tipo === s.tipoCategoria).sort(porOrdem);
    if (s.secao !== "custos") {
      doTipo.forEach((c, i) => categoria.set(c.id, `${s.codigo}.${i + 1}`));
      continue;
    }
    const grupos: string[] = [];
    for (const c of doTipo) if (!grupos.includes(c.grupo)) grupos.push(c.grupo);
    grupos.forEach((g, gi) => {
      grupo.set(g, `${s.codigo}.${gi + 1}`);
      doTipo.filter((c) => c.grupo === g).forEach((c, ci) => categoria.set(c.id, `${s.codigo}.${gi + 1}.${ci + 1}`));
    });
  }
  return { grupo, categoria };
}

const somaVet = (a: number[], b: number[]) => a.map((v, i) => arred(v + (b[i] ?? 0)));
const total = (v: number[]) => arred(v.reduce((s, x) => s + x, 0));

/** Monta o demonstrativo. `centros` = filtro (null/undefined = todos). */
export function montarDemonstrativo(o: {
  titulos: TituloDemo[];
  categorias: CategoriaDemo[];
  consumos?: ConsumoDemo[];
  diesel?: DieselDemo[];
  meses: string[];
  regime: Regime;
  centros?: Set<string> | null;
  /** Quanto de cada nota entrou no estoque (por id da nota). Sem isto, a conta da nota é custo inteira. */
  partesNotas?: Map<string, ParteNota> | null;
}): Demonstrativo {
  const { meses, regime } = o;
  const n = meses.length;
  const indiceMes = new Map(meses.map((m, i) => [m, i]));
  const idx = (iso: string | null | undefined) => (iso ? indiceMes.get(iso.slice(0, 7)) ?? -1 : -1);
  const passa = (centro: string | null | undefined) => !o.centros || (!!centro && o.centros.has(centro));
  const zeros = () => new Array<number>(n).fill(0);
  const info = new Map(o.categorias.map((c) => [c.id, c]));
  const codigos = codigosDasCategorias(o.categorias);

  const acc: Record<Secao, Map<string, number[]>> = {
    receitas: new Map(), custos: new Map(), investimentos: new Map(), financeiro: new Map(),
  };
  const comprasEstoque = zeros();
  const consumo = new Map<string, number[]>();
  const diesel = zeros();
  let algo = false;

  const somar = (mapa: Map<string, number[]>, chave: string, i: number, v: number) => {
    let vet = mapa.get(chave);
    if (!vet) { vet = zeros(); mapa.set(chave, vet); }
    vet[i] += v;
  };

  for (const t of o.titulos) {
    let data: string | null | undefined;
    let v: number;
    if (regime === "caixa") {
      if (t.status !== "pago" || !t.data_baixa) continue;
      data = t.data_baixa;
      v = toNum(t.valor_baixa ?? t.valor);
    } else {
      if (t.status !== "aberto" && t.status !== "pago") continue;
      data = t.vencimento;
      v = toNum(t.valor);
    }
    const i = idx(data);
    if (i < 0 || !passa(t.centro_custo_id)) continue;
    algo = true;
    const cat = t.categoria_id && info.has(t.categoria_id) ? t.categoria_id : "";
    if (t.tipo === "receber") somar(acc.receitas, cat, i, v);
    else if (t.tipo === "pagar") {
      const nat = t.natureza ?? "custo";
      if (nat === "investimento") somar(acc.investimentos, cat, i, v);
      else if (nat === "financeiro") somar(acc.financeiro, cat, i, v);
      else {
        // Compra que entrou no estoque não é custo: vai para a memória; o custo entra no consumo.
        const parte = parteDoTitulo(t, v, o.partesNotas);
        if (parte.estoque !== 0) comprasEstoque[i] += parte.estoque;
        if (parte.custo !== 0) somar(acc.custos, cat, i, parte.custo);
      }
    }
  }
  for (const c of o.consumos ?? []) {
    const i = idx(c.data);
    if (i < 0 || !passa(c.centroId)) continue;
    algo = true;
    const cat = c.categoriaId && info.has(c.categoriaId) ? c.categoriaId : "";
    somar(consumo, cat, i, c.custo);
  }
  for (const d of o.diesel ?? []) {
    const i = idx(d.data);
    if (i < 0 || !passa(d.centroId)) continue;
    algo = true;
    diesel[i] += d.custo;
  }

  const linhas: LinhaDemo[] = [];
  const nova = (l: Omit<LinhaDemo, "total" | "pctReceita">): LinhaDemo => {
    const valores = l.valores.map(arred);
    const linha = { ...l, valores, total: total(valores), pctReceita: null };
    linhas.push(linha);
    return linha;
  };
  const nomeCat = (id: string) => info.get(id)?.nome ?? "Categoria";
  const ordemCat = (id: string) => info.get(id)?.ordem ?? Number.MAX_SAFE_INTEGER;
  const ordenarChaves = (mapa: Map<string, number[]>) =>
    [...mapa.keys()].filter((k) => total(mapa.get(k)!) !== 0)
      .sort((a, b) => (a === "" ? 1 : 0) - (b === "" ? 1 : 0) || ordemCat(a) - ordemCat(b) || nomeCat(a).localeCompare(nomeCat(b), "pt-BR"));

  /** Seção sem nível de grupo (receitas, investimentos, financeiro). */
  const secaoSimples = (s: (typeof SECOES)[number], tipo: "pagar" | "receber", natureza?: "investimento" | "financeiro") => {
    const mapa = acc[s.secao];
    const chaves = ordenarChaves(mapa);
    const cabeca = nova({
      id: s.secao, tipo: "secao", nivel: 0, codigo: s.codigo, rotulo: s.rotulo,
      valores: chaves.reduce((v, k) => somaVet(v, mapa.get(k)!), zeros()),
      drill: { fonte: "titulos", tipo, ...(natureza ? { natureza } : {}) },
      soma: [],
    });
    for (const k of chaves) {
      const l = nova({
        id: `${s.secao}:${k || "sem"}`, tipo: "conta", nivel: 2,
        codigo: k ? codigos.categoria.get(k) ?? null : null,
        rotulo: k ? nomeCat(k) : s.secao === "receitas" ? "Receitas sem categoria" : "Sem categoria",
        valores: mapa.get(k)!,
        drill: { fonte: "titulos", tipo, ...(natureza ? { natureza } : {}), categoria: k || "sem" },
      });
      cabeca.soma!.push(l.id);
    }
    return cabeca;
  };

  const receitas = secaoSimples(SECOES[0], "receber");

  // Custos: grupos da taxonomia → categorias; sem categoria; consumo do estoque.
  const sCustos = SECOES[1];
  const custos = nova({ id: "custos", tipo: "secao", nivel: 0, codigo: sCustos.codigo, rotulo: sCustos.rotulo, valores: zeros(), drill: null, soma: [] });
  const chavesCusto = ordenarChaves(acc.custos);
  const grupos = new Map<string, string[]>();
  for (const k of chavesCusto) {
    if (!k) continue;
    const g = info.get(k)?.grupo?.trim() || "Categorias";
    grupos.set(g, [...(grupos.get(g) ?? []), k]);
  }
  const ordemGrupo = (g: string) => Math.min(...(grupos.get(g) ?? []).map(ordemCat));
  for (const g of [...grupos.keys()].sort((a, b) => ordemGrupo(a) - ordemGrupo(b) || a.localeCompare(b, "pt-BR"))) {
    const ks = grupos.get(g)!;
    const lg = nova({
      id: `custos:g:${g}`, tipo: "grupo", nivel: 1, codigo: codigos.grupo.get(g) ?? null, rotulo: g,
      valores: ks.reduce((v, k) => somaVet(v, acc.custos.get(k)!), zeros()),
      drill: { fonte: "titulos", tipo: "pagar", natureza: "custo", grupo: g }, soma: [],
    });
    for (const k of ks) {
      const l = nova({
        id: `custos:${k}`, tipo: "conta", nivel: 2, codigo: codigos.categoria.get(k) ?? null, rotulo: nomeCat(k),
        valores: acc.custos.get(k)!, drill: { fonte: "titulos", tipo: "pagar", natureza: "custo", categoria: k },
      });
      lg.soma!.push(l.id);
    }
    custos.soma!.push(lg.id);
  }
  if (chavesCusto.includes("")) {
    const l = nova({
      id: "custos:sem", tipo: "grupo", nivel: 1, codigo: null, rotulo: "Sem categoria",
      valores: acc.custos.get("")!, drill: { fonte: "titulos", tipo: "pagar", natureza: "custo", categoria: "sem" },
    });
    custos.soma!.push(l.id);
  }
  const chavesConsumo = ordenarChaves(consumo);
  if (chavesConsumo.length > 0 || total(diesel) !== 0) {
    const lc = nova({
      id: "custos:consumo", tipo: "grupo", nivel: 1, codigo: null, rotulo: "Consumo do estoque",
      valores: chavesConsumo.reduce((v, k) => somaVet(v, consumo.get(k)!), diesel.map(arred)),
      drill: { fonte: "estoque" }, soma: [],
    });
    if (total(diesel) !== 0) {
      const l = nova({ id: "custos:consumo:diesel", tipo: "conta", nivel: 2, codigo: null, rotulo: "Diesel nas máquinas", valores: diesel, drill: { fonte: "diesel" } });
      lc.soma!.push(l.id);
    }
    for (const k of chavesConsumo) {
      const l = nova({
        id: `custos:consumo:${k || "sem"}`, tipo: "conta", nivel: 2, codigo: null,
        rotulo: k ? nomeCat(k) : "Itens sem categoria", valores: consumo.get(k)!, drill: { fonte: "estoque", categoria: k || "sem" },
      });
      lc.soma!.push(l.id);
    }
    custos.soma!.push(lc.id);
  }
  // Valor da seção = soma dos grupos (diretos).
  custos.valores = custos.soma!.reduce((v, id) => somaVet(v, linhas.find((l) => l.id === id)!.valores), zeros());
  custos.total = total(custos.valores);

  const resOp = nova({
    id: "resultado-operacional", tipo: "resultado", nivel: 0, codigo: null, rotulo: "Resultado operacional",
    valores: receitas.valores.map((v, i) => v - custos.valores[i]), drill: null,
    formula: { mais: ["receitas"], menos: ["custos"] },
  });
  const invest = secaoSimples(SECOES[2], "pagar", "investimento");
  const fin = secaoSimples(SECOES[3], "pagar", "financeiro");
  nova({
    id: "resultado-periodo", tipo: "resultado", nivel: 0, codigo: null, rotulo: "Resultado do período",
    valores: resOp.valores.map((v, i) => v - invest.valores[i] - fin.valores[i]), drill: null,
    formula: { mais: ["resultado-operacional"], menos: ["investimentos", "financeiro"] },
  });
  nova({
    id: "memoria:estoque", tipo: "memoria", nivel: 0, codigo: null, rotulo: "Compras para o estoque (fora do resultado)",
    valores: comprasEstoque, drill: { fonte: "titulos", tipo: "pagar", natureza: "estoque" },
  });

  const receitaTotal = receitas.total;
  for (const l of linhas) l.pctReceita = receitaTotal > 0 ? l.total / receitaTotal : null;
  return { meses, regime, linhas, receitaTotal, vazio: !algo };
}

/** Linha por id. */
export function linhaDe(d: Demonstrativo, id: string): LinhaDemo | undefined {
  return d.linhas.find((l) => l.id === id);
}

/* ───────────────────────────── Planilha ───────────────────────────── */

const ROTULO_REGIME: Record<Regime, string> = {
  competencia: "Competência (pelo vencimento)",
  caixa: "Caixa (pelo dia do pagamento ou recebimento)",
};

/**
 * Aba única "Resultado" com fórmulas vivas: grupo = SOMA das categorias,
 * seção = SOMA dos grupos, resultados = diferença das seções, total = SOMA
 * dos meses, % da receita = total ÷ total da receita × 100. O valor em cache
 * é o mesmo da tela (quem não recalcula vê o número certo).
 */
export function planilhaDoDemonstrativo(
  d: Demonstrativo, meta: { cliente: string; filtro: string; geradoEm: string },
): PlanilhaXlsx[] {
  const n = d.meses.length;
  const COL_MES0 = 2; // A = código, B = linha
  const colTotal = COL_MES0 + n;
  const L = (c: number) => colunaLetra(c);
  const PRIMEIRA = 5; // linhas 1–3: título, filtro, vazio; 4: cabeçalho
  const linhaDoId = new Map(d.linhas.map((l, i) => [l.id, PRIMEIRA + i]));
  const linhaReceita = linhaDoId.get("receitas")!;

  const cabecalho: Celula[] = [
    { v: "Código", negrito: true }, { v: "Linha", negrito: true },
    ...d.meses.map((m) => ({ v: rotuloMes(m, true), negrito: true } as Celula)),
    { v: "Total", negrito: true }, { v: "% da receita", negrito: true },
  ];

  const corpo: Celula[][] = d.linhas.map((l, i) => {
    const r = PRIMEIRA + i;
    const negrito = l.tipo !== "conta";
    const recuo = l.nivel === 2 ? "    " : l.nivel === 1 ? "  " : "";
    const rotulo = l.tipo === "resultado" ? `= ${l.rotulo}` : `${recuo}${l.rotulo}`;
    const meses: Celula[] = l.valores.map((v, j) => {
      const col = L(COL_MES0 + j);
      if (l.formula) {
        const ref = (id: string) => `${col}${linhaDoId.get(id)}`;
        const f = [...l.formula.mais.map(ref), ...l.formula.menos.map((id) => `-${ref(id)}`)].join("").replace(/^\+/, "");
        return { v, f, formato: "decimal2", negrito };
      }
      if (l.soma && l.soma.length > 0) {
        const rs = l.soma.map((id) => linhaDoId.get(id)!).sort((a, b) => a - b);
        const contiguo = rs.every((x, k) => k === 0 || x === rs[k - 1] + 1);
        const f = contiguo ? `SUM(${col}${rs[0]}:${col}${rs[rs.length - 1]})` : `SUM(${rs.map((x) => `${col}${x}`).join(",")})`;
        return { v, f, formato: "decimal2", negrito };
      }
      return { v, formato: "decimal2", negrito };
    });
    const tot: Celula = { v: l.total, f: `SUM(${L(COL_MES0)}${r}:${L(COL_MES0 + n - 1)}${r})`, formato: "decimal2", negrito };
    const refTot = `${L(colTotal)}${r}`;
    const refRec = `$${L(colTotal)}$${linhaReceita}`;
    const pct: Celula = l.tipo === "memoria"
      ? null
      : { v: d.receitaTotal > 0 ? Math.round((l.total / d.receitaTotal) * 1000) / 10 : "", f: `IF(${refRec}=0,"",${refTot}/${refRec}*100)`, formato: "decimal1" };
    return [{ v: l.codigo ?? "", formato: "texto" }, { v: rotulo, negrito }, ...meses, tot, pct];
  });

  const notas: Celula[][] = [
    [],
    [null, { v: "Custos operacionais: contas com natureza custo, mais o consumo do estoque (saídas com custo) e o diesel abastecido pelo custo.", estilo: "nota" }],
    [null, { v: "Compra para o estoque não é custo: entra quando o item é usado. Na conta de uma nota, a parte que entrou no estoque vai para a memória; a parte em aplicação direta é custo. A linha de memória mostra quanto foi comprado para o estoque no período.", estilo: "nota" }],
    [null, { v: "Previsões e contas canceladas não entram. Consumo e diesel entram pela data do uso nos dois regimes.", estilo: "nota" }],
  ];

  return [{
    nome: "Resultado",
    larguras: [10, 46, ...d.meses.map(() => 14), 16, 13],
    linhas: [
      [{ v: `Resultado gerencial — ${meta.cliente}`, estilo: "titulo" }],
      [{ v: `${ROTULO_REGIME[d.regime]} · ${rotuloMes(d.meses[0], true)} a ${rotuloMes(d.meses[n - 1], true)} · ${meta.filtro} · gerado em ${meta.geradoEm}`, estilo: "nota" }],
      [],
      cabecalho,
      ...corpo,
      ...notas,
    ],
  }];
}
