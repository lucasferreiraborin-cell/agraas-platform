/**
 * Fixture SINTÉTICA no formato de exportação de animais do Multbovinos e
 * sistemas parecidos. NENHUM dado de cliente real: rebanho gerado por PRNG
 * com semente fixa, fazenda fictícia, touros com nome inventado.
 *
 * Reproduz o que derrubou a carga de 17/11:
 *   · mais de 1.000 linhas (o limite de 1.000 da API);
 *   · títulos no topo (relatório com nome da fazenda e data de emissão);
 *   · cabeçalho repetido a cada "página" e rodapé com total;
 *   · subtítulo de grupo ("Pasto 3") no meio;
 *   · bezerro com código "mãe/ano" (1031/26) com e sem a coluna Mãe;
 *   · categoria em branco, linha repetida idêntica e código repetido com dado diferente.
 *
 * Cada animal leva a resposta esperada (categoria canônica, mãe, status),
 * escrita à mão pela regra documentada — o teste compara o motor com ela.
 */

import { deflateRawSync } from "node:zlib";

export const HOJE_FIXTURE = "2026-11-20";

type Classe = "VACA" | "TOURO" | "BEZERRO" | "BEZERRA" | "NOVILHA" | "GARROTE" | "BOI";

export type AnimalSintetico = {
  codigo: string;
  registro: string;
  sexo: "Male" | "Female";
  sexoPlanilha: string;
  nascimento: string;
  raca: string;
  categoriaPlanilha: string;
  categoriaEsperada: string;
  ordemParto: number | null;
  tipo: string;
  situacao: string;
  statusEsperado: "active" | "sold" | null;
  pasto: string;
  lote: string;
  grauSangue: string;
  pai: string;
  paiNoRebanho: boolean;
  maeColuna: string;
  maeEsperada: string | null;
  maeInferida: boolean;
  peso: number | null;
  dataPeso: string | null;
};

function prng(semente: number) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isoDe(ano: number, mes: number, dia: number): string {
  return new Date(Date.UTC(ano, mes - 1, dia)).toISOString().slice(0, 10);
}

/** Data aleatória entre duas (ISO), inclusive. */
function entre(r: () => number, de: string, ate: string): string {
  const a = Date.parse(de + "T00:00:00Z");
  const b = Date.parse(ate + "T00:00:00Z");
  return new Date(a + Math.floor(r() * ((b - a) / 86_400_000 + 1)) * 86_400_000).toISOString().slice(0, 10);
}

const RACAS = ["Nelore", "NELORE", "Nelore Mocho", "Angus", "Cruzado", "Brahman"];
const GRAUS = ["PO", "1/2 Angus", "3/4 Nelore", "PC", "LA"];
const TOUROS_IA = ["TOURO SINTETICO IA 07", "REPRODUTOR FICTICIO 12", "TOURO TESTE AZUL"];

