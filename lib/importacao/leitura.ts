/**
 * Bytes do arquivo → linhas brutas. SÓ NO SERVIDOR (os leitores de
 * lib/planilha usam node:zlib/Buffer). O resto de lib/importacao é puro.
 *
 * Formatos: .xlsx; .xls que na verdade é OOXML (zip), tabela HTML ou XML 2003
 * (muitos sistemas exportam assim); .csv/.txt em UTF-8 ou Latin-1 com ";", ",",
 * tab ou "|". O .xls binário do Excel 97-2003 é recusado com instrução.
 */

import type { Origem } from "@/lib/importacao/tipos";
import { ehXlsx, lerXlsxLinhas } from "@/lib/planilha/xlsx";
import { decodificar, parseCsvRegistros } from "@/lib/planilha/csv";
import { ehOle2, ehSpreadsheetMl, ehTabelaHtml, lerSpreadsheetMl, lerTabelaHtml } from "@/lib/planilha/xls-texto";

export class ErroLeitura extends Error {}

export type PlanilhaBruta = {
  linhas: string[][];
  numeros: number[];
  formato: Origem;
  codificacao: string;
};

/** Separador pela consistência nas primeiras linhas (título em cima não engana). */
export function detectarSeparadorRobusto(texto: string): string {
  const linhas = texto.replace(/\r\n?/g, "\n").split("\n").filter(l => l.trim()).slice(0, 60);
  let melhor = ";";
  let melhorPontos = -1;
  for (const sep of [";", "\t", ",", "|"]) {
    const contagens = linhas.map(l => {
      let n = 0;
      let aspas = false;
      for (const ch of l) {
        if (ch === '"') aspas = !aspas;
        else if (ch === sep && !aspas) n++;
      }
      return n;
    }).filter(n => n > 0);
    if (contagens.length === 0) continue;
    const freq = new Map<number, number>();
    for (const n of contagens) freq.set(n, (freq.get(n) ?? 0) + 1);
    const [moda, vezes] = [...freq.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
    const pontos = vezes * 1000 + moda;
    if (pontos > melhorPontos) { melhor = sep; melhorPontos = pontos; }
  }
  return melhor;
}

export function lerArquivoPlanilha(bytes: Uint8Array, nomeArquivo: string): PlanilhaBruta {
  if (bytes.length === 0) throw new ErroLeitura("O arquivo está vazio.");
  const nome = nomeArquivo.toLowerCase();

  if (ehXlsx(bytes)) {
    try {
      const { linhas, numeros } = lerXlsxLinhas(bytes);
      return { linhas, numeros, formato: "xlsx", codificacao: "xlsx" };
    } catch (e) {
      throw new ErroLeitura(`Não foi possível abrir a planilha: ${e instanceof Error ? e.message : String(e)}.`);
    }
  }
  if (ehOle2(bytes)) {
    throw new ErroLeitura("Este .xls é do formato antigo do Excel (97-2003). Abra no Excel, salve como \"Pasta de Trabalho do Excel (.xlsx)\" ou CSV e envie de novo.");
  }
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    throw new ErroLeitura("Isto é um PDF. Exporte a lista de animais como planilha (.xlsx ou CSV).");
  }

  const { texto, codificacao } = decodificar(bytes);
  if (/[\u0000-\u0008\u000e-\u001a]/.test(texto.slice(0, 4000))) {
    throw new ErroLeitura("Formato não reconhecido. Envie a planilha em .xlsx, .xls ou CSV.");
  }

  if (ehSpreadsheetMl(texto)) {
    const { linhas, numeros } = lerSpreadsheetMl(texto);
    return { linhas, numeros, formato: "xml", codificacao };
  }
  if (ehTabelaHtml(texto)) {
    const { linhas, numeros } = lerTabelaHtml(texto);
    return { linhas, numeros, formato: "html", codificacao };
  }
  if (nome.endsWith(".xlsx")) {
    throw new ErroLeitura("O arquivo tem extensão .xlsx mas não é uma planilha do Excel. Exporte de novo.");
  }

  const { linhas, numeros } = parseCsvRegistros(texto, detectarSeparadorRobusto(texto));
  return { linhas, numeros, formato: "csv", codificacao };
}
