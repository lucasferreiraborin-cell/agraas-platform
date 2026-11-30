/**
 * Gravação em blocos e conferência — o lado puro. Puro.
 *
 * Por que blocos: a escrita antiga era linha a linha numa requisição só, e o
 * Vercel cortava em ~300 s sem aviso (o usuário repetia o envio e duplicava).
 * Aqui cada bloco é uma chamada curta e atômica (o papel authenticated tem
 * statement_timeout de 8 s no banco), numerada para ser idempotente.
 */

import type { Diferenca, LinhaAnimal, LinhaRpc, TotaisImportacao } from "@/lib/importacao/tipos";

/** 200 linhas ≈ 60–100 KB de JSON e bem menos de 1 s no banco. */
export const TAMANHO_BLOCO = 200;
/** A RPC recusa bloco acima disto. */
export const MAXIMO_BLOCO = 500;

export function paraLinhaRpc(l: LinhaAnimal): LinhaRpc {
  const extras = Object.keys(l.extras).length > 0 ? l.extras : null;
  return {
    linha: l.linha,
    codigo: l.codigo,
    nome: l.nome,
    numero_registro: l.numero_registro,
    sexo: l.sexo,
    nascimento: l.nascimento,
    raca: l.raca,
    categoria: l.categoria,
    status: l.status,
    peso_nascer: l.peso_nascer,
    observacoes: l.observacoes,
    pai_codigo: l.pai_codigo,
    mae_codigo: l.mae_codigo,
    peso: l.peso,
    data_peso: l.peso != null ? l.data_peso : null,
    extras,
  };
}

export function dividirEmBlocos<T>(itens: T[], tamanho = TAMANHO_BLOCO): T[][] {
  const t = Math.max(1, Math.min(tamanho, MAXIMO_BLOCO));
  const blocos: T[][] = [];
  for (let i = 0; i < itens.length; i += t) blocos.push(itens.slice(i, i + t));
  return blocos;
}

export const ROTULO_TOTAL: Record<string, string> = {
  linhas_validas: "Animais na planilha",
  novos: "Animais novos",
  existentes: "Já cadastrados",
  machos: "Machos",
  femeas: "Fêmeas",
  sem_sexo: "Sexo não informado",
  por_categoria: "Por categoria",
  pesagens: "Pesagens",
  soma_peso_kg: "Soma dos pesos (kg)",
  com_pai: "Com pai vinculado",
  com_mae: "Com mãe vinculada",
  campos_divergentes: "Campos gravados diferentes da planilha",
};

function iguais(a: unknown, b: unknown): boolean {
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) < 0.005;
  if (a && b && typeof a === "object" && typeof b === "object") {
    const ka = Object.keys(a as object).sort();
    const kb = Object.keys(b as object).sort();
    if (ka.length !== kb.length || ka.some((k, i) => k !== kb[i])) return false;
    return ka.every(k => iguais((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
  }
  return a === b;
}

/**
 * Prévia × gravado. O banco faz a mesma comparação em conferir_importacao();
 * esta serve para a tela explicar e para os testes.
 */
export function compararTotais(previa: TotaisImportacao, gravado: Partial<TotaisImportacao> & { campos_divergentes?: number }): Diferenca[] {
  const dif: Diferenca[] = [];
  for (const k of Object.keys(previa) as Array<keyof TotaisImportacao>) {
    if (!iguais(previa[k], gravado[k])) dif.push({ campo: k, previa: previa[k], gravado: gravado[k] });
  }
  if ((gravado.campos_divergentes ?? 0) > 0) dif.push({ campo: "campos_divergentes", previa: 0, gravado: gravado.campos_divergentes });
  return dif;
}

/** "Fêmeas: prévia 812, gravado 811" — para a tela e o histórico. */
export function explicarDiferenca(d: Diferenca): string {
  const rotulo = ROTULO_TOTAL[d.campo] ?? d.campo;
  if (d.campo === "por_categoria") return `${rotulo}: a distribuição gravada não bate com a prévia`;
  return `${rotulo}: prévia ${formatar(d.previa)}, gravado ${formatar(d.gravado)}`;
}

function formatar(v: unknown): string {
  if (typeof v === "number") return v.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  if (v == null) return "—";
  return String(v);
}
