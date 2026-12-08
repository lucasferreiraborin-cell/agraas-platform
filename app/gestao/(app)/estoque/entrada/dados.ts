import { tabelaAusente, type GestaoContexto } from "@/lib/gestao/contexto";
import { gtinsPorDescricao, normalizarTexto, type Apelido } from "@/lib/gestao/de-para";
import { JANELA_CONFERENCIA_DIAS, notaAConferir, notaEhCompra, type SituacaoNota } from "@/lib/gestao/estoque-entrada";
import { somaDias } from "@/lib/gestao/format";
import { numero } from "../dados";

/**
 * Notas de COMPRA do cliente para conferir no estoque, nas duas tabelas
 * fiscais (fiscal_invoices canônica e fiscal_notes legada), sem contar a mesma
 * nota duas vezes. "Compra" é decidido do ponto de vista do cliente
 * (notaEhCompra) — nunca por fiscal_invoices.direction.
 */

type Db = GestaoContexto["supabase"];
type Registro = Record<string, unknown>;
export type Origem = "canonica" | "legado";

const texto = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const lista = <T,>(v: T | T[] | null | undefined): T[] => (Array.isArray(v) ? v : v ? [v] : []);

export type NotaEntrada = {
  id: string;
  origem: Origem;
  numero: string | null;
  emitente: string | null;
  emitenteDoc: string | null;
  data: string | null;
  valor: number | null;
  itens: number;
  pendentes: number;
};

export type ListaEntrada = {
  notas: NotaEntrada[];
  ausente: boolean;
  parcial: boolean;
  semItens: number;
  /** Todas as notas a conferir pelo critério único (notaAConferir), inclusive venda pendente. */
  aConferir: number;
};

async function itensJaLancados(supabase: Db, clientId: string): Promise<{ ids: Set<string>; ausente: boolean; falhou: boolean }> {
  const { data, error } = await supabase.from("stock_batches").select("nota_item_id").eq("client_id", clientId).not("nota_item_id", "is", null).limit(10000);
  if (error) return { ids: new Set(), ausente: tabelaAusente(error), falhou: !tabelaAusente(error) };
  return { ids: new Set(((data ?? []) as Registro[]).map((r) => String(r.nota_item_id))), ausente: false, falhou: false };
}

/** Nota das duas tabelas com a situação de conferência (critério único: notaAConferir). */
export type NotaComSituacao = SituacaoNota & {
  id: string;
  numero: string | null;
  serie: string | null;
  chave: string | null;
  emitente: string | null;
  emitenteDoc: string | null;
  destinatario: string | null;
  direcaoGravada: string | null;
  valor: number | null;
  funrural: number | null;
  aConferir: boolean;
};

export type LeituraNotasSituacao = { notas: NotaComSituacao[]; ausente: boolean; parcial: boolean; estoqueAusente: boolean };

/**
 * Notas do cliente nas duas tabelas fiscais (sem duplicar: mesmo id ou mesma
 * chave), cada uma com compra/itens/pendentes e `aConferir`.
 * - `desde`: filtro da leitura (null = todas, até `limite` por tabela). Nota
 *   com status pendente entra sempre, de qualquer data.
 * - `janela`: início dos 90 dias do critério (notaAConferir).
 */
