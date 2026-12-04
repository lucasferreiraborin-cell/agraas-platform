"use client";

import {
  Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

/**
 * Gráfico de caixa do financeiro: entradas para cima, saídas para baixo
 * (mesma escala, um eixo só), parte sólida = realizado (ou conta lançada),
 * parte clara = previsto; linha do saldo cheia no realizado e tracejada no
 * projetado. Os números vêm prontos do servidor; aqui só se desenha.
 * A tabela com os mesmos números fica logo abaixo, na página.
 */

export type PontoFluxo = {
  chave: string;
  /** Rótulo curto do eixo ("dez", "jan/27", "07/12"). */
  rotulo: string;
  /** Título da dica ("dez/26", "07/12 a 13/12"). */
  titulo: string;
  entradas: number;
  entradasClaro: number;
  /** Positivo; o gráfico desenha para baixo. */
  saidas: number;
  saidasClaro: number;
  saldo: number | null;
  saldoProj: number | null;
  /** Mês ou semana atual (rótulo em negrito na dica). */
  atual?: boolean;
};

export type RotulosFluxo = {
  solido: string;
  claro: string;
  saldo: string;
  saldoProj: string;
};

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const COMPACTO = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
const eixo = (v: number) => (v === 0 ? "0" : COMPACTO.format(v));

const VERDE = "var(--primary)";
// 04/12/2026: framboesa validado contra o verde (daltonismo, com reforço de posição:
// saída fica abaixo do zero). O vermelho #d64545 reprovou (ΔE 4,8 deutan).
const VERMELHO = "#b4235f";
const TINTA = "var(--text-primary)";

type Dado = PontoFluxo & { saidasNeg: number; saidasClaroNeg: number };

function Linha({ cor, claro, rotulo, valor, negativo = false }: { cor: string; claro?: boolean; rotulo: string; valor: number; negativo?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
        <span aria-hidden className="h-2.5 w-2.5 rounded-[3px]" style={{ background: cor, opacity: claro ? 0.35 : 0.9 }} />
        {rotulo}
      </span>
      <span className={`font-semibold tabular-nums ${negativo && valor < 0 ? "text-[var(--danger)]" : "text-[var(--text-primary)]"}`}>{BRL.format(valor)}</span>
    </div>
  );
}

function Dica({ ponto, rotulos }: { ponto: Dado; rotulos: RotulosFluxo }) {
  const p = ponto;
  return (
    <div className="min-w-[230px] rounded-2xl border border-[var(--border-strong)] bg-white px-3.5 py-3 text-[.78rem] shadow-[var(--shadow-soft)]">
      <p className="mb-2 font-semibold text-[var(--text-primary)]">{p.titulo}{p.atual ? " · agora" : ""}</p>
      <div className="space-y-1">
        {p.entradas > 0 && <Linha cor={VERDE} rotulo={`Entradas · ${rotulos.solido.toLowerCase()}`} valor={p.entradas} />}
        {p.entradasClaro > 0 && <Linha cor={VERDE} claro rotulo={`Entradas · ${rotulos.claro.toLowerCase()}`} valor={p.entradasClaro} />}
        {p.saidas > 0 && <Linha cor={VERMELHO} rotulo={`Saídas · ${rotulos.solido.toLowerCase()}`} valor={p.saidas} />}
        {p.saidasClaro > 0 && <Linha cor={VERMELHO} claro rotulo={`Saídas · ${rotulos.claro.toLowerCase()}`} valor={p.saidasClaro} />}
        {p.entradas + p.entradasClaro + p.saidas + p.saidasClaro === 0 && (
          <p className="text-[var(--text-muted)]">Sem entradas nem saídas.</p>
        )}
      </div>
      {(p.saldo != null || p.saldoProj != null) && (
        <div className="mt-2 space-y-1 border-t border-[var(--border)] pt-2">
          {p.saldo != null && <Linha cor={TINTA} rotulo={rotulos.saldo} valor={p.saldo} negativo />}
          {p.saldoProj != null && p.saldoProj !== p.saldo && <Linha cor={TINTA} claro rotulo={rotulos.saldoProj} valor={p.saldoProj} negativo />}
        </div>
      )}
    </div>
  );
}

export function GraficoFluxo({ pontos, rotulos, altura = 300, descricao }: {
  pontos: PontoFluxo[]; rotulos: RotulosFluxo; altura?: number; descricao: string;
}) {
  const dados: Dado[] = pontos.map((p) => ({ ...p, saidasNeg: -p.saidas, saidasClaroNeg: -p.saidasClaro }));
  const temSaldo = pontos.some((p) => p.saldo != null);
  const temProj = pontos.some((p) => p.saldoProj != null);
  const temClaro = pontos.some((p) => p.entradasClaro > 0 || p.saidasClaro > 0);
  const temSolido = pontos.some((p) => p.entradas > 0 || p.saidas > 0);

  return (
    <figure className="m-0">
      <div role="img" aria-label={descricao} style={{ height: altura }} className="w-full select-none">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={dados} stackOffset="sign" margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap="22%">
            <CartesianGrid stroke="var(--border)" vertical={false} />
            <XAxis
              dataKey="rotulo" tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={6}
              tick={{ fontSize: 11, fill: "var(--text-muted)" }}
            />
            <YAxis
              tickFormatter={eixo} tickLine={false} axisLine={false} width={46} tickCount={5}
              tick={{ fontSize: 11, fill: "var(--text-muted)" }}
            />
            <ReferenceLine y={0} stroke="rgba(30,42,27,0.28)" />
            <Tooltip
              cursor={{ fill: "rgba(30,42,27,0.045)" }}
              content={({ active, payload }) => {
                const p = active && payload && payload.length ? (payload[0] as { payload?: Dado }).payload : undefined;
                return p ? <Dica ponto={p} rotulos={rotulos} /> : null;
              }}
            />
            <Bar dataKey="entradas" stackId="f" fill={VERDE} fillOpacity={0.9} maxBarSize={22} stroke="#fff" strokeWidth={1} radius={2} isAnimationActive={false} />
            <Bar dataKey="entradasClaro" stackId="f" fill={VERDE} fillOpacity={0.32} maxBarSize={22} stroke="#fff" strokeWidth={1} radius={2} isAnimationActive={false} />
            <Bar dataKey="saidasNeg" stackId="f" fill={VERMELHO} fillOpacity={0.82} maxBarSize={22} stroke="#fff" strokeWidth={1} radius={2} isAnimationActive={false} />
            <Bar dataKey="saidasClaroNeg" stackId="f" fill={VERMELHO} fillOpacity={0.28} maxBarSize={22} stroke="#fff" strokeWidth={1} radius={2} isAnimationActive={false} />
            {temSaldo && (
              <Line
                dataKey="saldo" type="linear" stroke={TINTA} strokeWidth={2} connectNulls={false} isAnimationActive={false}
                dot={{ r: 3.5, fill: TINTA, stroke: "#fff", strokeWidth: 2 }} activeDot={{ r: 5, fill: TINTA, stroke: "#fff", strokeWidth: 2 }}
              />
            )}
            {temProj && (
              <Line
                dataKey="saldoProj" type="linear" stroke={TINTA} strokeWidth={2} strokeDasharray="5 4" connectNulls={false} isAnimationActive={false}
                dot={{ r: 3.5, fill: "#fff", stroke: TINTA, strokeWidth: 2 }} activeDot={{ r: 5, fill: "#fff", stroke: TINTA, strokeWidth: 2 }}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[.75rem] text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-[3px] bg-[var(--primary)]" />Entradas</span>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-[3px] opacity-80" style={{ background: VERMELHO }} />Saídas</span>
        {temSolido && temClaro && (
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-2.5 rounded-[3px] bg-[var(--text-muted)] opacity-30" />Tom claro: {rotulos.claro.toLowerCase()}
          </span>
        )}
        {temSaldo && <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-0.5 w-4 bg-[var(--text-primary)]" />{rotulos.saldo}</span>}
        {temProj && (
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="h-0 w-4 border-t-2 border-dashed border-[var(--text-primary)]" />{rotulos.saldoProj}
          </span>
        )}
      </figcaption>
    </figure>
  );
}
