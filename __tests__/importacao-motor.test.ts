/**
 * Motor de importação de animais (lib/importacao) — normalização, cabeçalho,
 * mapeamento e o pipeline completo sobre a fixture SINTÉTICA no formato
 * Multbovinos (__tests__/fixtures/importacao-multbovinos.ts).
 */

import fs from "node:fs";
import path from "node:path";
import { chaveCodigo, maeDoCodigo } from "@/lib/importacao/codigo";
import { parseData, parseNumero, serialExcelParaIso, idadeEmMeses } from "@/lib/importacao/valores";
import {
  CONTA_DA_CATEGORIA, derivarCategoria, normalizarCategoria, normalizarRaca, normalizarSexo, normalizarSituacao,
} from "@/lib/importacao/animal";
import { detectarCabecalho, sugerirMapeamento } from "@/lib/importacao/perfil";
import { processarPlanilha, pareceCodigo, calcularTotais } from "@/lib/importacao/processar";
import { lerArquivoPlanilha } from "@/lib/importacao/leitura";
import { excelSerialParaIso } from "@/lib/planilha/xlsx";
import type { Existente } from "@/lib/importacao/tipos";
import {
  gerarRebanho, montarRelatorio, paraCsv, paraXlsx, totaisEsperados, HOJE_FIXTURE,
} from "./fixtures/importacao-multbovinos";

// ── Chave do código: MESMOS casos de supabase/tests/179_importacao.sql (T1),
// conferidos contra a expressão SQL no Postgres de produção em 25/11/2026.
const CASOS_CHAVE: Array<[string, string]> = [
  ["A123", "A123"], ["a123", "A123"], [" A 123 ", "A123"], ["A0123", "A123"], ["0123", "123"],
  ["123", "123"], ["1031/26", "1031/26"], ["1031/026", "1031/26"], ["01031/26", "1031/26"],
  ["A99/26/2", "A99/26/2"], ["A099/06/02", "A99/6/2"], ["0", "0"], ["00", "0"], ["000", "0"],
  ["1000", "1000"], ["A0", "A0"], ["A00", "A0"], ["A-007", "A-7"], ["BER-001", "BER-1"],
  ["ber 001", "BER1"], ["A 123", "A123"], ["A\t12", "A12"], ["Ａ１２３", "A123"],
  ["10/05", "10/5"], ["0101", "101"], ["", ""], ["   ", ""], ["T-01", "T-1"], ["x0y0z", "X0Y0Z"],
  ["2026/0001", "2026/1"],
];

describe("chaveCodigo = public.chave_codigo_animal", () => {
  it.each(CASOS_CHAVE)("%j → %j", (entrada, esperado) => {
    expect(chaveCodigo(entrada)).toBe(esperado);
  });
  it("a tabela é a mesma do teste SQL da 179", () => {
    const sql = fs.readFileSync(path.join(process.cwd(), "supabase/tests/179_importacao.sql"), "utf8");
    expect(sql).toContain("'A123|A123|A123|A123|123|1031/26|1031/26|A99/6/2|0|1000|A0|A-7|BER1|A123|A12|A123|10/5|101|<null>|<null>'");
  });
});

describe("mãe pelo código (padrão mãe/ano)", () => {
  it("lê mãe e confere o ano com o nascimento", () => {
    expect(maeDoCodigo("1031/26", "2026-03-01")).toEqual({ mae: "1031", anoConfere: true });
    expect(maeDoCodigo("A123/25", "2026-01-10")).toEqual({ mae: "A123", anoConfere: false });
    expect(maeDoCodigo("A99/26/2", null)).toEqual({ mae: "A99", anoConfere: null });
    expect(maeDoCodigo("A123", "2026-01-10")).toBeNull();
    expect(maeDoCodigo("ABC/26", "2026-01-10")).toBeNull();
  });
});

