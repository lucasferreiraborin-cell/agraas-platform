/**
 * Código do animal: o que se grava e a chave com que se compara.
 *
 * A chave é a mesma regra de public.chave_codigo_animal (migration 179) —
 * a prévia classifica "novo × já cadastrado" com esta função e o banco faz o
 * upsert com aquela. Se divergirem, a conferência pega (novos ≠ criados) e a
 * importação é desfeita; os casos de __tests__/importacao-normalizar.test.ts e
 * de supabase/tests/179_importacao.sql são os mesmos de propósito.
 *
 * Regra, nesta ordem:
 *   1. NFKC (dígitos/letras de largura total, NBSP → espaço);
 *   2. remove espaço, tab, quebra de linha e NBSP;
 *   3. maiúsculas;
 *   4. zeros à esquerda de cada número saem ("A0123/026" → "A123/26").
 * O passo 4 existe porque o Excel come zero à esquerda de célula numérica:
 * "0123" numa carga e "123" na outra são o mesmo brinco.
 */

import { limparTexto } from "@/lib/importacao/texto";

export function chaveCodigo(codigo: string | null | undefined): string {
  if (codigo == null) return "";
  return String(codigo)
    .normalize("NFKC")
    .replace(/[ \t\n\r\f\v ]+/g, "")
    .toUpperCase()
    .replace(/(^|[^0-9])0+([0-9])/g, "$1$2");
}

/** Código como vai para animals.internal_code: como veio, sem espaço sobrando. */
export function limparCodigo(v: string | null | undefined): string {
  return limparTexto(v);
}

/**
 * Padrão "mãe/ano" dos sistemas de rebanho: o bezerro da vaca 1031 nascido em
 * 2026 vira "1031/26" (às vezes "1031/26/2" para o segundo do ano). Devolve o
 * código da mãe e se o ano confere com o nascimento.
 */
export function maeDoCodigo(codigo: string, nascimentoIso: string | null): { mae: string; anoConfere: boolean | null } | null {
  const m = /^(.+?)\/(\d{2})(?:\/\d{1,2})?$/.exec(limparTexto(codigo));
  if (!m) return null;
  const mae = m[1].trim();
  if (!mae || !/\d/.test(mae)) return null;
  if (!nascimentoIso) return { mae, anoConfere: null };
  const ano = Number(nascimentoIso.slice(0, 4));
  return { mae, anoConfere: ano % 100 === Number(m[2]) };
}
