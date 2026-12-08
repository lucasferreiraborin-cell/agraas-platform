/**
 * Leitura do banco para os exports do Agraas Gestão: pacote do contador (mês)
 * e "seus dados" (tudo). Sessão do usuário (RLS, nunca service role) e SEMPRE
 * .eq("client_id") — a conta demo é admin e a RLS da 172 deixa o admin ver
 * todos os clientes.
 *
 * Paginada: o PostgREST devolve no máximo `max-rows` linhas por chamada (1.000
 * no Supabase). Um `.limit(10000)` sozinho corta em silêncio — num export de
 * "todos os seus dados", isso seria perder dado sem avisar.
 */

import type { GestaoContexto } from "./contexto";
import { somaDias } from "./format";
import type { Periodo } from "./resultado";
import type { NotaRef } from "./exportar-formatos";
import {
  COLUNAS_ABASTECIMENTO, COLUNAS_NOTA_ANTERIOR, COLUNAS_NOTA_PRINCIPAL, COLUNAS_TITULO, unificarNotas,
  type AbastecimentoExport, type CentroExport, type ContaExport, type ContextoNotas, type DadosPacote, type LinhaNotaAnterior,
  type LinhaNotaPrincipal, type MaquinaExport, type TituloExport,
} from "./pacote-contador";
import type { DadosMeusDados, TabelaLida, XmlGuardado } from "./meus-dados";
import {
  colunaAusente, contagem, lerTodas, pedacos, recursoTabelaAusente as ausente, type Leitura,
} from "./paginacao";
import { carregarExtrasDoResultado } from "./custo-leitura";

// Reexportados: quem já importava daqui (telas e testes) continua igual.
export { colunaAusente, lerTodas, type Leitura };

type Db = GestaoContexto["supabase"];

export type Falha = { ok: false; motivo: "ausente" | "erro"; detalhe?: string };

const unicos = (xs: Array<string | null | undefined>) => [...new Set(xs.filter((x): x is string => !!x))];

/** Número, série e chave das notas ligadas aos títulos (podem ser de outro mês). */
async function carregarRefsNotas(
  db: Db, clientId: string, idsPrincipal: string[], idsAnterior: string[],
): Promise<{ ok: true; mapa: Map<string, NotaRef> } | { ok: false; detalhe: string }> {
  const mapa = new Map<string, NotaRef>();
  const consultas = [
    ...pedacos(idsPrincipal, 100).map(async (lote) => {
      const { data, error } = await db.from("fiscal_invoices").select("id, number, series, model, access_key")
        .eq("client_id", clientId).in("id", lote);
      if (error) return ausente(error) ? null : error.message;
      for (const r of (data ?? []) as Array<{ id: string; number: string | null; series: string | null; model: string | null; access_key: string | null }>) {
        mapa.set(r.id, { numero: r.number, serie: r.series, modelo: r.model, chave: r.access_key });
      }
      return null;
    }),
    ...pedacos(idsAnterior, 100).map(async (lote) => {
      const { data, error } = await db.from("fiscal_notes").select("id, numero_nota, serie, modelo_nf, chave_acesso")
        .eq("client_id", clientId).in("id", lote);
      if (error) return ausente(error) ? null : error.message;
      for (const r of (data ?? []) as Array<{ id: string; numero_nota: string | null; serie: string | null; modelo_nf: number | null; chave_acesso: string | null }>) {
        mapa.set(r.id, { numero: r.numero_nota, serie: r.serie, modelo: r.modelo_nf, chave: r.chave_acesso });
      }
      return null;
    }),
  ];
  const erros = (await Promise.all(consultas)).filter((e): e is string => !!e);
  return erros.length ? { ok: false, detalhe: erros.join(" | ") } : { ok: true, mapa };
}

/**
 * O que decide a direção das notas do mês pelo lado do cliente e completa a
 * nota da tabela anterior (ContextoNotas): tipos de conta gerados, CFOPs e
 * impostos dos itens, se guardou o XML e se todos os itens já estão no estoque.
 * Melhor esforço: falha de leitura deixa o campo vazio, não derruba o pacote.
 */
