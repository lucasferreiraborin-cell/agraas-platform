import type { SupabaseClient } from "@supabase/supabase-js";
import { STATUS_ANIMAL_ATIVO } from "@/lib/animal-status";

const PAGINA = 1000;

/**
 * Animais ativos de UM cliente, paginando até a página vazia (a API devolve no
 * máximo 1.000 linhas por chamada; a FSJBE tem mais que isso). Sempre filtra o
 * client_id explicitamente: a conta admin enxerga todos os clientes pela RLS e
 * uma tela de operação nunca deve listar animal de outro cliente.
 */
export async function carregarAnimaisAtivosDoCliente<T>(
  supabase: SupabaseClient,
  clientId: string,
  campos: string,
): Promise<{ animais: T[]; erro: string | null }> {
  const animais: T[] = [];
  for (let de = 0; ; de += PAGINA) {
    const { data, error } = await supabase
      .from("animals")
      .select(campos)
      .eq("client_id", clientId)
      .in("status", STATUS_ANIMAL_ATIVO)
      .order("internal_code", { ascending: true })
      .order("id", { ascending: true })
      .range(de, de + PAGINA - 1);
    if (error) return { animais, erro: error.message };
    const linhas = (data ?? []) as unknown as T[];
    if (linhas.length === 0) break;
    animais.push(...linhas);
  }
  return { animais, erro: null };
}

/** client_id do usuário logado (clients.auth_user_id = auth.uid()); null sem sessão ou sem conta. */
export async function clienteDoUsuario(supabase: SupabaseClient): Promise<string | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("clients").select("id").eq("auth_user_id", user.id).maybeSingle();
  return (data?.id as string | undefined) ?? null;
}
