/**
 * Tests: coerência de números do Agraas Gestão (simulação de 04/12/2026).
 *
 * O que se protege, item a item:
 * 1. O diesel da NF-e que a produção grava só na tabela anterior (fiscal_notes,
 *    FISCAL_WRITE_MODE = legacy) chega em Máquinas, sem contar a mesma nota
 *    duas vezes; o saldo de Máquinas fecha com o da Conferência do tanque.
 * 2. A compra que entrou no estoque não é custo; o custo é a saída (consumo).
 *    A parte da nota em aplicação direta continua custo na compra (nota mista).
 * 3. O mesmo mês dá o mesmo custo, receita, margem e diesel em Início,
 *    Atividades, Fechamento, Resultado e Máquinas (dezembro da conta demo).
 * 4. "Nota a conferir" tem um critério só (Início, Fechamento, Estoque, Notas):
 *    a compra com todos os itens no estoque está conferida.
 * 5. As contas bancárias aparecem mesmo sem a migration 186 (sem saldo).
 * 6. "Classificar" uma conta que veio de nota: categoria e centro do próprio
 *    cliente, categoria que serve para o tipo da conta.
 * 7. Pacote do contador: a compra por XML gravada na tabela anterior entra nas
 *    compras do mês, com a direção do lado do cliente.
 * 8. Detalhe da nota da tabela anterior: compra (não "venda") e o ICMS
 *    monofásico do diesel.
 */

jest.mock("@/lib/supabase-server", () => ({ createSupabaseServerClient: jest.fn() }));
jest.mock("next/navigation", () => ({ redirect: jest.fn(), notFound: jest.fn() }));

import { comprasDieselDasNotas, estoqueTeorico, precoMedioPonderado, type ItemNotaDiesel } from "@/lib/gestao/diesel";
import { ajustesDoTanque } from "@/lib/gestao/estoque";
import {
  arred, custoDoAbastecimento, papelDoMovimento, parteDoTitulo, partesDasNotas, resultadoPorCentro, valorDiesel,
  type AbastecimentoRow, type CentroRow, type ParteNota, type TituloRow,
} from "@/lib/gestao/resultado";
import { custoDe, type Abastecimento } from "@/lib/gestao/diesel";
import { notaAConferir, statusConferida, statusPendente, type SituacaoNota } from "@/lib/gestao/estoque-entrada";
import { situacaoDaNota } from "@/app/gestao/(app)/notas/dados";
import { saldoDasContas, type ContaBancaria } from "@/lib/gestao/caixa-projecao";
import { categoriaServeParaConta, naturezaAoClassificar, validarClassificacao } from "@/lib/gestao/financeiro-visoes";
import { direcaoParaCliente } from "@/lib/gestao/estoque-entrada";
import { unificarNotas, type LinhaNotaAnterior, type LinhaNotaPrincipal } from "@/lib/gestao/pacote-contador";
import { parseNfeHeader, parseNfeItems, totaisDeImpostos } from "@/lib/fiscal/nfe-parser";
import { linhaDe, montarDemonstrativo, type CategoriaDemo, type TituloDemo } from "@/lib/gestao/demonstrativo";

/* ───────────── 1. Diesel das duas tabelas fiscais ───────────── */

const CHAVE_18731 = "52261199999999000199550010000187311000187310";
const item = (o: Partial<ItemNotaDiesel> & Pick<ItemNotaDiesel, "notaId" | "tabela">): ItemNotaDiesel => ({
  chave: null, numero: null, data: "2026-11-10", status: "reviewed", direcaoGravada: null,
  emitenteDoc: "99999999000199", destinatarioDoc: null, ncm: "27101921", cfop: "5656",
  descricao: "OLEO DIESEL B S10", quantidade: 1000, unidade: "L", unitario: 6, total: 6000, ...o,
});

// Como na conta demo em 04/12/2026: duas notas na principal e a NF 18975 só na anterior.
const ITENS: ItemNotaDiesel[] = [
  item({ notaId: "inv-18452", tabela: "principal", numero: "18452", data: "2026-09-30", direcaoGravada: "entrada", quantidade: 4800, unitario: 6.09, total: 29232 }),
  item({ notaId: "inv-18731", tabela: "principal", numero: "18731", chave: CHAVE_18731, data: "2026-11-10", direcaoGravada: "entrada", quantidade: 3000, unitario: 6.29, total: 18870 }),
  item({ notaId: "fn-18975", tabela: "anterior", numero: "18975", status: "pendente", data: "2026-11-25", quantidade: "3000.0000", unitario: "6.19", total: "18570.00" }),
];

