"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { colunaAusente, contextoGestao, recursoAusente } from "@/lib/gestao/contexto";
import { hojeISO } from "@/lib/gestao/format";
import { lerBanco, lerSaldo } from "@/lib/gestao/bancos";

/**
 * Contas bancárias do produtor (bank_accounts, 144) com o saldo informado
 * numa data (186). Sempre no próprio cliente (client_id do contexto + RLS).
 * Sem a 186, a conta é salva sem o saldo e a tela avisa.
 */

const ROTA = "/gestao/financeiro/contas";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIPOS = ["corrente", "poupanca", "rural"] as const;

function texto(fd: FormData, nome: string, max = 120): string {
  const v = fd.get(nome);
  return typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function dataValida(iso: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 2000 || y > 2100) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

const volta = (params: Record<string, string>) => `${ROTA}?${new URLSearchParams(params).toString()}`;

function revalidar() {
  revalidatePath(ROTA);
  revalidatePath("/gestao/financeiro");
  revalidatePath("/gestao/financeiro", "layout");
}

/** Saldo + data: os dois juntos ou nenhum. `erro` = código da mensagem. */
function lerSaldoEData(fd: FormData): { saldo: number | null; em: string | null; erro?: string } {
  const bruto = texto(fd, "saldo", 30);
  const em = texto(fd, "saldo_em", 10);
  if (!bruto && !em) return { saldo: null, em: null };
  const saldo = lerSaldo(bruto);
  if (saldo === null) return { saldo: null, em: null, erro: "saldo" };
  if (!dataValida(em) || em > hojeISO()) return { saldo: null, em: null, erro: "data" };
  return { saldo, em };
}

export async function salvarConta(fd: FormData) {
  const ctx = await contextoGestao();
  const id = texto(fd, "id", 60);
  const banco = lerBanco(texto(fd, "banco", 80));
  const agencia = texto(fd, "agencia", 12).replace(/[^0-9A-Za-z-]/g, "");
  const conta = texto(fd, "conta", 24).replace(/[^0-9A-Za-z-]/g, "");
  const tipo = (TIPOS as readonly string[]).includes(texto(fd, "tipo", 12)) ? texto(fd, "tipo", 12) : "corrente";
  const descricao = texto(fd, "descricao", 60) || null;

  if (id && !UUID.test(id)) redirect(volta({ erro: "nao-encontrada" }));
  if (!banco) redirect(volta({ erro: "banco" }));
  if (!agencia) redirect(volta({ erro: "agencia" }));
  if (!conta) redirect(volta({ erro: "conta" }));
  const s = lerSaldoEData(fd);
  if (s.erro) redirect(volta({ erro: s.erro }));

  const dados = { banco_codigo: banco.codigo, banco_nome: banco.nome, agencia, conta, tipo, descricao };
  // Na edição só mudam os dados da conta; o saldo tem formulário próprio (atualizarSaldo).
  const linha = id ? dados : { ...dados, saldo_inicial: s.saldo, saldo_em: s.em };

  const gravar = (l: Record<string, unknown>) => id
    ? ctx.supabase.from("bank_accounts").update(l).eq("id", id).eq("client_id", ctx.clientId).select("id")
    : ctx.supabase.from("bank_accounts").insert({ ...l, client_id: ctx.clientId, ativo: true }).select("id");

  let { data, error } = await gravar(linha);
  let semSaldo = false;
  if (error && !id && colunaAusente(error)) {
    ({ data, error } = await gravar(dados));
    semSaldo = true;
  }
  if (error) {
    if (!recursoAusente(error)) console.error("[gestao/financeiro/contas] salvar:", error.code, error.message);
    redirect(volta({ erro: recursoAusente(error) ? "ativacao" : "falha" }));
  }
  if (!data || data.length === 0) redirect(volta({ erro: "nao-encontrada" }));

  revalidar();
  redirect(volta({ aviso: semSaldo && s.saldo !== null ? "sem-saldo" : id ? "atualizada" : "criada" }));
}

export async function atualizarSaldo(fd: FormData) {
  const ctx = await contextoGestao();
  const id = texto(fd, "id", 60);
  if (!UUID.test(id)) redirect(volta({ erro: "nao-encontrada" }));
  const s = lerSaldoEData(fd);
  if (s.erro) redirect(volta({ erro: s.erro }));
  if (s.saldo === null) redirect(volta({ erro: "saldo" }));

  const { data, error } = await ctx.supabase.from("bank_accounts")
    .update({ saldo_inicial: s.saldo, saldo_em: s.em })
    .eq("id", id).eq("client_id", ctx.clientId).select("id");
  if (error) {
    if (!recursoAusente(error)) console.error("[gestao/financeiro/contas] saldo:", error.code, error.message);
    redirect(volta({ erro: colunaAusente(error) || recursoAusente(error) ? "ativacao" : "falha" }));
  }
  if (!data || data.length === 0) redirect(volta({ erro: "nao-encontrada" }));
  revalidar();
  redirect(volta({ aviso: "saldo" }));
}

/** Desativa (ou reativa) a conta. Nada é apagado: as baixas antigas continuam ligadas a ela. */
export async function alternarConta(fd: FormData) {
  const ctx = await contextoGestao();
  const id = texto(fd, "id", 60);
  const ativo = texto(fd, "ativo", 2) === "1";
  if (!UUID.test(id)) redirect(volta({ erro: "nao-encontrada" }));
  const { data, error } = await ctx.supabase.from("bank_accounts")
    .update({ ativo }).eq("id", id).eq("client_id", ctx.clientId).select("id");
  if (error) {
    if (!recursoAusente(error)) console.error("[gestao/financeiro/contas] ativar:", error.code, error.message);
    redirect(volta({ erro: "falha" }));
  }
  if (!data || data.length === 0) redirect(volta({ erro: "nao-encontrada" }));
  revalidar();
  redirect(volta({ aviso: ativo ? "reativada" : "desativada" }));
}
