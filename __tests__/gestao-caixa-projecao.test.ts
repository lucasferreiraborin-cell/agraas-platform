/**
 * Tests: lib/gestao/caixa-projecao.ts — Financeiro 2.0 (saldo em caixa,
 * estimativa pelo histórico, projeção partindo do saldo, caixa mês a mês).
 *
 * O que se protege: (1) o saldo da conta só soma o que foi baixado NELA
 * depois da data informada; (2) as três camadas nunca se misturam; (3) a
 * estimativa não duplica previsão nem conta já lançada; (4) sem saldo
 * informado a projeção parte de zero e diz isso; (5) a 186 é aditiva e
 * idempotente.
 */

import fs from "node:fs";
import path from "node:path";
import {
  blocosDeDias, caixaMesAMes, estimarPorHistorico, inicioDoMes, janelaHistorico, mesesDesde, nomeDaConta, periodoDoMes,
  projetarCaixa, recorrentesPorHistorico, rotuloMes, saldoDasContas, saldoEm, semanaNegativa, semanasDesde,
  type ContaBancaria, type TituloCaixa,
} from "@/lib/gestao/caixa-projecao";

const RAIZ = path.join(__dirname, "..");
const SQL_186 = fs.readFileSync(path.join(RAIZ, "supabase", "migrations", "186_saldo_contas_bancarias.sql"), "utf8");
const DOWN_186 = fs.readFileSync(path.join(RAIZ, "supabase", "rollbacks", "186_down.sql"), "utf8");

const HOJE = "2026-12-02"; // quarta-feira
let seq = 0;
const t = (o: Partial<TituloCaixa>): TituloCaixa => ({
  id: `t${++seq}`, tipo: "pagar", valor: 100, vencimento: HOJE, status: "aberto",
  data_baixa: null, valor_baixa: null, categoria_id: null, bank_account_id: null, ...o,
});
const conta = (o: Partial<ContaBancaria>): ContaBancaria => ({
  id: "c1", banco_codigo: "001", banco_nome: "Banco do Brasil", agencia: "1234", conta: "56789-0",
  tipo: "corrente", descricao: null, ativo: true, saldo_inicial: null, saldo_em: null, ...o,
});

describe("meses", () => {
  it("início, período e rótulo do mês sem passar por fuso", () => {
    expect(inicioDoMes("2026-12-02")).toBe("2026-12-01");
    expect(inicioDoMes("2026-12-02", 1)).toBe("2027-01-01");
    expect(inicioDoMes("2026-01-31", -1)).toBe("2025-12-01");
    expect(periodoDoMes("2026-12-02", -10)).toEqual({ inicio: "2026-02-01", fim: "2026-02-28" });
    expect(rotuloMes("2026-12")).toBe("dez");
    expect(rotuloMes("2027-01-15", true)).toBe("jan/27");
  });
  it("janela do histórico = 3 meses fechados antes do mês corrente", () => {
    expect(janelaHistorico(HOJE)).toEqual({ inicio: "2026-09-01", fim: "2026-11-30" });
  });
  it("períodos da projeção encostam um no outro, a partir de hoje", () => {
    const s = semanasDesde(HOJE, 3);
    expect(s).toEqual([
      { inicio: "2026-12-02", fim: "2026-12-08" },
      { inicio: "2026-12-09", fim: "2026-12-15" },
      { inicio: "2026-12-16", fim: "2026-12-22" },
    ]);
    const m = mesesDesde(HOJE, 3);
    expect(m).toEqual([
      { inicio: "2026-12-02", fim: "2026-12-31" },
      { inicio: "2027-01-01", fim: "2027-01-31" },
      { inicio: "2027-02-01", fim: "2027-02-28" },
    ]);
    expect(blocosDeDias(HOJE, 30, 3).map((b) => b.fim)).toEqual(["2026-12-31", "2027-01-30", "2027-03-01"]);
  });
});

