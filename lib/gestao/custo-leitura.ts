/**
 * Leituras do custo do Agraas Gestão — o que TODAS as telas somam (08/12/2026).
 * Início, Atividades, Fechamento, Resultado, Máquinas e o pacote do contador
 * leem por aqui, para o mesmo mês dar o mesmo número em todas:
 *
 * - diesel: custo por abastecimento (custoDoAbastecimento) = custo da saída do
 *   tanque ligada a ele; sem saída, litros × preço;
 * - consumo do estoque: saídas com custo (papelDoMovimento = 'consumo');
 * - compra que entrou no estoque: quanto de cada nota foi para o almoxarifado
 *   (partesDasNotas), para a conta da nota não ser custo duas vezes.
 *
 * Sessão do usuário (RLS) e SEMPRE .eq("client_id"). Paginada (lerTodas).
 */

import { recursoAusente, type GestaoContexto } from "./contexto";
import { contagem, lerTodas, pedacos } from "./paginacao";
import {
  arred, custoDoAbastecimento, papelDoMovimento, partesDasNotas, toNum,
  type MovimentoDeNota, type ParteNota,
} from "./resultado";
import type { ConsumoDemo, DieselDemo } from "./demonstrativo";

type Db = GestaoContexto["supabase"];
type Registro = Record<string, unknown>;
const texto = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

/* ───────────────────────────── Diesel ───────────────────────────── */

/**
 * Custo da saída do tanque de cada abastecimento (reference_table =
 * 'abastecimentos'). A saída é gravada com a data do abastecimento
 * (registrar_saida_estoque, p_data), então a janela de datas é a mesma.
 */
export async function carregarCustoDasSaidas(
  db: Db, clientId: string, filtro: { de?: string; ate?: string; maquinaId?: string },
): Promise<{ custo: Map<string, number>; falhou: boolean }> {
  const r = await lerTodas<Registro>((a, b, c) => {
    let q = db.from("stock_movements").select("reference_id, custo_total", contagem(c))
      .eq("client_id", clientId).eq("reference_table", "abastecimentos");
    if (filtro.de) q = q.gte("data_movimento", filtro.de);
    if (filtro.ate) q = q.lte("data_movimento", filtro.ate);
    if (filtro.maquinaId) q = q.eq("maquina_id", filtro.maquinaId);
    return q.order("id").range(a, b);
  });
  if (r.erro) {
    // Sem estoque gerencial (181): nenhum abastecimento tem saída; vale litros × preço.
    if (!recursoAusente(r.erro)) console.error("[gestao/custo] saídas do tanque:", r.erro.code, r.erro.message);
    return { custo: new Map(), falhou: !recursoAusente(r.erro) };
  }
  const custo = new Map<string, number>();
  for (const m of r.linhas) {
    const id = texto(m.reference_id);
    const v = toNum(m.custo_total);
    if (id && v > 0) custo.set(id, arred((custo.get(id) ?? 0) + v));
  }
  return { custo, falhou: false };
}

/** Junta a cada abastecimento o custo da saída do tanque (custo_saida). */
export async function anexarCustoDoTanque<T extends { id: string; data: string }>(
  db: Db, clientId: string, abastecimentos: T[], filtro: { maquinaId?: string } = {},
): Promise<Array<T & { custo_saida: number | null }>> {
  if (abastecimentos.length === 0) return [];
  const datas = abastecimentos.map((a) => String(a.data).slice(0, 10)).sort();
  const { custo } = await carregarCustoDasSaidas(db, clientId, {
    de: datas[0], ate: datas[datas.length - 1], maquinaId: filtro.maquinaId,
  });
  return abastecimentos.map((a) => ({ ...a, custo_saida: custo.get(String(a.id)) ?? null }));
}

/* ───────────────────────────── Consumo ───────────────────────────── */

export type LeituraConsumo = {
  consumos: ConsumoDemo[];
  diesel: DieselDemo[];
  /** Estoque gerencial (181) ou frota (172) indisponível: as linhas ficam de fora. */
  semEstoque: boolean;
  semFrota: boolean;
};

