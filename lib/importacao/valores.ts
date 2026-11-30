/** Números e datas como chegam de planilha brasileira. Puro. */

import type { Origem } from "@/lib/importacao/tipos";
import { limparTexto } from "@/lib/importacao/texto";

/**
 * "452,5" · "1.234,5" · "452.5" · "1,234.5" · "452 kg" → número.
 * Na origem xlsx a célula numérica chega como o Excel gravou ("1234.5"), então
 * ponto é decimal; no CSV brasileiro "1.234" é milhar.
 */
export function parseNumero(v: string | null | undefined, origem: Origem): number | null {
  const s = limparTexto(v).replace(/\s+/g, "").replace(/kg$/i, "");
  if (!s) return null;
  if (origem === "xlsx" && /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(s)) return Number(s);
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) return Number(s.replace(/\./g, "").replace(",", "."));
  if (/^-?\d+(,\d+)?$/.test(s)) return Number(s.replace(",", "."));
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return Number(s.replace(/,/g, ""));
  if (/^-?\d+\.\d+$/.test(s)) return Number(s);
  return null;
}

/** Inteiro não negativo ("2", "2,0", "02") ou null. */
export function parseInteiro(v: string | null | undefined, origem: Origem): number | null {
  const n = parseNumero(v, origem);
  if (n == null || n < 0 || Math.abs(n - Math.round(n)) > 1e-9) return null;
  return Math.round(n);
}

/**
 * Serial do Excel (sistema 1900) → YYYY-MM-DD. Mesma conta de
 * lib/planilha/xlsx.ts#excelSerialParaIso (lá importa node:zlib, não entra no
 * navegador) — o teste confere que as duas batem.
 */
export function serialExcelParaIso(serial: number): string {
  const dias = Math.floor(serial) - (serial >= 61 ? 2 : 1);
  return new Date(Date.UTC(1900, 0, 1) + dias * 86_400_000).toISOString().slice(0, 10);
}

export type DataLida = { iso: string | null; aviso?: string; erro?: string };

function montar(ano: number, mes: number, dia: number, aviso?: string): DataLida {
  if (ano < 1900 || ano > 2100 || mes < 1 || mes > 12 || dia < 1 || dia > 31) return { iso: null, erro: "data inválida" };
  const dt = new Date(Date.UTC(ano, mes - 1, dia));
  if (dt.getUTCFullYear() !== ano || dt.getUTCMonth() !== mes - 1 || dt.getUTCDate() !== dia) {
    return { iso: null, erro: "data inexistente no calendário" };
  }
  return { iso: dt.toISOString().slice(0, 10), aviso };
}

/** Ano de 2 dígitos: século atual, a não ser que caia no futuro. */
function expandirAno(aa: number, hojeIso: string): number {
  const atual = Number(hojeIso.slice(0, 4));
  const candidato = 2000 + aa;
  return candidato > atual + 1 ? 1900 + aa : candidato;
}

/**
 * Datas de planilha BR: "15/07/2024", "15-07-24", "2024-07-15", "15/07/2024 00:00",
 * serial do Excel (45488), "07/2024" (sem dia → dia 1, com aviso). "07/25/2024"
 * só pode ser mês/dia — lida assim, com aviso.
 */
export function parseData(v: string | null | undefined, hojeIso: string): DataLida {
  const s = limparTexto(v);
  if (!s) return { iso: null };

  if (/^\d+(\.\d+)?$/.test(s)) {
    const n = Number(s);
    if (n >= 20_000 && n <= 80_000) return { iso: serialExcelParaIso(n) };
    return { iso: null, erro: `data não reconhecida: "${s}"` };
  }

  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/.exec(s);
  if (m) return montar(Number(m[1]), Number(m[2]), Number(m[3]));

  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?:\s.*)?$/.exec(s);
  if (m) {
    let dia = Number(m[1]);
    let mes = Number(m[2]);
    const ano = m[3].length === 2 ? expandirAno(Number(m[3]), hojeIso) : Number(m[3]);
    let aviso: string | undefined;
    if (mes > 12 && dia <= 12) {
      [dia, mes] = [mes, dia];
      aviso = "data no formato mês/dia — lida como dia/mês";
    }
    return montar(ano, mes, dia, aviso);
  }

  m = /^(\d{1,2})[/.-](\d{4})$/.exec(s);
  if (m) return montar(Number(m[2]), Number(m[1]), 1, "dia não informado — usado o dia 1");

  return { iso: null, erro: `data não reconhecida: "${s}"` };
}

/** Meses completos entre duas datas ISO. */
export function idadeEmMeses(nascimentoIso: string, hojeIso: string): number {
  const [a1, m1, d1] = nascimentoIso.split("-").map(Number);
  const [a2, m2, d2] = hojeIso.split("-").map(Number);
  let meses = (a2 - a1) * 12 + (m2 - m1);
  if (d2 < d1) meses -= 1;
  return meses;
}

/** Arredonda para centésimos sem erro de ponto flutuante acumulado. */
export function centesimos(n: number): number {
  return Math.round(n * 100);
}
