/**
 * Tests: lib/gestao/financeiro-visoes.ts — Onda 2 (financeiro gerencial).
 *
 * O que se protege: (1) "hoje" é o dia de Brasília, nunca o UTC; (2) previsão
 * nunca se mistura com conta real (nem no resultado); (3) as visões somam o
 * que a conta à mão soma; (4) a sugestão de categoria e de natureza é a mesma
 * regra do SQL da 183; (5) a 183 segue o padrão de guardas da 181.
 */

import fs from "node:fs";
import path from "node:path";
import { colunaAusente, funcaoAusente, recursoAusente, tabelaAusente } from "@/lib/gestao/contexto";
import { hojeISO, somaDias } from "@/lib/gestao/format";
import {
  agruparPorDia, documentoContraparte, janela, mapaDeSugestoes, naturezaSugerida, porCategoria, porContraparte,
  previsoesAtrasadas, projecaoCaixa, proximosDias, resumoDoLancamento, rotuloDia, rotuloSemana, somaValores,
  sugerirCategoria, sugestaoDoMapa, vencemHoje, vencidos, type HistoricoCategoria, type TituloVisao,
} from "@/lib/gestao/financeiro-visoes";
import { resultadoPorCentro } from "@/lib/gestao/resultado";

const RAIZ = path.join(__dirname, "..");
const SQL_183 = fs.readFileSync(path.join(RAIZ, "supabase", "migrations", "183_financeiro_gerencial.sql"), "utf8");
const DOWN_183 = fs.readFileSync(path.join(RAIZ, "supabase", "rollbacks", "183_down.sql"), "utf8");

const HOJE = "2026-11-30"; // segunda-feira
let seq = 0;
const t = (o: Partial<TituloVisao>): TituloVisao => ({
  id: `t${++seq}`, tipo: "pagar", valor: 100, vencimento: HOJE, status: "aberto",
  data_baixa: null, valor_baixa: null, contraparte_nome: null, contraparte_doc: null, fornecedor_id: null, categoria_id: null,
  created_at: null, ...o,
});
const NOV = { inicio: "2026-11-01", fim: "2026-11-30" };

// ── Datas ────────────────────────────────────────────────────────────────────

describe("hoje em Brasília", () => {
  it("às 23h30 de Brasília (02h30 UTC do dia seguinte) ainda é o mesmo dia: vence hoje, não vencido", () => {
    const agora = new Date("2026-11-30T23:30:00-03:00");
    expect(agora.toISOString().slice(0, 10)).toBe("2026-12-01"); // o erro que não pode acontecer
    const hoje = hojeISO(agora);
    expect(hoje).toBe("2026-11-30");
    const lista = [t({ vencimento: "2026-11-30" }), t({ vencimento: "2026-11-29" }), t({ vencimento: "2026-12-01" })];
    expect(vencemHoje(lista, hoje).map((x) => x.vencimento)).toEqual(["2026-11-30"]);
    expect(vencidos(lista, hoje).map((x) => x.vencimento)).toEqual(["2026-11-29"]);
  });

  it("à 00h10 de Brasília já é o dia novo", () => {
    expect(hojeISO(new Date("2026-12-01T00:10:00-03:00"))).toBe("2026-12-01");
  });

  it("rótulo do dia sem fuso", () => {
    expect(rotuloDia("2026-11-30", HOJE)).toBe("Hoje · 30/11");
    expect(rotuloDia("2026-12-01", HOJE)).toBe("Amanhã · 01/12");
    expect(rotuloDia("2026-12-02", HOJE)).toBe("Qua · 02/12");
    expect(rotuloDia("2026-12-06", HOJE)).toBe("Dom · 06/12");
    expect(rotuloSemana({ inicio: "2026-11-30", fim: "2026-12-06" })).toBe("30/11 a 06/12");
  });
});

// ── Prazos ───────────────────────────────────────────────────────────────────

