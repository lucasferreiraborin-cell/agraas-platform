/**
 * Cabeçalho e mapeamento de colunas. Puro.
 *
 * Perfil conhecido: exportação de animais do Multbovinos e de sistemas de
 * rebanho parecidos — brinco/código, nº de registro, sexo, nascimento, raça,
 * categoria, ordem de parto, tipo, situação, pasto, lote alimentar, grau de
 * sangue, pai, mãe, peso. Arquivo fora do perfil cai no mapeamento assistido
 * (a tela mostra as colunas e o usuário escolhe).
 *
 * Regras que corrigem a tela antiga (/migrar-dados):
 *   · casamento por rótulo INTEIRO normalizado, nunca por prefixo — antes, uma
 *     coluna sem título casava com qualquer campo;
 *   · rótulo vazio não casa com nada;
 *   · o cabeçalho é procurado nas primeiras linhas (relatórios trazem título,
 *     nome da fazenda e data de emissão em cima).
 */

import type { Campo, Mapeamento } from "@/lib/importacao/tipos";
import { CAMPOS } from "@/lib/importacao/tipos";
import { limparTexto, normalizarRotulo } from "@/lib/importacao/texto";

/** Rótulos já normalizados (normalizarRotulo), em ordem de preferência. */
export const SINONIMOS: Record<Campo, string[]> = {
  codigo: [
    "brinco", "no brinco", "n brinco", "numero brinco", "brinco animal", "brinco visual",
    "codigo", "cod", "codigo animal", "cod animal", "identificacao", "ident", "id animal",
    "animal", "no animal", "n animal", "numero animal", "manejo", "no manejo", "numero manejo", "numero",
  ],
  numero_registro: [
    "registro", "no registro", "n registro", "numero registro", "rgn", "rgd", "rg", "rgn rgd",
    "registro genealogico", "registro abcz", "serie rgn", "no rgn", "no rgd",
  ],
  nome: ["nome", "apelido", "nome animal"],
  sexo: ["sexo", "sex", "genero"],
  nascimento: [
    "nascimento", "data nascimento", "dt nascimento", "dt nasc", "data nasc", "nasc", "dn",
    "data nasc to", "dt nasc to",
  ],
  raca: ["raca", "raca animal", "grupo racial", "raca grupo"],
  categoria: ["categoria", "categoria animal", "cat", "classe", "categoria atual"],
  ordem_parto: ["ordem parto", "ordem partos", "op", "no partos", "n partos", "numero partos", "partos", "qtd partos", "ordem"],
  tipo: ["tipo", "tipo animal", "finalidade", "aptidao"],
  situacao: ["situacao", "status", "situacao atual", "situacao reprodutiva", "condicao", "estado"],
  pasto: ["pasto", "piquete", "pastagem", "pasto atual", "invernada", "local"],
  lote_alimentar: ["lote alimentar", "lote", "lote atual", "lote manejo", "lote nutricional", "grupo"],
  grau_sangue: ["grau sangue", "gs", "composicao racial", "grau", "sangue"],
  pai: ["pai", "touro pai", "nome pai", "codigo pai", "brinco pai", "reprodutor pai", "pai rgn", "sire"],
  mae: ["mae", "nome mae", "codigo mae", "brinco mae", "mae brinco", "dam", "vaca mae"],
  peso: ["peso", "peso atual", "ultimo peso", "peso vivo", "pv", "peso ultima pesagem", "peso kg"],
  data_peso: [
    "data pesagem", "dt pesagem", "data peso", "dt peso", "data ultima pesagem", "dt ultima pesagem",
    "data ult pesagem", "dt ult pesagem", "data ultimo peso", "dt ultimo peso",
  ],
  peso_nascer: ["peso nascer", "peso nascimento", "pn", "peso nasc"],
  idade_meses: ["idade meses", "idade", "idade mes", "meses"],
  observacoes: ["observacao", "observacoes", "obs", "anotacoes", "anotacao", "comentario", "comentarios"],
};

/** Rótulos ambíguos: data ou peso? Decide pelo conteúdo da coluna. */
const AMBIGUOS_PESAGEM = new Set(["ultima pesagem", "ult pesagem", "pesagem"]);

const INDICE: Map<string, { campo: Campo; ordem: number }> = (() => {
  const m = new Map<string, { campo: Campo; ordem: number }>();
  for (const campo of CAMPOS) {
    SINONIMOS[campo].forEach((s, ordem) => { if (!m.has(s)) m.set(s, { campo, ordem }); });
  }
  return m;
})();

/** Campo de um rótulo de coluna, ou null. */
export function campoDoRotulo(rotulo: string): { campo: Campo; ordem: number } | null {
  const n = normalizarRotulo(rotulo);
  if (!n) return null;
  return INDICE.get(n) ?? null;
}