export async function carregarNotasComSituacao(
  supabase: Db, clientId: string, o: { desde: string | null; janela: string | null; limite?: number },
): Promise<LeituraNotasSituacao> {
  const limite = o.limite ?? 300;
  const colsLegado = (comChave: boolean) =>
    `id, numero_nota, serie, ${comChave ? "chave_acesso, " : ""}emitente_cnpj, emitente_nome, data_emissao, created_at, valor_total, status, fiscal_note_items(id, cfop)`;
  let canonQ = supabase
    .from("fiscal_invoices")
    .select("id, number, series, access_key, issuer_cnpj, issuer_name, recipient_cnpj, recipient_name, direction, issued_at, created_at, gross_value, status, funrural_value, fiscal_invoice_items(id, cfop, linked_stock_batch_id)")
    .eq("client_id", clientId)
    .order("issued_at", { ascending: false, nullsFirst: false })
    .limit(limite);
  if (o.desde) canonQ = canonQ.or(`issued_at.gte.${o.desde},status.eq.pending_review,and(issued_at.is.null,created_at.gte.${o.desde})`);
  const lerLegado = (comChave: boolean) => {
    let q = supabase.from("fiscal_notes").select(colsLegado(comChave)).eq("client_id", clientId)
      .order("data_emissao", { ascending: false, nullsFirst: false }).limit(limite);
    if (o.desde) q = q.or(`data_emissao.gte.${o.desde},status.in.(pendente,erro),and(data_emissao.is.null,created_at.gte.${o.desde})`);
    return q;
  };

  const [lancados, canon, leg1, tit] = await Promise.all([
    itensJaLancados(supabase, clientId),
    canonQ,
    lerLegado(true),
    supabase.from("titulos_financeiros").select("fiscal_invoice_id, fiscal_note_id, tipo").eq("client_id", clientId).neq("status", "cancelado").limit(5000),
  ]);
  // Ambiente antigo sem fiscal_notes.chave_acesso: lê sem a chave (o dedupe fica pelo id).
  const leg = leg1.error && /chave_acesso/.test(leg1.error.message ?? "") ? await lerLegado(false) : leg1;
  const canonAusente = tabelaAusente(canon.error);
  const legAusente = tabelaAusente(leg.error);
  const parcial = lancados.falhou || [canon.error, leg.error, tit.error].some((e) => !!e && !tabelaAusente(e));
  if (parcial) console.error("[gestao/notas] leitura parcial:", canon.error?.message, leg.error?.message, tit.error?.message);

  const tipos = new Map<string, Set<string>>();
  for (const t of (tit.error ? [] : (tit.data ?? [])) as Registro[]) {
    for (const id of [t.fiscal_invoice_id, t.fiscal_note_id]) {
      if (typeof id !== "string") continue;
      const s = tipos.get(id) ?? new Set<string>();
      s.add(String(t.tipo));
      tipos.set(id, s);
    }
  }

  const notas: NotaComSituacao[] = [];
  const idsCanon = new Set<string>();
  const chavesCanon = new Set<string>();
  const comSituacao = (n: Omit<NotaComSituacao, "aConferir">): NotaComSituacao => ({ ...n, aConferir: notaAConferir(n, o.janela) });

  for (const n of (canon.error ? [] : (canon.data ?? [])) as Registro[]) {
    const id = String(n.id);
    idsCanon.add(id);
    const chave = texto(n.access_key);
    if (chave) chavesCanon.add(chave);
    const itens = lista(n.fiscal_invoice_items as Registro | Registro[] | null);
    notas.push(comSituacao({
      id, origem: "canonica", numero: texto(n.number), serie: texto(n.series), chave,
      emitente: texto(n.issuer_name), emitenteDoc: texto(n.issuer_cnpj), destinatario: texto(n.recipient_name),
      direcaoGravada: texto(n.direction),
      data: (texto(n.issued_at) ?? texto(n.created_at))?.slice(0, 10) ?? null,
      valor: numero(n.gross_value), funrural: numero(n.funrural_value), status: texto(n.status),
      compra: notaEhCompra({
        numero: texto(n.number), tiposTitulos: tipos.get(id) ?? [], cfops: itens.map((i) => texto(i.cfop)),
        emitenteDoc: texto(n.issuer_cnpj), destinatarioDoc: texto(n.recipient_cnpj),
      }),
      itens: itens.length,
      pendentes: itens.filter((i) => !i.linked_stock_batch_id && !lancados.ids.has(String(i.id))).length,
    }));
  }

  for (const n of (leg.error ? [] : (leg.data ?? [])) as unknown as Registro[]) {
    const id = String(n.id);
    const chave = texto(n.chave_acesso);
    if (idsCanon.has(id) || (chave && chavesCanon.has(chave))) continue; // modo dual: a mesma nota já veio da canônica
    const itens = lista(n.fiscal_note_items as Registro | Registro[] | null);
    notas.push(comSituacao({
      id, origem: "legado", numero: texto(n.numero_nota), serie: texto(n.serie), chave,
      emitente: texto(n.emitente_nome), emitenteDoc: texto(n.emitente_cnpj), destinatario: null, direcaoGravada: null,
      data: texto(n.data_emissao)?.slice(0, 10) ?? texto(n.created_at)?.slice(0, 10) ?? null,
      valor: numero(n.valor_total), funrural: null, status: texto(n.status),
      compra: notaEhCompra({
        numero: texto(n.numero_nota), tiposTitulos: tipos.get(id) ?? [], cfops: itens.map((i) => texto(i.cfop)),
        emitenteDoc: texto(n.emitente_cnpj),
      }),
      itens: itens.length,
      pendentes: itens.filter((i) => !lancados.ids.has(String(i.id))).length,
    }));
  }

  notas.sort((a, b) => (b.data ?? "").localeCompare(a.data ?? ""));
  return { notas, ausente: canonAusente && legAusente, parcial, estoqueAusente: lancados.ausente };
}