describe("hoje, vencidos e 15 dias", () => {
  const lista = [
    t({ id: "hoje-a", valor: 50 }),
    t({ id: "hoje-b", valor: 500 }),
    t({ id: "venc-velho", vencimento: "2026-10-01" }),
    t({ id: "venc-ontem", vencimento: "2026-11-29" }),
    t({ id: "d14", vencimento: somaDias(HOJE, 14) }),
    t({ id: "d15", vencimento: somaDias(HOJE, 15) }),
    t({ id: "prev-5", status: "previsto", vencimento: somaDias(HOJE, 5), valor: 3000 }),
    t({ id: "prev-velho", status: "previsto", vencimento: "2026-11-20" }),
    t({ id: "pago-hoje", status: "pago", data_baixa: HOJE }),
    t({ id: "cancelado", status: "cancelado" }),
  ];

  it("hoje: só em aberto que vence hoje, o maior primeiro", () => {
    expect(vencemHoje(lista, HOJE).map((x) => x.id)).toEqual(["hoje-b", "hoje-a"]);
  });

  it("vencidos: do mais antigo ao mais novo, sem previsão", () => {
    expect(vencidos(lista, HOJE).map((x) => x.id)).toEqual(["venc-velho", "venc-ontem"]);
    expect(previsoesAtrasadas(lista, HOJE).map((x) => x.id)).toEqual(["prev-velho"]);
  });

  it("15 dias = hoje até hoje + 14, com previsões e sem pagos/cancelados/vencidos", () => {
    expect(janela(HOJE, 15)).toEqual({ inicio: HOJE, fim: "2026-12-14" });
    const ids = proximosDias(lista, HOJE, 15).map((x) => x.id);
    expect(ids).toEqual(["hoje-b", "hoje-a", "prev-5", "d14"]);
    expect(ids).not.toContain("d15");
  });

  it("agrupa por dia com previsto à parte", () => {
    const dias = agruparPorDia(proximosDias(lista, HOJE, 15));
    expect(dias.map((d) => [d.dia, d.total, d.previsto])).toEqual([
      [HOJE, 550, 0], ["2026-12-05", 0, 3000], ["2026-12-14", 100, 0],
    ]);
  });

  it("soma em centavos certos", () => {
    expect(somaValores([t({ valor: "0.1" }), t({ valor: 0.2 })])).toBe(0.3);
  });
});

// ── Por fornecedor ───────────────────────────────────────────────────────────