describe("números e datas de planilha BR", () => {
  it("números", () => {
    expect(parseNumero("452,5", "csv")).toBe(452.5);
    expect(parseNumero("1.234,5", "csv")).toBe(1234.5);
    expect(parseNumero("1.234", "csv")).toBe(1234);
    expect(parseNumero("452.5", "csv")).toBe(452.5);
    expect(parseNumero("1,234.5", "csv")).toBe(1234.5);
    expect(parseNumero("452 kg", "csv")).toBe(452);
    expect(parseNumero("452.5", "xlsx")).toBe(452.5);
    expect(parseNumero("abc", "csv")).toBeNull();
    expect(parseNumero("", "csv")).toBeNull();
  });
  it("datas: BR, ISO, ano curto, serial do Excel, mês/ano, mês/dia", () => {
    const hoje = "2026-11-20";
    expect(parseData("15/07/2024", hoje).iso).toBe("2024-07-15");
    expect(parseData("15-07-24", hoje).iso).toBe("2024-07-15");
    expect(parseData("2024-07-15 00:00:00", hoje).iso).toBe("2024-07-15");
    expect(parseData("15/07/2024 00:00", hoje).iso).toBe("2024-07-15");
    expect(parseData("45536", hoje).iso).toBe("2024-09-01");
    expect(parseData("07/2024", hoje)).toMatchObject({ iso: "2024-07-01", aviso: expect.stringMatching(/dia/) });
    expect(parseData("07/25/2024", hoje)).toMatchObject({ iso: "2024-07-25", aviso: expect.stringMatching(/mês\/dia/) });
    expect(parseData("31/02/2024", hoje).iso).toBeNull();
    expect(parseData("ontem", hoje).iso).toBeNull();
    expect(parseData("01/01/99", hoje).iso).toBe("1999-01-01");
  });
  it("serial do Excel do motor = o de lib/planilha (que não entra no navegador)", () => {
    for (const s of [1, 59, 60, 61, 25569, 36526, 45536, 46000.75]) expect(serialExcelParaIso(s)).toBe(excelSerialParaIso(s));
  });
  it("idade em meses completos", () => {
    expect(idadeEmMeses("2025-12-25", "2026-11-20")).toBe(10);
    expect(idadeEmMeses("2024-11-20", "2026-11-20")).toBe(24);
  });
});

describe("sexo, raça, situação", () => {
  it("sexo", () => {
    expect(normalizarSexo("M")).toBe("Male");
    expect(normalizarSexo("Fêmea")).toBe("Female");
    expect(normalizarSexo("MACHO CASTRADO")).toBe("Male");
    expect(normalizarSexo("")).toBeNull();
    expect(normalizarSexo("X")).toBeUndefined();
  });
  it("raça", () => {
    expect(normalizarRaca("NELORE")).toBe("Nelore");
    expect(normalizarRaca("tabapua")).toBe("Tabapuã");
    expect(normalizarRaca("mestiço")).toBe("Cruzado");
    expect(normalizarRaca("SENEPOL X NELORE")).toBe("Senepol x Nelore");
  });
  it("situação: rebanho e reprodutiva", () => {
    expect(normalizarSituacao("Ativo")).toMatchObject({ status: "active", reprodutivo: null });
    expect(normalizarSituacao("Vendido")).toMatchObject({ status: "sold" });
    expect(normalizarSituacao("Morto")).toMatchObject({ status: "inactive" });
    expect(normalizarSituacao("Prenha")).toMatchObject({ status: "active", reprodutivo: "prenha" });
    expect(normalizarSituacao("Ativo - Parida")).toMatchObject({ status: "active", reprodutivo: "lactante" });
    expect(normalizarSituacao("Quarentena")).toMatchObject({ reconhecida: false });
  });
});