export function gerarRebanho(total = 1450, semente = 179): AnimalSintetico[] {
  const r = prng(semente);
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  const animais: AnimalSintetico[] = [];
  const touros: string[] = [];

  const base = (codigo: string, sexo: "Male" | "Female", nascimento: string): AnimalSintetico => ({
    codigo, registro: r() < 0.3 ? `RGD ${100000 + animais.length}` : "",
    sexo, sexoPlanilha: sexo === "Male" ? pick(["M", "Macho", "MACHO"]) : pick(["F", "Fêmea", "FEMEA"]),
    nascimento, raca: pick(RACAS), categoriaPlanilha: "", categoriaEsperada: "", ordemParto: null,
    tipo: "", situacao: "Ativo", statusEsperado: "active",
    pasto: `Pasto ${1 + Math.floor(r() * 8)}`, lote: pick(["Lote Cria", "Lote Recria", "Lote Engorda"]),
    grauSangue: pick(GRAUS), pai: "", paiNoRebanho: false, maeColuna: "", maeEsperada: null, maeInferida: false,
    peso: null, dataPeso: null,
  });

  // Touros do rebanho (pais dos bezerros)
  for (let i = 1; i <= 5; i++) {
    const codigo = `T-0${i}`;
    const a = base(codigo, "Male", entre(r, "2018-01-01", "2021-06-30"));
    a.categoriaPlanilha = "Touro";
    a.categoriaEsperada = "Touro reprodutor";
    a.tipo = "Reprodutor";
    a.peso = Math.round(780 + r() * 250);
    a.dataPeso = entre(r, "2026-09-01", "2026-11-10");
    touros.push(codigo);
    animais.push(a);
  }

  // Vacas: ~40%
  const vacas: AnimalSintetico[] = [];
  const nVacas = Math.round(total * 0.4);
  for (let i = 0; i < nVacas; i++) {
    const codigo = i % 3 === 0 ? `${1000 + i}` : `${pick(["A", "B", "C"])}${100 + i}`;
    const a = base(codigo, "Female", entre(r, "2016-01-01", "2022-06-30"));
    a.ordemParto = 1 + Math.floor(r() * 6);
    const s = r();
    a.situacao = s < 0.35 ? "Prenha" : s < 0.7 ? "Vazia" : s < 0.97 ? "Ativo" : "Vendido";
    a.statusEsperado = a.situacao === "Vendido" ? "sold" : "active";
    const gestante = a.situacao === "Prenha";
    if (i % 41 === 7) {
      a.categoriaPlanilha = "Vaca de Descarte";
      a.categoriaEsperada = "Vaca de Descarte";
    } else if (i % 7 === 3) {
      a.categoriaPlanilha = "";                       // deduzida: fêmea que já pariu
      a.categoriaEsperada = gestante ? "Vaca gestante" : "Vaca";
    } else {
      a.categoriaPlanilha = pick(["Vaca", "VACA", "Vaca "]);
      a.categoriaEsperada = gestante ? "Vaca gestante" : "Vaca";
    }
    if (r() < 0.85) { a.peso = Math.round((380 + r() * 180) * 2) / 2; a.dataPeso = entre(r, "2026-09-01", "2026-11-10"); }
    vacas.push(a);
    animais.push(a);
  }

  // Bezerros: no máximo 1 por vaca por ano, código "mãe/aa"
  const usados = new Set<string>();
  while (animais.length < total * 0.72) {
    const mae = pick(vacas);
    const nasc = entre(r, "2025-12-25", "2026-10-31");
    const aa = String(Number(nasc.slice(0, 4)) % 100).padStart(2, "0");
    const codigo = `${mae.codigo}/${aa}`;
    if (usados.has(codigo)) continue;
    usados.add(codigo);
    const macho = r() < 0.5;
    const a = base(codigo, macho ? "Male" : "Female", nasc);
    const semCategoria = animais.length % 7 === 1;
    a.categoriaPlanilha = semCategoria ? "" : macho ? "Bezerro" : "Bezerra";
    a.categoriaEsperada = macho ? "Bezerro" : "Bezerra";
    if (r() < 0.5) a.maeColuna = mae.codigo; else a.maeInferida = true;
    a.maeEsperada = mae.codigo;
    if (r() < 0.6) { a.pai = pick(touros); a.paiNoRebanho = true; } else a.pai = pick(TOUROS_IA);
    if (r() < 0.7) { a.peso = Math.round(60 + r() * 150); a.dataPeso = entre(r, nasc > "2026-09-01" ? nasc : "2026-09-01", "2026-11-10"); }
    animais.push(a);
  }

  // Recria e engorda até completar
  let seq = 0;
  while (animais.length < total) {
    seq++;
    const t = r();
    const classe: Classe = t < 0.4 ? "NOVILHA" : t < 0.7 ? "GARROTE" : "BOI";
    const codigo = `${classe === "NOVILHA" ? "N" : classe === "GARROTE" ? "G" : "E"}${2000 + seq}`;
    const nasc = classe === "NOVILHA" ? entre(r, "2024-01-25", "2025-10-15")
      : classe === "GARROTE" ? entre(r, "2024-12-25", "2025-10-15")
      : entre(r, "2022-06-01", "2024-08-15");
    const a = base(codigo, classe === "NOVILHA" ? "Female" : "Male", nasc);
    const semCategoria = seq % 7 === 2;
    a.categoriaPlanilha = semCategoria ? "" : classe === "NOVILHA" ? "Novilha" : classe === "GARROTE" ? "Garrote" : "Boi Magro";
    a.categoriaEsperada = classe === "NOVILHA" ? "Novilha" : classe === "GARROTE" ? "Recria" : "Boi em engorda";
    a.tipo = classe === "BOI" ? "Engorda" : "";
    if (r() < 0.9) { a.peso = Math.round((220 + r() * 320) * 2) / 2; a.dataPeso = entre(r, "2026-09-01", "2026-11-10"); }
    animais.push(a);
  }
  return animais;
}

