/**
 * Tests: lib/gestao/demonstrativo.ts — resultado gerencial (Financeiro 2.0).
 *
 * O que se protege: (1) compra para o estoque NUNCA é custo (só memória); o
 * custo entra pelo consumo e pelo diesel; (2) caixa usa a baixa, competência
 * o vencimento; previsão e cancelada nunca entram; (3) as linhas fecham
 * (grupo = Σ categorias, seção = Σ grupos, resultados = diferenças); (4) os
 * códigos vêm do cadastro e não mudam com o mês; (5) a planilha traz
 * fórmulas vivas com o mesmo valor da tela.
 */

import {
  codigosDasCategorias, linhaDe, mesesAte, montarDemonstrativo, periodoDosMeses, planilhaDoDemonstrativo,
  type CategoriaDemo, type TituloDemo,
} from "@/lib/gestao/demonstrativo";
import { gerarXlsx, type CelulaRica } from "@/lib/planilha/xlsx-writer";

const CATS: CategoriaDemo[] = [
  { id: "adu", grupo: "Insumos agrícolas", nome: "Adubos", tipo: "despesa", ordem: 110 },
  { id: "def", grupo: "Insumos agrícolas", nome: "Defensivos", tipo: "despesa", ordem: 130 },
  { id: "rac", grupo: "Insumos pecuários", nome: "Rações", tipo: "despesa", ordem: 220 },
  { id: "die", grupo: "Combustíveis", nome: "Diesel", tipo: "despesa", ordem: 310 },
  { id: "sal", grupo: "Mão de obra", nome: "Salários", tipo: "despesa", ordem: 510 },
  { id: "jur", grupo: "Financeiro", nome: "Juros", tipo: "financeiro", ordem: 810 },
  { id: "maq", grupo: "Investimentos", nome: "Máquinas", tipo: "investimento", ordem: 910 },
  { id: "gado", grupo: "Receitas", nome: "Venda de gado", tipo: "receita", ordem: 1010 },
  { id: "grao", grupo: "Receitas", nome: "Venda de grãos", tipo: "receita", ordem: 1020 },
];

let seq = 0;
const t = (o: Partial<TituloDemo>): TituloDemo => ({
  id: `t${++seq}`, tipo: "pagar", valor: 100, vencimento: "2026-11-10", status: "aberto",
  data_baixa: null, valor_baixa: null, natureza: "custo", categoria_id: null, centro_custo_id: null, ...o,
});

const MESES = ["2026-10", "2026-11"];
const TITULOS: TituloDemo[] = [
  t({ tipo: "receber", categoria_id: "gado", vencimento: "2026-10-20", valor: 10_000, status: "pago", data_baixa: "2026-11-03", valor_baixa: 10_000, centro_custo_id: "boi" }),
  t({ tipo: "receber", categoria_id: null, vencimento: "2026-11-15", valor: 2_000, centro_custo_id: "soja" }),
  t({ categoria_id: "adu", vencimento: "2026-11-05", valor: 3_000, status: "pago", data_baixa: "2026-11-06", valor_baixa: 3_050, centro_custo_id: "soja" }),
  t({ categoria_id: "def", vencimento: "2026-11-25", valor: 1_000, centro_custo_id: "soja" }),
  t({ categoria_id: "sal", vencimento: "2026-10-05", valor: 1_500, status: "pago", data_baixa: "2026-10-05" }),
  t({ categoria_id: null, vencimento: "2026-11-08", valor: 400 }),                                  // de nota, sem categoria
  t({ categoria_id: "die", natureza: "estoque", vencimento: "2026-10-30", valor: 5_000 }),          // compra de diesel: NÃO é custo
  t({ categoria_id: "maq", natureza: "investimento", vencimento: "2026-11-20", valor: 8_000 }),
  t({ categoria_id: "jur", natureza: "financeiro", vencimento: "2026-11-30", valor: 120, status: "pago", data_baixa: "2026-12-01" }),
  t({ categoria_id: "adu", vencimento: "2026-11-05", valor: 9_999, status: "previsto" }),
  t({ categoria_id: "adu", vencimento: "2026-11-05", valor: 9_999, status: "cancelado" }),
  t({ categoria_id: "adu", vencimento: "2026-09-05", valor: 9_999 }),                               // fora do período
];
const CONSUMOS = [
  { data: "2026-11-12", custo: 700, categoriaId: "rac", centroId: "boi" },
  { data: "2026-10-02", custo: 50, categoriaId: null, centroId: null },
];
const DIESEL = [
  { data: "2026-10-15", custo: 1_200, centroId: "soja" },
  { data: "2026-11-15", custo: 800, centroId: "boi" },
];