describe("categoria → vocabulário do CPC 29 (migration 150)", () => {
  /** CASE do _fn_animals_set_conta_contabil, lido do arquivo da migration. */
  function mapaDaMigration150(): Map<string, string> {
    const sql = fs.readFileSync(path.join(process.cwd(), "supabase/migrations/150_animals_cpc29.sql"), "utf8");
    const corpo = sql.slice(sql.indexOf("NEW.conta_contabil := CASE"), sql.indexOf("ELSE '1.1.06'"));
    const mapa = new Map<string, string>();
    for (const m of corpo.matchAll(/WHEN v_cat_norm (?:IN \(([^)]*)\)|= '([^']+)')\s+THEN '([\d.]+)'/g)) {
      const nomes = m[1] ? [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1]) : [m[2]];
      for (const n of nomes) mapa.set(n, m[3]);
    }
    return mapa;
  }

  it("toda categoria canônica tem a conta que o trigger dá a ela", () => {
    const mapa = mapaDaMigration150();
    expect(mapa.size).toBeGreaterThan(10);
    for (const [categoria, conta] of Object.entries(CONTA_DA_CATEGORIA)) {
      expect([categoria, mapa.get(categoria.toLowerCase())]).toEqual([categoria, conta]);
    }
  });

  it("rótulos de sistema → canônica; bezerro(a) segue o sexo; vaca ganha a situação", () => {
    expect(normalizarCategoria("Garrote", "Male", null)).toEqual({ categoria: "Recria", reconhecida: true });
    expect(normalizarCategoria("Boi Magro", "Male", null).categoria).toBe("Boi em engorda");
    expect(normalizarCategoria("Bezerro(a)", "Female", null).categoria).toBe("Bezerra");
    expect(normalizarCategoria("VACA", "Female", "prenha").categoria).toBe("Vaca gestante");
    expect(normalizarCategoria("Vaca Parida", "Female", null).categoria).toBe("Vaca lactante");
    expect(normalizarCategoria("Novilha de reposição", "Female", null).categoria).toBe("Novilha de reposição");
    expect(normalizarCategoria("Vaca de Descarte", "Female", null)).toEqual({ categoria: "Vaca de Descarte", reconhecida: false });
  });

  it("dedução por sexo, idade, partos e situação", () => {
    const d = (p: Partial<Parameters<typeof derivarCategoria>[0]>) =>
      derivarCategoria({ sexo: null, idadeMeses: null, ordemParto: null, reprodutivo: null, tipo: null, ...p })?.categoria ?? null;
    expect(d({ sexo: "Female", idadeMeses: 5 })).toBe("Bezerra");
    expect(d({ sexo: "Female", idadeMeses: 20 })).toBe("Novilha");
    expect(d({ sexo: "Female", idadeMeses: 20, reprodutivo: "prenha" })).toBe("Novilha de reposição");
    expect(d({ sexo: "Female", ordemParto: 2, reprodutivo: "prenha" })).toBe("Vaca gestante");
    expect(d({ sexo: "Female", idadeMeses: 50 })).toBe("Vaca");
    expect(d({ sexo: "Male", idadeMeses: 8 })).toBe("Bezerro");
    expect(d({ sexo: "Male", idadeMeses: 18 })).toBe("Recria");
    expect(d({ sexo: "Male", idadeMeses: 40 })).toBe("Boi em engorda");
    expect(d({ sexo: "Male", idadeMeses: 40, tipo: "Reprodutor" })).toBe("Touro reprodutor");
    expect(d({ idadeMeses: 3 })).toBe("Cria");
    expect(d({ sexo: "Male" })).toBeNull();
  });
});

describe("cabeçalho e mapeamento", () => {
  const relatorio = [
    ["RELATÓRIO DE ANIMAIS"],
    ["Fazenda Sintética", "", "Emitido em 01/11/2026"],
    ["Brinco", "Sexo", "Data de Nascimento", "Raça", "Categoria", "Peso (kg)", "Mãe", ""],
    ["A1", "F", "10/03/2020", "Nelore", "Vaca", "450", "", "x"],
  ];

  it("acha o cabeçalho abaixo das linhas de título", () => {
    expect(detectarCabecalho(relatorio)).toEqual({ indice: 2, reconhecido: true });
  });

  it("casa por rótulo inteiro; coluna sem título não casa com nada (bug do prefixo)", () => {
    const s = sugerirMapeamento(relatorio[2], relatorio.slice(3));
    expect(s.mapeamento).toEqual({ codigo: 0, sexo: 1, nascimento: 2, raca: 3, categoria: 4, peso: 5, mae: 6 });
    expect(Object.values(s.mapeamento)).not.toContain(7);
    expect(sugerirMapeamento(["Numerador", "Pesado"], []).mapeamento).toEqual({});
  });

  it("'Última pesagem' vira data ou peso pelo conteúdo", () => {
    const cab = ["Brinco", "Peso", "Última Pesagem", "Sexo"];
    expect(sugerirMapeamento(cab, [["A1", "450", "15/10/2026", "F"], ["A2", "380", "16/10/2026", "M"]]).mapeamento.data_peso).toBe(2);
    expect(sugerirMapeamento(["Brinco", "Última Pesagem", "Sexo", "Raça"], [["A1", "450", "F", "Nelore"]]).mapeamento.peso).toBe(1);
  });

  it("formato desconhecido cai no mapeamento assistido", () => {
    const d = detectarCabecalho([["col1", "col2", "col3"], ["a", "b", "c"]]);
    expect(d.reconhecido).toBe(false);
    expect(d.indice).toBe(0);
  });

  it("cara de brinco × subtítulo", () => {
    for (const c of ["A123", "1031/26", "BER-001", "T-01", "4521", "N2001"]) expect(pareceCodigo(c)).toBe(true);
    for (const c of ["Pasto 3", "Lote Engorda", "Total"]) expect(pareceCodigo(c)).toBe(false);
  });
});

