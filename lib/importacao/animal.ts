/**
 * Sexo, raça, situação e categoria — do jeito que os sistemas de rebanho
 * escrevem para o vocabulário que o banco entende. Puro.
 *
 * Categoria importa para a contabilidade: o trigger _fn_animals_set_conta_contabil
 * (migration 150, CPC 29) escolhe a conta pela categoria, comparando texto em
 * minúsculas. Categoria fora do vocabulário dele cai na conta genérica 1.1.06 —
 * foi o que aconteceu com o rebanho inteiro da 1ª carga (17/11). Por isso toda
 * categoria canônica abaixo é EXATAMENTE uma das que o trigger conhece; o teste
 * confere contra o texto da migration 150.
 */

import type { Reprodutivo, Sexo, StatusAnimal } from "@/lib/importacao/tipos";
import { normalizarRotulo, semAcento, limparTexto, tituloCaso } from "@/lib/importacao/texto";

// ── Sexo ──────────────────────────────────────────────────────────────────────

/** null = vazio; undefined = preenchido mas não reconhecido. */
export function normalizarSexo(v: string | null | undefined): Sexo | null | undefined {
  const n = semAcento(limparTexto(v).toLowerCase()).replace(/[^a-z]/g, "");
  if (!n) return null;
  if (n === "m" || n === "male" || n === "masculino" || n.startsWith("macho")) return "Male";
  if (n === "f" || n === "female" || n === "feminino" || n.startsWith("femea") || n === "fem") return "Female";
  return undefined;
}

// ── Raça ──────────────────────────────────────────────────────────────────────

const RACAS: Record<string, string> = {
  "nelore": "Nelore", "nel": "Nelore", "nelore padrao": "Nelore", "nelore po": "Nelore",
  "nelore mocho": "Nelore Mocho", "nelore pintado": "Nelore Pintado",
  "angus": "Angus", "aberdeen angus": "Angus", "red angus": "Angus", "black angus": "Angus",
  "brahman": "Brahman", "guzera": "Guzerá", "gir": "Gir", "gir leiteiro": "Gir Leiteiro",
  "girolando": "Girolando", "tabapua": "Tabapuã", "senepol": "Senepol", "brangus": "Brangus",
  "braford": "Braford", "hereford": "Hereford", "simental": "Simental", "simmental": "Simental",
  "charoles": "Charolês", "caracu": "Caracu", "holandes": "Holandesa", "holandesa": "Holandesa",
  "jersey": "Jersey", "sindi": "Sindi", "canchim": "Canchim", "bonsmara": "Bonsmara",
  "wagyu": "Wagyu", "anelorado": "Anelorado", "indubrasil": "Indubrasil", "limousin": "Limousin",
  "cruzado": "Cruzado", "cruzada": "Cruzado", "cruzamento": "Cruzado", "cruza": "Cruzado",
  "mestico": "Cruzado", "mestica": "Cruzado", "srd": "Cruzado", "sem raca definida": "Cruzado",
};

export function normalizarRaca(v: string | null | undefined): string | null {
  const t = limparTexto(v);
  if (!t) return null;
  return RACAS[normalizarRotulo(t)] ?? tituloCaso(t);
}

// ── Situação: no rebanho (status) e reprodutiva ──────────────────────────────

const SITUACAO_STATUS: Record<string, StatusAnimal> = {
  "ativo": "active", "ativa": "active", "a": "active", "estoque": "active", "rebanho": "active",
  "no rebanho": "active", "presente": "active", "normal": "active", "vivo": "active", "viva": "active",
  "vendido": "sold", "vendida": "sold", "venda": "sold", "comercializado": "sold", "comercializada": "sold",
  "abatido": "slaughtered", "abatida": "slaughtered", "abate": "slaughtered",
  "morto": "inactive", "morta": "inactive", "morte": "inactive", "obito": "inactive", "morreu": "inactive",
  "falecido": "inactive", "natimorto": "inactive", "transferido": "inactive", "transferida": "inactive",
  "doado": "inactive", "doada": "inactive", "perdido": "inactive", "perdida": "inactive",
  "roubado": "inactive", "roubada": "inactive", "desaparecido": "inactive", "desaparecida": "inactive",
  "baixa": "inactive", "baixado": "inactive", "baixada": "inactive", "inativo": "inactive", "inativa": "inactive",
};