describe("por fornecedor", () => {
  const nomes = new Map([["f-posto", "Posto Boa Estrada Ltda"]]);
  const lista = [
    // Mesmo fornecedor por três caminhos: cadastro (id + CNPJ), nota (só CNPJ) e lançamento antigo (só nome).
    t({ id: "a", fornecedor_id: "f-posto", contraparte_doc: "12345678000195", contraparte_nome: "Posto Boa Estrada", valor: 1000, vencimento: "2026-12-10" }),
    t({ id: "b", contraparte_doc: "12.345.678/0001-95", contraparte_nome: "POSTO BOA ESTRADA LTDA", valor: 400, vencimento: "2026-11-20" }),
    t({ id: "c", contraparte_nome: "posto boa estrada", valor: 250, vencimento: "2026-12-02" }),
    t({ id: "d", fornecedor_id: "f-posto", status: "previsto", valor: 3000, vencimento: "2026-12-30" }),
    t({ id: "e", fornecedor_id: "f-posto", status: "pago", data_baixa: "2026-11-05", valor: 900, valor_baixa: 880 }),
    t({ id: "f", fornecedor_id: "f-posto", status: "pago", data_baixa: "2026-10-05", valor: 999 }), // fora do mês
    // Homônimos com CNPJ diferente não se misturam (e o nome sozinho fica no grupo próprio).
    t({ id: "g", contraparte_doc: "11111111000111", contraparte_nome: "Agropecuária São José", valor: 10 }),
    t({ id: "h", contraparte_doc: "22222222000122", contraparte_nome: "Agropecuaria Sao Jose", valor: 20 }),
    t({ id: "i", contraparte_nome: "Agropecuária São José", valor: 30 }),
    t({ id: "j", valor: 5 }),
    t({ id: "k", status: "cancelado", contraparte_nome: "Cancelado SA", valor: 70 }),
  ];
  const grupos = porContraparte(lista, HOJE, NOV, nomes);

  it("junta cadastro, nota e lançamento antigo do mesmo fornecedor", () => {
    const posto = grupos.find((g) => g.fornecedorId === "f-posto")!;
    expect(posto.titulos.map((x) => x.id)).toEqual(["b", "c", "a", "d"]);
    expect(posto.nome).toBe("Posto Boa Estrada Ltda");
    expect(posto.documento).toBe("12345678000195");
    expect([posto.aberto, posto.vencido, posto.previsto, posto.pagoPeriodo, posto.qtdAberto]).toEqual([1650, 400, 3000, 880, 3]);
    expect(posto.proximoVencimento).toBe("2026-12-02");
  });

  it("homônimos com documento diferente ficam separados; sem documento nem nome vai para 'sem'", () => {
    const chaves = grupos.map((g) => g.chave);
    expect(chaves).toEqual(expect.arrayContaining(["doc:11111111000111", "doc:22222222000122", "nome:agropecuaria sao jose", "sem"]));
    expect(grupos.find((g) => g.chave === "sem")!.nome).toBeNull();
    expect(chaves.some((c) => c.includes("cancelado"))).toBe(false);
  });

  it("ordena pelo peso no caixa (aberto + previsto)", () => {
    expect(grupos[0].fornecedorId).toBe("f-posto");
    expect(grupos.at(-1)!.chave).toBe("sem");
  });
});

// ── Por categoria ────────────────────────────────────────────────────────────

describe("por categoria", () => {
  const categorias = [
    { id: "diesel", nome: "Diesel", grupo: "Combustíveis e lubrificantes", ordem: 310 },
    { id: "pecas", nome: "Peças", grupo: "Máquinas e frota", ordem: 410 },
    { id: "pneus", nome: "Pneus e câmaras", grupo: "Máquinas e frota", ordem: 420 },
  ];
  const r = porCategoria([
    t({ categoria_id: "pecas", valor: 300, vencimento: "2026-11-10" }),
    t({ categoria_id: "pneus", valor: 1200, vencimento: "2026-12-10" }),
    t({ categoria_id: "pneus", status: "previsto", valor: 800 }),
    t({ categoria_id: "diesel", status: "pago", data_baixa: "2026-11-15", valor: 5000, valor_baixa: 5000 }),
    t({ categoria_id: "diesel", status: "pago", data_baixa: "2026-10-15", valor: 7000 }),
    t({ categoria_id: null, valor: 90 }),
    t({ categoria_id: "sumiu", valor: 1 }),
    t({ categoria_id: "pecas", status: "cancelado", valor: 999 }),
  ], categorias, HOJE, NOV);

  it("grupo → categorias, com vencido, previsto e pago no mês separados", () => {
    const frota = r.grupos.find((g) => g.grupo === "Máquinas e frota")!;
    expect([frota.aberto, frota.vencido, frota.previsto, frota.pagoPeriodo]).toEqual([1500, 300, 800, 0]);
    expect(frota.categorias.map((c) => [c.nome, c.aberto, c.previsto])).toEqual([["Pneus e câmaras", 1200, 800], ["Peças", 300, 0]]);
    const comb = r.grupos.find((g) => g.grupo === "Combustíveis e lubrificantes")!;
    expect(comb.pagoPeriodo).toBe(5000);
  });

  it("sem categoria fica à parte, nunca num 'Outros'", () => {
    expect(r.semCategoria).toMatchObject({ nome: "Sem categoria", aberto: 90, qtd: 1 });
    expect(JSON.stringify(r)).not.toMatch(/outros/i);
  });

  it("categoria desconhecida (ex.: de outra lista) não some", () => {
    expect(r.grupos.flatMap((g) => g.categorias).some((c) => c.categoriaId === "sumiu" && c.aberto === 1)).toBe(true);
  });
});