// ── Pipeline completo na fixture ─────────────────────────────────────────────

const rebanho = gerarRebanho(1450, 179);
const relatorio = montarRelatorio(rebanho);
const semExistentes = new Map<string, Existente>();

function processarArquivo(bytes: Buffer, nome: string, existentes: ReadonlyMap<string, Existente> = semExistentes) {
  const bruta = lerArquivoPlanilha(bytes, nome);
  return processarPlanilha(bruta.linhas, { origem: bruta.formato, hoje: HOJE_FIXTURE, existentes, numeros: bruta.numeros });
}

describe.each([
  ["CSV Latin-1 com ;", () => paraCsv(relatorio), "animais.csv"],
  ["XLSX com datas em serial", () => paraXlsx(relatorio), "animais.xlsx"],
  [".xls que na verdade é OOXML", () => paraXlsx(relatorio), "animais.xls"],
])("fixture Multbovinos — %s", (_nome, gerar, arquivo) => {
  const previa = processarArquivo(gerar(), arquivo);

  it("tem mais de 1.000 animais (o limite que duplicou a carga de 17/11)", () => {
    expect(rebanho.length).toBeGreaterThan(1000);
  });

  it("reconhece o perfil e pula as linhas de título", () => {
    expect(previa.reconhecido).toBe(true);
    expect(previa.linhaCabecalho).toBe(4);
    expect(previa.cabecalho[0]).toBe("Brinco");
  });

  it("totais de controle = o que a fixture diz", () => {
    expect(previa.totais).toEqual(totaisEsperados(relatorio.esperados));
  });

  it("ignora cabeçalho repetido, subtítulo, rodapé e linha repetida; bloqueia o que não pode entrar", () => {
    expect(previa.resumo.ignoradas).toBe(relatorio.ignoradas);
    expect(previa.resumo.bloqueadas).toBe(relatorio.bloqueadas);
    const bloqueios = previa.ocorrencias.filter(o => o.nivel === "bloqueio").map(o => o.motivo);
    expect(bloqueios.some(m => /código repetido na planilha/.test(m))).toBe(true);
    expect(bloqueios.some(m => /sem brinco/.test(m))).toBe(true);
  });

  it("categoria, status, mãe e pai como a fixture espera, animal a animal", () => {
    const porCodigo = new Map(previa.linhas.map(l => [l.codigo, l]));
    for (const a of relatorio.esperados) {
      const l = porCodigo.get(a.codigo)!;
      expect([a.codigo, l.categoria]).toEqual([a.codigo, a.categoriaEsperada]);
      expect([a.codigo, l.sexo]).toEqual([a.codigo, a.sexo]);
      expect([a.codigo, l.mae_codigo]).toEqual([a.codigo, a.maeEsperada]);
      expect([a.codigo, l.mae_inferida]).toEqual([a.codigo, a.maeInferida]);
      expect([a.codigo, l.pai_codigo != null]).toEqual([a.codigo, a.paiNoRebanho]);
      if (a.statusEsperado === "sold") expect(l.status).toBe("sold");
      if (a.pai && !a.paiNoRebanho) expect(l.extras.pai).toBe(a.pai);
    }
  });

  it("guarda o que não tem coluna própria em dados_importados", () => {
    const vaca = previa.linhas.find(l => l.extras.ordem_parto)!;
    expect(vaca.extras).toMatchObject({ pasto: expect.stringMatching(/^Pasto/), lote_alimentar: expect.any(String), grau_sangue: expect.any(String) });
  });

  it("pais antes dos filhos (a gravação é em blocos)", () => {
    const posicao = new Map(previa.linhas.map((l, i) => [chaveCodigo(l.codigo), i]));
    for (const [i, l] of previa.linhas.entries()) {
      for (const p of [l.pai_codigo, l.mae_codigo]) {
        if (p && posicao.has(chaveCodigo(p))) expect(posicao.get(chaveCodigo(p))!).toBeLessThan(i);
      }
    }
  });

  it("números de linha apontam para a linha real do arquivo", () => {
    const sem = previa.ocorrencias.find(o => /sem brinco/.test(o.motivo))!;
    expect(sem.linha).toBe(relatorio.linhas.length - 1);
  });
});

