/**
 * Leitura de arquivo da importação (lib/importacao/leitura.ts) e os leitores
 * novos de lib/planilha (lerXlsxLinhas, parseCsvRegistros, xls-texto).
 * lerXlsx/parseCsvTexto continuam com o comportamento de antes (os testes
 * planilha-*.test.ts seguem valendo; aqui só a equivalência).
 */

import { ErroLeitura, detectarSeparadorRobusto, lerArquivoPlanilha } from "@/lib/importacao/leitura";
import { lerXlsx, lerXlsxLinhas } from "@/lib/planilha/xlsx";
import { parseCsvRegistros, parseCsvTexto } from "@/lib/planilha/csv";
import { lerSpreadsheetMl, lerTabelaHtml } from "@/lib/planilha/xls-texto";
import { traduzirErroImportacao } from "@/lib/importacao/erros";
import { zip } from "./fixtures/importacao-multbovinos";

describe("erro do banco → mensagem de tela", () => {
  it("migration ainda não aplicada vira 'em ativação', não erro cru", () => {
    expect(traduzirErroImportacao({ code: "PGRST202", message: "Could not find the function public.iniciar_importacao" }).codigo).toBe("em_ativacao");
  });
  it("carga simultânea, bloqueios e posse", () => {
    const e = traduzirErroImportacao({ code: "P0001", message: "importacao_em_andamento", details: "animais.xlsx", hint: "14:05" });
    expect(e).toMatchObject({ codigo: "em_andamento", erro: expect.stringContaining("animais.xlsx, iniciada às 14:05") });
    expect(traduzirErroImportacao({ code: "P0001", message: "desfazer_bloqueado", details: "vendas (2)" }).erro).toContain("vendas (2)");
    expect(traduzirErroImportacao({ code: "P0001", message: "forbidden: cross-tenant access" }).codigo).toBe("proibido");
  });
  it("tempo estourado e trava ocupada são passageiros (o cliente repete/divide)", () => {
    expect(traduzirErroImportacao({ code: "57014", message: "canceling statement due to statement timeout" })).toMatchObject({ codigo: "timeout", transitorio: true });
    expect(traduzirErroImportacao({ code: "55P03", message: "lock timeout" }).transitorio).toBe(true);
    expect(traduzirErroImportacao({ code: "XX000", message: "boom" })).toMatchObject({ codigo: "XX000" });
    expect(traduzirErroImportacao({ code: "XX000", message: "boom" }).transitorio).toBeUndefined();
  });
});

const XLSX = zip({
  "[Content_Types].xml": "<Types/>",
  "xl/workbook.xml": `<workbook xmlns:r="x"><sheets><sheet name="A" sheetId="1" r:id="rId1"/></sheets></workbook>`,
  "xl/_rels/workbook.xml.rels": `<Relationships><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>`,
  "xl/sharedStrings.xml": `<sst><si><t>RELATÓRIO</t></si><si><t>Brinco</t></si><si><t>Sexo</t></si><si><t>A1</t></si><si><t>F</t></si></sst>`,
  "xl/worksheets/sheet1.xml": `<worksheet><sheetData>
    <row r="1"><c r="A1" t="s"><v>0</v></c></row>
    <row r="2"/>
    <row r="4"><c r="A4" t="s"><v>1</v></c><c r="B4" t="s"><v>2</v></c><c r="C4" t="inlineStr"><is><t>Peso</t></is></c></row>
    <row r="5"><c r="A5" t="s"><v>3</v></c><c r="B5" t="s"><v>4</v></c><c r="C5"><v>452.5</v></c></row>
  </sheetData></worksheet>`,
});

describe("xlsx", () => {
  it("linhas brutas com o número da linha do Excel (linha vazia some)", () => {
    expect(lerXlsxLinhas(XLSX)).toEqual({
      linhas: [["RELATÓRIO"], ["Brinco", "Sexo", "Peso"], ["A1", "F", "452.5"]],
      numeros: [1, 4, 5],
    });
  });
  it("lerXlsx (usado pelo pacote do contador e pelas notas) segue igual: 1ª linha não vazia = cabeçalho", () => {
    const t = lerXlsx(XLSX);
    expect(t.cabecalho).toEqual(["RELATÓRIO"]);
    expect(t.linhas).toEqual([["Brinco"], ["A1"]]);
  });
  it("lerArquivoPlanilha reconhece .xlsx e .xls que é OOXML pelos bytes, não pela extensão", () => {
    expect(lerArquivoPlanilha(XLSX, "a.xlsx")).toMatchObject({ formato: "xlsx", numeros: [1, 4, 5] });
    expect(lerArquivoPlanilha(XLSX, "a.xls").formato).toBe("xlsx");
  });
});