async function carregarContextoNotas(db: Db, clientId: string, idsPrincipal: string[], idsAnterior: string[]): Promise<ContextoNotas> {
  const tiposPorNota = new Map<string, Set<string>>();
  const cfopsPorNota = new Map<string, string[]>();
  const impostosAnterior = new Map<string, { icms: number; ipi: number }>();
  const anteriorComXml = new Set<string>();
  const itensPorNota = new Map<string, string[]>();
  const ligados = new Set<string>();
  const todos = unicos([...idsPrincipal, ...idsAnterior]);
  const texto = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const addItem = (nota: string, item: string, cfop: string | null) => {
    itensPorNota.set(nota, [...(itensPorNota.get(nota) ?? []), item]);
    if (cfop) cfopsPorNota.set(nota, [...(cfopsPorNota.get(nota) ?? []), cfop]);
  };

  await Promise.all([
    ...pedacos(todos, 100).map(async (lote) => {
      const lista = lote.join(",");
      const { data } = await db.from("titulos_financeiros").select("fiscal_invoice_id, fiscal_note_id, tipo")
        .eq("client_id", clientId).neq("status", "cancelado")
        .or(`fiscal_invoice_id.in.(${lista}),fiscal_note_id.in.(${lista})`).limit(5000);
      for (const t of (data ?? []) as Array<Record<string, unknown>>) {
        for (const id of [texto(t.fiscal_invoice_id), texto(t.fiscal_note_id)]) {
          if (!id) continue;
          tiposPorNota.set(id, (tiposPorNota.get(id) ?? new Set<string>()).add(String(t.tipo)));
        }
      }
    }),
    ...pedacos(idsPrincipal, 100).map(async (lote) => {
      const { data } = await db.from("fiscal_invoice_items").select("id, fiscal_invoice_id, cfop, linked_stock_batch_id")
        .in("fiscal_invoice_id", lote).limit(5000);
      for (const i of (data ?? []) as Array<Record<string, unknown>>) {
        addItem(String(i.fiscal_invoice_id), String(i.id), texto(i.cfop));
        if (texto(i.linked_stock_batch_id)) ligados.add(String(i.id));
      }
    }),
    ...pedacos(idsAnterior, 100).map(async (lote) => {
      const [itens, comXml] = await Promise.all([
        db.from("fiscal_note_items").select("id, note_id, cfop, icms_valor, ipi_valor").eq("client_id", clientId).in("note_id", lote).limit(5000),
        db.from("fiscal_notes").select("id").eq("client_id", clientId).in("id", lote).not("xml_content", "is", null),
      ]);
      for (const i of (itens.data ?? []) as Array<Record<string, unknown>>) {
        const nota = String(i.note_id);
        addItem(nota, String(i.id), texto(i.cfop));
        const atual = impostosAnterior.get(nota) ?? { icms: 0, ipi: 0 };
        impostosAnterior.set(nota, { icms: atual.icms + Number(i.icms_valor ?? 0), ipi: atual.ipi + Number(i.ipi_valor ?? 0) });
      }
      for (const n of (comXml.data ?? []) as Array<Record<string, unknown>>) anteriorComXml.add(String(n.id));
    }),
  ]);

  // Itens que já têm lote (entrada no estoque ou aplicação direta).
  const idsItens = [...itensPorNota.values()].flat();
  await Promise.all(pedacos(idsItens, 100).map(async (lote) => {
    const { data } = await db.from("stock_batches").select("nota_item_id").eq("client_id", clientId).in("nota_item_id", lote);
    for (const b of (data ?? []) as Array<Record<string, unknown>>) if (texto(b.nota_item_id)) ligados.add(String(b.nota_item_id));
  }));
  const todasNoEstoque = new Set([...itensPorNota].filter(([, itens]) => itens.length > 0 && itens.every((i) => ligados.has(i))).map(([id]) => id));

  return { tiposPorNota, cfopsPorNota, impostosAnterior, anteriorComXml, todasNoEstoque };
}