describe("1. compras de diesel nas duas tabelas fiscais", () => {
  it("a nota que só está na tabela anterior entra: 10.800 L como na Conferência do tanque", () => {
    const c = comprasDieselDasNotas(ITENS);
    expect(c.map((x) => x.litros)).toEqual([4800, 3000, 3000]);
    expect(c.reduce((s, x) => s + x.litros, 0)).toBe(10_800);
    // Preço médio com a nota de R$ 6,19: (29.232 + 18.870 + 18.570) ÷ 10.800.
    expect(precoMedioPonderado(c)).toBeCloseTo(66_672 / 10_800, 6);
    expect(c[2]).toEqual({ data: "2026-11-25", litros: 3000, valor: 18_570 });
  });

  it("a mesma nota nas duas tabelas conta uma vez (mesmo id no modo dual, ou mesma chave)", () => {
    const c = comprasDieselDasNotas([
      ...ITENS,
      item({ notaId: "inv-18452", tabela: "anterior", numero: "18452", quantidade: 4800, total: 29232 }),
      item({ notaId: "fn-copia-18731", tabela: "anterior", numero: "18731", chave: CHAVE_18731, quantidade: 3000, total: 18870 }),
    ]);
    expect(c.reduce((s, x) => s + x.litros, 0)).toBe(10_800);
  });

  it("decide a compra pelo lado do cliente: CFOP de saída do posto é compra; venda e nota com erro ficam fora", () => {
    const c = comprasDieselDasNotas([
      item({ notaId: "a", tabela: "anterior", numero: "1", cfop: "5656" }),
      item({ notaId: "b", tabela: "principal", numero: "VENDA-BACKFILL-x", direcaoGravada: "saida" }),
      item({ notaId: "c", tabela: "anterior", numero: "3", status: "erro" }),
      item({ notaId: "d", tabela: "principal", numero: "4", status: "rejected" }),
      item({ notaId: "e", tabela: "anterior", numero: "5", ncm: "27101932", descricao: "LUBRIFICANTE MOTOR DIESEL" }),
      item({ notaId: "f", tabela: "anterior", numero: "6", unidade: "UN" }),
    ]);
    expect(c).toHaveLength(1);
    expect(c[0].litros).toBe(1000);
  });
});

describe("1. saldo de Máquinas = saldo da Conferência do tanque", () => {
  it("ajustes do tanque: régua, entrada sem nota e saída manual; nota e abastecimento ficam de fora", () => {
    const aj = ajustesDoTanque([
      { quantidade: 4800, destinoTipo: "entrada", movementType: "entry", referenciaTabela: "fiscal_invoices" },
      { quantidade: 3000, destinoTipo: "entrada", movementType: "entry", referenciaTabela: "fiscal_notes" },
      { quantidade: 200, destinoTipo: "abastecimento", movementType: "application", referenciaTabela: "abastecimentos" },
      { quantidade: 18, destinoTipo: "ajuste", movementType: "adjustment", referenciaTabela: null },
      { quantidade: 50, destinoTipo: "entrada", movementType: "adjustment", referenciaTabela: null },
      { quantidade: 10, destinoTipo: "consumo", movementType: "application", referenciaTabela: null },
    ]);
    expect(aj).toBe(-18 + 50 - 10);
  });

  it("demo de 04/12: 10.800 comprados − 7.127 abastecidos − 18 da régua = 3.655 L, o mesmo do tanque", () => {
    const compras = comprasDieselDasNotas(ITENS);
    const abastecido = [{ maquina_id: "m", data: "2026-12-03", litros: 7127, preco_litro: null, medidor_leitura: null }];
    const e = estoqueTeorico(compras, abastecido, ajustesDoTanque([{ quantidade: 18, destinoTipo: "ajuste", movementType: "adjustment" }]));
    expect(e).toEqual({ comprado: 10_800, abastecido: 7127, ajustes: -18, saldo: 3655 });
  });
});

/* ───────────── 2. Compra que entrou no estoque não é custo ───────────── */

// Movimentos gravados na entrada das notas da demo (dar_entrada_nota): custo_total de cada item.
const MOVS_NOTAS = [
  // NF 3361 (vacinas e vermífugo): tudo no almoxarifado.
  ...[876, 324, 304, 920].map((v) => ({ notaId: "n3361", destinoTipo: "entrada", movementType: "entry", custoTotal: v })),
  // NF 5520 (peças): três itens no almoxarifado e o filtro de ar direto na máquina.
  ...[1167, 498, "359.60"].map((v) => ({ notaId: "n5520", destinoTipo: "entrada", movementType: "entry", custoTotal: v })),
  { notaId: "n5520", destinoTipo: "manutencao", movementType: "application", custoTotal: 312 },
  // Diesel aplicado direto numa máquina (não passou pelo tanque).
  { notaId: "nDieselDireto", destinoTipo: "abastecimento", movementType: "application", custoTotal: 6000 },
  // Entrada antiga da controladoria: sem custo gravado, vale quantidade × custo do lote.
  { notaId: "nControladoria", destinoTipo: null, movementType: "entry", custoTotal: null, quantidade: 10, custoUnitLote: 50 },
];
const TOTAIS = new Map([["n3361", 2424], ["n5520", 2336.6], ["nDieselDireto", 6000], ["nControladoria", 800]]);
const PARTES = partesDasNotas(MOVS_NOTAS, TOTAIS);