describe("saldo das contas", () => {
  it("saldo informado + recebido − pago NA CONTA depois da data (o próprio dia já está no saldo)", () => {
    const contas = [conta({ id: "c1", saldo_inicial: 10_000, saldo_em: "2026-11-30" })];
    const titulos = [
      t({ tipo: "receber", status: "pago", data_baixa: "2026-12-01", valor: 500, valor_baixa: 520, bank_account_id: "c1" }),
      t({ tipo: "pagar", status: "pago", data_baixa: "2026-12-02", valor: 300, bank_account_id: "c1" }),
      t({ tipo: "pagar", status: "pago", data_baixa: "2026-11-30", valor: 999, bank_account_id: "c1" }), // no dia do saldo: já contado
      t({ tipo: "pagar", status: "pago", data_baixa: "2026-12-01", valor: 777, bank_account_id: "c2" }), // outra conta
      t({ tipo: "pagar", status: "pago", data_baixa: "2026-12-01", valor: 888, bank_account_id: null }), // sem conta
      t({ tipo: "pagar", status: "aberto", valor: 50, bank_account_id: "c1" }), // não baixado
    ];
    const s = saldoDasContas(contas, titulos, HOJE);
    expect(s.contas[0]).toMatchObject({ informado: true, saldo: 10_220, entradas: 520, saidas: 300 });
    expect(s.total).toBe(10_220);
    expect(s.informado).toBe(true);
    expect(s.desde).toBe("2026-11-30");
  });
  it("conta sem saldo informado e conta inativa ficam fora do total", () => {
    const contas = [
      conta({ id: "a", saldo_inicial: -2_000, saldo_em: "2026-12-01" }), // cheque especial
      conta({ id: "b" }),
      conta({ id: "c", ativo: false, saldo_inicial: 50_000, saldo_em: "2026-12-01" }),
    ];
    const s = saldoDasContas(contas, [], HOJE);
    expect(s.total).toBe(-2_000);
    expect(s.semSaldo).toBe(1);
    expect(s.contas.map((c) => c.informado)).toEqual([true, false, true]);
  });
  it("sem conta nenhuma (ou sem a 186): não informado, total zero", () => {
    expect(saldoDasContas([], [], HOJE)).toMatchObject({ total: 0, informado: false, semSaldo: 0, desde: null });
  });
  it("nome da conta: a descrição do produtor ou banco · agência · conta", () => {
    expect(nomeDaConta(conta({}))).toBe("Banco do Brasil · ag 1234 · cc 56789-0");
    expect(nomeDaConta(conta({ descricao: "Conta do custeio" }))).toBe("Conta do custeio");
  });
});