export type DadosPacoteBanco = Omit<DadosPacote, "clientName" | "hoje" | "geradoEm">;

/** Tudo o que o pacote do mês precisa. */
export async function carregarPacote(db: Db, clientId: string, periodo: Periodo): Promise<{ ok: true; dados: DadosPacoteBanco } | Falha> {
  const { inicio, fim } = periodo;
  // Janela folgada para timestamps (meia-noite UTC do dia 1 até meia-noite de
  // Brasília do mês seguinte); o corte exato por dia é feito em unificarNotas.
  const iniTs = `${inicio}T00:00:00Z`;
  const fimTs = `${somaDias(fim, 1)}T03:00:00Z`;

  const [titulos, abertos, abast, maquinas, centros, contas, notas, notasSemData, anteriores, anterioresSemData] = await Promise.all([
    // Previsão (183) não vai para o contador: ainda não é dívida nem pagamento.
    lerTodas<TituloExport>((de, ate, c) => db.from("titulos_financeiros").select(COLUNAS_TITULO, contagem(c))
      .eq("client_id", clientId).neq("status", "previsto")
      .or(`and(vencimento.gte.${inicio},vencimento.lte.${fim}),and(data_baixa.gte.${inicio},data_baixa.lte.${fim})`)
      .order("id").range(de, ate)),
    lerTodas<TituloExport>((de, ate, c) => db.from("titulos_financeiros").select(COLUNAS_TITULO, contagem(c))
      .eq("client_id", clientId).eq("status", "aberto").lte("vencimento", fim)
      .order("id").range(de, ate)),
    lerTodas<AbastecimentoExport>((de, ate, c) => db.from("abastecimentos").select(COLUNAS_ABASTECIMENTO, contagem(c))
      .eq("client_id", clientId).gte("data", inicio).lte("data", fim)
      .order("id").range(de, ate)),
    lerTodas<MaquinaExport>((de, ate, c) => db.from("maquinas").select("id, nome, tipo, placa_ou_serie, medidor", contagem(c))
      .eq("client_id", clientId).order("id").range(de, ate)),
    lerTodas<CentroExport>((de, ate, c) => db.from("centros_custo")
      .select("id, nome, tipo, atividade, cultura, safra, area_ha, cabecas, ativo", contagem(c))
      .eq("client_id", clientId).order("id").range(de, ate)),
    lerTodas<ContaExport>((de, ate, c) => db.from("bank_accounts").select("id, banco_nome, agencia, conta, descricao", contagem(c))
      .eq("client_id", clientId).order("id").range(de, ate)),
    lerTodas<LinhaNotaPrincipal>((de, ate, c) => db.from("fiscal_invoices").select(COLUNAS_NOTA_PRINCIPAL, contagem(c))
      .eq("client_id", clientId).gte("issued_at", iniTs).lt("issued_at", fimTs)
      .order("id").range(de, ate)),
    lerTodas<LinhaNotaPrincipal>((de, ate, c) => db.from("fiscal_invoices").select(COLUNAS_NOTA_PRINCIPAL, contagem(c))
      .eq("client_id", clientId).is("issued_at", null).gte("created_at", iniTs).lt("created_at", fimTs)
      .order("id").range(de, ate)),
    lerTodas<LinhaNotaAnterior>((de, ate, c) => db.from("fiscal_notes").select(COLUNAS_NOTA_ANTERIOR, contagem(c))
      .eq("client_id", clientId).gte("data_emissao", inicio).lte("data_emissao", fim)
      .order("id").range(de, ate)),
    lerTodas<LinhaNotaAnterior>((de, ate, c) => db.from("fiscal_notes").select(COLUNAS_NOTA_ANTERIOR, contagem(c))
      .eq("client_id", clientId).is("data_emissao", null).gte("created_at", iniTs).lt("created_at", fimTs)
      .order("id").range(de, ate)),
  ]);

  if (titulos.ausente && abast.ausente) return { ok: false, motivo: "ausente" };
  const leituras = [titulos, abertos, abast, maquinas, centros, contas, notas, notasSemData, anteriores, anterioresSemData];
  const falhas = leituras.filter((l) => l.erro && !l.ausente);
  if (falhas.length) return { ok: false, motivo: "erro", detalhe: falhas.map((l) => l.erro?.message).join(" | ") };

  const ligados = [...titulos.linhas, ...abertos.linhas];
  const principais = [...notas.linhas, ...notasSemData.linhas];
  const anterioresMes = [...anteriores.linhas, ...anterioresSemData.linhas];
  const [refs, extras, ctxNotas] = await Promise.all([
    carregarRefsNotas(
      db, clientId,
      unicos(ligados.map((t) => t.fiscal_invoice_id)),
      unicos(ligados.map((t) => t.fiscal_note_id)),
    ),
    // Mesma regra das telas: consumo do estoque, diesel pelo custo do tanque e a parte da nota que foi para o estoque.
    carregarExtrasDoResultado(db, clientId, periodo, titulos.linhas, abast.linhas),
    // Direção pelo lado do cliente e a nota da tabela anterior completa (XML, impostos, conferida no estoque).
    carregarContextoNotas(db, clientId, unicos(principais.map((n) => n.id)), unicos(anterioresMes.map((n) => n.id))),
  ]);
  if (!refs.ok) return { ok: false, motivo: "erro", detalhe: refs.detalhe };

  return {
    ok: true,
    dados: {
      periodo,
      titulosMes: titulos.linhas,
      emAberto: abertos.linhas,
      abastecimentos: extras.abastecimentos,
      consumos: extras.consumos,
      partesNotas: extras.partesNotas,
      maquinas: maquinas.linhas,
      centros: centros.linhas,
      contas: contas.linhas,
      notasRef: refs.mapa,
      notasMes: unificarNotas(principais, anterioresMes, periodo, ctxNotas),
    },
  };
}