describe("2. quanto de cada nota entrou no estoque", () => {
  it("soma entradas (estoque) e aplicações diretas (direto) pelo custo gravado; sem custo, quantidade × lote", () => {
    expect(PARTES.get("n3361")).toEqual({ total: 2424, estoque: 2424, direto: 0 });
    expect(PARTES.get("n5520")).toEqual({ total: 2336.6, estoque: 2024.6, direto: 312 });
    expect(PARTES.get("nDieselDireto")).toEqual({ total: 6000, estoque: 0, direto: 6000 });
    expect(PARTES.get("nControladoria")).toEqual({ total: 800, estoque: 500, direto: 0 });
  });

  it("conta da nota toda no estoque: nada é custo, tudo vai para a memória", () => {
    expect(parteDoTitulo({ tipo: "pagar", natureza: "custo", fiscal_note_id: "n3361" }, 2424, PARTES)).toEqual({ custo: 0, estoque: 2424 });
  });

  it("nota mista: cada parcela leva a mesma fração; a soma do custo é a aplicação direta", () => {
    const p1 = parteDoTitulo({ tipo: "pagar", natureza: "custo", fiscal_note_id: "n5520" }, 1168.3, PARTES);
    const p2 = parteDoTitulo({ tipo: "pagar", natureza: "custo", fiscal_note_id: "n5520" }, 1168.3, PARTES);
    expect(p1).toEqual({ custo: 156, estoque: 1012.3 });
    expect(p1.custo + p2.custo).toBe(312);
  });

  it("frete ou item ainda não conferido continuam custo (só sai o que entrou no estoque)", () => {
    const partes = new Map<string, ParteNota>([["nf", { total: 1100, estoque: 1000, direto: 0 }]]);
    expect(parteDoTitulo({ tipo: "pagar", fiscal_invoice_id: "nf" }, 1100, partes)).toEqual({ custo: 100, estoque: 1000 });
  });

  it("diesel (natureza estoque): fora do custo, menos a parte aplicada direto na máquina", () => {
    expect(parteDoTitulo({ tipo: "pagar", natureza: "estoque", fiscal_note_id: "nTanque" }, 18_570, PARTES)).toEqual({ custo: 0, estoque: 18_570 });
    expect(parteDoTitulo({ tipo: "pagar", natureza: "estoque", fiscal_note_id: "nDieselDireto" }, 6000, PARTES)).toEqual({ custo: 6000, estoque: 0 });
  });

  it("sem nota, sem entrada no estoque, receita ou investimento: como antes", () => {
    expect(parteDoTitulo({ tipo: "pagar", natureza: "custo" }, 15_350, PARTES)).toEqual({ custo: 15_350, estoque: 0 });
    expect(parteDoTitulo({ tipo: "pagar", natureza: "custo", fiscal_note_id: "n12345" }, 1960, PARTES)).toEqual({ custo: 1960, estoque: 0 });
    expect(parteDoTitulo({ tipo: "receber", fiscal_note_id: "n3361" }, 500, PARTES)).toEqual({ custo: 500, estoque: 0 });
    expect(parteDoTitulo({ tipo: "pagar", natureza: "investimento", fiscal_note_id: "n3361" }, 900, PARTES)).toEqual({ custo: 900, estoque: 0 });
    expect(parteDoTitulo({ tipo: "pagar", natureza: "custo", fiscal_note_id: "n3361" }, 2424, null)).toEqual({ custo: 2424, estoque: 0 });
  });
});

describe("2. que movimento de estoque é custo", () => {
  it("consumo e ajuste com custo contam; entrada, abastecimento e aplicação direta da nota não (já contam em outro lugar)", () => {
    expect(papelDoMovimento({ destinoTipo: "consumo", movementType: "application", custoTotal: 2424 })).toBe("consumo");
    expect(papelDoMovimento({ destinoTipo: "ajuste", movementType: "adjustment", custoTotal: "111.94" })).toBe("consumo");
    expect(papelDoMovimento({ destinoTipo: "abastecimento", movementType: "application", referenciaTabela: "abastecimentos", custoTotal: 1253.59 })).toBe("abastecimento");
    expect(papelDoMovimento({ destinoTipo: "manutencao", movementType: "application", referenciaTabela: "fiscal_notes", custoTotal: 312 })).toBe("nota");
    expect(papelDoMovimento({ destinoTipo: "entrada", movementType: "entry", referenciaTabela: "fiscal_notes", custoTotal: 4040 })).toBeNull();
    expect(papelDoMovimento({ destinoTipo: null, movementType: "entry", custoTotal: null })).toBeNull();
    expect(papelDoMovimento({ destinoTipo: "consumo", movementType: "application", custoTotal: 0 })).toBeNull();
  });
});

