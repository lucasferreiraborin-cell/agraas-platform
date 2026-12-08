"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { contextoGestao, funcaoAusente, recursoAusente, tabelaAusente } from "@/lib/gestao/contexto";
import { hojeISO } from "@/lib/gestao/format";
import {
  documentoContraparte, NATUREZAS, naturezaAoClassificar, validarClassificacao, type Natureza,
} from "@/lib/gestao/financeiro-visoes";

const FORMAS = ["Pix", "Boleto", "Transferência", "Dinheiro", "Cartão"] as const;
const ROTA = "/gestao/financeiro";
const EM_ATIVACAO = "O módulo ainda está em ativação. Tente em instantes.";

export type EstadoNovo = {
  erro?: string;
  valores?: Record<string, string>;
};

type ErroPg = { code?: string; message?: string } | null;

function texto(fd: FormData, nome: string, max = 200): string {
  const v = fd.get(nome);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

/** Aceita "1234.50" e "1.234,50". */
function parseValor(bruto: string): number | null {
  let s = bruto.replace(/\s|R\$/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ""); // "1.500" = mil e quinhentos
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0 || n > 999_999_999) return null;
  return Math.round(n * 100) / 100;
}

function dataValida(iso: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 2000 || y > 2100) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/** Soma `n` meses mantendo o dia (ou o último dia do mês, se não existir). */
function somaMeses(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const idx = m - 1 + n;
  const ano = y + Math.floor(idx / 12);
  const mes = ((idx % 12) + 12) % 12;
  const ultimo = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  const dia = Math.min(d, ultimo);
  return `${ano}-${String(mes + 1).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Só volta para dentro do próprio módulo. */
function destino(voltar: string, params: Record<string, string>): string {
  const base = voltar.startsWith(ROTA) && !voltar.startsWith("//") ? voltar : ROTA;
  const [caminho, qs = ""] = base.split("?");
  const sp = new URLSearchParams(qs);
  sp.delete("aviso");
  sp.delete("erro");
  sp.delete("n");
  sp.delete("p");
  for (const [k, v] of Object.entries(params)) sp.set(k, v);
  return `${caminho}?${sp.toString()}`;
}

/** Mensagem das funções da 183 (22023/P0002 já vêm escritas para o usuário). */
function mensagemDoBanco(error: NonNullable<ErroPg>, padrao: string): string {
  if (funcaoAusente(error) || recursoAusente(error)) return EM_ATIVACAO;
  if (error.code === "22023" || error.code === "P0002") {
    const m = (error.message ?? "").trim();
    return m ? `${m.charAt(0).toUpperCase()}${m.slice(1)}.` : padrao;
  }
  if (error.code === "23514") return "Escolha a categoria da conta (sem “Outros”).";
  if (error.code === "42501") return "Esta conta não pode ser alterada por este acesso.";
  return padrao;
}

function revalidarContas() {
  revalidatePath(ROTA);
  revalidatePath(ROTA, "layout");
  revalidatePath("/gestao");
}

export async function darBaixa(fd: FormData) {
  const ctx = await contextoGestao();
  const voltar = texto(fd, "voltar", 500);
  const id = texto(fd, "id", 60);
  const dataBaixa = texto(fd, "data_baixa", 10);
  const valorBaixa = parseValor(texto(fd, "valor_baixa", 30));
  const forma = texto(fd, "forma_pagamento", 30);
  // Conta bancária da baixa: vazio/ausente (sem conta cadastrada) ou "fora" = fora do banco.
  const contaBruta = texto(fd, "conta", 60);

  if (!UUID.test(id)) redirect(destino(voltar, { erro: "nao-encontrado" }));
  if (!dataValida(dataBaixa) || dataBaixa > hojeISO()) redirect(destino(voltar, { erro: "data" }));
  if (valorBaixa === null) redirect(destino(voltar, { erro: "valor" }));
  if (!(FORMAS as readonly string[]).includes(forma)) redirect(destino(voltar, { erro: "forma" }));
  if (contaBruta && contaBruta !== "fora" && !UUID.test(contaBruta)) redirect(destino(voltar, { erro: "conta" }));

  let contaId: string | null = null;
  if (UUID.test(contaBruta)) {
    const { data: conta, error: eConta } = await ctx.supabase
      .from("bank_accounts").select("id")
      .eq("id", contaBruta).eq("client_id", ctx.clientId).maybeSingle();
    if (eConta && !recursoAusente(eConta)) console.error("[gestao/financeiro] conta da baixa:", eConta.code, eConta.message);
    if (!conta) redirect(destino(voltar, { erro: "conta" }));
    contaId = String(conta.id);
  }

  // Baixa parcial ainda não existe: pagar menos que o título faria o saldo sumir.
  const { data: atual } = await ctx.supabase
    .from("titulos_financeiros").select("valor")
    .eq("id", id).eq("client_id", ctx.clientId).maybeSingle();
  if (atual && valorBaixa < Number(atual.valor) - 0.005) redirect(destino(voltar, { erro: "parcial" }));

  // Quem baixou fica na auditoria pelo trigger da 181 (usuário da sessão).
  const { data, error } = await ctx.supabase
    .from("titulos_financeiros")
    .update({ status: "pago", data_baixa: dataBaixa, valor_baixa: valorBaixa, forma_pagamento: forma, bank_account_id: contaId })
    .eq("id", id)
    .eq("client_id", ctx.clientId)
    .eq("status", "aberto")
    .select("id");

  if (error) redirect(destino(voltar, { erro: tabelaAusente(error) ? "ativacao" : "falha" }));
  if (!data || data.length === 0) redirect(destino(voltar, { erro: "nao-encontrado" }));

  revalidarContas();
  redirect(destino(voltar, { aviso: "baixa" }));
}

export async function desfazerBaixa(fd: FormData) {
  const ctx = await contextoGestao();
  const voltar = texto(fd, "voltar", 500);
  const id = texto(fd, "id", 60);
  if (!UUID.test(id)) redirect(destino(voltar, { erro: "nao-encontrado" }));

  // Com a 183: estorno com motivo (vai para a auditoria). Sem ela, o desfazer de sempre.
  if (texto(fd, "gerencial", 2) === "1") {
    const motivo = texto(fd, "motivo", 300).replace(/\s+/g, " ");
    if (motivo.length < 3) redirect(destino(voltar, { erro: "motivo" }));
    const { error } = await ctx.supabase.rpc("estornar_baixa_titulo", { p_cliente: ctx.clientId, p_titulo: id, p_motivo: motivo });
    if (!error) {
      revalidarContas();
      redirect(destino(voltar, { aviso: "desfeita" }));
    }
    if (!funcaoAusente(error)) {
      console.error("[gestao/financeiro] estorno:", error.code, error.message);
      redirect(destino(voltar, {
        erro: error.code === "P0002" || /titulo_nao_pago/.test(error.message ?? "") ? "nao-encontrado" : error.code === "22023" ? "motivo" : "falha",
      }));
    }
  }

  const { data, error } = await ctx.supabase
    .from("titulos_financeiros")
    .update({ status: "aberto", data_baixa: null, valor_baixa: null, forma_pagamento: null, bank_account_id: null })
    .eq("id", id)
    .eq("client_id", ctx.clientId)
    .eq("status", "pago")
    .select("id");

  if (error) redirect(destino(voltar, { erro: tabelaAusente(error) ? "ativacao" : "falha" }));
  if (!data || data.length === 0) redirect(destino(voltar, { erro: "nao-encontrado" }));

  revalidarContas();
  redirect(destino(voltar, { aviso: "desfeita" }));
}

/**
 * Dá categoria e centro de custo a uma conta (a que veio de nota chega sem os
 * dois). Categoria e centro precisam ser do próprio cliente e estar ativos;
 * a categoria tem de servir para o tipo da conta (validarClassificacao). A
 * natureza acompanha a categoria (investimento e financeiro saem do custo do
 * mês). O trigger da 183 confere de novo a categoria do mesmo cliente e a RLS
 * amarra o centro.
 */
export async function classificarTitulo(fd: FormData) {
  const ctx = await contextoGestao();
  const voltar = texto(fd, "voltar", 500);
  const id = texto(fd, "id", 60);
  const categoriaId = texto(fd, "categoria", 60);
  const centroId = texto(fd, "centro", 60);
  if (!UUID.test(id)) redirect(destino(voltar, { erro: "nao-encontrado" }));
  if (!UUID.test(categoriaId)) redirect(destino(voltar, { erro: "categoria" }));
  if (!UUID.test(centroId)) redirect(destino(voltar, { erro: "centro" }));

  const [rConta, rCat, rCentro] = await Promise.all([
    ctx.supabase.from("titulos_financeiros").select("id, tipo, status, natureza")
      .eq("id", id).eq("client_id", ctx.clientId).maybeSingle(),
    ctx.supabase.from("categorias_gerenciais").select("id, tipo, grupo, nome, ativo")
      .eq("id", categoriaId).eq("client_id", ctx.clientId).maybeSingle(),
    ctx.supabase.from("centros_custo").select("id, ativo")
      .eq("id", centroId).eq("client_id", ctx.clientId).maybeSingle(),
  ]);
  const falhaLeitura = [rConta.error, rCat.error, rCentro.error].find((e) => !!e);
  if (falhaLeitura) {
    if (!recursoAusente(falhaLeitura)) console.error("[gestao/financeiro] classificar:", falhaLeitura.code, falhaLeitura.message);
    redirect(destino(voltar, { erro: recursoAusente(falhaLeitura) ? "ativacao" : "falha" }));
  }
  const conta = rConta.data as { tipo: string; status: string; natureza: string | null } | null;
  const categoria = rCat.data as { tipo: string | null; grupo: string | null; nome: string | null; ativo: boolean | null } | null;
  const centro = rCentro.data as { ativo: boolean | null } | null;
  const invalido = validarClassificacao({
    conta,
    categoria: categoria ? { tipo: categoria.tipo, ativo: categoria.ativo !== false } : null,
    centro: centro ? { ativo: centro.ativo !== false } : null,
  });
  if (invalido) redirect(destino(voltar, { erro: invalido }));

  const mudanca: Record<string, string> = { categoria_id: categoriaId, centro_custo_id: centroId };
  if (conta!.tipo === "pagar") mudanca.natureza = naturezaAoClassificar(conta!.natureza, categoria!);
  const { data, error } = await ctx.supabase.from("titulos_financeiros").update(mudanca)
    .eq("id", id).eq("client_id", ctx.clientId).neq("status", "cancelado").select("id");
  if (error) {
    if (!recursoAusente(error)) console.error("[gestao/financeiro] classificar:", error.code, error.message);
    redirect(destino(voltar, { erro: recursoAusente(error) ? "ativacao" : error.code === "23503" ? "categoria" : "falha" }));
  }
  if (!data || data.length === 0) redirect(destino(voltar, { erro: "nao-encontrado" }));

  revalidarContas();
  revalidatePath("/gestao/fechamento");
  revalidatePath("/gestao/atividades");
  redirect(destino(voltar, { aviso: "classificado" }));
}

const CAMPOS_NOVO = [
  "tipo", "descricao", "contraparte", "contraparte_doc", "fornecedor_id", "valor", "vencimento", "modo", "parcelas", "meses",
  "previsto", "categoria", "categoria_sugerida", "natureza", "centro", "notas",
] as const;

export async function criarLancamento(_prev: EstadoNovo, fd: FormData): Promise<EstadoNovo> {
  const ctx = await contextoGestao();
  if (texto(fd, "gerencial", 2) === "1") return criarGerencial(ctx, fd);

  // ── Formulário de antes da 183 (sem categoria): igual ao que já estava no ar.
  const valores = {
    tipo: texto(fd, "tipo", 10),
    descricao: texto(fd, "descricao", 160),
    contraparte: texto(fd, "contraparte", 120),
    valor: texto(fd, "valor", 30),
    vencimento: texto(fd, "vencimento", 10),
    parcelas: texto(fd, "parcelas", 3) || "1",
    centro: texto(fd, "centro", 60),
    notas: texto(fd, "notas", 500),
  };
  const falha = (erro: string): EstadoNovo => ({ erro, valores });

  if (valores.tipo !== "pagar" && valores.tipo !== "receber") return falha("Escolha se é conta a pagar ou a receber.");
  if (valores.descricao.length < 2) return falha("Descreva o lançamento em poucas palavras.");
  const total = parseValor(valores.valor);
  if (total === null) return falha("Informe um valor maior que zero.");
  if (!dataValida(valores.vencimento)) return falha("Informe uma data de vencimento válida.");
  const n = Number(valores.parcelas);
  if (!Number.isInteger(n) || n < 1 || n > 60) return falha("O número de parcelas deve ficar entre 1 e 60.");
  if (Math.round((total / n) * 100) < 1) return falha("O valor é pequeno demais para tantas parcelas.");

  let centroId: string | null = null;
  if (valores.centro) {
    if (!UUID.test(valores.centro)) return falha("Centro de custo inválido.");
    const { data: c, error: ec } = await ctx.supabase
      .from("centros_custo")
      .select("id")
      .eq("id", valores.centro)
      .eq("client_id", ctx.clientId)
      .maybeSingle();
    if (ec) return falha(tabelaAusente(ec) ? EM_ATIVACAO : "Não foi possível validar o centro de custo.");
    if (!c) return falha("Centro de custo não encontrado.");
    centroId = c.id as string;
  }

  // Divide em centavos; a última parcela absorve a diferença.
  const centavos = Math.round(total * 100);
  const base = Math.floor(centavos / n);
  const linhas = Array.from({ length: n }, (_, i) => {
    const cent = i === n - 1 ? centavos - base * (n - 1) : base;
    return {
      client_id: ctx.clientId,
      tipo: valores.tipo,
      descricao: valores.descricao,
      contraparte_nome: valores.contraparte || null,
      numero_parcela: n > 1 ? `${i + 1}/${n}` : null,
      valor: cent / 100,
      vencimento: somaMeses(valores.vencimento, i),
      centro_custo_id: centroId,
      origem: "manual",
      notas: valores.notas || null,
    };
  });

  const { error } = await ctx.supabase.from("titulos_financeiros").insert(linhas);
  if (error) {
    // A 183 entrou entre abrir a tela e salvar: agora a conta pede categoria.
    if (error.code === "23514") return falha("Agora a conta pede categoria. Atualize a página para ver o formulário novo.");
    return falha(tabelaAusente(error)
      ? EM_ATIVACAO
      : "Não foi possível salvar. Confira os dados e tente de novo.");
  }

  revalidarContas();
  redirect(`${ROTA}?tipo=${valores.tipo}&visao=todas&aviso=criado&n=${n}`);
}

/** Lançamento com a 183: categoria obrigatória, fornecedor, natureza, parcelas ou recorrência, previsão. */
async function criarGerencial(ctx: Awaited<ReturnType<typeof contextoGestao>>, fd: FormData): Promise<EstadoNovo> {
  const valores = Object.fromEntries(CAMPOS_NOVO.map((k) => [k, texto(fd, k, k === "notas" ? 500 : k === "descricao" ? 160 : 200)])) as Record<(typeof CAMPOS_NOVO)[number], string>;
  const falha = (erro: string): EstadoNovo => ({ erro, valores: { ...valores, gerencial: "1" } });

  const tipo = valores.tipo;
  if (tipo !== "pagar" && tipo !== "receber") return falha("Escolha se é conta a pagar ou a receber.");
  const descricao = valores.descricao.replace(/\s+/g, " ");
  if (descricao.length < 2) return falha("Descreva a conta em poucas palavras.");
  if (!UUID.test(valores.categoria)) return falha("Escolha a categoria. Sem ela o gasto não aparece nos relatórios.");
  const valor = parseValor(valores.valor);
  if (valor === null) return falha("Informe um valor maior que zero.");
  if (!dataValida(valores.vencimento)) return falha("Informe uma data de vencimento válida.");

  const modo = valores.modo === "parcelado" || valores.modo === "recorrente" ? valores.modo : "unico";
  let parcelas = 1;
  let meses: number | null = null;
  if (modo === "parcelado") {
    parcelas = Number(valores.parcelas);
    if (!Number.isInteger(parcelas) || parcelas < 2 || parcelas > 60) return falha("Parcele de 2 a 60 vezes.");
    if (Math.floor((valor * 100) / parcelas) < 1) return falha("O valor é pequeno demais para tantas parcelas.");
  } else if (modo === "recorrente") {
    meses = Number(valores.meses);
    if (!Number.isInteger(meses) || meses < 2 || meses > 60) return falha("Repita de 2 a 60 meses.");
  }

  let natureza: Natureza | null = null;
  if (tipo === "pagar" && valores.natureza) {
    if (!(NATUREZAS as string[]).includes(valores.natureza)) return falha("Escolha como a conta entra no resultado.");
    natureza = valores.natureza as Natureza;
  }

  const fornecedorId = tipo === "pagar" && UUID.test(valores.fornecedor_id) ? valores.fornecedor_id : null;
  const nome = valores.contraparte.replace(/\s+/g, " ").slice(0, 120);
  const doc = fornecedorId ? "" : documentoContraparte(valores.contraparte_doc);
  if (doc === null) return falha("CPF ou CNPJ inválido. Confira os números ou deixe em branco.");
  if (doc && !nome) return falha(tipo === "pagar" ? "Informe o nome do fornecedor." : "Informe o nome do cliente.");

  const centro = valores.centro && UUID.test(valores.centro) ? valores.centro : null;
  if (valores.centro && !centro) return falha("Centro de custo inválido.");

  const { data, error } = await ctx.supabase.rpc("criar_titulo_avulso", {
    p_cliente: ctx.clientId,
    p_tipo: tipo,
    p_descricao: descricao,
    p_valor: valor,
    p_vencimento: valores.vencimento,
    p_categoria: valores.categoria,
    p_fornecedor: fornecedorId,
    p_contraparte_nome: fornecedorId ? null : nome || null,
    p_contraparte_doc: fornecedorId ? null : doc || null,
    p_centro: centro,
    p_natureza: natureza,
    p_parcelas: parcelas,
    p_repetir_meses: meses,
    p_previsto: valores.previsto === "1",
    p_notas: valores.notas || null,
    p_categoria_sugerida: valores.categoria_sugerida === "1",
  });
  if (error) {
    if (!funcaoAusente(error) && error.code !== "22023" && error.code !== "P0002") {
      console.error("[gestao/financeiro] criar_titulo_avulso:", error.code, error.message);
    }
    return falha(mensagemDoBanco(error, "Não foi possível salvar. Confira os dados e tente de novo."));
  }

  const r = (data ?? {}) as { quantidade?: number; previstos?: number };
  const n = Number(r.quantidade ?? 1);
  const p = Number(r.previstos ?? 0);
  revalidarContas();
  if (modo === "recorrente") redirect(`${ROTA}?tipo=${tipo}&visao=todas&aviso=recorrente&n=${n}&p=${p}`);
  if (p > 0) redirect(`${ROTA}?tipo=${tipo}&visao=todas&aviso=previsto&n=${p}`);
  redirect(`${ROTA}?tipo=${tipo}&visao=todas&aviso=criado&n=${n}`);
}

/** Usa a taxonomia sugerida (sem "Outros") e volta ao formulário. */
export async function semearCategoriasFinanceiro(fd: FormData) {
  const ctx = await contextoGestao();
  const tipo = texto(fd, "tipo", 10) === "receber" ? "receber" : "pagar";
  const { error } = await ctx.supabase.rpc("semear_categorias_gerenciais", { p_client: ctx.clientId });
  if (error) {
    console.error("[gestao/financeiro] semear categorias:", error.code, error.message);
    redirect(`${ROTA}/novo?tipo=${tipo}&erro=${recursoAusente(error) ? "ativacao" : "categorias"}`);
  }
  revalidarContas();
  redirect(`${ROTA}/novo?tipo=${tipo}&aviso=categorias`);
}

/* ───────────────────────────── Previsões ───────────────────────────── */

function voltarDaPrevisao(fd: FormData): string {
  const v = texto(fd, "voltar", 500);
  return v.startsWith(ROTA) && !v.startsWith("//") ? v : ROTA;
}

/** Previsão → conta (valor real) ou ligada a uma nota. */
export async function oficializarPrevisto(fd: FormData) {
  const ctx = await contextoGestao();
  const id = texto(fd, "id", 60);
  const voltar = voltarDaPrevisao(fd);
  const pagina = `${ROTA}/previsto/${UUID.test(id) ? id : ""}`;
  const erroNaPagina = (erro: string) => `${pagina}?erro=${erro}&voltar=${encodeURIComponent(voltar)}`;
  if (!UUID.test(id)) redirect(destino(voltar, { erro: "previsto" }));

  const modo = texto(fd, "modo", 10) === "nota" ? "nota" : "valor";
  let valor: number | null = null;
  let vencimento: string | null = null;
  let nota: string | null = null;
  if (modo === "valor") {
    valor = parseValor(texto(fd, "valor", 30));
    if (valor === null) redirect(erroNaPagina("valor"));
    vencimento = texto(fd, "vencimento", 10);
    if (!dataValida(vencimento)) redirect(erroNaPagina("data"));
  } else {
    nota = texto(fd, "nota", 60);
    if (!UUID.test(nota)) redirect(erroNaPagina("nota"));
  }

  const { data, error } = await ctx.supabase.rpc("oficializar_titulo_previsto", {
    p_cliente: ctx.clientId, p_titulo: id, p_valor: valor, p_vencimento: vencimento, p_nota: nota,
  });
  if (error) {
    if (/titulo_nao_previsto/.test(error.message ?? "")) redirect(destino(voltar, { erro: "previsto" }));
    if (funcaoAusente(error) || recursoAusente(error)) redirect(erroNaPagina("ativacao"));
    console.error("[gestao/financeiro] oficializar:", error.code, error.message);
    redirect(erroNaPagina(/rejeitada ou arquivada/.test(error.message ?? "") ? "nota-rejeitada"
      : /nota não encontrada/.test(error.message ?? "") ? "nota"
      : /sem número de parcela/.test(error.message ?? "") ? "nota-parcela" : "falha"));
  }
  const modoFeito = String((data as { modo?: string } | null)?.modo ?? "aberto");
  revalidarContas();
  redirect(destino(voltar, { aviso: modoFeito === "substituido" ? "substituido" : modoFeito === "ligado" ? "ligado" : "oficializado" }));
}

/** Cancela a previsão (ou esta e as próximas da mesma série). */
export async function cancelarPrevisto(fd: FormData) {
  const ctx = await contextoGestao();
  const id = texto(fd, "id", 60);
  const voltar = voltarDaPrevisao(fd);
  if (!UUID.test(id)) redirect(destino(voltar, { erro: "previsto" }));
  const serie = texto(fd, "escopo", 12) === "seguintes";

  const { data: atual, error: e1 } = await ctx.supabase.from("titulos_financeiros")
    .select("id, vencimento, recorrencia_id")
    .eq("id", id).eq("client_id", ctx.clientId).eq("status", "previsto").maybeSingle();
  if (e1) redirect(destino(voltar, { erro: recursoAusente(e1) ? "ativacao" : "falha" }));
  if (!atual) redirect(destino(voltar, { erro: "previsto" }));

  // O trigger da 181 registra cada cancelamento (quem e quando) na auditoria.
  let q = ctx.supabase.from("titulos_financeiros").update({ status: "cancelado" })
    .eq("client_id", ctx.clientId).eq("status", "previsto");
  q = serie && atual.recorrencia_id
    ? q.eq("recorrencia_id", atual.recorrencia_id as string).gte("vencimento", atual.vencimento as string)
    : q.eq("id", id);
  const { data, error } = await q.select("id");
  if (error) {
    console.error("[gestao/financeiro] cancelar previsão:", error.code, error.message);
    redirect(destino(voltar, { erro: "falha" }));
  }
  revalidarContas();
  redirect(destino(voltar, { aviso: "previsto-cancelado", n: String(data?.length ?? 0) }));
}