const SITUACAO_REPRODUTIVA: Record<string, Reprodutivo> = {
  "prenha": "prenha", "prenhe": "prenha", "gestante": "prenha", "positiva": "prenha", "prenhez": "prenha",
  "inseminada prenha": "prenha", "diagnostico positivo": "prenha",
  "parida": "lactante", "lactante": "lactante", "lactacao": "lactante", "em lactacao": "lactante",
  "com cria": "lactante", "amamentando": "lactante", "cria pe": "lactante",
  "seca": "seca", "vazia": "vazia", "solteira": "vazia", "negativa": "vazia", "descansando": "vazia",
};

export type SituacaoLida = { status: StatusAnimal | null; reprodutivo: Reprodutivo | null; reconhecida: boolean };

/**
 * "Situação" vem de dois jeitos: estado no rebanho (Ativo, Vendido, Morto…) ou
 * estado reprodutivo (Prenha, Parida, Vazia…) — às vezes os dois ("Ativo - Prenha").
 * Reprodutivo sozinho implica animal ativo.
 */
export function normalizarSituacao(v: string | null | undefined): SituacaoLida {
  const n = normalizarRotulo(v);
  if (!n) return { status: null, reprodutivo: null, reconhecida: true };
  if (SITUACAO_STATUS[n]) return { status: SITUACAO_STATUS[n], reprodutivo: null, reconhecida: true };
  if (SITUACAO_REPRODUTIVA[n]) return { status: "active", reprodutivo: SITUACAO_REPRODUTIVA[n], reconhecida: true };
  let status: StatusAnimal | null = null;
  let reprodutivo: Reprodutivo | null = null;
  for (const parte of n.split(" ")) {
    status = status ?? SITUACAO_STATUS[parte] ?? null;
    reprodutivo = reprodutivo ?? SITUACAO_REPRODUTIVA[parte] ?? null;
  }
  if (status || reprodutivo) return { status: status ?? "active", reprodutivo, reconhecida: true };
  return { status: null, reprodutivo: null, reconhecida: false };
}

// ── Categoria ─────────────────────────────────────────────────────────────────

/**
 * Categoria canônica → conta do plano rural (espelho do CASE de
 * _fn_animals_set_conta_contabil, migration 150). Só para a prévia avisar
 * "conta genérica"; quem grava a conta é o trigger.
 */
export const CONTA_DA_CATEGORIA: Record<string, string> = {
  "Touro reprodutor": "1.2.01.02",
  "Matriz": "1.2.01.01", "Vaca": "1.2.01.01", "Vaca gestante": "1.2.01.01",
  "Vaca lactante": "1.2.01.01", "Vaca seca": "1.2.01.01", "Novilha de reposição": "1.2.01.01",
  "Boi em engorda": "1.1.06.01", "Novilho em engorda": "1.1.06.01", "Novilho": "1.1.06.01",
  "Novilha": "1.1.06.02", "Recria": "1.1.06.02",
  "Bezerro": "1.1.06.03", "Bezerra": "1.1.06.03", "Bezerro pos-desmama": "1.1.06.03", "Cria": "1.1.06.03",
};