// ── Projeção ─────────────────────────────────────────────────────────────────

describe("projeção de caixa", () => {
  const lista = [
    t({ tipo: "receber", valor: 10000, vencimento: HOJE }),
    t({ tipo: "pagar", valor: 4000, vencimento: somaDias(HOJE, 6) }),
    t({ tipo: "pagar", valor: 1000, vencimento: somaDias(HOJE, 7) }),
    t({ tipo: "pagar", status: "previsto", valor: 5000, vencimento: somaDias(HOJE, 8) }),
    t({ tipo: "receber", status: "previsto", valor: 2000, vencimento: somaDias(HOJE, 9) }),
    t({ tipo: "pagar", valor: 300, vencimento: "2026-11-20" }), // atrasado
    t({ tipo: "pagar", status: "previsto", valor: 700, vencimento: "2026-11-25" }), // previsão atrasada
    t({ tipo: "pagar", valor: 999, vencimento: somaDias(HOJE, 83) }), // último dia de 12 semanas
    t({ tipo: "pagar", valor: 888, vencimento: somaDias(HOJE, 84) }), // fora
    t({ tipo: "pagar", status: "pago", valor: 777, vencimento: somaDias(HOJE, 1) }),
    t({ tipo: "pagar", status: "cancelado", valor: 666, vencimento: somaDias(HOJE, 1) }),
  ];

  it("8 a 12 semanas, blocos de 7 dias a partir de hoje", () => {
    expect(projecaoCaixa(lista, HOJE, 5).semanas).toHaveLength(8);
    expect(projecaoCaixa(lista, HOJE, 40).semanas).toHaveLength(12);
    expect(projecaoCaixa(lista, HOJE).semanas).toHaveLength(12);
    const p = projecaoCaixa(lista, HOJE, 12);
    expect(p.semanas[0]).toMatchObject({ inicio: HOJE, fim: "2026-12-06" });
    expect(p.fim).toBe(somaDias(HOJE, 83));
  });

  it("previsões em colunas próprias; saldo real sem elas", () => {
    const p = projecaoCaixa(lista, HOJE, 12);
    expect(p.semanas[0]).toMatchObject({ receber: 10000, pagar: 4000, receberPrevisto: 0, pagarPrevisto: 0, saldo: 6000 });
    expect(p.semanas[1]).toMatchObject({ pagar: 1000, pagarPrevisto: 5000, receberPrevisto: 2000, saldo: -1000, saldoComPrevistos: -4000 });
    expect(p.semanas[11].pagar).toBe(999);
    expect(p.totais).toMatchObject({ receber: 10000, pagar: 5999, receberPrevisto: 2000, pagarPrevisto: 5000, saldo: 4001, saldoComPrevistos: 1001 });
  });

  it("atraso entra no acumulado desde a 1ª semana; pago e cancelado ficam de fora", () => {
    const p = projecaoCaixa(lista, HOJE, 12);
    expect(p.atraso).toMatchObject({ pagar: 300, pagarPrevisto: 700, saldo: -300, saldoComPrevistos: -1000 });
    expect(p.semanas[0].acumulado).toBe(5700);
    expect(p.semanas[1].acumulado).toBe(4700);
    // Com previsões: atraso −1.000 (−300 − 700); semana 1 +6.000; semana 2 −1.000 + 2.000 − 5.000.
    expect(p.semanas[0].acumuladoComPrevistos).toBe(5000);
    expect(p.semanas[1].acumuladoComPrevistos).toBe(1000);
    expect(p.semanas[11].acumulado).toBe(-300 + 4001);
  });

  it("8 semanas cortam o que vence depois", () => {
    const p = projecaoCaixa(lista, HOJE, 8);
    expect(p.totais.pagar).toBe(5000);
  });
});

