/**
 * Leitura paginada do PostgREST para o Agraas Gestão. O Supabase devolve no
 * máximo `max-rows` linhas por chamada (1.000): um `.limit(10000)` sozinho
 * corta em silêncio. Movido de lib/gestao/exportar-leitura.ts (08/12/2026)
 * para as leituras de custo usarem sem import circular; o módulo antigo
 * reexporta tudo.
 */

import { tabelaAusente } from "./contexto";

export type ErroPg = { code?: string; message: string };
export type RespostaPg = { data: unknown; error: ErroPg | null; count?: number | null };
export type Leitura<T> = { linhas: T[]; erro: ErroPg | null; ausente: boolean; truncado: boolean };

/** Coluna inexistente (migration da coluna não aplicada). `tabelaAusente` sozinho confunde as duas. */
export function colunaAusente(e: ErroPg | null | undefined): boolean {
  return !!e && (e.code === "42703" || /column .* does not exist/i.test(e.message ?? ""));
}
export const recursoTabelaAusente = (e: ErroPg | null | undefined) => !!e && tabelaAusente(e) && !colunaAusente(e);

/**
 * Lê todas as páginas. A primeira pede a contagem exata; o laço anda pelo
 * tamanho do que voltou, então funciona mesmo se o servidor limitar abaixo
 * de `tamanho`.
 */
export async function lerTodas<T>(
  pagina: (de: number, ate: number, contar: boolean) => PromiseLike<RespostaPg>,
  { tamanho = 1000, limite = 50_000 }: { tamanho?: number; limite?: number } = {},
): Promise<Leitura<T>> {
  const linhas: T[] = [];
  let total: number | null = null;
  for (;;) {
    const de = linhas.length;
    const r = await pagina(de, de + tamanho - 1, de === 0);
    if (r.error) return { linhas, erro: r.error, ausente: recursoTabelaAusente(r.error), truncado: false };
    if (de === 0 && typeof r.count === "number") total = r.count;
    const lote = (Array.isArray(r.data) ? r.data : []) as T[];
    for (const l of lote) linhas.push(l);
    const acabou = lote.length === 0 || (total !== null ? linhas.length >= total : lote.length < tamanho);
    if (acabou) return { linhas, erro: null, ausente: false, truncado: false };
    if (linhas.length >= limite) return { linhas, erro: null, ausente: false, truncado: true };
  }
}

export const contagem = (contar: boolean) => (contar ? { count: "exact" as const } : undefined);

/** Divide uma lista em pedaços (para `.in(...)` sem estourar o tamanho da URL). */
export function pedacos<T>(xs: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
}