describe("estimativa pelo histórico", () => {
  const hist = [
    // Salários: set, out, nov — recorrente, média 15.000, dia 5
    t({ categoria_id: "sal", vencimento: "2026-09-05", valor: 14_000, status: "pago" }),
    t({ categoria_id: "sal", vencimento: "2026-10-05", valor: 15_000, status: "pago" }),
    t({ categoria_id: "sal", vencimento: "2026-11-05", valor: 16_000, status: "aberto" }),
    // Energia: só out e nov (2 de 3) — média dos meses com gasto
    t({ categoria_id: "ene", vencimento: "2026-10-20", valor: 1_000, status: "pago" }),
    t({ categoria_id: "ene", vencimento: "2026-11-22", valor: 3_000, status: "pago" }),
    // Adubo: um mês só — não é recorrente
    t({ categoria_id: "adu", vencimento: "2026-11-10", valor: 50_000, status: "pago" }),
    // Fora da janela, previsão e cancelada não contam para o histórico
    t({ categoria_id: "adu", vencimento: "2026-08-10", valor: 50_000, status: "pago" }),
    t({ categoria_id: "adu", vencimento: "2026-10-10", valor: 50_000, status: "previsto" }),
    t({ categoria_id: "adu", vencimento: "2026-09-10", valor: 50_000, status: "cancelado" }),
    // Receita não é gasto
    t({ tipo: "receber", categoria_id: "gado", vencimento: "2026-09-10", valor: 9_000, status: "pago" }),
    t({ tipo: "receber", categoria_id: "gado", vencimento: "2026-10-10", valor: 9_000, status: "pago" }),
    // Sem categoria não agrupa
    t({ categoria_id: null, vencimento: "2026-10-10", valor: 700, status: "pago" }),
    t({ categoria_id: null, vencimento: "2026-11-10", valor: 700, status: "pago" }),
  ];
  it("recorrente = gasto em 2 ou 3 dos 3 meses fechados; média dos meses com gasto; dia típico = mediana", () => {
    const r = recorrentesPorHistorico(hist, HOJE);
    expect(r).toEqual([
      { categoriaId: "sal", media: 15_000, dia: 5, meses: 3 },
      { categoriaId: "ene", media: 2_000, dia: 20, meses: 2 },
    ]);
  });
  it("completa até a média, no dia típico, sem duplicar o que já está lançado nem a previsão", () => {
    const futuro = [
      t({ categoria_id: "sal", vencimento: "2026-12-05", valor: 15_500, status: "aberto" }), // dez já lançado (acima da média)
      t({ categoria_id: "ene", vencimento: "2026-12-20", valor: 500, status: "aberto" }),    // dez lançado em parte
      t({ categoria_id: "sal", vencimento: "2027-02-05", valor: 15_000, status: "previsto" }), // fev com previsão
    ];
    const e = estimarPorHistorico([...hist, ...futuro], HOJE, "2027-02-28");
    expect(e).toEqual([
      { categoriaId: "ene", vencimento: "2026-12-20", valor: 1_500, mes: "2026-12" },
      { categoriaId: "sal", vencimento: "2027-01-05", valor: 15_000, mes: "2027-01" },
      { categoriaId: "ene", vencimento: "2027-01-20", valor: 2_000, mes: "2027-01" },
      { categoriaId: "ene", vencimento: "2027-02-20", valor: 2_000, mes: "2027-02" },
    ]);
  });
  it("no mês corrente, dia típico que já passou cai hoje; nada depois do horizonte", () => {
    const e = estimarPorHistorico(hist, "2026-12-10", "2026-12-31");
    expect(e).toEqual([
      { categoriaId: "sal", vencimento: "2026-12-10", valor: 15_000, mes: "2026-12" },
      { categoriaId: "ene", vencimento: "2026-12-20", valor: 2_000, mes: "2026-12" },
    ]);
    expect(estimarPorHistorico(hist, HOJE, "2026-12-01")).toEqual([]);
  });
  it("dia típico 31 vira o último dia em fevereiro", () => {
    const h = [
      t({ categoria_id: "x", vencimento: "2026-10-31", valor: 100, status: "pago" }),
      t({ categoria_id: "x", vencimento: "2026-11-30", valor: 100, status: "pago" }),
    ];
    const e = estimarPorHistorico(h, HOJE, "2027-02-28").filter((i) => i.mes === "2027-02");
    expect(e[0].vencimento).toBe("2027-02-28");
  });
});