/** Como os sistemas escrevem (rótulo normalizado) → categoria canônica. */
const CATEGORIAS: Record<string, string> = {
  "bezerro": "Bezerro", "bezerros": "Bezerro", "bezerro macho": "Bezerro", "bez m": "Bezerro",
  "bezerro mamando": "Bezerro", "bezerro pe": "Bezerro", "cria macho": "Bezerro",
  "bezerra": "Bezerra", "bezerras": "Bezerra", "bezerra femea": "Bezerra", "bez f": "Bezerra",
  "bezerra mamando": "Bezerra", "bezerra pe": "Bezerra", "cria femea": "Bezerra",
  "bezerra desmamada": "Bezerra", "desmamada": "Bezerra", "desmama femea": "Bezerra",
  "bezerro desmamado": "Bezerro pos-desmama", "desmamado": "Bezerro pos-desmama",
  "bezerro pos desmama": "Bezerro pos-desmama", "desmama macho": "Bezerro pos-desmama", "desmama": "Bezerro pos-desmama",
  "cria": "Cria", "crias": "Cria",
  "garrote": "Recria", "garrotes": "Recria", "tourinho": "Recria", "recria": "Recria",
  "macho recria": "Recria", "recria macho": "Recria", "garrote recria": "Recria",
  "novilho": "Novilho", "novilhos": "Novilho",
  "novilho engorda": "Novilho em engorda", "novilho terminacao": "Novilho em engorda",
  "boi": "Boi em engorda", "bois": "Boi em engorda", "boi gordo": "Boi em engorda", "boi magro": "Boi em engorda",
  "boi engorda": "Boi em engorda", "boi terminacao": "Boi em engorda", "macho engorda": "Boi em engorda",
  "engorda": "Boi em engorda",
  "novilha": "Novilha", "novilhas": "Novilha", "novilha recria": "Novilha", "novilha vazia": "Novilha",
  "novilha solteira": "Novilha", "recria femea": "Novilha",
  "novilha prenha": "Novilha de reposição", "novilha prenhe": "Novilha de reposição",
  "novilha gestante": "Novilha de reposição", "novilha reposicao": "Novilha de reposição",
  "novilha inseminada": "Novilha de reposição",
  "vaca": "Vaca", "vacas": "Vaca", "vaca solteira": "Vaca", "vaca vazia": "Vaca",
  "primipara": "Vaca", "multipara": "Vaca", "vaca primipara": "Vaca", "vaca multipara": "Vaca",
  "matriz": "Matriz", "matrizes": "Matriz", "vaca matriz": "Matriz",
  "vaca prenha": "Vaca gestante", "vaca prenhe": "Vaca gestante", "vaca gestante": "Vaca gestante",
  "vaca parida": "Vaca lactante", "vaca lactante": "Vaca lactante", "vaca lactacao": "Vaca lactante",
  "vaca com cria": "Vaca lactante", "vaca cria": "Vaca lactante", "parida": "Vaca lactante",
  "vaca seca": "Vaca seca",
  "touro": "Touro reprodutor", "touros": "Touro reprodutor", "reprodutor": "Touro reprodutor",
  "touro reprodutor": "Touro reprodutor", "rufiao": "Touro reprodutor", "touro po": "Touro reprodutor",
};

const FEMEAS = new Set(["Bezerra", "Novilha", "Novilha de reposição", "Vaca", "Vaca gestante", "Vaca lactante", "Vaca seca", "Matriz"]);
const MACHOS = new Set(["Bezerro", "Bezerro pos-desmama", "Novilho", "Novilho em engorda", "Boi em engorda", "Touro reprodutor"]);

/** Sexo que a categoria implica (null quando a categoria serve aos dois). */
export function sexoDaCategoria(categoria: string | null): Sexo | null {
  if (!categoria) return null;
  if (FEMEAS.has(categoria)) return "Female";
  if (MACHOS.has(categoria)) return "Male";
  return null;
}

/** Vaca genérica + situação reprodutiva → vaca específica (mesma conta). */
function vacaPorSituacao(r: Reprodutivo | null): string {
  if (r === "prenha") return "Vaca gestante";
  if (r === "lactante") return "Vaca lactante";
  if (r === "seca") return "Vaca seca";
  return "Vaca";
}

export type CategoriaLida = { categoria: string | null; reconhecida: boolean };