describe("2. resultado: o insumo entra uma vez (na saída)", () => {
  const CATS: CategoriaDemo[] = [
    { id: "san", grupo: "Insumos pecuários", nome: "Sanidade", tipo: "despesa", ordem: 230 },
    { id: "nut", grupo: "Insumos pecuários", nome: "Nutrição", tipo: "despesa", ordem: 220 },
    { id: "pec", grupo: "Máquinas", nome: "Peças e manutenção", tipo: "despesa", ordem: 320 },
    { id: "fol", grupo: "Mão de obra", nome: "Salários", tipo: "despesa", ordem: 510 },
  ];
  const t = (o: Partial<TituloDemo> & Pick<TituloDemo, "id">): TituloDemo => ({
    tipo: "pagar", valor: 0, vencimento: "2026-12-10", status: "aberto", natureza: "custo", categoria_id: null, ...o,
  });
  const TITULOS = [
    t({ id: "3361", valor: 2424, vencimento: "2026-12-01", status: "pago", data_baixa: "2026-12-01", valor_baixa: 2424, categoria_id: "san", fiscal_note_id: "n3361" }),
    t({ id: "5520-1", valor: 1168.3, vencimento: "2026-12-20", categoria_id: "pec", fiscal_note_id: "n5520" }),
    t({ id: "12345-1", valor: 1960, vencimento: "2026-12-24", categoria_id: "nut", fiscal_note_id: "n12345" }),
    t({ id: "folha", valor: 15_350, vencimento: "2026-12-05", categoria_id: "fol" }),
  ];
  const CONSUMOS = [
    { data: "2026-12-01", custo: 2424, categoriaId: "nut", centroId: null },     // sal mineral (comprado em novembro)
    { data: "2026-12-03", custo: 367.92, categoriaId: "san", centroId: null },   // ivermectina da NF 3361
  ];
  const d = montarDemonstrativo({ titulos: TITULOS, categorias: CATS, consumos: CONSUMOS, meses: ["2026-12"], regime: "competencia", partesNotas: PARTES });

  it("a conta da nota que foi toda para o estoque sai do custo e vai para a memória", () => {
    expect(linhaDe(d, "custos:san")).toBeUndefined();
    expect(linhaDe(d, "custos:consumo:san")!.total).toBe(367.92);
  });
  it("nota mista: a aplicação direta fica no custo da conta; o resto vai para a memória", () => {
    expect(linhaDe(d, "custos:pec")!.total).toBe(156);
    expect(linhaDe(d, "memoria:estoque")!.total).toBe(2424 + 1012.3);
  });
  it("custo do mês = contas (parte custo) + consumo, sem o insumo duas vezes", () => {
    expect(linhaDe(d, "custos")!.total).toBe(156 + 1960 + 15_350 + 2424 + 367.92);
  });
  it("sem as partes (como antes), a mesma nota contava duas vezes", () => {
    const antes = montarDemonstrativo({ titulos: TITULOS, categorias: CATS, consumos: CONSUMOS, meses: ["2026-12"], regime: "competencia" });
    expect(linhaDe(antes, "custos")!.total - linhaDe(d, "custos")!.total).toBeCloseTo(2424 + 1012.3, 2);
  });
  it("caixa: a mesma fração vale sobre o valor baixado", () => {
    const c = montarDemonstrativo({ titulos: TITULOS, categorias: CATS, meses: ["2026-12"], regime: "caixa", partesNotas: PARTES });
    expect(linhaDe(c, "custos:san")).toBeUndefined();
    expect(linhaDe(c, "memoria:estoque")!.total).toBe(2424);
  });
});

/* ───────────── 3. O mesmo número em todas as telas ───────────── */

describe("3. custo de um abastecimento: regra única", () => {
  it("vale o custo da saída do tanque; sem saída, litros × preço; arredonda uma vez", () => {
    expect(custoDoAbastecimento({ litros: 200, preco_litro: 6.1669, custo_saida: 1253.59 })).toBe(1253.59);
    expect(custoDoAbastecimento({ litros: "181.00", preco_litro: "6.1669", custo_saida: null })).toBe(1116.21);
    expect(custoDoAbastecimento({ litros: 50, preco_litro: null })).toBeNull();
    expect(custoDoAbastecimento({ litros: 50, preco_litro: 6, custo_saida: 0 })).toBe(300);
    expect(valorDiesel({ litros: 50, preco_litro: null })).toBe(0);
  });
  it("Máquinas soma a mesma coisa; sem preço fica fora (sem estimativa)", () => {
    const abs: Abastecimento[] = [
      { maquina_id: "m", data: "2026-12-01", litros: 200, preco_litro: 6.1669, medidor_leitura: null, custo_saida: 1253.59 },
      { maquina_id: "m", data: "2026-12-02", litros: 30, preco_litro: null, medidor_leitura: null },
    ];
    expect(custoDe(abs)).toEqual({ litros: 230, custo: 1253.59, litrosSemPreco: 30, estimado: false });
  });
});

