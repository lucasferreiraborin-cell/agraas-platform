/**
 * Resultado gerencial em planilha (.xlsx) — GET ?regime=&meses=&ate=&filtro=
 * (os mesmos parâmetros da aba Resultado). Uma aba, totais e resultados com
 * fórmulas vivas (lib/gestao/demonstrativo.ts). Sessão do usuário (RLS) e
 * sempre filtrada pelo client_id do contexto.
 */
import { NextRequest } from "next/server";
import { contextoGestao } from "@/lib/gestao/contexto";
import { checkRateLimit, tooManyRequests } from "@/lib/rate-limit";
import { dataBR, hojeISO } from "@/lib/gestao/format";
import { montarDemonstrativo, periodoDosMeses, planilhaDoDemonstrativo } from "@/lib/gestao/demonstrativo";
import { carregarPartesDasNotas, idsDeNota } from "@/lib/gestao/custo-leitura";
import { XLSX_MIME, gerarXlsx } from "@/lib/planilha/xlsx-writer";
import { carregarCategorias } from "../../dados";
import { carregarCentrosFin, carregarConsumo, carregarTitulosFin } from "../../dados-painel";
import { lerFiltroResultado, lerParametrosResultado } from "../../resultado-parametros";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const rl = checkRateLimit(req, 20, 60_000);
  if (!rl.allowed) return tooManyRequests(rl.retryAfter);

  const { supabase, clientId, clientName } = await contextoGestao();
  const hoje = hojeISO();
  const q = new URL(req.url).searchParams;
  const sp = { regime: q.get("regime") ?? undefined, meses: q.get("meses") ?? undefined, ate: q.get("ate") ?? undefined, filtro: q.get("filtro") ?? undefined };
  const { regime, meses } = lerParametrosResultado(sp, hoje);
  const periodo = periodoDosMeses(meses);
  const voltar = (erro: string) => Response.redirect(new URL(`/gestao/financeiro?visao=resultado&erro=${erro}`, req.url), 303);

  const [rTit, rCats, consumo, centros] = await Promise.all([
    carregarTitulosFin(supabase, clientId, periodo.inicio),
    carregarCategorias(supabase, clientId),
    carregarConsumo(supabase, clientId, periodo.inicio, periodo.fim),
    carregarCentrosFin(supabase, clientId),
  ]);
  if (rTit.erro) return voltar(rTit.erro === "ausente" ? "ativacao" : "planilha");

  const filtro = lerFiltroResultado(sp.filtro, centros);
  const idsCentros = filtro.centro ? new Set([filtro.centro]) : filtro.atividade
    ? new Set(centros.filter((c) => c.atividade === filtro.atividade).map((c) => c.id)) : null;

  try {
    // Mesma regra da tela: a parte da nota que entrou no estoque não é custo na compra.
    const partesNotas = await carregarPartesDasNotas(supabase, clientId, idsDeNota(rTit.linhas));
    const demo = montarDemonstrativo({
      titulos: rTit.linhas, categorias: rCats.categorias, consumos: consumo.consumos, diesel: consumo.diesel,
      meses, regime, centros: idsCentros, partesNotas,
    });
    const geradoEm = new Date();
    const arquivo = gerarXlsx(planilhaDoDemonstrativo(demo, { cliente: clientName, filtro: filtro.rotulo, geradoEm: dataBR(hoje) }), {
      titulo: `Resultado gerencial — ${clientName}`,
      autor: "Agraas Gestão",
      criadoEm: geradoEm,
    });
    const nome = `agraas-resultado-${regime}-${meses[0]}-a-${meses[meses.length - 1]}.xlsx`;
    return new Response(new Uint8Array(arquivo), {
      headers: {
        "Content-Type": XLSX_MIME,
        "Content-Disposition": `attachment; filename="${nome}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    console.error("[gestao/financeiro/resultado/planilha]", e instanceof Error ? e.message : e);
    return voltar("planilha");
  }
}