describe("já cadastrados (bug 1: o caminho antigo só via 1.000)", () => {
  it("classifica novos × já cadastrados pela chave, com mais de 1.000 existentes", () => {
    const existentes = new Map<string, Existente>();
    rebanho.slice(0, 1200).forEach(a => existentes.set(chaveCodigo(a.codigo), { n: 1, categoria: null, sexo: null }));
    // Código gravado com zero à esquerda do número numa carga antiga ("N02257")
    // casa com o da planilha ("N2257") — e aparece 2× no banco (cópia da D-11).
    const comZero = rebanho[1300].codigo.replace(/^([A-Za-z]*)/, "$10");
    expect(comZero).not.toBe(rebanho[1300].codigo);
    existentes.set(chaveCodigo(comZero), { n: 2, categoria: null, sexo: null });
    const previa = processarArquivo(paraCsv(relatorio), "animais.csv", existentes);
    const esperado = totaisEsperados(relatorio.esperados, new Set(existentes.keys()));
    expect(previa.totais.novos).toBe(esperado.novos);
    expect(previa.totais.existentes).toBe(1201);
    expect(previa.resumo.duplicados_na_base).toBe(1);
  });

  it("categoria e sexo DEDUZIDOS não passam por cima do que já está cadastrado", () => {
    const linhas = [
      ["Brinco", "Sexo", "Nascimento", "Categoria"],
      ["X1", "", "01/01/2020", "Vaca"],
      ["X2", "M", "01/01/2018", ""],
    ];
    const existentes = new Map<string, Existente>([
      ["X1", { n: 1, categoria: "Matriz", sexo: "Female" }],
      ["X2", { n: 1, categoria: "Touro reprodutor", sexo: "Male" }],
    ]);
    const p = processarPlanilha(linhas, { origem: "csv", hoje: HOJE_FIXTURE, existentes });
    const x1 = p.linhas.find(l => l.codigo === "X1")!;
    const x2 = p.linhas.find(l => l.codigo === "X2")!;
    expect(x1.categoria).toBe("Vaca");           // informada: sobrescreve
    expect(x1.sexo).toBeNull();                   // deduzida da categoria: não sobrescreve
    expect(x2.categoria).toBeNull();              // deduzida por idade: não sobrescreve "Touro reprodutor"
    expect(x2.sexo).toBe("Male");                 // informada
    expect(calcularTotais(p.linhas)).toMatchObject({ existentes: 2, novos: 0, sem_sexo: 1, por_categoria: { Vaca: 1 } });
  });
});

describe("pesos sem data", () => {
  const linhas = [["Brinco", "Sexo", "Peso"], ["P1", "F", "420"], ["P2", "M", "380,5"]];

  it("sem coluna de data e sem data informada: avisa e não importa o peso", () => {
    const p = processarPlanilha(linhas, { origem: "csv", hoje: HOJE_FIXTURE, existentes: semExistentes });
    expect(p.pedeDataPesagem).toBe(true);
    expect(p.totais.pesagens).toBe(0);
    expect(p.resumo.pesos_sem_data).toBe(2);
  });

  it("com a data informada na tela: importa com aquela data, nunca com 'hoje' escondido", () => {
    const p = processarPlanilha(linhas, { origem: "csv", hoje: HOJE_FIXTURE, existentes: semExistentes, dataPesagem: "2026-10-30" });
    expect(p.totais).toMatchObject({ pesagens: 2, soma_peso_kg: 800.5 });
    expect(p.linhas.every(l => l.data_peso === "2026-10-30")).toBe(true);
  });

  it("pode não importar pesos", () => {
    const p = processarPlanilha(linhas, { origem: "csv", hoje: HOJE_FIXTURE, existentes: semExistentes, importarPesos: false });
    expect(p.totais.pesagens).toBe(0);
    expect(p.pedeDataPesagem).toBe(false);
  });
});