// ── Sugestões ────────────────────────────────────────────────────────────────

describe("natureza pela categoria", () => {
  it.each([
    [{ grupo: "Investimentos", nome: "Máquinas e equipamentos", tipo: "investimento" }, "investimento"],
    [{ grupo: "INVESTIMENTOS", nome: "Trator novo", tipo: "despesa" }, "investimento"],
    [{ grupo: "Financeiro", nome: "Juros", tipo: "financeiro" }, "financeiro"],
    [{ grupo: "Banco", nome: "Tarifa", tipo: "financeiro" }, "financeiro"],
    [{ grupo: "Combustíveis e lubrificantes", nome: "Diesel", tipo: "despesa" }, "estoque"],
    [{ grupo: "Combustíveis", nome: "Óleo diesel S10", tipo: "despesa" }, "estoque"],
    [{ grupo: "Combustíveis e lubrificantes", nome: "Óleos e graxas", tipo: "despesa" }, "custo"],
    [{ grupo: "Combustíveis e lubrificantes", nome: "Biodiesel", tipo: "despesa" }, "custo"],
    [{ grupo: "Mão de obra", nome: "Salários e encargos", tipo: "despesa" }, "custo"],
  ])("%p → %p", (c, esperado) => {
    expect(naturezaSugerida(c)).toBe(esperado);
  });

  it("o SQL da 183 usa a mesma regra (mesmos termos)", () => {
    const fn = SQL_183.split("FUNCTION public.natureza_da_categoria")[1].split("$fn$;")[0];
    expect(fn).toContain("p_tipo = 'investimento' OR x.g IN ('investimento', 'investimentos')");
    expect(fn).toContain("p_tipo = 'financeiro' OR x.g IN ('financeiro', 'financeiros')");
    expect(fn).toContain("x.n ~ '^(oleo )?diesel( |$)'");
    expect(fn).toContain("ELSE 'custo'");
  });
});

describe("categoria sugerida pelo fornecedor", () => {
  const h = (o: Partial<HistoricoCategoria>): HistoricoCategoria => ({
    tipo: "pagar", fornecedor_id: null, contraparte_doc: null, contraparte_nome: null, categoria_id: null, created_at: null, vencimento: null, ...o,
  });
  const historico = [
    h({ fornecedor_id: "f1", contraparte_nome: "Oficina Zé", categoria_id: "pecas", created_at: "2026-10-01T10:00:00Z" }),
    h({ fornecedor_id: "f1", contraparte_nome: "Oficina Zé", categoria_id: "servicos", created_at: "2026-11-20T10:00:00Z" }),
    h({ contraparte_doc: "11.111.111/0001-11", contraparte_nome: "Agro Insumos", categoria_id: "defensivos", created_at: "2026-11-01T10:00:00Z" }),
    h({ contraparte_nome: "Energia Rural", categoria_id: "energia-velha", created_at: "2026-11-25T10:00:00Z" }),
    h({ tipo: "receber", contraparte_nome: "Oficina Zé", categoria_id: "servicos-prestados", created_at: "2026-11-29T10:00:00Z" }),
  ];

  it("usa o último lançamento do mesmo fornecedor (id, documento ou nome)", () => {
    expect(sugerirCategoria(historico, { fornecedorId: "f1" }, { tipo: "pagar" })).toBe("servicos");
    expect(sugerirCategoria(historico, { doc: "11111111000111" }, { tipo: "pagar" })).toBe("defensivos");
    expect(sugerirCategoria(historico, { nome: "  OFICINA ZÉ " }, { tipo: "pagar" })).toBe("servicos");
    expect(sugerirCategoria(historico, { nome: "Fornecedor novo" }, { tipo: "pagar" })).toBeNull();
  });

  it("respeita o tipo e só sugere categoria ativa", () => {
    expect(sugerirCategoria(historico, { nome: "Oficina Zé" }, { tipo: "receber" })).toBe("servicos-prestados");
    expect(sugerirCategoria(historico, { nome: "Energia Rural" }, { ativas: new Set(["pecas", "servicos"]), tipo: "pagar" })).toBeNull();
  });

  it("o mapa vai para o formulário e responde igual", () => {
    const mapa = mapaDeSugestoes(historico, { tipo: "pagar" });
    expect(sugestaoDoMapa(mapa, { fornecedorId: "f1", nome: "Outro nome" })).toBe("servicos");
    expect(mapa["nome:oficina ze"]).toBe("servicos");
  });
});