describe("projeção partindo do saldo", () => {
  const titulos = [
    t({ tipo: "receber", vencimento: "2026-11-20", valor: 1_000 }),                     // atraso a receber
    t({ tipo: "pagar", vencimento: "2026-11-25", valor: 400 }),                         // atraso a pagar
    t({ tipo: "pagar", vencimento: "2026-11-28", valor: 50, status: "previsto" }),      // previsão com data passada
    t({ tipo: "pagar", vencimento: "2026-12-03", valor: 3_000 }),                       // semana 1
    t({ tipo: "receber", vencimento: "2026-12-10", valor: 2_000 }),                     // semana 2
    t({ tipo: "pagar", vencimento: "2026-12-12", valor: 500, status: "previsto" }),     // semana 2, previsão
    t({ tipo: "pagar", vencimento: "2026-12-04", valor: 999, status: "pago", data_baixa: "2026-12-01" }), // pago: fora
    t({ tipo: "pagar", vencimento: "2026-12-04", valor: 999, status: "cancelado" }),    // cancelado: fora
    t({ tipo: "pagar", vencimento: "2027-03-01", valor: 999 }),                         // depois do horizonte
  ];
  const estimados = [{ categoriaId: "sal", vencimento: "2026-12-15", valor: 700, mes: "2026-12" }];

  it("camadas separadas; atraso entra no saldo logo no início; saldo acumula", () => {
    const p = projetarCaixa({ titulos, estimados, hoje: HOJE, periodos: semanasDesde(HOJE, 2), saldoInicial: 2_000 });
    expect(p.comSaldo).toBe(true);
    expect(p.atraso).toEqual({
      entra: { lancado: 1_000, previsto: 0, estimado: 0 },
      sai: { lancado: 400, previsto: 50, estimado: 0 },
      liquido: 550,
    });
    expect(p.periodos[0]).toMatchObject({ liquido: -3_000, saldo: -450 }); // 2.000 + 550 − 3.000
    expect(p.periodos[1].sai).toEqual({ lancado: 0, previsto: 500, estimado: 700 });
    expect(p.periodos[1]).toMatchObject({ liquido: 800, saldo: 350 });
    expect(p.negativo?.inicio).toBe("2026-12-02");
    expect(semanaNegativa(p)).toBe("02/12");
    expect(p.usouEstimativa).toBe(true);
    expect(p.totais.sai).toEqual({ lancado: 3_000, previsto: 500, estimado: 700 });
  });
  it("sem saldo informado parte de zero e avisa (comSaldo = false)", () => {
    const p = projetarCaixa({ titulos, hoje: HOJE, periodos: semanasDesde(HOJE, 2), saldoInicial: null });
    expect(p.comSaldo).toBe(false);
    expect(p.saldoInicial).toBe(0);
    expect(p.periodos[1].saldo).toBe(arredondado(0 + 550 - 3_000 + 2_000 - 500));
    expect(p.usouEstimativa).toBe(false);
  });
  it("saldo em 30/60/90 dias pelos blocos corridos", () => {
    const p = projetarCaixa({ titulos, hoje: HOJE, periodos: blocosDeDias(HOJE, 30, 3), saldoInicial: 10_000 });
    expect(saldoEm(p, "2026-12-31")).toBe(10_000 + 550 - 3_000 + 2_000 - 500);
    expect(saldoEm(p, "2027-03-01")).toBe(p.periodos[2].saldo);
    expect(p.negativo).toBeNull();
  });
});

const arredondado = (n: number) => Math.round(n * 100) / 100;