export const CABECALHO_MULTBOVINOS = [
  "Brinco", "Nº Registro", "Sexo", "Nascimento", "Raça", "Categoria", "Ordem de Parto", "Tipo",
  "Situação", "Pasto", "Lote Alimentar", "Grau de Sangue", "Pai", "Mãe", "Peso (kg)", "Data Pesagem",
];

type Celula = string | number | { data: string };

function linhaDe(a: AnimalSintetico, alterada = false): Celula[] {
  return [
    a.codigo, a.registro, a.sexoPlanilha, { data: a.nascimento }, a.raca, a.categoriaPlanilha,
    a.ordemParto ?? "", a.tipo, a.situacao, alterada ? `${a.pasto} B` : a.pasto, a.lote, a.grauSangue, a.pai, a.maeColuna,
    a.peso == null ? "" : a.peso, a.dataPeso ? { data: a.dataPeso } : "",
  ];
}

export type Planilha = {
  linhas: Celula[][];
  /** Animais que devem entrar (únicos e válidos), na ordem do arquivo. */
  esperados: AnimalSintetico[];
  /** Quantas linhas o motor deve ignorar / bloquear. */
  ignoradas: number;
  bloqueadas: number;
};

/**
 * Monta o relatório: 3 linhas de título + linha em branco, cabeçalho, dados
 * com cabeçalho repetido a cada `pagina` linhas, 1 subtítulo de grupo, 2
 * linhas idênticas repetidas, 1 código repetido com peso diferente, 1 linha
 * sem brinco e o rodapé com o total.
 */
export function montarRelatorio(animais: AnimalSintetico[], pagina = 500): Planilha {
  const linhas: Celula[][] = [
    ["RELATÓRIO DE ANIMAIS - FAZENDA SINTÉTICA DE TESTE"],
    ["Emitido em 01/11/2026 10:32", "", "", "Usuário: teste"],
    [],
    [...CABECALHO_MULTBOVINOS],
  ];
  let ignoradas = 0;
  let bloqueadas = 0;
  animais.forEach((a, i) => {
    if (i > 0 && i % pagina === 0) { linhas.push([...CABECALHO_MULTBOVINOS]); ignoradas++; }
    if (i === 300) { linhas.push(["Pasto 3"]); ignoradas++; }
    linhas.push(linhaDe(a));
    if (i === 10 || i === 900) { linhas.push(linhaDe(a)); ignoradas++; }          // repetida idêntica
    if (i === 20) { linhas.push(linhaDe(a, true)); bloqueadas++; }                 // mesmo código, pasto diferente
  });
  linhas.push(["", "", "M", { data: "2024-01-01" }, "Nelore", "Bezerro"]);          // sem brinco
  bloqueadas++;
  linhas.push([`Total de animais: ${animais.length}`]);
  ignoradas++;
  return { linhas, esperados: animais, ignoradas, bloqueadas };
}

function dataBR(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

/** CSV como o Excel BR grava: ";" · decimal com vírgula · Latin-1 · CRLF. */
export function paraCsv(p: Planilha): Buffer {
  const esc = (v: string) => (/[;"\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const texto = p.linhas.map(l => l.map(c => {
    if (typeof c === "number") return String(c).replace(".", ",");
    if (typeof c === "object") return dataBR(c.data);
    return esc(c);
  }).join(";")).join("\r\n") + "\r\n";
  return Buffer.from(texto, "latin1");
}

/** Serial do Excel (1900) para a data. */
function serial(iso: string): number {
  const dias = (Date.parse(iso + "T00:00:00Z") - Date.UTC(1900, 0, 1)) / 86_400_000;
  return dias + (dias >= 59 ? 2 : 1);
}

// ── XLSX mínimo (ZIP + XML), como o Excel grava ──────────────────────────────

