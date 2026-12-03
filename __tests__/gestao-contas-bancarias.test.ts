/**
 * Tests: lib/gestao/bancos.ts — cadastro de conta bancária (Financeiro 2.0).
 *
 * O que se protege: (1) banco digitado de qualquer jeito vira código + nome,
 * e banco fora da lista fica SEM código (nunca um código inventado); (2) o
 * saldo aceita o formato brasileiro e o negativo do cheque especial.
 */

import { BANCOS, lerBanco, lerSaldo, rotuloBanco } from "@/lib/gestao/bancos";

describe("banco", () => {
  it("lista sem código repetido, opção no formato 'código · nome'", () => {
    expect(new Set(BANCOS.map((b) => b.codigo)).size).toBe(BANCOS.length);
    expect(BANCOS.every((b) => /^\d{3}$/.test(b.codigo))).toBe(true);
    expect(rotuloBanco(BANCOS[0])).toBe("001 · Banco do Brasil");
  });
  it("lê a opção da lista, só o código, ou só o nome (sem acento e caixa)", () => {
    expect(lerBanco("001 · Banco do Brasil")).toEqual({ codigo: "001", nome: "Banco do Brasil" });
    expect(lerBanco("748")).toEqual({ codigo: "748", nome: "Sicredi" });
    expect(lerBanco("  caixa economica federal ")).toEqual({ codigo: "104", nome: "Caixa Econômica Federal" });
    expect(lerBanco("756 - Sicoob Credicitrus")).toEqual({ codigo: "756", nome: "Sicoob Credicitrus" });
  });
  it("banco fora da lista: código digitado com nome, ou sem código", () => {
    expect(lerBanco("999 · Cooperativa Local")).toEqual({ codigo: "999", nome: "Cooperativa Local" });
    expect(lerBanco("Cooperativa Local")).toEqual({ codigo: "", nome: "Cooperativa Local" });
    expect(lerBanco("999")).toBeNull();
    expect(lerBanco("")).toBeNull();
    expect(lerBanco("x")).toBeNull();
  });
});

describe("saldo", () => {
  it("formato brasileiro, ponto decimal e negativo", () => {
    expect(lerSaldo("12.500,00")).toBe(12_500);
    expect(lerSaldo("R$ 1.234,56")).toBe(1_234.56);
    expect(lerSaldo("1234.5")).toBe(1_234.5);
    expect(lerSaldo("-800,00")).toBe(-800);
    expect(lerSaldo("−2.000")).toBe(-2_000);
    expect(lerSaldo("0")).toBe(0);
  });
  it("recusa o que não é número", () => {
    expect(lerSaldo("")).toBeNull();
    expect(lerSaldo("abc")).toBeNull();
    expect(lerSaldo("1,2,3")).toBeNull();
    expect(lerSaldo("12,345")).toBeNull();
  });
});
