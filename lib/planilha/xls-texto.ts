/**
 * "XLS" que não é Excel binário. Muitos sistemas de gestão exportam com
 * extensão .xls um destes dois formatos de TEXTO, que o Excel abre sem reclamar:
 *
 *   1. Tabela HTML (<table><tr><td>…) — o "exportar para Excel" mais comum na web.
 *   2. Planilha XML 2003 (SpreadsheetML: <Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet">).
 *
 * O .xls binário de verdade (Excel 97-2003, assinatura OLE2 D0 CF 11 E0) NÃO é
 * lido aqui — quem chama pede para salvar como .xlsx ou CSV.
 *
 * Mesmo contrato de lerXlsxLinhas/parseCsvRegistros: só linhas não vazias, com
 * o número de ordem da linha na tabela (1 = primeira <tr>/<Row>).
 * Primeira tabela/planilha apenas; células mescladas (colspan/ss:MergeAcross)
 * ocupam as colunas que cobrem, com o valor na primeira.
 */

/** Assinatura do .xls binário (OLE2 Compound File). */
export function ehOle2(bytes: Uint8Array): boolean {
  return bytes.length >= 8 && bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0
    && bytes[4] === 0xa1 && bytes[5] === 0xb1 && bytes[6] === 0x1a && bytes[7] === 0xe1;
}

export function ehTabelaHtml(texto: string): boolean {
  return /<table[\s>]/i.test(texto.slice(0, 200_000));
}

export function ehSpreadsheetMl(texto: string): boolean {
  return /urn:schemas-microsoft-com:office:spreadsheet/i.test(texto.slice(0, 5_000)) && /<Row[\s>]/i.test(texto);
}

const ENTIDADES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú",
  Aacute: "Á", Eacute: "É", Iacute: "Í", Oacute: "Ó", Uacute: "Ú",
  atilde: "ã", otilde: "õ", Atilde: "Ã", Otilde: "Õ",
  acirc: "â", ecirc: "ê", ocirc: "ô", Acirc: "Â", Ecirc: "Ê", Ocirc: "Ô",
  agrave: "à", Agrave: "À", ccedil: "ç", Ccedil: "Ç", ordm: "º", ordf: "ª", deg: "°",
};

function decodificarEntidades(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (inteira, nome: string) => {
    if (nome[0] === "#") {
      const cp = nome[1] === "x" || nome[1] === "X" ? parseInt(nome.slice(2), 16) : parseInt(nome.slice(1), 10);
      return Number.isFinite(cp) && cp > 0 ? String.fromCodePoint(cp) : inteira;
    }
    return ENTIDADES[nome] ?? inteira;
  });
}

function textoDeCelula(html: string): string {
  return decodificarEntidades(
    html
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]+>/g, "")
      .replace(/\s+/g, " "),
  ).trim();
}

function fecharLinha(celulas: string[], linhas: string[][], numeros: number[], numero: number) {
  if (celulas.some(c => c.length > 0)) {
    linhas.push(celulas);
    numeros.push(numero);
  }
}

/** Primeira <table> do HTML → linhas de células de texto. */
export function lerTabelaHtml(texto: string): { linhas: string[][]; numeros: number[] } {
  const semComentario = texto.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "");
  const tabela = semComentario.match(/<table\b[\s\S]*?<\/table>/i)?.[0] ?? semComentario;
  const linhas: string[][] = [];
  const numeros: number[] = [];
  let numero = 0;
  for (const tr of tabela.matchAll(/<tr\b[^>]*>([\s\S]*?)(?=<tr\b|<\/table>|$)/gi)) {
    numero++;
    const celulas: string[] = [];
    for (const td of tr[1].matchAll(/<(td|th)\b([^>]*)>([\s\S]*?)(?=<\/?(?:td|th|tr)\b|<\/table>|$)/gi)) {
      const span = Number(td[2].match(/colspan\s*=\s*["']?(\d+)/i)?.[1] ?? 1);
      celulas.push(textoDeCelula(td[3]));
      for (let k = 1; k < Math.min(span, 50); k++) celulas.push("");
    }
    fecharLinha(celulas, linhas, numeros, numero);
  }
  return { linhas, numeros };
}

/** Primeira <Worksheet> de uma planilha XML 2003 → linhas de células de texto. */
export function lerSpreadsheetMl(texto: string): { linhas: string[][]; numeros: number[] } {
  const planilha = texto.match(/<(?:ss:)?Worksheet\b[\s\S]*?<\/(?:ss:)?Worksheet>/i)?.[0] ?? texto;
  const linhas: string[][] = [];
  const numeros: number[] = [];
  let numero = 0;
  for (const row of planilha.matchAll(/<(?:ss:)?Row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:ss:)?Row>)/gi)) {
    const indiceLinha = Number(row[1].match(/(?:ss:)?Index\s*=\s*"(\d+)"/i)?.[1] ?? 0);
    numero = indiceLinha > 0 ? indiceLinha : numero + 1;
    const celulas: string[] = [];
    for (const cel of (row[2] ?? "").matchAll(/<(?:ss:)?Cell\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:ss:)?Cell>)/gi)) {
      const indice = Number(cel[1].match(/(?:ss:)?Index\s*=\s*"(\d+)"/i)?.[1] ?? 0);
      if (indice > 0) while (celulas.length < indice - 1) celulas.push("");
      const dado = (cel[2] ?? "").match(/<(?:ss:)?Data\b[^>]*>([\s\S]*?)<\/(?:ss:)?Data>/i)?.[1] ?? "";
      celulas.push(textoDeCelula(dado));
      const mescla = Number(cel[1].match(/(?:ss:)?MergeAcross\s*=\s*"(\d+)"/i)?.[1] ?? 0);
      for (let k = 0; k < Math.min(mescla, 50); k++) celulas.push("");
    }
    fecharLinha(celulas, linhas, numeros, numero);
  }
  return { linhas, numeros };
}