const TABELA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = TABELA_CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function zip(arquivos: Record<string, string>): Buffer {
  const locais: Buffer[] = [];
  const centrais: Buffer[] = [];
  let offset = 0;
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    const dados = Buffer.from(conteudo, "utf8");
    const comp = deflateRawSync(dados);
    const nomeB = Buffer.from(nome, "utf8");
    const crc = crc32(dados);
    const l = Buffer.alloc(30);
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(20, 4); l.writeUInt16LE(0, 6); l.writeUInt16LE(8, 8);
    l.writeUInt32LE(crc, 14); l.writeUInt32LE(comp.length, 18); l.writeUInt32LE(dados.length, 22);
    l.writeUInt16LE(nomeB.length, 26); l.writeUInt16LE(0, 28);
    locais.push(l, nomeB, comp);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0, 8); c.writeUInt16LE(8, 10);
    c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(dados.length, 24);
    c.writeUInt16LE(nomeB.length, 28); c.writeUInt32LE(offset, 42);
    centrais.push(c, nomeB);
    offset += l.length + nomeB.length + comp.length;
  }
  const cd = Buffer.concat(centrais);
  const n = Object.keys(arquivos).length;
  const e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(n, 8); e.writeUInt16LE(n, 10);
  e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(offset, 16);
  return Buffer.concat([...locais, cd, e]);
}

function letraColuna(i: number): string {
  let s = "";
  let n = i + 1;
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

const xmlEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** XLSX com datas em serial e números como números; textos em shared strings. */
export function paraXlsx(p: Planilha): Buffer {
  const shared: string[] = [];
  const indice = new Map<string, number>();
  const ss = (s: string) => {
    if (!indice.has(s)) { indice.set(s, shared.length); shared.push(s); }
    return indice.get(s)!;
  };
  const rows = p.linhas.map((l, i) => {
    const r = i + 1;
    const cels = l.map((c, j) => {
      const ref = `${letraColuna(j)}${r}`;
      if (typeof c === "number") return `<c r="${ref}"><v>${c}</v></c>`;
      if (typeof c === "object") return `<c r="${ref}" s="14"><v>${serial(c.data)}</v></c>`;
      if (c === "") return "";
      return `<c r="${ref}" t="s"><v>${ss(c)}</v></c>`;
    }).join("");
    return cels ? `<row r="${r}">${cels}</row>` : `<row r="${r}"/>`;
  }).join("");
  return zip({
    "[Content_Types].xml": "<Types/>",
    "xl/workbook.xml": `<workbook xmlns:r="x"><sheets><sheet name="Animais" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<Relationships><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>`,
    "xl/sharedStrings.xml": `<sst>${shared.map(s => `<si><t xml:space="preserve">${xmlEsc(s)}</t></si>`).join("")}</sst>`,
    "xl/worksheets/sheet1.xml": `<worksheet><sheetData>${rows}</sheetData></worksheet>`,
  });
}

/** Totais esperados, calculados da fixture (não do motor). */
export function totaisEsperados(esperados: AnimalSintetico[], existentes: ReadonlySet<string> = new Set()) {
  const chave = (c: string) => c.toUpperCase().replace(/\s+/g, "").replace(/(^|[^0-9])0+([0-9])/g, "$1$2");
  const porCategoria: Record<string, number> = {};
  let soma = 0;
  let pesagens = 0;
  let novos = 0;
  for (const a of esperados) {
    porCategoria[a.categoriaEsperada] = (porCategoria[a.categoriaEsperada] ?? 0) + 1;
    if (a.peso != null && a.dataPeso) { pesagens++; soma += Math.round(a.peso * 100); }
    if (!existentes.has(chave(a.codigo))) novos++;
  }
  return {
    linhas_validas: esperados.length,
    novos,
    existentes: esperados.length - novos,
    machos: esperados.filter(a => a.sexo === "Male").length,
    femeas: esperados.filter(a => a.sexo === "Female").length,
    sem_sexo: 0,
    por_categoria: porCategoria,
    pesagens,
    soma_peso_kg: soma / 100,
    com_pai: esperados.filter(a => a.paiNoRebanho).length,
    com_mae: esperados.filter(a => a.maeEsperada).length,
  };
}

export { isoDe };
