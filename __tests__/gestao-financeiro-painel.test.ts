/**
 * Tests: lib/gestao/financeiro-painel.ts — visão geral do Financeiro 2.0.
 *
 * O que se protege: (1) faixas de atraso sem buraco nem sobreposição; (2)
 * "este mês" compara com o mesmo trecho do mês passado, não com o mês
 * inteiro; (3) "para onde vai o dinheiro" soma o que a conta à mão soma e
 * nunca inventa "Outros"; (4) participação dos maiores fecha com o total.
 */

import {
  abertoNoPeriodo, baixadoNoPeriodo, faixasDeAtraso, filtrarPorContraparte, gastosPorGrupo, lerPeriodo, maioresContrapartes,
  mesAteHojeComparado, periodosComparados, textoVariacao, variacao, type TituloPainel,
} from "@/lib/gestao/financeiro-painel";

const HOJE = "2026-12-02";
let seq = 0;
const t = (o: Partial<TituloPainel>): TituloPainel => ({
  id: `t${++seq}`, tipo: "pagar", valor: 100, vencimento: HOJE, status: "aberto",
  data_baixa: null, valor_baixa: null, categoria_id: null, contraparte_nome: null, contraparte_doc: null, fornecedor_id: null, ...o,
});

describe("variação", () => {
  it("relativa à base; sem base não inventa percentual", () => {
    expect(variacao(110, 100)).toBeCloseTo(0.1);
    expect(variacao(50, 100)).toBeCloseTo(-0.5);
    expect(variacao(100, 0)).toBeNull();
    expect(textoVariacao(0.124)).toBe("+12%");
    expect(textoVariacao(-0.5)).toBe("−50%");
    expect(textoVariacao(null)).toBe("");
  });
});

describe("períodos", () => {
  it("este mês = 1º dia até hoje, contra o mesmo trecho do mês passado", () => {
    expect(mesAteHojeComparado(HOJE)).toEqual({
      atual: { inicio: "2026-12-01", fim: "2026-12-02" },
      anterior: { inicio: "2026-11-01", fim: "2026-11-02" },
    });
    // 31 de março compara com 1º–28 de fevereiro (não 3 de março).
    expect(mesAteHojeComparado("2027-03-31").anterior).toEqual({ inicio: "2027-02-01", fim: "2027-02-28" });
  });
  it("mês passado, 3 meses e 12 meses fechados contra o período anterior de mesmo tamanho", () => {
    expect(periodosComparados("anterior", HOJE)).toMatchObject({
      atual: { inicio: "2026-11-01", fim: "2026-11-30" }, anterior: { inicio: "2026-10-01", fim: "2026-10-31" }, rotulo: "nov/26",
    });
    expect(periodosComparados("trimestre", HOJE)).toMatchObject({
      atual: { inicio: "2026-09-01", fim: "2026-11-30" }, anterior: { inicio: "2026-06-01", fim: "2026-08-31" },
    });
    expect(periodosComparados("ano", HOJE)).toMatchObject({
      atual: { inicio: "2025-12-01", fim: "2026-11-30" }, anterior: { inicio: "2024-12-01", fim: "2025-11-30" },
    });
    expect(lerPeriodo("xyz")).toBe("anterior");
    expect(lerPeriodo("mes")).toBe("mes");
  });
});

describe("pago, recebido e em aberto", () => {
  const ts = [
    t({ status: "pago", data_baixa: "2026-12-01", valor: 100, valor_baixa: 110 }),
    t({ status: "pago", data_baixa: "2026-11-30", valor: 999 }),
    t({ tipo: "receber", status: "pago", data_baixa: "2026-12-02", valor: 500 }),
    t({ status: "aberto", vencimento: "2026-12-20", valor: 300 }),
    t({ status: "previsto", vencimento: "2026-12-20", valor: 777 }),
  ];
  it("baixado pela data da baixa e valor baixado; em aberto pelo vencimento, sem previsão", () => {
    const p = { inicio: "2026-12-01", fim: "2026-12-31" };
    expect(baixadoNoPeriodo(ts, "pagar", p)).toEqual({ total: 110, qtd: 1 });
    expect(baixadoNoPeriodo(ts, "receber", p)).toEqual({ total: 500, qtd: 1 });
    expect(abertoNoPeriodo(ts, "pagar", p)).toEqual({ total: 300, qtd: 1 });
  });
});

describe("atrasos por faixa", () => {
  it("cada conta em aberto cai em exatamente uma faixa; pagas e previsões ficam fora", () => {
    const ts = [
      t({ vencimento: "2026-12-02", valor: 1 }),   // hoje: a vencer
      t({ vencimento: "2026-12-01", valor: 2 }),   // 1 dia
      t({ vencimento: "2026-11-02", valor: 4 }),   // 30 dias
      t({ vencimento: "2026-11-01", valor: 8 }),   // 31 dias
      t({ vencimento: "2026-09-03", valor: 16 }),  // 90 dias
      t({ vencimento: "2026-09-02", valor: 32 }),  // 91 dias
      t({ vencimento: "2026-01-01", valor: 64 }),  // muito antigo
      t({ tipo: "receber", vencimento: "2026-11-20", valor: 128 }),
      t({ vencimento: "2026-11-20", valor: 256, status: "pago", data_baixa: "2026-11-21" }),
      t({ vencimento: "2026-11-20", valor: 512, status: "previsto" }),
    ];
    const f = faixasDeAtraso(ts, HOJE);
    expect(f.pagar.map((x) => [x.chave, x.qtd, x.total])).toEqual([
      ["a-vencer", 1, 1], ["1-30", 2, 6], ["31-60", 1, 8], ["61-90", 1, 16], ["90+", 2, 96],
    ]);
    expect(f.receber.find((x) => x.chave === "1-30")).toMatchObject({ qtd: 1, total: 128 });
    expect(f.pagar.find((x) => x.chave === "1-30")).toMatchObject({ de: "2026-11-02", ate: "2026-12-01" });
    expect(f.pagar.find((x) => x.chave === "90+")).toMatchObject({ de: null, ate: "2026-09-02" });
  });
});

