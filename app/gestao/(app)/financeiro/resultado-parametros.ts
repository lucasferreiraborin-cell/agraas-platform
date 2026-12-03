import { ATIVIDADES, atividade as infoAtividade } from "@/lib/gestao/atividades";
import { mesesAte, type Regime } from "@/lib/gestao/demonstrativo";
import { mesDaQuery } from "@/lib/gestao/resultado";
import type { CentroFin } from "./dados-painel";

/** Parâmetros da aba Resultado (tela e planilha leem igual). */

export type BuscaResultado = { regime?: string; meses?: string; ate?: string; filtro?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const OPCOES_MESES = [3, 6, 12] as const;

export type FiltroResultado = { centro?: string; atividade?: string; rotulo: string; codigo: string };

/** "a:graos" (atividade) ou "c:<uuid>" (centro); vazio = todos. */
export function lerFiltroResultado(v: string | undefined, centros: CentroFin[]): FiltroResultado {
  if (v?.startsWith("a:")) {
    const cod = v.slice(2);
    if (ATIVIDADES.some((a) => a.codigo === cod)) return { atividade: cod, rotulo: `Atividade: ${infoAtividade(cod).nome}`, codigo: v };
  }
  if (v?.startsWith("c:") && UUID.test(v.slice(2))) {
    const c = centros.find((x) => x.id === v.slice(2));
    if (c) return { centro: c.id, rotulo: `Centro: ${c.nome}`, codigo: v };
  }
  return { rotulo: "Todos os centros", codigo: "" };
}

export function lerParametrosResultado(sp: BuscaResultado, hoje: string) {
  const regime: Regime = sp.regime === "caixa" ? "caixa" : "competencia";
  const n = OPCOES_MESES.includes(Number(sp.meses) as (typeof OPCOES_MESES)[number]) ? Number(sp.meses) : 6;
  const ate = mesDaQuery(sp.ate, hoje).slice(0, 7);
  return { regime, n, ate, meses: mesesAte(ate, n) };
}