/**
 * Quantas notas pedem conferência — o número do Início, do Fechamento, do
 * Estoque e das Notas. `href`: a entrada no estoque quando todas são compras
 * com itens (é lá que se confere); senão, a lista de notas.
 */
export async function contarNotasAConferir(supabase: Db, clientId: string, hoje: string): Promise<{ total: number; href: string }> {
  const janela = somaDias(hoje, -JANELA_CONFERENCIA_DIAS);
  const r = await carregarNotasComSituacao(supabase, clientId, { desde: janela, janela, limite: 1000 });
  const pendentes = r.notas.filter((n) => n.aConferir);
  const soCompras = pendentes.every((n) => n.compra && n.itens > 0);
  return { total: pendentes.length, href: soCompras ? "/gestao/estoque/entrada" : "/gestao/notas" };
}

export async function listarNotasParaEntrada(supabase: Db, clientId: string, desde: string | null): Promise<ListaEntrada> {
  const r = await carregarNotasComSituacao(supabase, clientId, { desde, janela: desde });
  if (r.estoqueAusente) return { notas: [], ausente: true, parcial: false, semItens: 0, aConferir: 0 };

  const notas: NotaEntrada[] = [];
  let semItens = 0;
  for (const n of r.notas) {
    if (n.status === "rejected" || n.status === "archived" || !n.compra) continue;
    if (n.itens === 0) { semItens++; continue; }
    notas.push({
      id: n.id, origem: n.origem, numero: n.numero, emitente: n.emitente, emitenteDoc: n.emitenteDoc,
      data: n.data, valor: n.valor, itens: n.itens,
      // Fora da janela e já conferida pelo status: não volta para a lista de pendentes.
      pendentes: n.aConferir ? n.pendentes : 0,
    });
  }
  return { notas, ausente: false, parcial: r.parcial, semItens, aConferir: r.notas.filter((n) => n.aConferir).length };
}

export type ItemConferencia = {
  id: string;
  seq: number | null;
  descricao: string;
  ncm: string | null;
  cfop: string | null;
  quantidade: number | null;
  unidade: string | null;
  unitario: number | null;
  total: number | null;
  gtin: string | null;
  /** Lote que já recebeu este item (por aqui ou pela aprovação da controladoria). */
  loteId: string | null;
};

export type NotaConferencia = {
  id: string;
  origem: Origem;
  numero: string | null;
  emitente: string | null;
  emitenteDoc: string | null;
  data: string | null;
  valor: number | null;
  status: string | null;
  compra: boolean;
  itens: ItemConferencia[];
};

