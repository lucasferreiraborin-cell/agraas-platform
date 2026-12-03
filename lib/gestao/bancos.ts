/**
 * Bancos mais comuns no crédito rural, com o código de compensação (COMPE)
 * usado no registro 0050 do LCDPR (bank_accounts.banco_codigo). Lista de
 * sugestão: o produtor pode digitar outro banco. Puro — testado em
 * __tests__/gestao-contas-bancarias.test.ts.
 */

export type Banco = { codigo: string; nome: string };

export const BANCOS: Banco[] = [
  { codigo: "001", nome: "Banco do Brasil" },
  { codigo: "748", nome: "Sicredi" },
  { codigo: "756", nome: "Sicoob" },
  { codigo: "104", nome: "Caixa Econômica Federal" },
  { codigo: "237", nome: "Bradesco" },
  { codigo: "341", nome: "Itaú" },
  { codigo: "033", nome: "Santander" },
  { codigo: "133", nome: "Cresol" },
  { codigo: "041", nome: "Banrisul" },
  { codigo: "004", nome: "Banco do Nordeste" },
  { codigo: "003", nome: "Banco da Amazônia" },
  { codigo: "085", nome: "Ailos" },
  { codigo: "136", nome: "Unicred" },
  { codigo: "070", nome: "BRB" },
  { codigo: "260", nome: "Nubank" },
  { codigo: "077", nome: "Banco Inter" },
  { codigo: "336", nome: "C6 Bank" },
  { codigo: "208", nome: "BTG Pactual" },
  { codigo: "422", nome: "Safra" },
];

/** Como a opção aparece na lista: "001 · Banco do Brasil". */
export const rotuloBanco = (b: Banco) => `${b.codigo} · ${b.nome}`;

const sem = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Lê o banco digitado: "001 · Banco do Brasil", "001", "banco do brasil",
 * "Sicredi" ou um banco fora da lista ("Cooperativa X"). Código desconhecido
 * fica vazio (nunca um código inventado). null quando não dá para usar.
 */
export function lerBanco(bruto: string | null | undefined): Banco | null {
  const s = (bruto ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (!s) return null;
  const m = /^(\d{3})\s*(?:[·\-–—|:]\s*(.*))?$/.exec(s);
  if (m) {
    const conhecido = BANCOS.find((b) => b.codigo === m[1]);
    const nome = (m[2] ?? "").trim();
    if (conhecido) return { codigo: conhecido.codigo, nome: nome && sem(nome) !== sem(conhecido.nome) ? nome : conhecido.nome };
    return nome.length >= 2 ? { codigo: m[1], nome } : null;
  }
  const n = sem(s);
  const conhecido = BANCOS.find((b) => sem(b.nome) === n);
  if (conhecido) return conhecido;
  return s.length >= 2 ? { codigo: "", nome: s } : null;
}

/**
 * Valor de saldo digitado: aceita "1.234,56", "1234.56", "-500", "−2.000" e
 * "R$ 10.000". Pode ser negativo (cheque especial). null quando inválido.
 */
export function lerSaldo(bruto: string | null | undefined): number | null {
  let s = (bruto ?? "").replace(/\s|R\$/g, "").replace(/[−–]/g, "-");
  if (!s) return null;
  const negativo = s.startsWith("-");
  if (negativo) s = s.slice(1);
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n > 9_999_999_999) return null;
  return (negativo ? -1 : 1) * Math.round(n * 100) / 100;
}