describe("meses", () => {
  it("os n meses que terminam no mês dado; no máximo 12", () => {
    expect(mesesAte("2026-12-02", 3)).toEqual(["2026-10", "2026-11", "2026-12"]);
    expect(mesesAte("2027-01", 2)).toEqual(["2026-12", "2027-01"]);
    expect(mesesAte("2026-12", 40)).toHaveLength(12);
    expect(periodoDosMeses(["2026-10", "2026-11"])).toEqual({ inicio: "2026-10-01", fim: "2026-11-30" });
  });
});

describe("códigos do cadastro", () => {
  it("custos com grupo (2.g.c); receitas, investimentos e financeiro sem grupo", () => {
    const c = codigosDasCategorias(CATS);
    expect(c.grupo.get("Insumos agrícolas")).toBe("2.1");
    expect(c.categoria.get("def")).toBe("2.1.2");
    expect(c.categoria.get("sal")).toBe("2.4.1");
    expect(c.categoria.get("gado")).toBe("1.1");
    expect(c.categoria.get("maq")).toBe("3.1");
    expect(c.categoria.get("jur")).toBe("4.1");
  });
});

describe("competência", () => {
  const d = montarDemonstrativo({ titulos: TITULOS, categorias: CATS, consumos: CONSUMOS, diesel: DIESEL, meses: MESES, regime: "competencia" });
  const v = (id: string) => linhaDe(d, id)!.valores;

  it("receitas pelo vencimento, com e sem categoria", () => {
    expect(v("receitas")).toEqual([10_000, 2_000]);
    expect(v("receitas:gado")).toEqual([10_000, 0]);
    expect(linhaDe(d, "receitas:sem")!.rotulo).toBe("Receitas sem categoria");
    expect(d.receitaTotal).toBe(12_000);
  });
  it("custos = contas de natureza custo + consumo do estoque + diesel; compra de estoque fica na memória", () => {
    expect(v("custos:adu")).toEqual([0, 3_000]);
    expect(v("custos:g:Insumos agrícolas")).toEqual([0, 4_000]);
    expect(v("custos:sem")).toEqual([0, 400]);
    expect(v("custos:consumo:diesel")).toEqual([1_200, 800]);
    expect(v("custos:consumo:rac")).toEqual([0, 700]);
    expect(v("custos:consumo")).toEqual([1_250, 1_500]);
    expect(v("custos")).toEqual([1_500 + 1_250, 4_000 + 400 + 1_500]);
    expect(v("memoria:estoque")).toEqual([5_000, 0]);
    expect(d.linhas.some((l) => l.id === "custos:die")).toBe(false);
  });
  it("resultados fecham: operacional = receitas − custos; período = operacional − investimentos − financeiro", () => {
    expect(v("resultado-operacional")).toEqual([10_000 - 2_750, 2_000 - 5_900]);
    expect(v("investimentos")).toEqual([0, 8_000]);
    expect(v("financeiro")).toEqual([0, 120]);
    expect(v("resultado-periodo")).toEqual([7_250, -3_900 - 8_000 - 120]);
    expect(linhaDe(d, "resultado-periodo")!.total).toBe(7_250 - 12_020);
  });
  it("% da receita sobre o total do período", () => {
    expect(linhaDe(d, "custos")!.pctReceita).toBeCloseTo(8_650 / 12_000);
    expect(linhaDe(d, "receitas")!.pctReceita).toBe(1);
  });
  it("previsão, cancelada e fora do período não entram", () => {
    expect(linhaDe(d, "custos:adu")!.total).toBe(3_000);
  });
});