/** Nota com itens; tenta a canônica primeiro (ou a legada, com ?origem=legado). */
export async function carregarNotaParaConferencia(
  supabase: Db, clientId: string, id: string, preferir: Origem,
): Promise<NotaConferencia | null> {
  async function canonica(): Promise<NotaConferencia | null> {
    const { data, error } = await supabase
      .from("fiscal_invoices")
      .select("id, number, issuer_cnpj, issuer_name, recipient_cnpj, issued_at, gross_value, status, source, raw_xml")
      .eq("id", id).eq("client_id", clientId).maybeSingle();
    if (error || !data) return null;
    const n = data as Registro;
    const { data: its } = await supabase
      .from("fiscal_invoice_items")
      .select("id, sequence, description, ncm, cfop, quantity, unit, unit_price, total_price, linked_stock_batch_id")
      .eq("fiscal_invoice_id", id).order("sequence", { ascending: true });
    const gtins = n.source === "xml_upload" && typeof n.raw_xml === "string" && n.raw_xml.trimStart().startsWith("<")
      ? gtinsPorDescricao(n.raw_xml) : new Map<string, string>();
    const itens = ((its ?? []) as Registro[]).map<ItemConferencia>((i) => {
      const descricao = texto(i.description) ?? "Item sem descrição";
      return {
        id: String(i.id), seq: numero(i.sequence), descricao, ncm: texto(i.ncm), cfop: texto(i.cfop),
        quantidade: numero(i.quantity), unidade: texto(i.unit), unitario: numero(i.unit_price),
        total: numero(i.total_price) ?? (numero(i.quantity) !== null && numero(i.unit_price) !== null ? Math.round(numero(i.quantity)! * numero(i.unit_price)! * 100) / 100 : null),
        gtin: gtins.get(normalizarTexto(descricao)) ?? null, loteId: texto(i.linked_stock_batch_id),
      };
    });
    const { data: tit } = await supabase.from("titulos_financeiros").select("tipo").eq("client_id", clientId).eq("fiscal_invoice_id", id).neq("status", "cancelado");
    return {
      id, origem: "canonica", numero: texto(n.number), emitente: texto(n.issuer_name), emitenteDoc: texto(n.issuer_cnpj),
      data: texto(n.issued_at)?.slice(0, 10) ?? null, valor: numero(n.gross_value), status: texto(n.status),
      compra: notaEhCompra({
        numero: texto(n.number), tiposTitulos: ((tit ?? []) as Registro[]).map((t) => String(t.tipo)),
        cfops: itens.map((i) => i.cfop), emitenteDoc: texto(n.issuer_cnpj), destinatarioDoc: texto(n.recipient_cnpj),
      }),
      itens,
    };
  }

  async function legado(): Promise<NotaConferencia | null> {
    const { data, error } = await supabase
      .from("fiscal_notes")
      .select("id, numero_nota, emitente_cnpj, emitente_nome, data_emissao, created_at, valor_total, status")
      .eq("id", id).eq("client_id", clientId).maybeSingle();
    if (error || !data) return null;
    const n = data as Registro;
    const { data: its } = await supabase
      .from("fiscal_note_items")
      .select("id, descricao, ncm, cfop, quantidade, unidade, valor_unitario, valor_total")
      .eq("note_id", id).order("descricao");
    const itens = ((its ?? []) as Registro[]).map<ItemConferencia>((i) => ({
      id: String(i.id), seq: null, descricao: texto(i.descricao) ?? "Item sem descrição", ncm: texto(i.ncm), cfop: texto(i.cfop),
      quantidade: numero(i.quantidade), unidade: texto(i.unidade), unitario: numero(i.valor_unitario),
      total: numero(i.valor_total) ?? (numero(i.quantidade) !== null && numero(i.valor_unitario) !== null ? Math.round(numero(i.quantidade)! * numero(i.valor_unitario)! * 100) / 100 : null),
      gtin: null, loteId: null,
    }));
    const { data: tit } = await supabase.from("titulos_financeiros").select("tipo").eq("client_id", clientId).eq("fiscal_note_id", id).neq("status", "cancelado");
    return {
      id, origem: "legado", numero: texto(n.numero_nota), emitente: texto(n.emitente_nome), emitenteDoc: texto(n.emitente_cnpj),
      data: texto(n.data_emissao)?.slice(0, 10) ?? texto(n.created_at)?.slice(0, 10) ?? null, valor: numero(n.valor_total),
      status: texto(n.status),
      compra: notaEhCompra({
        numero: texto(n.numero_nota), tiposTitulos: ((tit ?? []) as Registro[]).map((t) => String(t.tipo)),
        cfops: itens.map((i) => i.cfop), emitenteDoc: texto(n.emitente_cnpj),
      }),
      itens,
    };
  }

  const ordem = preferir === "legado" ? [legado, canonica] : [canonica, legado];
  let nota: NotaConferencia | null = null;
  for (const f of ordem) {
    nota = await f();
    if (nota) break;
  }
  if (!nota || nota.itens.length === 0) return nota;

  // Lotes que já receberam itens desta nota (por nota_item_id).
  const { data: lotes } = await supabase.from("stock_batches").select("id, nota_item_id")
    .eq("client_id", clientId).in("nota_item_id", nota.itens.map((i) => i.id));
  const porItem = new Map(((lotes ?? []) as Registro[]).map((l) => [String(l.nota_item_id), String(l.id)]));
  nota.itens = nota.itens.map((i) => ({ ...i, loteId: porItem.get(i.id) ?? i.loteId }));
  return nota;
}

export type ApelidoLido = Apelido & { id: string; unidadeNota: string | null; fatorConversao: number | null };

/** Apelidos (de-para, migration 176). Tabela ausente = lista vazia, sem erro. */
export async function carregarApelidos(supabase: Db, clientId: string): Promise<{ apelidos: ApelidoLido[]; ausente: boolean }> {
  const { data, error } = await supabase
    .from("produto_apelidos")
    .select("id, product_id, texto_normalizado, fornecedor_doc, ncm, gtin, unidade_nota, fator_conversao")
    .eq("client_id", clientId)
    .limit(5000);
  if (error) {
    if (!tabelaAusente(error)) console.error("[gestao/estoque/entrada] apelidos:", error.message);
    return { apelidos: [], ausente: true };
  }
  return {
    ausente: false,
    apelidos: ((data ?? []) as Registro[]).map((a) => ({
      id: String(a.id), produtoId: String(a.product_id), texto: String(a.texto_normalizado ?? ""),
      fornecedorDoc: texto(a.fornecedor_doc), ncm: texto(a.ncm), gtin: texto(a.gtin),
      unidadeNota: texto(a.unidade_nota), fatorConversao: numero(a.fator_conversao),
    })),
  };
}