describe("documento digitado", () => {
  it("aceita CPF, CNPJ e CNPJ alfanumérico; vazio é vazio; o resto é inválido", () => {
    expect(documentoContraparte("")).toBe("");
    expect(documentoContraparte("123.456.789-01")).toBe("12345678901");
    expect(documentoContraparte("12.345.678/0001-95")).toBe("12345678000195");
    expect(documentoContraparte("12.ABC.345/01DE-35")).toBe("12ABC34501DE35");
    expect(documentoContraparte("123")).toBeNull();
    expect(documentoContraparte("12.345.678/0001-9X")).toBeNull();
  });
});

describe("resumo do lançamento", () => {
  it("recorrente: primeiro mês conta, os outros previsão", () => {
    expect(resumoDoLancamento({ modo: "recorrente", n: 12, valor: 5000, previsto: false }))
      .toBe("12 meses de R$ 5.000,00: o primeiro entra como conta e os outros 11 como previsão, oficializados quando a conta chegar.");
    expect(resumoDoLancamento({ modo: "recorrente", n: 3, valor: 300, previsto: true })).toMatch(/^3 meses de R\$.300,00, todos como previsão/);
    expect(resumoDoLancamento({ modo: "recorrente", n: 1, valor: 300, previsto: false })).toBe("Repete de 2 a 60 meses.");
  });
  it("parcelado e único", () => {
    expect(resumoDoLancamento({ modo: "parcelado", n: 3, valor: 100, previsto: false })).toMatch(/^3 parcelas mensais de cerca de R\$.33,33/);
    expect(resumoDoLancamento({ modo: "unico", n: 1, valor: 100, previsto: true })).toMatch(/previsão/);
  });
});

// ── Previsão fora do resultado ───────────────────────────────────────────────

describe("resultado ignora previsão", () => {
  it("previsto não é custo nem receita", () => {
    const base = { valor: 1000, vencimento: "2026-11-10", data_baixa: null, valor_baixa: null, centro_custo_id: "c1" };
    const r = resultadoPorCentro(
      [{ id: "c1", nome: "Soja", tipo: "talhao", atividade: "graos", cultura: null, safra: null, area_ha: 10, cabecas: null }],
      [
        { ...base, tipo: "pagar", status: "aberto" },
        { ...base, tipo: "pagar", status: "previsto", valor: 9999 },
        { ...base, tipo: "receber", status: "previsto", valor: 8888 },
      ],
      [], NOV,
    );
    expect(r.total).toEqual({ custo: 1000, receita: 0, margem: -1000 });
  });
});

// ── Erros de recurso ausente ─────────────────────────────────────────────────

describe("degradação: tabela, coluna e função ausentes", () => {
  it("coluna ausente (42703 no select, PGRST204 no insert)", () => {
    expect(colunaAusente({ code: "42703", message: "column titulos_financeiros.categoria_id does not exist" })).toBe(true);
    expect(colunaAusente({ code: "PGRST204", message: "Could not find the 'categoria_id' column of 'titulos_financeiros' in the schema cache" })).toBe(true);
    expect(colunaAusente({ code: "42P01", message: 'relation "public.x" does not exist' })).toBe(false);
    expect(colunaAusente(null)).toBe(false);
  });
  it("função ausente (PGRST202 / 42883)", () => {
    expect(funcaoAusente({ code: "PGRST202", message: "Could not find the function public.criar_titulo_avulso(...) in the schema cache" })).toBe(true);
    expect(funcaoAusente({ code: "42883", message: "function x does not exist" })).toBe(true);
    expect(funcaoAusente({ code: "22023", message: "escolha a categoria" })).toBe(false);
  });
  it("recursoAusente cobre todos; erro de regra do banco não é 'em ativação'", () => {
    for (const code of ["42P01", "PGRST205", "42703", "PGRST204", "PGRST202", "42883", "PGRST200"]) {
      expect(recursoAusente({ code, message: "" })).toBe(true);
    }
    expect(recursoAusente({ code: "22023", message: "valor inválido" })).toBe(false);
    expect(recursoAusente({ code: "23514", message: "conta sem nota precisa de categoria" })).toBe(false);
    expect(tabelaAusente({ code: "42P01", message: "" })).toBe(true);
  });
});