describe("caixa", () => {
  const d = montarDemonstrativo({ titulos: TITULOS, categorias: CATS, consumos: CONSUMOS, diesel: DIESEL, meses: MESES, regime: "caixa" });
  it("pela data e pelo valor da baixa; em aberto não entra; consumo pela data do uso", () => {
    expect(linhaDe(d, "receitas")!.valores).toEqual([0, 10_000]);
    expect(linhaDe(d, "custos:adu")!.valores).toEqual([0, 3_050]);
    expect(linhaDe(d, "custos:sal")!.valores).toEqual([1_500, 0]);
    expect(linhaDe(d, "custos:def")).toBeUndefined();
    expect(linhaDe(d, "financeiro")!.valores).toEqual([0, 0]); // juros baixados em dezembro
    expect(linhaDe(d, "custos:consumo:diesel")!.valores).toEqual([1_200, 800]);
  });
});

describe("filtro por centro", () => {
  it("só entra o que tem centro dentro do filtro (sem centro fica de fora)", () => {
    const d = montarDemonstrativo({
      titulos: TITULOS, categorias: CATS, consumos: CONSUMOS, diesel: DIESEL, meses: MESES, regime: "competencia", centros: new Set(["soja"]),
    });
    expect(linhaDe(d, "receitas")!.valores).toEqual([0, 2_000]);
    expect(linhaDe(d, "custos")!.valores).toEqual([1_200, 4_000]);
    expect(linhaDe(d, "custos:sem")).toBeUndefined();
  });
});

describe("vazio", () => {
  it("sem nada no período, as seções existem e o demonstrativo diz que está vazio", () => {
    const d = montarDemonstrativo({ titulos: [], categorias: CATS, meses: MESES, regime: "competencia" });
    expect(d.vazio).toBe(true);
    expect(d.linhas.map((l) => l.id)).toEqual([
      "receitas", "custos", "resultado-operacional", "investimentos", "financeiro", "resultado-periodo", "memoria:estoque",
    ]);
    expect(d.linhas.every((l) => l.pctReceita === null)).toBe(true);
  });
});

describe("planilha", () => {
  const d = montarDemonstrativo({ titulos: TITULOS, categorias: CATS, consumos: CONSUMOS, diesel: DIESEL, meses: MESES, regime: "competencia" });
  const [aba] = planilhaDoDemonstrativo(d, { cliente: "Fazenda Teste", filtro: "Todos os centros", geradoEm: "02/12/2026" });
  const PRIMEIRA = 5;
  const linhaPlanilha = (id: string) => aba.linhas[PRIMEIRA - 1 + d.linhas.findIndex((l) => l.id === id)];
  const rica = (c: unknown) => c as CelulaRica;

  it("grupo soma as categorias logo abaixo; seção soma os grupos; total soma os meses", () => {
    const iGrupo = d.linhas.findIndex((l) => l.id === "custos:g:Insumos agrícolas") + PRIMEIRA;
    expect(rica(linhaPlanilha("custos:g:Insumos agrícolas")[2]).f).toBe(`SUM(C${iGrupo + 1}:C${iGrupo + 2})`);
    expect(rica(linhaPlanilha("custos")[3]).f).toMatch(/^SUM\(D\d+(,D\d+)+\)$/);
    const iRec = d.linhas.findIndex((l) => l.id === "receitas") + PRIMEIRA;
    expect(rica(linhaPlanilha("receitas")[4]).f).toBe(`SUM(C${iRec}:D${iRec})`);
  });
  it("resultados são diferenças entre as linhas; % da receita referencia o total da receita", () => {
    const iRec = d.linhas.findIndex((l) => l.id === "receitas") + PRIMEIRA;
    const iCus = d.linhas.findIndex((l) => l.id === "custos") + PRIMEIRA;
    expect(rica(linhaPlanilha("resultado-operacional")[2]).f).toBe(`C${iRec}-C${iCus}`);
    expect(rica(linhaPlanilha("resultado-periodo")[2]).f).toMatch(/^C\d+-C\d+-C\d+$/);
    expect(rica(linhaPlanilha("custos")[5]).f).toBe(`IF($E$${iRec}=0,"",E${iCus}/$E$${iRec}*100)`);
    expect(rica(linhaPlanilha("custos")[5]).v).toBe(72.1);
  });
  it("valor em cache igual ao da tela e arquivo válido", () => {
    expect(rica(linhaPlanilha("resultado-periodo")[4]).v).toBe(linhaDe(d, "resultado-periodo")!.total);
    expect(() => gerarXlsx([aba])).not.toThrow();
  });
});
