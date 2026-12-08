import type { GestaoContexto } from "@/lib/gestao/contexto";
import { tabelaAusente } from "@/lib/gestao/contexto";
import {
  comprasDieselDasNotas,
  type Abastecimento, type CompraDiesel, type ItemNotaDiesel, type Medidor,
} from "@/lib/gestao/diesel";
import { ajustesDoTanque, produtoEhDiesel } from "@/lib/gestao/estoque";
import { anexarCustoDoTanque } from "@/lib/gestao/custo-leitura";

export type Maquina = {
  id: string;
  nome: string;
  tipo: string;
  placa_ou_serie: string | null;
  medidor: Medidor;
  ativo: boolean;
};

export type AbastecimentoLinha = Abastecimento & {
  id: string;
  operador: string | null;
  origem: string;
};

export type Centro = { id: string; nome: string };

export const TIPO_MAQUINA: Record<string, string> = {
  trator: "Trator",
  caminhonete: "Caminhonete",
  caminhao: "Caminhão",
  colheitadeira: "Colheitadeira",
  pulverizador: "Pulverizador",
  moto: "Moto",
  outro: "Outro",
};

export const ORIGEM_NOME: Record<string, string> = { manual: "Manual", tag: "Tag", planilha: "Planilha" };

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Supabase = GestaoContexto["supabase"];

const num = (v: unknown): number => {
  const x = typeof v === "string" ? Number(v) : (v as number);
  return Number.isFinite(x) ? x : 0;
};

export async function carregarMaquinas(supabase: Supabase, clientId: string) {
  const { data, error } = await supabase
    .from("maquinas")
    .select("id, nome, tipo, placa_ou_serie, medidor, ativo")
    .eq("client_id", clientId)
    .order("nome");
  return { maquinas: (data ?? []) as unknown as Maquina[], error, ausente: tabelaAusente(error) };
}

export async function carregarCentros(supabase: Supabase, clientId: string): Promise<Centro[]> {
  const { data } = await supabase
    .from("centros_custo")
    .select("id, nome")
    .eq("client_id", clientId)
    .eq("ativo", true)
    .order("nome");
  return (data ?? []) as unknown as Centro[];
}

/** Devolve do mais recente ao mais antigo (até 3000 linhas). */
export async function carregarAbastecimentos(supabase: Supabase, clientId: string, maquinaId?: string) {
  let q = supabase
    .from("abastecimentos")
    .select("id, maquina_id, data, litros, preco_litro, medidor_leitura, operador, centro_custo_id, origem")
    .eq("client_id", clientId)
    .order("data", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(3000);
  if (maquinaId) q = q.eq("maquina_id", maquinaId);
  const { data, error } = await q;
  const linhas = ((data ?? []) as unknown as Record<string, unknown>[]).map((r): AbastecimentoLinha => ({
    id: String(r.id),
    maquina_id: String(r.maquina_id),
    data: String(r.data),
    litros: num(r.litros),
    preco_litro: r.preco_litro == null ? null : num(r.preco_litro),
    medidor_leitura: r.medidor_leitura == null ? null : num(r.medidor_leitura),
    operador: (r.operador as string | null) ?? null,
    centro_custo_id: (r.centro_custo_id as string | null) ?? null,
    origem: String(r.origem ?? "manual"),
  }));
  // Custo de cada abastecimento pela regra única (custo da saída do tanque; sem saída, litros × preço).
  const comCusto = error ? linhas : await anexarCustoDoTanque(supabase, clientId, linhas, { maquinaId });
  return { abastecimentos: comCusto, error, ausente: tabelaAusente(error) };
}

type Registro = Record<string, unknown>;
const texto = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const umaLinha = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);

/**
 * Compras de diesel = itens de NF-e com NCM 2710.19.21 (ou descrição "diesel"
 * quando o NCM falta), nas DUAS tabelas fiscais: a principal (fiscal_invoices)
 * e a anterior (fiscal_notes), onde a produção grava o XML enquanto
 * FISCAL_WRITE_MODE está em 'legacy'. A mesma nota nas duas conta uma vez
 * (comprasDieselDasNotas). Falha de leitura não derruba a tela: devolve
 * `falhou` para o aviso (e o que deu para ler).
 */