describe("3. dezembro da conta demo: o mesmo número em todas as telas", () => {
  const DEZ = { inicio: "2026-12-01", fim: "2026-12-31" };
  const centros: CentroRow[] = [
    { id: "cria", nome: "Cria — Nelore", tipo: "lote_animal", atividade: "bovino_corte", cultura: null, safra: null, area_ha: null, cabecas: 300 },
    { id: "soja", nome: "Soja 2026/27 — Talhão 1", tipo: "talhao", atividade: "graos", cultura: "Soja", safra: "2026/27", area_ha: 250, cabecas: null },
  ];
  const tit = (o: Partial<TituloRow> & Pick<TituloRow, "valor" | "vencimento">): TituloRow & { id: string } => ({
    id: String(Math.random()), tipo: "pagar", status: "aberto", data_baixa: null, valor_baixa: null, centro_custo_id: "cria", natureza: "custo", ...o,
  });
  // Contas de dezembro (vencimento), como estão no banco em 04/12/2026.
  const TITULOS = [
    tit({ valor: 2424, vencimento: "2026-12-01", status: "pago", data_baixa: "2026-12-01", valor_baixa: 2424, fiscal_note_id: "n3361" }),
    tit({ valor: 1160, vencimento: "2026-12-04", status: "pago", data_baixa: "2026-12-04", valor_baixa: 1160, fiscal_invoice_id: "nfe900003" }),
    tit({ valor: 1800, vencimento: "2026-12-05", status: "pago", data_baixa: "2026-12-04", valor_baixa: 1800 }),
    tit({ valor: 15_350, vencimento: "2026-12-05", status: "pago", data_baixa: "2026-12-04", valor_baixa: 15_350, centro_custo_id: null }),
    tit({ valor: 27_270, vencimento: "2026-12-07", fiscal_invoice_id: "n7720", centro_custo_id: "soja" }),
    tit({ valor: 6380, vencimento: "2026-12-08" }),
    tit({ valor: 1450, vencimento: "2026-12-10", centro_custo_id: null }),
    tit({ valor: 18_870, vencimento: "2026-12-10", natureza: "estoque", fiscal_invoice_id: "n18731" }),
    tit({ valor: 17_100, vencimento: "2026-12-15", natureza: "investimento" }),
    tit({ valor: 137_500, vencimento: "2026-12-15", centro_custo_id: "soja" }),
    tit({ valor: 7400, vencimento: "2026-12-18", centro_custo_id: null }),
    tit({ valor: 19_800, vencimento: "2026-12-21", centro_custo_id: "soja" }),
    tit({ valor: 1960, vencimento: "2026-12-24", fiscal_note_id: "n12345" }),
    tit({ valor: 9500, vencimento: "2026-12-25" }),
    tit({ valor: 9285, vencimento: "2026-12-26", natureza: "estoque", fiscal_note_id: "n18975" }),
    tit({ tipo: "receber", valor: 96_000, vencimento: "2026-12-15", centro_custo_id: "soja" }),
    tit({ tipo: "receber", valor: 103_500, vencimento: "2026-12-15" }),
    tit({ tipo: "receber", valor: 69_000, vencimento: "2026-12-28" }),
  ];
  const PARTES_DEZ = new Map<string, ParteNota>([
    ["n3361", { total: 2424, estoque: 2424, direto: 0 }],
    ["n7720", { total: 54_540, estoque: 54_540, direto: 0 }],
    ["n18731", { total: 18_870, estoque: 18_870, direto: 0 }],
    ["n18975", { total: 18_570, estoque: 18_570, direto: 0 }],
  ]);
  // Saídas do estoque com custo em dezembro (o filtro de ar da NF 5520 foi aplicação direta: está na conta da nota).
  const CONSUMOS = [2424, 1720, 121.6, 220.8, 367.92, 89.9, 124.5, 350.1, 111.94]
    .map((custo, i) => ({ data: `2026-12-0${1 + (i % 4)}`, custo, categoriaId: null, centroId: i < 6 ? "cria" : null }));
  // Abastecimentos de dezembro: preço gravado R$ 6,1669 e o custo da saída do tanque.
  const ABAST: Array<AbastecimentoRow & Abastecimento> = [
    [200, 1253.59], [181, 1125.62], [214, 1330.84], [81, 503.73],
  ].map(([litros, saida], i) => ({
    maquina_id: "m", data: `2026-12-0${1 + Math.min(i, 2)}`, litros, preco_litro: 6.1669, medidor_leitura: null,
    centro_custo_id: "cria", custo_saida: saida,
  }));

  // Atividades e Fechamento
  const r = resultadoPorCentro(centros, TITULOS, ABAST, DEZ, { consumos: CONSUMOS, partesNotas: PARTES_DEZ });
  // Resultado (competência)
  const d = montarDemonstrativo({
    titulos: TITULOS.map((t) => ({ ...t, valor: t.valor, natureza: t.natureza ?? null })), categorias: [],
    consumos: CONSUMOS, diesel: ABAST.map((a) => ({ data: a.data, custo: valorDiesel(a), centroId: a.centro_custo_id })),
    meses: ["2026-12"], regime: "competencia", partesNotas: PARTES_DEZ,
  });
  // Início e Fechamento (cartão Diesel) e Máquinas (Gasto no mês)
  const dieselInicio = ABAST.reduce((s, a) => s + valorDiesel(a), 0);
  const dieselMaquinas = custoDe(ABAST).custo;

  it("diesel: R$ 4.213,78 no Início, no Fechamento, em Máquinas, nas Atividades e no Resultado", () => {
    expect(Math.round(dieselInicio * 100) / 100).toBe(4213.78);
    expect(dieselMaquinas).toBe(4213.78);
    expect(r.linhas.reduce((s, l) => s + l.custoDiesel, 0) + r.semCentro.custoDiesel).toBeCloseTo(4213.78, 2);
    expect(linhaDe(d, "custos:consumo:diesel")!.total).toBe(4213.78);
  });
  it("custo, receita e margem: Atividades e Fechamento = Resultado operacional", () => {
    expect(r.total).toEqual({ custo: 212_044.54, receita: 268_500, margem: 56_455.46 });
    expect(linhaDe(d, "custos")!.total).toBe(r.total.custo);
    expect(linhaDe(d, "receitas")!.total).toBe(r.total.receita);
    expect(linhaDe(d, "resultado-operacional")!.total).toBe(r.total.margem);
  });
  it("o que foi para o estoque aparece só na memória do Resultado", () => {
    expect(linhaDe(d, "memoria:estoque")!.total).toBe(2424 + 27_270 + 18_870 + 9285);
    expect(linhaDe(d, "investimentos")!.total).toBe(17_100);
  });

  it("perda da conferência do tanque: linha própria (não 'sem centro'), total do mês igual", () => {
    const comAjuste = CONSUMOS.map((c) => (c.custo === 111.94 ? { ...c, ajuste: true } : c));
    const r2 = resultadoPorCentro(centros, TITULOS, ABAST, DEZ, { consumos: comAjuste, partesNotas: PARTES_DEZ });
    expect(r2.ajustes).toBe(111.94);
    expect(r2.semCentro.custoConsumo).toBe(arred(r.semCentro.custoConsumo - 111.94));
    expect(r2.total).toEqual(r.total);
    // Perda lançada num centro fica no centro (não vira "ajuste").
    const noCentro = comAjuste.map((c) => (c.custo === 111.94 ? { ...c, centroId: "cria" } : c));
    const r3 = resultadoPorCentro(centros, TITULOS, ABAST, DEZ, { consumos: noCentro, partesNotas: PARTES_DEZ });
    expect(r3.ajustes).toBe(0);
    expect(r3.total).toEqual(r.total);
  });
});