describe("xls que é texto", () => {
  const html = `<html><head><meta charset="utf-8"><style>td{}</style></head><body>
    <table><tr><td colspan="3">Relat&oacute;rio de Animais</td></tr>
    <tr><th>Brinco</th><th>Ra&ccedil;a</th><th>Peso</th></tr>
    <tr><td>A1</td><td><b>Nelore</b></td><td>452,5</td></tr>
    <tr><td>A2</td><td>Angus &amp; Nelore</td><td></td></tr></table></body></html>`;

  it("tabela HTML (o 'exportar para Excel' da web)", () => {
    expect(lerTabelaHtml(html).linhas).toEqual([
      ["Relatório de Animais", "", ""],
      ["Brinco", "Raça", "Peso"],
      ["A1", "Nelore", "452,5"],
      ["A2", "Angus & Nelore", ""],
    ]);
    expect(lerArquivoPlanilha(Buffer.from(html, "utf8"), "animais.xls").formato).toBe("html");
  });

  const xml = `<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
    <Worksheet ss:Name="Animais"><Table>
      <Row><Cell ss:MergeAcross="2"><Data ss:Type="String">Relatório</Data></Cell></Row>
      <Row ss:Index="3"><Cell><Data ss:Type="String">Brinco</Data></Cell><Cell ss:Index="3"><Data ss:Type="String">Peso</Data></Cell></Row>
      <Row><Cell><Data ss:Type="String">A1</Data></Cell><Cell/><Cell><Data ss:Type="Number">452.5</Data></Cell></Row>
    </Table></Worksheet></Workbook>`;

  it("planilha XML 2003 (SpreadsheetML)", () => {
    expect(lerSpreadsheetMl(xml)).toEqual({
      linhas: [["Relatório", "", ""], ["Brinco", "", "Peso"], ["A1", "", "452.5"]],
      numeros: [1, 3, 4],
    });
    expect(lerArquivoPlanilha(Buffer.from(xml, "utf8"), "animais.xls").formato).toBe("xml");
  });
});

describe("csv", () => {
  it("separador pela consistência, mesmo com título sem separador no topo", () => {
    const texto = "Relatório de animais\nEmitido em 01/11/2026\nBrinco,Sexo,Peso\nA1,F,450\nA2,M,380\n";
    expect(detectarSeparadorRobusto(texto)).toBe(",");
    expect(detectarSeparadorRobusto("Título\nA\tB\tC\n1\t2\t3\n")).toBe("\t");
    expect(detectarSeparadorRobusto("Título;\nBrinco;Peso;Data\nA1;452,5;01/10/2026\nA2;380;02/10/2026\n")).toBe(";");
  });

  it("registros com a linha física de início (aspas com quebra de linha contam)", () => {
    const r = parseCsvRegistros('Título\n\nBrinco;Obs\nA1;"linha 1\nlinha 2"\nA2;ok\n', ";");
    expect(r.linhas).toEqual([["Título"], ["Brinco", "Obs"], ["A1", "linha 1\nlinha 2"], ["A2", "ok"]]);
    expect(r.numeros).toEqual([1, 3, 4, 6]);
  });

  it("parseCsvTexto (contrato antigo) segue igual", () => {
    expect(parseCsvTexto("a;b\n1;2;3\n4\n")).toEqual({ cabecalho: ["a", "b"], linhas: [["1", "2"], ["4", ""]], separador: ";" });
  });

  it("Latin-1 e BOM UTF-8", () => {
    const latin = Buffer.from("Brinco;Raça\nA1;Nelore\n", "latin1");
    expect(lerArquivoPlanilha(latin, "a.csv")).toMatchObject({ formato: "csv", codificacao: "Latin-1", linhas: [["Brinco", "Raça"], ["A1", "Nelore"]] });
    const bom = Buffer.from("﻿Brinco;Raça\nA1;Nelore\n", "utf8");
    expect(lerArquivoPlanilha(bom, "a.csv").linhas[0]).toEqual(["Brinco", "Raça"]);
  });
});

describe("recusas com instrução", () => {
  it("xls binário (Excel 97-2003)", () => {
    const ole2 = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0]);
    expect(() => lerArquivoPlanilha(ole2, "animais.xls")).toThrow(ErroLeitura);
    expect(() => lerArquivoPlanilha(ole2, "animais.xls")).toThrow(/salve como/);
  });
  it("PDF, vazio e binário qualquer", () => {
    expect(() => lerArquivoPlanilha(Buffer.from("%PDF-1.7 ..."), "a.pdf")).toThrow(/PDF/);
    expect(() => lerArquivoPlanilha(Buffer.alloc(0), "a.csv")).toThrow(/vazio/);
    expect(() => lerArquivoPlanilha(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]), "foto.csv")).toThrow(ErroLeitura);
  });
});
