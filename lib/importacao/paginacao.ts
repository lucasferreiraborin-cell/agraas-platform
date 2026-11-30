/**
 * Leitura paginada até o fim. Puro (o buscador é injetado).
 *
 * Bug 1 da carga de 17/11: o "já existe?" fazia um select sem paginação e a
 * API devolve no máximo 1.000 linhas — acima disso, reimportar duplicava.
 * Aqui só para quando uma página volta VAZIA (não quando volta "menor que o
 * pedido"): se o servidor limitar a 500 por página, ainda assim lê tudo.
 */

export type BuscarPagina<T> = (de: number, ate: number) => PromiseLike<{ data: T[] | null; error: unknown }>;

export async function lerTodasAsPaginas<T>(buscar: BuscarPagina<T>, tamanho = 1000, maximo = 200_000): Promise<T[]> {
  const todos: T[] = [];
  let de = 0;
  for (;;) {
    const { data, error } = await buscar(de, de + tamanho - 1);
    if (error) throw error instanceof Error ? error : new Error(String((error as { message?: string }).message ?? error));
    const pagina = data ?? [];
    if (pagina.length === 0) break;
    todos.push(...pagina);
    de += pagina.length;
    if (todos.length > maximo) throw new Error(`mais de ${maximo} registros — leitura interrompida`);
  }
  return todos;
}