/* ───────────── 4. Nota a conferir: um critério só ───────────── */

describe("4. nota a conferir", () => {
  const JANELA = "2026-09-05"; // 90 dias antes de 04/12/2026
  const nota = (o: Partial<SituacaoNota>): SituacaoNota => ({
    origem: "legado", status: "pendente", compra: true, itens: 2, pendentes: 0, data: "2026-11-20", ...o,
  });
  // As notas da demo em 04/12/2026: cinco XML com tudo no estoque e a NF 12345 esperando de propósito.
  const DEMO: SituacaoNota[] = [
    nota({ data: "2026-11-20" }),                              // 8012: tudo no estoque, status ainda 'pendente'
    nota({ itens: 1, pendentes: 1, data: "2026-11-24" }),      // 12345: a conferir
    nota({ itens: 1, data: "2026-11-25" }),                    // 18975
    nota({ data: "2026-11-27" }),                              // 8047
    nota({ itens: 4, data: "2026-12-01" }),                    // 3361
    nota({ itens: 4, data: "2026-12-02" }),                    // 5520
    nota({ origem: "canonica", status: "reviewed", itens: 1, data: "2026-11-10" }),            // 18731
    nota({ origem: "canonica", status: "reviewed", pendentes: 2, data: "2026-06-10" }),        // 217: antiga, fora da janela
    nota({ origem: "canonica", status: "reviewed", compra: false, itens: 1, data: "2026-05-01" }), // venda antiga
  ];

  it("demo: Início, Fechamento e Estoque passam a dizer 1 (antes: 6 × 1)", () => {
    expect(DEMO.filter((n) => notaAConferir(n, JANELA))).toHaveLength(1);
    // O critério antigo do Início e do Fechamento: status pendente nas duas tabelas.
    expect(DEMO.filter((n) => statusPendente(n.origem, n.status))).toHaveLength(6);
  });

  it("compra com item fora do estoque: conta nos 90 dias, ou antes disso se o status ainda for pendente", () => {
    expect(notaAConferir(nota({ pendentes: 1, data: "2026-11-24" }), JANELA)).toBe(true);
    expect(notaAConferir(nota({ pendentes: 1, data: "2026-05-01" }), JANELA)).toBe(true);
    expect(notaAConferir(nota({ origem: "canonica", status: "reviewed", pendentes: 1, data: "2026-05-01" }), JANELA)).toBe(false);
    expect(notaAConferir(nota({ origem: "canonica", status: "reviewed", pendentes: 1, data: null }), JANELA)).toBe(true);
  });

  it("venda e nota sem itens: vale o status; rejeitada e arquivada nunca", () => {
    expect(notaAConferir(nota({ origem: "canonica", status: "pending_review", compra: false, itens: 1 }), JANELA)).toBe(true);
    expect(notaAConferir(nota({ status: "erro", itens: 0 }), JANELA)).toBe(true);
    expect(notaAConferir(nota({ status: "validada", itens: 0 }), JANELA)).toBe(false);
    expect(notaAConferir(nota({ origem: "canonica", status: "rejected", pendentes: 2 }), JANELA)).toBe(false);
    expect(notaAConferir(nota({ origem: "canonica", status: "archived", compra: false }), JANELA)).toBe(false);
  });

  it("status de 'conferida' válido pela CHECK de cada tabela", () => {
    expect(statusConferida("legado")).toBe("validada");
    expect(statusConferida("canonica")).toBe("reviewed");
    expect(statusPendente("legado", "erro")).toBe(true);
    expect(statusPendente("canonica", "pendente")).toBe(false);
  });

  it("lista de notas: compra toda no estoque aparece Conferida, mesmo com o status gravado 'pendente'", () => {
    const com = (n: SituacaoNota) => situacaoDaNota({ ...n, aConferir: notaAConferir(n, JANELA) });
    expect(com(DEMO[0])).toEqual({ rotulo: "Conferida", tom: "verde", aConferir: false });
    expect(com(DEMO[1])).toEqual({ rotulo: "A conferir", tom: "alerta", aConferir: true });
    expect(com(nota({ status: "erro", itens: 0 }))).toEqual({ rotulo: "Com erro", tom: "perigo", aConferir: true });
    expect(com(DEMO[6]).rotulo).toBe("Conferida");
    expect(com(nota({ origem: "canonica", status: "rejected", pendentes: 1 })).rotulo).toBe("Rejeitada");
  });
});