/* ───────────────────────────── Seus dados (tudo) ───────────────────────────── */

type Linha = Record<string, unknown>;

// fiscal_invoices: sem raw_xml (vira arquivo) nem ai_extraction (rascunho interno da leitura).
const NOTAS_BASE =
  "id, access_key, number, series, model, direction, issued_at, received_at, issuer_cnpj, issuer_name, issuer_state, recipient_cnpj, recipient_name, gross_value, net_value, total_taxes, icms_value, ipi_value, pis_value, cofins_value, funrural_value, status, source, ai_confidence, needs_human_review, reviewed_at, review_notes, property_id, created_at, updated_at";
const NOTAS_COMPLETAS = `${NOTAS_BASE}, cbs_value, ibs_value, cbs_credito_presumido, ibs_credito_presumido, valor_liquido_fiscal`;
// fiscal_notes: sem xml_content (vira arquivo).
const ANTERIORES_BASE = "id, numero_nota, serie, emitente_cnpj, emitente_nome, data_emissao, valor_total, status, created_at";
const ANTERIORES_COMPLETAS = `${ANTERIORES_BASE}, chave_acesso, modelo_nf, supplier_id, auto_stock_entry, cbs_value, ibs_value`;

const LIMITE_XML = 3000;

/** Tenta as colunas completas; se alguma ainda não existir no banco (migration pendente), volta às de base. */
async function lerComAlternativa(
  ler: (colunas: string) => Promise<Leitura<Linha>>, completas: string, base: string,
): Promise<Leitura<Linha>> {
  const r = await ler(completas);
  return colunaAusente(r.erro) ? ler(base) : r;
}

const tabela = (l: Leitura<Linha>): TabelaLida => ({ linhas: l.linhas, ausente: l.ausente });

export type DadosMeusDadosBanco = Omit<DadosMeusDados, "clientName" | "geradoEm">;