// ── Migration 183 ────────────────────────────────────────────────────────────

describe("migration 183", () => {
  const RPCS = [
    ["criar_titulo_avulso", "uuid, text, text, numeric, date, uuid, uuid, text, text, uuid, text, integer, integer, boolean, text, boolean"],
    ["oficializar_titulo_previsto", "uuid, uuid, numeric, date, uuid"],
    ["estornar_baixa_titulo", "uuid, uuid, text"],
  ] as const;

  it("é transação única e idempotente nas partes que podem repetir", () => {
    expect(SQL_183.trimStart().startsWith("--")).toBe(true);
    expect((SQL_183.match(/^BEGIN;$/gm) ?? []).length).toBe(1);
    expect(SQL_183.trimEnd().endsWith("COMMIT;")).toBe(true);
    expect(SQL_183).toMatch(/ADD COLUMN IF NOT EXISTS categoria_id/);
    expect(SQL_183).toMatch(/DROP TRIGGER IF EXISTS trg_titulos_regras/);
    expect(SQL_183).toContain("CHECK (status IN ('aberto','pago','cancelado','previsto'))");
  });

  it.each(RPCS)("%s: guarda de posse, nunca anon, só authenticated/service_role", (nome, assinatura) => {
    const corpo = SQL_183.split(`FUNCTION public.${nome}(`)[1].split("$fn$;")[0];
    expect(corpo).toContain("SECURITY DEFINER");
    expect(corpo).toContain("SET search_path = public, pg_temp");
    expect(corpo).toContain("PERFORM public._estoque_guarda_posse(p_cliente);");
    expect(SQL_183).toContain(`REVOKE EXECUTE ON FUNCTION public.${nome}(${assinatura}) FROM PUBLIC, anon;`);
    expect(SQL_183).toContain(`GRANT EXECUTE ON FUNCTION public.${nome}(${assinatura}) TO authenticated, service_role;`);
    expect(DOWN_183).toContain(`DROP FUNCTION IF EXISTS public.${nome}(${assinatura});`);
  });

  it("revoga anon em produto_apelidos (ensaio da 176) e em titulos_financeiros", () => {
    expect(SQL_183).toContain("REVOKE ALL ON public.produto_apelidos FROM anon;");
    expect(SQL_183).toContain("REVOKE ALL ON public.titulos_financeiros FROM anon;");
  });

  it("não cria categoria nenhuma (muito menos 'Outros')", () => {
    expect(SQL_183).not.toMatch(/INSERT INTO public\.categorias_gerenciais/i);
    expect(SQL_183).not.toMatch(/'Outr[oa]s'/);
  });

  it("o rollback desfaz o que a 183 cria e roda antes do 181_down", () => {
    expect(DOWN_183).toContain("DELETE FROM public.titulos_financeiros WHERE status = 'previsto';");
    expect(DOWN_183).toContain("CHECK (status IN ('aberto','pago','cancelado'))");
    for (const col of ["criado_por", "recorrencia_id", "fornecedor_id", "categoria_id"]) expect(DOWN_183).toContain(`DROP COLUMN IF EXISTS ${col}`);
    expect(DOWN_183).toMatch(/ANTES do 181_down/);
  });
});