/** Quantos campos distintos uma linha reconhece como cabeçalho. */
function pontuarLinha(linha: string[]): { campos: number; temCodigo: boolean } {
  const vistos = new Set<Campo>();
  for (const c of linha) {
    const r = campoDoRotulo(c);
    if (r) vistos.add(r.campo);
    else if (AMBIGUOS_PESAGEM.has(normalizarRotulo(c))) vistos.add("peso");
  }
  return { campos: vistos.size, temCodigo: vistos.has("codigo") };
}

export type Deteccao = { indice: number; reconhecido: boolean };

/**
 * Linha de cabeçalho entre as primeiras 30: a que reconhece mais campos
 * (mínimo 3, com o código). Sem isso, cai na primeira linha "larga" (com pelo
 * menos 60% das colunas da maior linha) — e a tela pede o mapeamento.
 */
export function detectarCabecalho(linhas: string[][]): Deteccao {
  const limite = Math.min(linhas.length, 30);
  let melhor = -1;
  let melhorPontos = 0;
  for (let i = 0; i < limite; i++) {
    const p = pontuarLinha(linhas[i]);
    const pontos = p.campos + (p.temCodigo ? 1 : 0);
    if (p.campos >= 3 && p.temCodigo && pontos > melhorPontos) {
      melhor = i;
      melhorPontos = pontos;
    }
  }
  if (melhor >= 0) return { indice: melhor, reconhecido: true };

  const larguras = linhas.slice(0, limite).map(l => l.filter(c => limparTexto(c)).length);
  const maior = Math.max(0, ...larguras);
  const primeiraLarga = larguras.findIndex(w => w >= Math.max(2, Math.ceil(maior * 0.6)));
  return { indice: primeiraLarga >= 0 ? primeiraLarga : 0, reconhecido: false };
}

type TipoConteudo = "data" | "peso" | "outro";

/** Conteúdo de uma coluna ambígua: datas (texto ou serial do Excel) ou pesos. */
function classificarConteudo(valores: string[]): TipoConteudo {
  let datas = 0;
  let pesos = 0;
  for (const v of valores) {
    const s = limparTexto(v);
    if (!s) continue;
    if (/^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}/.test(s) || /^\d{4}-\d{2}-\d{2}/.test(s)) datas++;
    else {
      const n = Number(s.replace(",", "."));
      if (Number.isFinite(n) && n >= 20_000 && n <= 80_000) datas++;
      else if (Number.isFinite(n) && n >= 5 && n <= 2_000) pesos++;
    }
  }
  if (datas === 0 && pesos === 0) return "outro";
  return datas >= pesos ? "data" : "peso";
}

export type Sugestao = { mapeamento: Mapeamento; reconhecido: boolean };

/**
 * Mapeamento sugerido a partir do cabeçalho (e de uma amostra das linhas, para
 * desempatar rótulo ambíguo). Cada campo fica com a coluna de sinônimo mais
 * forte; cada coluna serve a um campo só.
 */
export function sugerirMapeamento(cabecalho: string[], amostra: string[][]): Sugestao {
  const candidatos: Array<{ campo: Campo; coluna: number; ordem: number }> = [];
  cabecalho.forEach((rotulo, coluna) => {
    const r = campoDoRotulo(rotulo);
    if (r) { candidatos.push({ campo: r.campo, coluna, ordem: r.ordem }); return; }
    if (AMBIGUOS_PESAGEM.has(normalizarRotulo(rotulo))) {
      const tipo = classificarConteudo(amostra.map(l => l[coluna] ?? ""));
      if (tipo === "data") candidatos.push({ campo: "data_peso", coluna, ordem: 50 });
      if (tipo === "peso") candidatos.push({ campo: "peso", coluna, ordem: 50 });
    }
  });
  candidatos.sort((a, b) => a.ordem - b.ordem || a.coluna - b.coluna);

  const mapeamento: Mapeamento = {};
  const usadas = new Set<number>();
  for (const c of candidatos) {
    if (mapeamento[c.campo] != null || usadas.has(c.coluna)) continue;
    mapeamento[c.campo] = c.coluna;
    usadas.add(c.coluna);
  }
  const reconhecidos = Object.keys(mapeamento).length;
  return { mapeamento, reconhecido: mapeamento.codigo != null && reconhecidos >= 3 };
}

/** Linha que repete o cabeçalho (quebra de página do relatório). */
export function ehCabecalhoRepetido(linha: string[], cabecalhoNormalizado: string[]): boolean {
  let iguais = 0;
  let preenchidos = 0;
  cabecalhoNormalizado.forEach((rotulo, i) => {
    if (!rotulo) return;
    preenchidos++;
    if (normalizarRotulo(linha[i] ?? "") === rotulo) iguais++;
  });
  return preenchidos > 0 && iguais / preenchidos >= 0.6;
}