describe("caixa mês a mês", () => {
  const titulos = [
    t({ tipo: "receber", status: "pago", vencimento: "2026-10-10", data_baixa: "2026-10-12", valor: 5_000 }),
    t({ tipo: "pagar", status: "pago", vencimento: "2026-11-05", data_baixa: "2026-11-05", valor: 2_000, valor_baixa: 2_100 }),
    t({ tipo: "pagar", status: "pago", vencimento: "2026-12-01", data_baixa: "2026-12-01", valor: 300 }),
    t({ tipo: "pagar", status: "aberto", vencimento: "2026-11-20", valor: 400 }),   // atraso → mês corrente
    t({ tipo: "receber", status: "aberto", vencimento: "2026-12-20", valor: 1_000 }),
    t({ tipo: "pagar", status: "previsto", vencimento: "2027-01-10", valor: 600 }),
  ];
  it("6 + 6 meses; realizado pela baixa, previsto pelo vencimento, atraso no mês corrente", () => {
    const pts = caixaMesAMes({ titulos, hoje: HOJE, saldoHoje: 10_000 });
    expect(pts).toHaveLength(12);
    expect(pts[0].mes).toBe("2026-07");
    expect(pts[11].mes).toBe("2027-06");
    const out = pts.find((p) => p.mes === "2026-10")!;
    const nov = pts.find((p) => p.mes === "2026-11")!;
    const dez = pts.find((p) => p.mes === "2026-12")!;
    const jan = pts.find((p) => p.mes === "2027-01")!;
    expect(out.entradas).toBe(5_000);
    expect(nov.saidas).toBe(2_100);
    expect(dez).toMatchObject({ corrente: true, saidas: 300, saidasPrevistas: 400, entradasPrevistas: 1_000 });
    expect(jan.saidasPrevistas).toBe(600);
    // Saldo: hoje 10.000. Fim de nov = 10.000 + 300 (pago em dez volta) = 10.300.
    expect(nov.saldoRealizado).toBe(10_300);
    // Fim de out = 10.300 + 2.100 (pago em nov volta) = 12.400.
    expect(out.saldoRealizado).toBe(12_400);
    // Projetado: dez = 10.000 + 1.000 − 400; jan = −600.
    expect(dez.saldoProjetado).toBe(10_600);
    expect(jan.saldoProjetado).toBe(10_000);
    expect(nov.saldoProjetado).toBe(10_300); // liga as linhas
    expect(dez.saldoRealizado).toBeNull();
  });
  it("sem saldo informado: sem linha realizada, projetada parte de zero", () => {
    const pts = caixaMesAMes({ titulos, hoje: HOJE, saldoHoje: null });
    expect(pts.every((p) => p.saldoRealizado === null)).toBe(true);
    expect(pts.find((p) => p.mes === "2026-11")!.saldoProjetado).toBeNull();
    expect(pts.find((p) => p.mes === "2026-12")!.saldoProjetado).toBe(600);
  });
  it("estimativa entra no previsto do mês", () => {
    const pts = caixaMesAMes({ titulos: [], estimados: [{ categoriaId: "x", vencimento: "2027-02-05", valor: 900, mes: "2027-02" }], hoje: HOJE, saldoHoje: 0 });
    expect(pts.find((p) => p.mes === "2027-02")!.saidasPrevistas).toBe(900);
  });
});

describe("migration 186", () => {
  it("aditiva, idempotente, com BEGIN/COMMIT e sem apagar dado", () => {
    expect(SQL_186).toMatch(/BEGIN;[\s\S]*COMMIT;/);
    expect(SQL_186).toMatch(/ADD COLUMN IF NOT EXISTS saldo_inicial numeric\(14,2\)/);
    expect(SQL_186).toMatch(/ADD COLUMN IF NOT EXISTS saldo_em date/);
    expect(SQL_186).toMatch(/DROP CONSTRAINT IF EXISTS bank_accounts_saldo_coerente/);
    expect(SQL_186).toMatch(/CREATE INDEX IF NOT EXISTS titulos_bank_account_idx/);
    const codigo = SQL_186.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
    expect(codigo).not.toMatch(/\b(DELETE|TRUNCATE|DROP TABLE|DROP COLUMN|UPDATE)\b/i);
    expect(codigo).toMatch(/CHECK \(\(saldo_inicial IS NULL\) = \(saldo_em IS NULL\)\)/);
  });
  it("rollback remove só o que a 186 criou", () => {
    expect(DOWN_186).toMatch(/DROP COLUMN IF EXISTS saldo_em/);
    expect(DOWN_186).toMatch(/DROP COLUMN IF EXISTS saldo_inicial/);
    expect(DOWN_186).toMatch(/DROP INDEX IF EXISTS public\.titulos_bank_account_idx/);
    expect(DOWN_186).not.toMatch(/DROP TABLE/i);
  });
});

describe("período do mês", () => {
  it("mês corrente cortado em hoje na projeção mensal", () => {
    expect(mesesDesde("2026-12-31", 1)).toEqual([{ inicio: "2026-12-31", fim: "2026-12-31" }]);
  });
});