/**
 * Consumo do período: saídas do estoque com custo (pela data do movimento) e
 * diesel abastecido (custoDoAbastecimento). Fica fora do consumo: a saída do
 * tanque ligada a um abastecimento (entra como diesel, uma vez só) e a
 * aplicação direta lançada na entrada da nota (o custo está na conta da nota).
 */
export async function carregarConsumo(db: Db, clientId: string, de: string, ate: string): Promise<LeituraConsumo> {
  const [movs, prods, abast] = await Promise.all([
    lerTodas<Registro>((a, b, c) => db.from("stock_movements")
      .select("id, product_id, movement_type, destino_tipo, custo_total, centro_custo_id, data_movimento, reference_table, reference_id", contagem(c))
      .eq("client_id", clientId).gte("data_movimento", de).lte("data_movimento", ate).not("custo_total", "is", null)
      .order("id").range(a, b)),
    lerTodas<Registro>((a, b, c) => db.from("products").select("id, categoria_gerencial_id", contagem(c))
      .eq("client_id", clientId).not("categoria_gerencial_id", "is", null).order("id").range(a, b)),
    lerTodas<Registro>((a, b, c) => db.from("abastecimentos").select("id, data, litros, preco_litro, centro_custo_id", contagem(c))
      .eq("client_id", clientId).gte("data", de).lte("data", ate).order("id").range(a, b)),
  ]);
  const semEstoque = !!movs.erro;
  const semFrota = !!abast.erro;
  if (movs.erro && !recursoAusente(movs.erro)) console.error("[gestao/custo] consumo do estoque:", movs.erro.code, movs.erro.message);
  if (abast.erro && !recursoAusente(abast.erro)) console.error("[gestao/custo] abastecimentos:", abast.erro.code, abast.erro.message);
  if (prods.erro && !recursoAusente(prods.erro)) console.error("[gestao/custo] produtos:", prods.erro.code, prods.erro.message);

  const categoriaDoProduto = new Map<string, string>();
  for (const p of prods.erro ? [] : prods.linhas) {
    const cat = texto(p.categoria_gerencial_id);
    if (cat) categoriaDoProduto.set(String(p.id), cat);
  }

  const saidaDoAbastecimento = new Map<string, number>();
  const consumos: ConsumoDemo[] = [];
  for (const m of movs.erro ? [] : movs.linhas) {
    const papel = papelDoMovimento({
      destinoTipo: texto(m.destino_tipo), movementType: texto(m.movement_type),
      referenciaTabela: texto(m.reference_table), custoTotal: m.custo_total as number | string | null,
    });
    const custo = toNum(m.custo_total);
    if (papel === "abastecimento") {
      const id = texto(m.reference_id);
      if (id && custo > 0) saidaDoAbastecimento.set(id, (saidaDoAbastecimento.get(id) ?? 0) + custo);
      continue;
    }
    if (papel !== "consumo") continue;
    const produto = texto(m.product_id);
    const tipoMov = texto(m.movement_type);
    consumos.push({
      data: String(m.data_movimento ?? "").slice(0, 10),
      custo: arred(custo),
      categoriaId: produto ? categoriaDoProduto.get(produto) ?? null : null,
      centroId: texto(m.centro_custo_id),
      // Mesma regra do filtro "Ajustes" das Movimentações (só saídas chegam aqui).
      ajuste: texto(m.destino_tipo) === "ajuste" || tipoMov === "adjustment" || tipoMov === "loss",
    });
  }

  const diesel: DieselDemo[] = [];
  for (const a of abast.erro ? [] : abast.linhas) {
    const custo = custoDoAbastecimento({
      litros: a.litros as number | string, preco_litro: a.preco_litro as number | string | null,
      custo_saida: saidaDoAbastecimento.get(String(a.id)) ?? null,
    });
    if (custo == null || !(custo > 0)) continue;
    diesel.push({ data: String(a.data ?? "").slice(0, 10), custo, centroId: texto(a.centro_custo_id) });
  }
  return { consumos, diesel, semEstoque, semFrota };
}