export async function carregarComprasDiesel(
  supabase: Supabase,
  clientId: string,
): Promise<{ compras: CompraDiesel[]; falhou: boolean }> {
  const colunasAnterior = (comChave: boolean) =>
    `ncm, cfop, descricao, quantidade, unidade, valor_unitario, valor_total, fiscal_notes!inner(id, numero_nota, ${comChave ? "chave_acesso, " : ""}data_emissao, created_at, status, client_id, emitente_cnpj)`;
  const lerAnterior = (comChave: boolean) => supabase
    .from("fiscal_note_items")
    .select(colunasAnterior(comChave))
    .eq("client_id", clientId)
    .eq("fiscal_notes.client_id", clientId)
    .or("ncm.ilike.2710%,descricao.ilike.%diesel%")
    .limit(2000);

  const [principal, primeiraAnterior] = await Promise.all([
    // `direction` vem do CFOP/tpNF de QUEM EMITIU: a compra do produtor chega como
    // "saida" do posto. A compra é decidida pelo lado do cliente (notaEhCompra).
    supabase
      .from("fiscal_invoice_items")
      .select("ncm, cfop, description, quantity, unit, unit_price, total_price, fiscal_invoices!inner(id, number, access_key, issued_at, received_at, direction, status, client_id, issuer_cnpj, recipient_cnpj)")
      .eq("fiscal_invoices.client_id", clientId)
      .or("ncm.ilike.2710%,description.ilike.%diesel%")
      .limit(2000),
    lerAnterior(true),
  ]);
  // Ambiente antigo sem fiscal_notes.chave_acesso: lê sem a chave (o dedupe fica pelo id).
  const anterior = primeiraAnterior.error && /chave_acesso/.test(primeiraAnterior.error.message ?? "")
    ? await lerAnterior(false)
    : primeiraAnterior;

  const itens: ItemNotaDiesel[] = [];
  for (const it of (principal.error ? [] : (principal.data ?? [])) as Registro[]) {
    const cab = umaLinha(it.fiscal_invoices as Registro | Registro[] | null);
    if (!cab) continue;
    itens.push({
      notaId: String(cab.id), tabela: "principal", chave: texto(cab.access_key), numero: texto(cab.number),
      data: (texto(cab.issued_at) ?? texto(cab.received_at))?.slice(0, 10) ?? null,
      status: texto(cab.status), direcaoGravada: texto(cab.direction),
      emitenteDoc: texto(cab.issuer_cnpj), destinatarioDoc: texto(cab.recipient_cnpj),
      ncm: texto(it.ncm), cfop: texto(it.cfop), descricao: texto(it.description),
      quantidade: it.quantity as number | string | null, unidade: texto(it.unit),
      unitario: it.unit_price as number | string | null, total: it.total_price as number | string | null,
    });
  }
  for (const it of (anterior.error ? [] : (anterior.data ?? [])) as unknown as Registro[]) {
    const cab = umaLinha(it.fiscal_notes as Registro | Registro[] | null);
    if (!cab) continue;
    itens.push({
      notaId: String(cab.id), tabela: "anterior", chave: texto(cab.chave_acesso), numero: texto(cab.numero_nota),
      data: (texto(cab.data_emissao) ?? texto(cab.created_at))?.slice(0, 10) ?? null,
      status: texto(cab.status), emitenteDoc: texto(cab.emitente_cnpj),
      ncm: texto(it.ncm), cfop: texto(it.cfop), descricao: texto(it.descricao),
      quantidade: it.quantidade as number | string | null, unidade: texto(it.unidade),
      unitario: it.valor_unitario as number | string | null, total: it.valor_total as number | string | null,
    });
  }

  const falhou = [principal.error, anterior.error].some((e) => !!e && !tabelaAusente(e));
  if (falhou) console.error("[gestao/maquinas] notas de diesel:", principal.error?.message, anterior.error?.message);
  return { compras: comprasDieselDasNotas(itens), falhou };
}

/**
 * Outros movimentos de diesel nos tanques (almoxarifado de combustível), em
 * litros com sinal: ajuste da régua, entrada sem nota, saída manual
 * (ajustesDoTanque). Sem estoque gerencial (181) ou sem tanque, 0.
 */
export async function carregarAjustesDoTanque(supabase: Supabase, clientId: string): Promise<number> {
  const [alm, prod, cat] = await Promise.all([
    supabase.from("almoxarifados").select("id").eq("client_id", clientId).eq("tipo", "combustivel").limit(50),
    supabase.from("products").select("id, name, ncm, categoria_gerencial_id").eq("client_id", clientId).limit(3000),
    supabase.from("categorias_gerenciais").select("id, nome").eq("client_id", clientId).limit(500),
  ]);
  if (alm.error || prod.error || cat.error) return 0;
  const tanques = ((alm.data ?? []) as Registro[]).map((a) => String(a.id));
  if (tanques.length === 0) return 0;
  const nomeCat = new Map(((cat.data ?? []) as Registro[]).map((c) => [String(c.id), String(c.nome ?? "")]));
  const diesel = ((prod.data ?? []) as Registro[])
    .filter((p) => produtoEhDiesel({
      nome: String(p.name ?? ""), ncm: texto(p.ncm),
      categoriaNome: p.categoria_gerencial_id ? nomeCat.get(String(p.categoria_gerencial_id)) ?? null : null,
    }))
    .map((p) => String(p.id));
  if (diesel.length === 0) return 0;
  const { data, error } = await supabase.from("stock_movements")
    .select("quantity, movement_type, destino_tipo, reference_table")
    .eq("client_id", clientId).in("almoxarifado_id", tanques).in("product_id", diesel)
    .limit(20000);
  if (error) return 0;
  return ajustesDoTanque(((data ?? []) as Registro[]).map((m) => ({
    quantidade: Number(m.quantity ?? 0), destinoTipo: texto(m.destino_tipo), movementType: texto(m.movement_type),
    referenciaTabela: texto(m.reference_table),
  })));
}
