/**
 * POST /gestao/importar/ler — lê a planilha de animais e devolve as linhas
 * brutas + o que já está cadastrado. A prévia (mapeamento, normalização,
 * totais) roda no navegador com lib/importacao; nada é gravado aqui.
 *
 * Rota (e não Server Action) porque Server Action limita o corpo a 1 MB.
 * Leitura pela sessão do usuário (RLS) e sempre filtrada pelo client_id —
 * a conta admin enxerga todos os clientes pela RLS.
 *
 * "Já cadastrados" vem PAGINADO até o fim (bug 1 da carga de 17/11: um select
 * só devolvia 1.000 linhas e o resto virava "novo").
 */
import { NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { checkRateLimit, tooManyRequests } from "@/lib/rate-limit";
import { ErroLeitura, lerArquivoPlanilha } from "@/lib/importacao/leitura";
import { lerTodasAsPaginas } from "@/lib/importacao/paginacao";
import { chaveCodigo } from "@/lib/importacao/codigo";
import type { Existente } from "@/lib/importacao/tipos";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const LIMITE_BYTES = 8 * 1024 * 1024;
const LIMITE_LINHAS = 10_000;
const LIMITE_COLUNAS = 60;
const LIMITE_CELULA = 300;

type AnimalExistente = { id: string; internal_code: string | null; category: string | null; sex: string | null };

const json = (corpo: unknown, status = 200) => Response.json(corpo, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: NextRequest) {
  const rl = checkRateLimit(req, 20, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfter);

  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return json({ erro: "Sessão expirada. Entre de novo para importar." }, 401);
  const { data: cliente } = await supabase.from("clients").select("id").eq("auth_user_id", user.id).maybeSingle();
  if (!cliente) return json({ erro: "Sua conta ainda não tem fazenda vinculada." }, 403);
  const clientId = cliente.id as string;

  let form: FormData;
  try { form = await req.formData(); } catch { return json({ erro: "Envio inválido. Escolha o arquivo de novo." }, 400); }
  const arquivo = form.get("arquivo");
  if (!(arquivo instanceof File)) return json({ erro: "Nenhum arquivo recebido." }, 400);
  if (arquivo.size > LIMITE_BYTES) return json({ erro: "Arquivo acima de 8 MB. Exporte só a lista de animais." }, 413);

  let bruta;
  try {
    bruta = lerArquivoPlanilha(new Uint8Array(await arquivo.arrayBuffer()), arquivo.name);
  } catch (e) {
    if (e instanceof ErroLeitura) return json({ erro: e.message }, 422);
    return json({ erro: "Não foi possível ler o arquivo." }, 422);
  }
  if (bruta.linhas.length === 0) return json({ erro: "A planilha está vazia." }, 422);
  if (bruta.linhas.length > LIMITE_LINHAS) {
    return json({ erro: `A planilha tem ${bruta.linhas.length.toLocaleString("pt-BR")} linhas. O limite é 10.000 por arquivo — divida em partes.` }, 422);
  }
  const linhas = bruta.linhas.map(l => l.slice(0, LIMITE_COLUNAS).map(c => (c.length > LIMITE_CELULA ? c.slice(0, LIMITE_CELULA) : c)));

  // Mesma ordem do banco para "o cadastro mais antigo" de cada código
  // (created_at, id) — é ele que a importação atualiza.
  let existentes: Array<[string, Existente]>;
  try {
    const animais = await lerTodasAsPaginas<AnimalExistente>((de, ate) =>
      supabase
        .from("animals")
        .select("id, internal_code, category, sex")
        .eq("client_id", clientId)
        .order("created_at", { ascending: true, nullsFirst: false })
        .order("id", { ascending: true })
        .range(de, ate) as unknown as PromiseLike<{ data: AnimalExistente[] | null; error: unknown }>,
    );
    const mapa = new Map<string, Existente>();
    for (const a of animais) {
      const chave = chaveCodigo(a.internal_code);
      if (!chave) continue;
      const atual = mapa.get(chave);
      if (atual) atual.n++;
      else mapa.set(chave, { n: 1, categoria: a.category, sexo: a.sex });
    }
    existentes = [...mapa.entries()];
  } catch {
    return json({ erro: "Não foi possível ler os animais já cadastrados. Tente de novo." }, 502);
  }

  return json({
    arquivo: arquivo.name.slice(0, 200),
    formato: bruta.formato,
    codificacao: bruta.codificacao,
    linhas,
    numeros: bruta.numeros,
    existentes,
  });
}
