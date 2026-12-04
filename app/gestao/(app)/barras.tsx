import Link from "next/link";

/**
 * Barras do Agraas Gestão (04/12/2026) — feitas em HTML, sem biblioteca: saem
 * prontas do servidor e funcionam sem JavaScript.
 *
 * Cores validadas com o script do guia de visualização (dataviz):
 * - positivo × negativo (verde da marca × framboesa) passa para daltonismo só com
 *   reforço (ΔE 6,5 deutan) — por isso toda barra com as duas cores também usa
 *   POSIÇÃO em relação ao zero e o SINAL no valor escrito. Verde × vermelho
 *   (#d64545) reprovou (ΔE 4,8) e não é usado em gráfico.
 * - Composição: tons de uma cor só, do escuro (maior) ao claro, na mesma ordem
 *   da lista ao lado — os nomes e valores estão no texto, não na cor. Paleta
 *   categórica de 5–6 cores reprovou com qualquer vizinhança (laranja × amarelo,
 *   rosa × laranja).
 */
export const COR_GRAFICO = {
  positivo: "#2E8B3E",
  negativo: "#b4235f",
  tinta: "#1e2a1b",
  zero: "rgba(30,42,27,0.28)",
  trilho: "rgba(30,42,27,0.07)",
} as const;

const TONS = ["#1e2a1b", "#3e4b39", "#5f6c59", "#86907f", "#aab2a3", "#cdd3c7", "#e3e7df"];

/** Tom da parte `i` (0 = maior) numa composição de `n` partes. */
export function tomComposicao(i: number, n: number): string {
  if (n <= 1) return TONS[0];
  const passo = Math.min(1, (TONS.length - 1) / (n - 1));
  return TONS[Math.min(TONS.length - 1, Math.round(i * passo))];
}

export type ParteComposicao = { chave: string; valor: number; titulo: string };

/** Barra fina dividida em partes (sem texto): a lista ao lado dá nome e valor. */
export function BarraComposicao({ partes, rotulo }: { partes: ParteComposicao[]; rotulo: string }) {
  const visiveis = partes.filter((p) => p.valor > 0);
  if (visiveis.length === 0) return null;
  return (
    <div role="img" aria-label={rotulo} className="flex h-3 w-full gap-[2px] overflow-hidden rounded-full">
      {visiveis.map((p, i) => (
        <span
          key={p.chave}
          title={p.titulo}
          className="h-full min-w-[3px] first:rounded-l-full last:rounded-r-full"
          style={{ flexGrow: p.valor, flexBasis: 0, background: tomComposicao(i, visiveis.length) }}
        />
      ))}
    </div>
  );
}

export type LinhaDivergente = {
  chave: string;
  rotulo: string;
  detalhe?: string;
  valor: number;
  href?: string;
  /** Texto da dica ao passar o mouse. */
  dica?: string;
};

/**
 * Barras para os dois lados do zero (ex.: margem por centro): positivo à direita
 * em verde, negativo à esquerda em framboesa, valor com sinal numa coluna própria.
 */
export function BarrasDivergentes({ linhas, formatar, rotulo }: {
  linhas: LinhaDivergente[]; formatar: (v: number) => string; rotulo: string;
}) {
  const max = Math.max(1, ...linhas.map((l) => Math.abs(l.valor)));
  return (
    <ul aria-label={rotulo} className="space-y-1">
      {linhas.map((l) => {
        const pct = (Math.abs(l.valor) / max) * 50;
        const positivo = l.valor >= 0;
        const corpo = (
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 sm:grid-cols-[minmax(0,190px)_minmax(0,1fr)_auto] sm:gap-x-4">
            <div className="col-span-2 min-w-0 sm:col-span-1">
              <p className="truncate text-[.84rem] font-medium text-[var(--text-primary)]">{l.rotulo}</p>
              {l.detalhe && <p className="truncate text-[.72rem] text-[var(--text-muted)]">{l.detalhe}</p>}
            </div>
            <div aria-hidden className="relative h-6 min-w-0">
              <span className="absolute inset-y-0 left-1/2 w-px" style={{ background: COR_GRAFICO.zero }} />
              <span
                className="absolute top-1/2 h-3.5 -translate-y-1/2"
                style={positivo
                  ? { left: "50%", width: `${pct}%`, background: COR_GRAFICO.positivo, borderRadius: "0 4px 4px 0" }
                  : { right: "50%", width: `${pct}%`, background: COR_GRAFICO.negativo, borderRadius: "4px 0 0 4px" }}
              />
            </div>
            <p className="text-right text-[.82rem] font-semibold tabular-nums text-[var(--text-primary)]">{formatar(l.valor)}</p>
          </div>
        );
        return (
          <li key={l.chave} title={l.dica}>
            {l.href ? (
              <Link href={l.href} className="block rounded-xl px-2 py-1.5 transition hover:bg-[var(--surface-soft)] focus-visible:outline-2 focus-visible:outline-[var(--primary)]">
                {corpo}
              </Link>
            ) : (
              <div className="px-2 py-1.5">{corpo}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export type LinhaRanking = {
  chave: string;
  rotulo: string;
  detalhe?: string;
  valor: number;
  texto: string;
  /** Destaque com nome (ex.: "Consumo alto"): barra em framboesa + etiqueta escrita. */
  destaque?: string;
  href?: string;
};

/** Barras horizontais em ordem (maior primeiro), uma cor só; o destaque nunca é só cor. */
export function BarrasRanking({ linhas, rotulo }: { linhas: LinhaRanking[]; rotulo: string }) {
  const max = Math.max(1, ...linhas.map((l) => l.valor));
  return (
    <ul aria-label={rotulo} className="space-y-3">
      {linhas.map((l) => {
        const corpo = (
          <>
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate text-[.86rem] font-medium text-[var(--text-primary)]">
                {l.rotulo}
                {l.detalhe && <span className="ml-1.5 text-[.74rem] font-normal text-[var(--text-muted)]">{l.detalhe}</span>}
              </span>
              <span className="shrink-0 text-[.86rem] font-semibold tabular-nums text-[var(--text-primary)]">{l.texto}</span>
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <div aria-hidden className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full" style={{ background: COR_GRAFICO.trilho }}>
                <div
                  className="h-full rounded-full"
                  style={{ width: `${Math.max(2, (l.valor / max) * 100)}%`, background: l.destaque ? COR_GRAFICO.negativo : COR_GRAFICO.tinta, opacity: l.destaque ? 1 : 0.78 }}
                />
              </div>
              {l.destaque && <span className="shrink-0 text-[.72rem] font-semibold" style={{ color: COR_GRAFICO.negativo }}>{l.destaque}</span>}
            </div>
          </>
        );
        return (
          <li key={l.chave}>
            {l.href ? (
              <Link href={l.href} className="block rounded-xl px-2 py-1.5 transition hover:bg-[var(--surface-soft)] focus-visible:outline-2 focus-visible:outline-[var(--primary)]">
                {corpo}
              </Link>
            ) : (
              <div className="px-2 py-1.5">{corpo}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