describe("para onde vai o dinheiro", () => {
  const cats = [
    { id: "adu", nome: "Adubos", grupo: "Insumos agrícolas", ordem: 110 },
    { id: "def", nome: "Defensivos", grupo: "Insumos agrícolas", ordem: 130 },
    { id: "sal", nome: "Salários", grupo: "Mão de obra", ordem: 510 },
  ];
  const nov = { inicio: "2026-11-01", fim: "2026-11-30" };
  const out = { inicio: "2026-10-01", fim: "2026-10-31" };
  const ts = [
    t({ categoria_id: "adu", vencimento: "2026-11-10", valor: 1_000, status: "pago", data_baixa: "2026-11-10" }),
    t({ categoria_id: "adu", vencimento: "2026-11-20", valor: 500 }),
    t({ categoria_id: "def", vencimento: "2026-11-15", valor: 2_000 }),
    t({ categoria_id: "sal", vencimento: "2026-11-05", valor: 800 }),
    t({ categoria_id: "sal", vencimento: "2026-10-05", valor: 1_000, status: "pago", data_baixa: "2026-10-05" }),
    t({ categoria_id: null, vencimento: "2026-11-08", valor: 300 }),
    t({ categoria_id: "def", vencimento: "2026-11-15", valor: 9_999, status: "previsto" }),
    t({ categoria_id: "def", vencimento: "2026-11-15", valor: 9_999, status: "cancelado" }),
    t({ tipo: "receber", categoria_id: "adu", vencimento: "2026-11-15", valor: 9_999 }),
  ];
  it("grupos e categorias do período, com o anterior ao lado; sem categoria à parte", () => {
    const r = gastosPorGrupo(ts, cats, nov, out);
    expect(r.total).toBe(4_600);
    expect(r.totalAnterior).toBe(1_000);
    expect(r.grupos.map((g) => [g.grupo, g.valor, g.anterior])).toEqual([
      ["Insumos agrícolas", 3_500, 0],
      ["Mão de obra", 800, 1_000],
    ]);
    expect(r.grupos[0].categorias.map((c) => [c.nome, c.valor])).toEqual([["Defensivos", 2_000], ["Adubos", 1_500]]);
    expect(r.grupos[1].variacao).toBeCloseTo(-0.2);
    expect(r.grupos[0].variacao).toBeNull();
    expect(r.semCategoria).toMatchObject({ nome: "Sem categoria", valor: 300 });
  });
  it("nenhum grupo chamado Outros", () => {
    const r = gastosPorGrupo(ts, cats, nov, out);
    expect(r.grupos.some((g) => /outros/i.test(g.grupo))).toBe(false);
  });
});

describe("maiores fornecedores e clientes", () => {
  const nov = { inicio: "2026-11-01", fim: "2026-11-30" };
  const ts = [
    t({ contraparte_nome: "Agro Insumos", contraparte_doc: "12.345.678/0001-90", vencimento: "2026-11-10", valor: 600 }),
    t({ contraparte_nome: "Agro Insumos", vencimento: "2026-11-12", valor: 400 }), // só nome: cai no CNPJ de mesmo nome
    t({ contraparte_nome: "Posto Boa Vista", vencimento: "2026-11-12", valor: 300 }),
    t({ contraparte_nome: "Veterinária Sul", vencimento: "2026-11-15", valor: 200 }),
    t({ contraparte_nome: null, vencimento: "2026-11-15", valor: 100 }),
    t({ contraparte_nome: "Fora do período", vencimento: "2026-10-15", valor: 9_999 }),
  ];
  it("top n com participação; o resto vira 'demais' só em número", () => {
    const r = maioresContrapartes(ts, "pagar", nov, 2);
    expect(r.total).toBe(1_600);
    expect(r.itens.map((c) => [c.nome, c.total, Math.round(c.pct * 1000) / 10])).toEqual([
      ["Agro Insumos", 1_000, 62.5],
      ["Posto Boa Vista", 300, 18.8],
    ]);
    expect(r.itens[0].documento).toBe("12345678000190");
    expect(r.demais).toBe(300);
    expect(r.qtdDemais).toBe(2);
  });
  it("a lista filtrada pela chave traz as mesmas contas que somaram no ranking", () => {
    const recorte = ts.filter((x) => x.vencimento >= nov.inicio && x.vencimento <= nov.fim);
    const r = maioresContrapartes(recorte, "pagar", nov, 5);
    const lista = filtrarPorContraparte(recorte, r.itens[0].chave);
    expect(lista.reduce((s, x) => s + Number(x.valor), 0)).toBe(r.itens[0].total);
  });
});