/**
 * Categoria escrita pelo sistema de origem → canônica. Bezerro(a) genérico
 * segue o sexo; "Vaca" genérica ganha a situação reprodutiva quando há.
 * Não reconhecida: fica como veio (título), e a prévia avisa da conta genérica.
 */
export function normalizarCategoria(v: string | null | undefined, sexo: Sexo | null, reprodutivo: Reprodutivo | null): CategoriaLida {
  const t = limparTexto(v);
  if (!t) return { categoria: null, reconhecida: true };
  let c = CATEGORIAS[normalizarRotulo(t)];
  if (!c) return { categoria: tituloCaso(t), reconhecida: false };
  if (sexo === "Female" && (c === "Bezerro" || c === "Bezerro pos-desmama")) c = "Bezerra";
  if (sexo === "Male" && c === "Bezerra") c = "Bezerro";
  if (c === "Vaca") c = vacaPorSituacao(reprodutivo);
  return { categoria: c, reconhecida: true };
}

export type Derivacao = { categoria: string; motivo: string } | null;

/**
 * Categoria quando a planilha não traz: por sexo, idade, ordem de parto,
 * situação reprodutiva e tipo. Faixas usuais da pecuária de corte
 * (bezerro até 12 meses; recria 12–24 no macho; novilha até 36 sem parto).
 * Macho adulto sem informação vira "Boi em engorda" com aviso — em fazenda de
 * cria pode ser touro; a prévia mostra para o produtor conferir.
 */
export function derivarCategoria(p: {
  sexo: Sexo | null;
  idadeMeses: number | null;
  ordemParto: number | null;
  reprodutivo: Reprodutivo | null;
  tipo: string | null;
}): Derivacao {
  const tipo = normalizarRotulo(p.tipo);
  const { sexo, idadeMeses: idade, ordemParto, reprodutivo } = p;

  if (/\b(reprodutor|touro)\b/.test(tipo) && sexo !== "Female" && (idade == null || idade >= 18)) {
    return { categoria: "Touro reprodutor", motivo: "categoria deduzida do tipo (reprodutor)" };
  }
  if (/\bmatriz\b/.test(tipo) && sexo !== "Male") {
    return { categoria: vacaPorSituacao(reprodutivo), motivo: "categoria deduzida do tipo (matriz)" };
  }

  if (sexo === "Female") {
    if ((ordemParto != null && ordemParto >= 1) || reprodutivo === "lactante" || reprodutivo === "seca") {
      return { categoria: vacaPorSituacao(reprodutivo), motivo: "categoria deduzida (fêmea que já pariu)" };
    }
    if (idade == null) {
      return reprodutivo === "prenha"
        ? { categoria: "Novilha de reposição", motivo: "categoria deduzida (fêmea prenha sem parto)" }
        : null;
    }
    if (idade < 12) return { categoria: "Bezerra", motivo: "categoria deduzida de sexo e idade" };
    if (idade <= 36) {
      return reprodutivo === "prenha"
        ? { categoria: "Novilha de reposição", motivo: "categoria deduzida (novilha prenha)" }
        : { categoria: "Novilha", motivo: "categoria deduzida de sexo e idade" };
    }
    return { categoria: vacaPorSituacao(reprodutivo), motivo: "categoria deduzida de sexo e idade" };
  }

  if (sexo === "Male") {
    if (idade == null) return null;
    if (idade < 12) return { categoria: "Bezerro", motivo: "categoria deduzida de sexo e idade" };
    if (idade < 24) return { categoria: "Recria", motivo: "categoria deduzida de sexo e idade" };
    if (/\b(engorda|terminacao|corte)\b/.test(tipo)) {
      return { categoria: "Boi em engorda", motivo: "categoria deduzida do tipo (engorda)" };
    }
    return { categoria: "Boi em engorda", motivo: "macho adulto sem categoria: classificado como Boi em engorda — se for touro, informe na planilha" };
  }

  if (idade != null && idade < 12) return { categoria: "Cria", motivo: "categoria deduzida da idade (sexo não informado)" };
  return null;
}