/* ───────────── 5. Contas bancárias sem a 186 ───────────── */

describe("5. contas bancárias sem as colunas de saldo (186 não aplicada)", () => {
  // carregarContasBancarias sem a 186: relê sem saldo_inicial/saldo_em e devolve null nos dois.
  const conta = (id: string, ativo = true): ContaBancaria => ({
    id, banco_codigo: "748", banco_nome: "Sicredi", agencia: "0101", conta: `${id}-1`, tipo: "corrente",
    descricao: null, ativo, saldo_inicial: null, saldo_em: null,
  });
  it("a lista traz as contas cadastradas, sem saldo informado e fora do total", () => {
    const caixa = saldoDasContas([conta("a"), conta("b"), conta("c", false)], [], "2026-12-08");
    expect(caixa.contas.map((c) => c.conta.id)).toEqual(["a", "b", "c"]);
    expect(caixa.contas.every((c) => !c.informado)).toBe(true);
    expect(caixa).toMatchObject({ informado: false, total: 0, semSaldo: 2 });
  });
});

/* ───────────── 6. Classificar conta (categoria + centro) ───────────── */

describe("6. classificar uma conta", () => {
  const conta = { tipo: "pagar", status: "aberto" };
  const despesa = { tipo: "despesa", ativo: true };
  it("aceita categoria e centro do cliente, ativos e do tipo certo", () => {
    expect(validarClassificacao({ conta, categoria: despesa, centro: { ativo: true } })).toBeNull();
    expect(validarClassificacao({ conta: { tipo: "receber", status: "pago" }, categoria: { tipo: "receita", ativo: true }, centro: { ativo: true } })).toBeNull();
  });
  it("categoria ou centro de outro cliente não são achados (null) e voltam como erro", () => {
    expect(validarClassificacao({ conta, categoria: null, centro: { ativo: true } })).toBe("categoria");
    expect(validarClassificacao({ conta, categoria: despesa, centro: null })).toBe("centro");
    expect(validarClassificacao({ conta: null, categoria: despesa, centro: { ativo: true } })).toBe("nao-encontrado");
  });
  it("categoria inativa, de receita numa conta a pagar, centro inativo ou conta cancelada: não", () => {
    expect(validarClassificacao({ conta, categoria: { tipo: "despesa", ativo: false }, centro: { ativo: true } })).toBe("categoria");
    expect(validarClassificacao({ conta, categoria: { tipo: "receita", ativo: true }, centro: { ativo: true } })).toBe("categoria");
    expect(validarClassificacao({ conta, categoria: despesa, centro: { ativo: false } })).toBe("centro");
    expect(validarClassificacao({ conta: { tipo: "pagar", status: "cancelado" }, categoria: despesa, centro: { ativo: true } })).toBe("nao-encontrado");
    expect(categoriaServeParaConta("pagar", "investimento")).toBe(true);
    expect(categoriaServeParaConta("receber", "despesa")).toBe(false);
  });
  it("a natureza acompanha a categoria: investimento e financeiro saem do custo; diesel da nota segue estoque", () => {
    expect(naturezaAoClassificar("custo", { tipo: "investimento", grupo: "Investimentos", nome: "Máquinas" })).toBe("investimento");
    expect(naturezaAoClassificar("custo", { tipo: "financeiro", grupo: "Financeiro", nome: "Juros" })).toBe("financeiro");
    expect(naturezaAoClassificar("estoque", { tipo: "despesa", grupo: "Combustíveis", nome: "Diesel" })).toBe("estoque");
    expect(naturezaAoClassificar("investimento", { tipo: "despesa", grupo: "Insumos", nome: "Sal mineral" })).toBe("custo");
    expect(naturezaAoClassificar(null, { tipo: "despesa", grupo: "Insumos", nome: "Sal mineral" })).toBe("custo");
  });
});

/* ───────────── 7. Pacote do contador: notas das duas tabelas ───────────── */

describe("7. direção da nota pelo lado do cliente", () => {
  it("compra do produtor chega com CFOP de saída do fornecedor: é entrada", () => {
    expect(direcaoParaCliente({ numero: "18975", cfops: ["5656"], emitenteDoc: "99999999000199" })).toBe("entrada");
    expect(direcaoParaCliente({ numero: "217", cfops: ["5102"], emitenteDoc: "60845130000157", direcaoGravada: "saida" })).toBe("entrada");
  });
  it("títulos mandam; venda sem nota é saída; sem dado nenhum vale a direção gravada", () => {
    expect(direcaoParaCliente({ numero: "900001", tiposTitulos: ["receber"], direcaoGravada: "saida" })).toBe("saida");
    expect(direcaoParaCliente({ numero: "8012", tiposTitulos: ["pagar"], cfops: ["5102"] })).toBe("entrada");
    expect(direcaoParaCliente({ numero: "VENDA-BACKFILL-1" })).toBe("saida");
    expect(direcaoParaCliente({ numero: "x", direcaoGravada: "entrada" })).toBe("entrada");
    expect(direcaoParaCliente({ numero: "x" })).toBeNull();
  });
});

