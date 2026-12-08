/**
 * Endereços do financeiro. Todo número da visão geral e do resultado abre a
 * lista filtrada (visao=lancamentos) com estes parâmetros — o mesmo recorte
 * que somou o número.
 */

export const ROTA_FIN = "/gestao/financeiro";

export type FiltroLista = {
  tipo?: "pagar" | "receber";
  /** venc = pelo vencimento; baixa = pela data da baixa. */
  base?: "venc" | "baixa";
  de?: string | null;
  ate?: string | null;
  /** real = em aberto e pagas (competência). */
  status?: "aberto" | "pago" | "previsto" | "real";
  /** uuid ou "sem". */
  categoria?: string;
  grupo?: string;
  natureza?: string;
  /** uuid ou "sem" (sem centro de custo). */
  centro?: string;
  atividade?: string;
  /** Chave de contraparte (doc:…, id:…, nome:…, sem). */
  cp?: string;
  /** Conta bancária da baixa. */
  conta?: string;
  /** Cabeçalho da lista ("Diesel · nov/26"). */
  titulo?: string;
  /** Para onde o "Voltar" leva (dentro do financeiro). */
  volta?: string;
};

const ORDEM: Array<keyof FiltroLista> = [
  "tipo", "status", "base", "de", "ate", "categoria", "grupo", "natureza", "centro", "atividade", "cp", "conta", "titulo", "volta",
];

/** "Voltar" só para dentro do financeiro. */
export function voltaSegura(v: string | undefined | null): string | null {
  return v && v.startsWith(ROTA_FIN) && !v.startsWith("//") && v.length <= 600 ? v : null;
}

export function hrefLista(f: FiltroLista): string {
  const sp = new URLSearchParams({ visao: "lancamentos" });
  for (const k of ORDEM) {
    const v = f[k];
    if (v) sp.set(k, String(v));
  }
  return `${ROTA_FIN}?${sp.toString()}`;
}

/** Link para uma visão do financeiro, mantendo só os parâmetros dados. */
export function hrefVisao(visao: string | null, params: Record<string, string | null | undefined> = {}): string {
  const sp = new URLSearchParams();
  if (visao && visao !== "geral") sp.set("visao", visao);
  for (const [k, v] of Object.entries(params)) if (v) sp.set(k, v);
  const qs = sp.toString();
  return qs ? `${ROTA_FIN}?${qs}` : ROTA_FIN;
}