/* ───────────────────────── Compra que entrou no estoque ───────────────────────── */

/**
 * Para cada nota (id em fiscal_invoices ou fiscal_notes): quanto entrou no
 * estoque e quanto foi aplicação direta, pelos movimentos gravados na entrada
 * da nota, e o valor total da nota. Base de parteDoTitulo.
 */
export async function carregarPartesDasNotas(db: Db, clientId: string, notaIds: Array<string | null | undefined>): Promise<Map<string, ParteNota>> {
  const ids = [...new Set(notaIds.filter((x): x is string => !!x))];
  if (ids.length === 0) return new Map();
  const movs: MovimentoDeNota[] = [];
  const totais = new Map<string, number>();
  await Promise.all(pedacos(ids, 100).map(async (lote) => {
    const [m, inv, leg] = await Promise.all([
      db.from("stock_movements")
        .select("reference_id, destino_tipo, movement_type, custo_total, quantity, stock_batches(unit_cost)")
        .eq("client_id", clientId).in("reference_table", ["fiscal_invoices", "fiscal_notes"]).in("reference_id", lote)
        .limit(5000),
      db.from("fiscal_invoices").select("id, gross_value").eq("client_id", clientId).in("id", lote),
      db.from("fiscal_notes").select("id, valor_total").eq("client_id", clientId).in("id", lote),
    ]);
    if (m.error) {
      if (!recursoAusente(m.error)) console.error("[gestao/custo] movimentos das notas:", m.error.code, m.error.message);
    }
    for (const r of (m.error ? [] : m.data ?? []) as unknown as Registro[]) {
      const lido = r.stock_batches as Registro | Registro[] | null;
      const l = Array.isArray(lido) ? lido[0] : lido;
      movs.push({
        notaId: String(r.reference_id), destinoTipo: texto(r.destino_tipo), movementType: texto(r.movement_type),
        custoTotal: r.custo_total as number | string | null, quantidade: r.quantity as number | string | null,
        custoUnitLote: (l?.unit_cost ?? null) as number | string | null,
      });
    }
    for (const r of (inv.error ? [] : inv.data ?? []) as Registro[]) {
      if (toNum(r.gross_value) > 0) totais.set(String(r.id), toNum(r.gross_value));
    }
    for (const r of (leg.error ? [] : leg.data ?? []) as Registro[]) {
      if (!totais.has(String(r.id)) && toNum(r.valor_total) > 0) totais.set(String(r.id), toNum(r.valor_total));
    }
  }));
  return partesDasNotas(movs, totais);
}

/** Ids de nota de uma lista de contas (as duas colunas). */
export const idsDeNota = (titulos: Array<{ fiscal_invoice_id?: string | null; fiscal_note_id?: string | null }>) =>
  titulos.flatMap((t) => [t.fiscal_invoice_id ?? null, t.fiscal_note_id ?? null]);

/**
 * O que o resultado por centro precisa além das contas, na mesma regra do
 * Resultado: consumo do estoque do período, custo da saída do tanque de cada
 * abastecimento e quanto de cada nota entrou no estoque. Usado por
 * Atividades, Fechamento e pacote do contador.
 */
export async function carregarExtrasDoResultado<T extends { id: string; data: string }>(
  db: Db, clientId: string, periodo: { inicio: string; fim: string },
  titulos: Array<{ fiscal_invoice_id?: string | null; fiscal_note_id?: string | null }>,
  abastecimentos: T[],
): Promise<{
  consumos: ConsumoDemo[];
  abastecimentos: Array<T & { custo_saida: number | null }>;
  partesNotas: Map<string, ParteNota>;
  semEstoque: boolean;
}> {
  const [consumo, comCusto, partesNotas] = await Promise.all([
    carregarConsumo(db, clientId, periodo.inicio, periodo.fim),
    anexarCustoDoTanque(db, clientId, abastecimentos),
    carregarPartesDasNotas(db, clientId, idsDeNota(titulos)),
  ]);
  return { consumos: consumo.consumos, abastecimentos: comCusto, partesNotas, semEstoque: consumo.semEstoque };
}