describe("7. notas do mês no pacote: as XML da tabela anterior entram nas compras", () => {
  const NOV = { inicio: "2026-11-01", fim: "2026-11-30" };
  const principal = (id: string, numero: string, valor: number, dia: string): LinhaNotaPrincipal => ({
    id, access_key: `DEMO-${numero}`, number: numero, series: "1", model: "55", direction: "entrada", issued_at: `${dia}T00:00:00+00:00`,
    received_at: null, created_at: null, issuer_cnpj: "99999999000280", issuer_name: "Revenda Agrícola Demo Ltda", recipient_cnpj: null,
    recipient_name: null, gross_value: valor, icms_value: null, ipi_value: null, status: "reviewed", source: "manual",
  });
  const anterior = (id: string, numero: string, valor: number, dia: string): LinhaNotaAnterior => ({
    id, chave_acesso: null, numero_nota: numero, serie: "1", modelo_nf: 55, emitente_cnpj: "99999999000199",
    emitente_nome: "Posto e Distribuidora Demo Ltda", data_emissao: dia, created_at: null, valor_total: valor, status: "pendente",
  });
  const notas = unificarNotas(
    [principal("p7894", "7894", 40_940, "2026-11-06"), principal("p18731", "18731", 18_870, "2026-11-10")],
    [
      anterior("a8012", "8012", 7480, "2026-11-20"), anterior("a12345", "12345", 3920, "2026-11-24"),
      anterior("a18975", "18975", 18_570, "2026-11-25"), anterior("a8047", "8047", 108_420, "2026-11-27"),
    ],
    NOV,
    {
      tiposPorNota: new Map([["a8012", new Set(["pagar"])], ["a12345", new Set(["pagar"])], ["a18975", new Set(["pagar"])], ["a8047", new Set(["pagar"])]]),
      cfopsPorNota: new Map([["a18975", ["5656"]], ["a8012", ["5102", "5102"]]]),
      impostosAnterior: new Map([["a18975", { icms: 0, ipi: 0 }]]),
      anteriorComXml: new Set(["a8012", "a12345", "a18975", "a8047"]),
      todasNoEstoque: new Set(["a8012", "a18975", "a8047"]),
    },
  );
  it("novembro da demo: R$ 198.200 de compras (antes: R$ 59.810, só a tabela principal)", () => {
    const compras = notas.filter((n) => n.direcao === "entrada");
    expect(compras).toHaveLength(6);
    expect(compras.reduce((s, n) => s + Number(n.valor), 0)).toBe(198_200);
  });
  it("a nota anterior com XML entrou por XML; conferida no estoque sai como conferida; a 12345 segue a conferir", () => {
    const a8012 = notas.find((n) => n.id === "a8012")!;
    expect(a8012.fonte).toBe("xml_upload");
    expect(a8012.status).toBe("validada");
    expect(notas.find((n) => n.id === "a12345")!.status).toBe("pendente");
  });
});

/* ───────────── 8. Detalhe da nota (tabela anterior) ───────────── */

describe("8. nota de diesel em XML: compra, com ICMS monofásico", () => {
  // Trecho da NF 18975 da demo (fictícia, homologação): posto vende (tpNF 1, CFOP 5656) para a fazenda (CPF).
  const XML = `<nfeProc><NFe><infNFe Id="NFe52261199999999000199550010000189751110515513" versao="4.00">
    <ide><nNF>18975</nNF><dhEmi>2026-11-25T08:40:00-03:00</dhEmi><tpNF>1</tpNF></ide>
    <emit><CNPJ>99999999000199</CNPJ><xNome>Posto e Distribuidora Demo Ltda</xNome></emit>
    <dest><CPF>99999999999</CPF><xNome>Fazenda Boa Vista (demonstracao)</xNome></dest>
    <det nItem="1"><prod><xProd>Oleo diesel S10</xProd><NCM>27101921</NCM><CFOP>5656</CFOP><uCom>L</uCom><qCom>3000.0000</qCom><vProd>18570.00</vProd></prod>
      <imposto><ICMS><ICMS61><orig>0</orig><CST>61</CST><qBCMonoRet>3000.0000</qBCMonoRet><adRemICMSRet>1.1200</adRemICMSRet><vICMSMonoRet>3360.00</vICMSMonoRet></ICMS61></ICMS></imposto></det>
    <total><ICMSTot><vICMS>0.00</vICMS><vNF>18570.00</vNF></ICMSTot></total></infNFe></NFe></nfeProc>`;

  it("o imposto do diesel aparece: ICMS monofásico cobrado antes R$ 3.360,00 (ICMS próprio zero)", () => {
    expect(totaisDeImpostos(parseNfeItems(XML))).toEqual({ icms: 0, icmsMono: 0, icmsMonoRet: 3360, ipi: 0 });
  });
  it("tipo: compra (entrada) pelo lado do cliente, mesmo com CFOP 5656 de saída do posto", () => {
    const cab = parseNfeHeader(XML);
    expect(cab.destinatarioCnpj).toBe("99999999999");
    expect(direcaoParaCliente({ numero: "18975", cfops: ["5656"], emitenteDoc: cab.emitenteCnpj, destinatarioDoc: cab.destinatarioCnpj })).toBe("entrada");
    // O critério antigo da tela (1º dígito do CFOP) dizia "Venda (saída)".
    expect("567".includes("5656".charAt(0))).toBe(true);
  });
});
