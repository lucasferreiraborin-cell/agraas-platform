"use client";

import {
  Area, AreaChart, Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { COR_GRAFICO } from "./barras";

/**
 * Gráficos interativos do Agraas Gestão (04/12/2026): dica ao passar o mouse,
 * um eixo só, linha do zero. Os números chegam prontos do servidor.
 */

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const COMPACTO = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
const eixo = (v: number) => (v === 0 ? "0" : COMPACTO.format(v));

// ─────────────── Caixa semana a semana (dentro do cartão verde do Início) ───────────────

export type PontoCaixa = { chave: string; rotulo: string; titulo: string; saldo: number };

export function MiniCaixa({ pontos, descricao }: { pontos: PontoCaixa[]; descricao: string }) {
  if (pontos.length < 2) return null;
  return (
    <div role="img" aria-label={descricao} className="h-[84px] w-full select-none">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={pontos} margin={{ top: 6, right: 6, bottom: 0, left: 6 }}>
          <defs>
            <linearGradient id="mini-caixa" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" stopOpacity={0.32} />
              <stop offset="100%" stopColor="#ffffff" stopOpacity={0.04} />
            </linearGradient>
          </defs>
          <XAxis dataKey="rotulo" hide />
          <YAxis hide domain={["dataMin", "dataMax"]} />
          <ReferenceLine y={0} stroke="rgba(255,255,255,0.5)" strokeDasharray="3 3" />
          <Tooltip
            cursor={{ stroke: "rgba(255,255,255,0.45)", strokeWidth: 1 }}
            content={({ active, payload }) => {
              const p = active && payload && payload.length ? (payload[0] as { payload?: PontoCaixa }).payload : undefined;
              if (!p) return null;
              return (
                <div className="rounded-xl border border-[var(--border-strong)] bg-white px-3 py-2 text-[.76rem] shadow-[var(--shadow-soft)]">
                  <p className="font-semibold text-[var(--text-primary)]">{p.titulo}</p>
                  <p className={`tabular-nums ${p.saldo < 0 ? "text-[var(--danger)]" : "text-[var(--text-secondary)]"}`}>{BRL.format(p.saldo)}</p>
                </div>
              );
            }}
          />
          <Area
            type="monotone" dataKey="saldo" stroke="#ffffff" strokeWidth={2} fill="url(#mini-caixa)" isAnimationActive={false}
            dot={false} activeDot={{ r: 4, fill: "#ffffff", stroke: COR_GRAFICO.positivo, strokeWidth: 2 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

// ─────────────── Receita × custo × resultado operacional, mês a mês ───────────────
// A linha é o RESULTADO OPERACIONAL (receitas − custos), a mesma linha "= Resultado
// operacional" da tabela; investimentos e financeiro ficam fora dela.

export type PontoResultado = { chave: string; rotulo: string; titulo: string; receita: number; custo: number; resultado: number };

function LinhaDica({ cor, rotulo, valor, linha = false }: { cor: string; rotulo: string; valor: number; linha?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
        {linha
          ? <span aria-hidden className="h-0.5 w-3.5" style={{ background: cor }} />
          : <span aria-hidden className="h-2.5 w-2.5 rounded-[3px]" style={{ background: cor }} />}
        {rotulo}
      </span>
      <span className={`font-semibold tabular-nums ${linha && valor < 0 ? "text-[var(--danger)]" : "text-[var(--text-primary)]"}`}>{BRL.format(valor)}</span>
    </div>
  );
}

export function GraficoResultadoMensal({ pontos, descricao, altura = 260 }: { pontos: PontoResultado[]; descricao: string; altura?: number }) {
  if (pontos.length === 0) return null;
  return (
    <figure className="m-0">
      <div role="img" aria-label={descricao} style={{ height: altura }} className="w-full select-none">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={pontos} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap="24%" barGap={2}>
            <CartesianGrid stroke="var(--border)" vertical={false} />
            <XAxis dataKey="rotulo" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
            <YAxis tickFormatter={eixo} tickLine={false} axisLine={false} width={46} tickCount={5} tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
            <ReferenceLine y={0} stroke={COR_GRAFICO.zero} />
            <Tooltip
              cursor={{ fill: "rgba(30,42,27,0.045)" }}
              content={({ active, payload }) => {
                const p = active && payload && payload.length ? (payload[0] as { payload?: PontoResultado }).payload : undefined;
                if (!p) return null;
                return (
                  <div className="min-w-[210px] rounded-2xl border border-[var(--border-strong)] bg-white px-3.5 py-3 text-[.78rem] shadow-[var(--shadow-soft)]">
                    <p className="mb-2 font-semibold text-[var(--text-primary)]">{p.titulo}</p>
                    <div className="space-y-1">
                      <LinhaDica cor={COR_GRAFICO.positivo} rotulo="Receita" valor={p.receita} />
                      <LinhaDica cor={COR_GRAFICO.negativo} rotulo="Custo" valor={p.custo} />
                    </div>
                    <div className="mt-2 border-t border-[var(--border)] pt-2">
                      <LinhaDica cor={COR_GRAFICO.tinta} rotulo="Resultado operacional" valor={p.resultado} linha />
                    </div>
                  </div>
                );
              }}
            />
            <Bar dataKey="receita" fill={COR_GRAFICO.positivo} maxBarSize={18} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            <Bar dataKey="custo" fill={COR_GRAFICO.negativo} maxBarSize={18} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            <Line
              dataKey="resultado" type="linear" stroke={COR_GRAFICO.tinta} strokeWidth={2} isAnimationActive={false}
              dot={{ r: 3.5, fill: COR_GRAFICO.tinta, stroke: "#fff", strokeWidth: 2 }} activeDot={{ r: 5, fill: COR_GRAFICO.tinta, stroke: "#fff", strokeWidth: 2 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[.75rem] text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-[3px]" style={{ background: COR_GRAFICO.positivo }} />Receita</span>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-[3px]" style={{ background: COR_GRAFICO.negativo }} />Custo</span>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-0.5 w-4" style={{ background: COR_GRAFICO.tinta }} />Resultado operacional</span>
      </figcaption>
    </figure>
  );
}
