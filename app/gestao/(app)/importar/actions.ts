"use server";

/**
 * Importação de animais — Server Actions. Toda escrita passa pelas RPCs da
 * migration 179 com a sessão do usuário (nunca service role): o banco faz a
 * trava por cliente, o upsert pela chave do código, a conferência e o desfazer.
 * Aqui só validação de formato e tradução de erro.
 */

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { contextoGestao } from "@/lib/gestao/contexto";
import { traduzirErroImportacao } from "@/lib/importacao/erros";
import type { PedidoInicio, Resposta } from "@/lib/importacao/orquestrador";
import type { Conferencia, LinhaRpc, ResultadoDesfazer, ResultadoScore, TotaisBloco } from "@/lib/importacao/tipos";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const contagem = z.number().int().min(0).max(20_000);

const totaisSchema = z.strictObject({
  linhas_validas: z.number().int().min(1).max(20_000),
  novos: contagem,
  existentes: contagem,
  machos: contagem,
  femeas: contagem,
  sem_sexo: contagem,
  por_categoria: z.record(z.string().min(1).max(60), contagem),
  pesagens: contagem,
  soma_peso_kg: z.number().min(0).max(30_000_000),
  com_pai: contagem,
  com_mae: contagem,
});

const inicioSchema = z.strictObject({
  arquivo: z.string().trim().min(1).max(200),
  formato: z.string().max(20),
  perfil: z.string().max(40),
  propertyId: z.string().regex(UUID).nullable(),
  totais: totaisSchema,
});

const texto = (max: number) => z.string().max(max).nullable();
const linhaSchema = z.strictObject({
  linha: z.number().int().min(1),
  codigo: z.string().trim().min(1).max(60),
  nome: texto(120),
  numero_registro: texto(60),
  sexo: z.enum(["Male", "Female"]).nullable(),
  nascimento: z.string().regex(ISO).nullable(),
  raca: texto(60),
  categoria: texto(60),
  status: z.enum(["active", "inactive", "sold", "slaughtered"]).nullable(),
  peso_nascer: z.number().positive().max(100).nullable(),
  observacoes: texto(1000),
  pai_codigo: texto(120),
  mae_codigo: texto(120),
  peso: z.number().positive().max(2000).nullable(),
  data_peso: z.string().regex(ISO).nullable(),
  extras: z.record(z.string().max(40), z.string().max(200))
    .refine(o => Object.keys(o).length <= 20, "extras com chaves demais")
    .nullable(),
});

const blocoSchema = z.strictObject({
  batchId: z.string().regex(UUID),
  bloco: z.number().int().min(1).max(100_000),
  linhas: z.array(linhaSchema).min(1).max(500),
});

const PROPRIO = "/gestao/importar";

export async function iniciarImportacao(p: PedidoInicio): Promise<Resposta<{ batchId: string }>> {
  const v = inicioSchema.safeParse(p);
  if (!v.success) return { ok: false, codigo: "previa_invalida", erro: "A prévia chegou incompleta. Envie o arquivo de novo." };
  const { supabase } = await contextoGestao();
  const { data, error } = await supabase.rpc("iniciar_importacao", {
    p_arquivo: v.data.arquivo,
    p_totais_previa: v.data.totais,
    p_formato: v.data.formato,
    p_perfil: v.data.perfil,
    p_property_id: v.data.propertyId,
  });
  if (error) return traduzirErroImportacao(error);
  revalidatePath(PROPRIO);
  return { ok: true, dados: { batchId: String(data) } };
}

export async function importarBloco(p: { batchId: string; bloco: number; linhas: LinhaRpc[] }): Promise<Resposta<TotaisBloco>> {
  const v = blocoSchema.safeParse(p);
  if (!v.success) {
    const onde = v.error.issues[0]?.path?.join(".") ?? "";
    return { ok: false, codigo: "bloco_invalido", erro: `Bloco com dado fora do formato${onde ? ` (${onde})` : ""}.` };
  }
  const { supabase } = await contextoGestao();
  const { data, error } = await supabase.rpc("importar_animais_lote", {
    p_batch: v.data.batchId,
    p_linhas: v.data.linhas,
    p_bloco: v.data.bloco,
  });
  if (error) return traduzirErroImportacao(error);
  return { ok: true, dados: data as TotaisBloco };
}

export async function conferirImportacao(batchId: string): Promise<Resposta<Conferencia>> {
  if (!UUID.test(batchId)) return { ok: false, codigo: "nao_encontrada", erro: "Importação não encontrada." };
  const { supabase } = await contextoGestao();
  const { data, error } = await supabase.rpc("conferir_importacao", { p_batch: batchId });
  if (error) return traduzirErroImportacao(error);
  revalidatePath(PROPRIO);
  return { ok: true, dados: data as Conferencia };
}

export async function desfazerImportacao(batchId: string, motivo?: string): Promise<Resposta<ResultadoDesfazer>> {
  if (!UUID.test(batchId)) return { ok: false, codigo: "nao_encontrada", erro: "Importação não encontrada." };
  const { supabase } = await contextoGestao();
  const { data, error } = await supabase.rpc("desfazer_importacao", {
    p_batch: batchId,
    p_motivo: motivo ? motivo.slice(0, 500) : null,
  });
  if (error) return traduzirErroImportacao(error);
  revalidatePath(PROPRIO);
  return { ok: true, dados: data as ResultadoDesfazer };
}

export async function recalcularScoresImportacao(batchId: string): Promise<Resposta<ResultadoScore>> {
  if (!UUID.test(batchId)) return { ok: false, codigo: "nao_encontrada", erro: "Importação não encontrada." };
  const { supabase } = await contextoGestao();
  const { data, error } = await supabase.rpc("recalcular_scores_importacao", { p_batch: batchId, p_limite: 100 });
  if (error) return traduzirErroImportacao(error);
  const r = data as ResultadoScore;
  if (r.fim) revalidatePath(PROPRIO);
  return { ok: true, dados: r };
}