/** Todas as tabelas do cliente no Gestão, mais as notas com itens e os XML guardados. */
export async function carregarMeusDados(db: Db, clientId: string): Promise<{ ok: true; dados: DadosMeusDadosBanco } | Falha> {
  const todos = (nome: string, colunas = "*") =>
    lerTodas<Linha>((de, ate, c) => db.from(nome).select(colunas, contagem(c)).eq("client_id", clientId).order("id").range(de, ate));

  const [centros, titulos, contas, maquinas, abastecimentos, notas, itens, anteriores, itensAnteriores, xmlsPrincipais, xmlsAnteriores] = await Promise.all([
    todos("centros_custo"),
    todos("titulos_financeiros"),
    todos("bank_accounts"),
    todos("maquinas"),
    todos("abastecimentos"),
    lerComAlternativa((cols) => todos("fiscal_invoices", cols), NOTAS_COMPLETAS, NOTAS_BASE),
    // Itens não têm client_id: o filtro vai pela nota (inner join), como em maquinas/dados.ts.
    lerTodas<Linha>((de, ate, c) => db.from("fiscal_invoice_items").select("*, fiscal_invoices!inner(client_id)", contagem(c))
      .eq("fiscal_invoices.client_id", clientId).order("id").range(de, ate)),
    lerComAlternativa((cols) => todos("fiscal_notes", cols), ANTERIORES_COMPLETAS, ANTERIORES_BASE),
    todos("fiscal_note_items"),
    lerTodas<{ id: string; access_key: string | null; number: string | null; raw_xml: string | null }>(
      (de, ate, c) => db.from("fiscal_invoices").select("id, access_key, number, raw_xml", contagem(c))
        .eq("client_id", clientId).not("raw_xml", "is", null).order("id").range(de, ate),
      { tamanho: 100, limite: LIMITE_XML },
    ),
    lerTodas<{ id: string; numero_nota: string | null; xml_content: string | null; chave_acesso?: string | null }>(
      (de, ate, c) => db.from("fiscal_notes").select("id, numero_nota, xml_content", contagem(c))
        .eq("client_id", clientId).not("xml_content", "is", null).order("id").range(de, ate),
      { tamanho: 100, limite: LIMITE_XML },
    ),
  ]);

  const leituras = [centros, titulos, contas, maquinas, abastecimentos, notas, itens, anteriores, itensAnteriores, xmlsPrincipais, xmlsAnteriores];
  const falhas = leituras.filter((l) => l.erro && !l.ausente);
  if (falhas.length) return { ok: false, motivo: "erro", detalhe: falhas.map((l) => l.erro?.message).join(" | ") };

  // A chave do XML do fluxo anterior vem da própria leitura das notas (evita pedir a coluna duas vezes).
  const chaveAnterior = new Map(anteriores.linhas.map((r) => [String(r.id), (r.chave_acesso as string | null | undefined) ?? null]));
  const xmls: XmlGuardado[] = [
    ...xmlsPrincipais.linhas.map((r) => ({ id: r.id, tabela: "principal" as const, chave: r.access_key, numero: r.number, xml: r.raw_xml ?? "" })),
    ...xmlsAnteriores.linhas.map((r) => ({ id: r.id, tabela: "anterior" as const, chave: chaveAnterior.get(r.id) ?? null, numero: r.numero_nota, xml: r.xml_content ?? "" })),
  ];

  return {
    ok: true,
    dados: {
      centros: tabela(centros),
      titulos: tabela(titulos),
      contas: tabela(contas),
      maquinas: tabela(maquinas),
      abastecimentos: tabela(abastecimentos),
      notas: tabela(notas),
      notasItens: tabela(itens),
      notasAnteriores: tabela(anteriores),
      notasAnterioresItens: tabela(itensAnteriores),
      xmls,
      xmlsIncompletos: xmlsPrincipais.truncado || xmlsAnteriores.truncado,
    },
  };
}
