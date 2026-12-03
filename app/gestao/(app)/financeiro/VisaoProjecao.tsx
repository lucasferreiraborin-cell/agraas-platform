import Link from "next/link";
import type { GestaoContexto } from "@/lib/gestao/contexto";
import { brl, dataBR, diasEntre, somaDias } from "@/lib/gestao/format";
import {
  estimarPorHistorico, janelaHistorico, mesesDesde, projetarCaixa, recorrentesPorHistorico, rotuloMes, saldoDasContas,
  semanaNegativa, semanasDesde, type Camadas, type PeriodoProjetado,
} from "@/lib/gestao/caixa-projecao";
import { SEMANAS_MAX, SEMANAS_MIN, rotuloSemana } from "@/lib/gestao/financeiro-visoes";
import { BotaoLink, Cartao, EmAtivacao, Kpi, Vazio } from "../ui";
import { carregarCategorias } from "./dados";
import { carregarContasBancarias, carregarTitulosFin } from "./dados-painel";
import { GraficoFluxo, type PontoFluxo } from "./graficos";
import { hrefLista, hrefVisao } from "./links";

/**
 * Projeção de caixa (Financeiro 2.0): parte do saldo em caixa de hoje e soma
 * três camadas — contas lançadas, previsões e estimativa pelo histórico
 * (desligável) — por semana ou por mês. Avisa a semana em que o caixa fica
 * negativo.
 */

export type BuscaProjecao = { escala?: string; semanas?: string; estimativa?: string };

const soma = (c: Camadas) => c.lancado + c.previsto + c.estimado;
const extra = (c: Camadas) => c.previsto + c.estimado;
const curta = (iso: string) => dataBR(iso).slice(0, 5);

function Valor({ c, tom }: { c: Camadas; tom: "entra" | "sai" }) {
  const cor = c.lancado > 0 ? (tom === "entra" ? "text-[var(--primary)]" : "text-[var(--text-primary)]") : "text-[var(--text-muted)]";
  return (
    <span className="inline-flex flex-col items-end leading-tight">
      <span className={`font-semibold tabular-nums ${cor}`}>{c.lancado > 0 ? brl(c.lancado) : "—"}</span>
      {c.previsto > 0 && <span className="text-[.74rem] italic tabular-nums text-[var(--text-muted)]">+ {brl(c.previsto)} previsto</span>}
      {c.estimado > 0 && <span className="text-[.74rem] italic tabular-nums text-[#8a6208]">+ {brl(c.estimado)} estimado</span>}
    </span>
  );
}

const tomSaldo = (v: number) => (v < 0 ? "text-[var(--danger)]" : "text-[var(--text-primary)]");

export async function VisaoProjecao({ ctx, hoje, sp }: {
  ctx: Pick<GestaoContexto, "supabase" | "clientId">; hoje: string; sp: BuscaProjecao;
}) {
  const { supabase, clientId } = ctx;
  const escala: "semanas" | "meses" = sp.escala === "meses" ? "meses" : "semanas";
  const nSemanas = Number(sp.semanas) === SEMANAS_MIN ? SEMANAS_MIN : SEMANAS_MAX;
  const comEstimativa = sp.estimativa !== "0";

  const [rContas, rCats] = await Promise.all([carregarContasBancarias(supabase, clientId), carregarCategorias(supabase, clientId)]);
  const datasSaldo = rContas.contas.map((c) => c.saldo_em).filter((d): d is string => !!d);
  const desde = [janelaHistorico(hoje).inicio, ...datasSaldo].sort()[0];
  const rTit = await carregarTitulosFin(supabase, clientId, desde);
  if (rTit.erro === "ausente") return <EmAtivacao modulo="Projeção de caixa" />;
  if (rTit.erro) return <Vazio titulo="Não foi possível montar a projeção" texto="Atualize a página em instantes. Se persistir, avise o suporte." />;

  const titulos = rTit.linhas;
  const caixa = saldoDasContas(rContas.comSaldo ? rContas.contas : [], titulos, hoje);
  const saldoHoje = caixa.informado ? caixa.total : null;
  const periodos = escala === "meses" ? mesesDesde(hoje, 6) : semanasDesde(hoje, nSemanas);
  const fim = periodos[periodos.length - 1].fim;
  const estimados = comEstimativa && rTit.gerencial ? estimarPorHistorico(titulos, hoje, fim) : [];
  const proj = projetarCaixa({ titulos, estimados, hoje, periodos, saldoInicial: saldoHoje });
  // O aviso é sempre por semana, no mesmo horizonte.
  const semanal = escala === "semanas" ? proj : projetarCaixa({
    titulos, estimados, hoje, periodos: semanasDesde(hoje, Math.ceil((diasEntre(hoje, fim) + 1) / 7)), saldoInicial: saldoHoje,
  });
  const negativo = semanaNegativa(semanal);
  const nomeCategoria = new Map(rCats.categorias.map((c) => [c.id, c.nome]));
  const recorrentes = rTit.gerencial ? recorrentesPorHistorico(titulos, hoje) : [];

  const t = proj.totais;
  const at = proj.atraso;
  const temAtraso = soma(at.entra) + soma(at.sai) > 0;
  const nada = proj.periodos.every((p) => soma(p.entra) + soma(p.sai) === 0) && !temAtraso;
  const saldoFim = proj.periodos[proj.periodos.length - 1].saldo;
  const rotuloPeriodo = (p: PeriodoProjetado, i: number) =>
    escala === "meses" ? (i === 0 ? `${curta(p.inicio)} a ${curta(p.fim)}` : rotuloMes(p.inicio, true)) : rotuloSemana(p);

  const params = (patch: Record<string, string | null>) => ({
    escala: escala === "meses" ? "meses" : null,
    semanas: escala === "semanas" && nSemanas !== SEMANAS_MAX ? String(nSemanas) : null,
    estimativa: comEstimativa ? null : "0",
    ...patch,
  });
  const opcao = (rotulo: string, href: string, ativo: boolean) => (
    <Link
      key={rotulo} href={href} scroll={false} aria-current={ativo ? "page" : undefined}
      className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-[.8rem] font-semibold transition focus-visible:outline-2 focus-visible:outline-[var(--primary)] ${
        ativo ? "bg-white text-[var(--primary-hover)] shadow-[var(--shadow-soft)]" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      }`}
    >
      {rotulo}
    </Link>
  );

  const pontos: PontoFluxo[] = [];
  if (proj.comSaldo) {
    pontos.push({ chave: "hoje", rotulo: "Hoje", titulo: `Hoje · ${curta(hoje)}`, entradas: 0, entradasClaro: 0, saidas: 0, saidasClaro: 0, saldo: null, saldoProj: proj.saldoInicial });
  }
  if (temAtraso) {
    pontos.push({
      chave: "atraso", rotulo: "Vencido", titulo: "Vencido e não baixado",
      entradas: at.entra.lancado, entradasClaro: extra(at.entra), saidas: at.sai.lancado, saidasClaro: extra(at.sai),
      saldo: null, saldoProj: proj.saldoInicial + at.liquido,
    });
  }
  proj.periodos.forEach((p, i) => pontos.push({
    chave: p.inicio, rotulo: escala === "meses" ? (i === 0 ? rotuloMes(p.inicio) : rotuloMes(p.inicio, p.inicio.endsWith("-01-01"))) : curta(p.inicio),
    titulo: rotuloPeriodo(p, i), entradas: p.entra.lancado, entradasClaro: extra(p.entra), saidas: p.sai.lancado, saidasClaro: extra(p.sai),
    saldo: null, saldoProj: p.saldo, atual: i === 0,
  }));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          rotulo="Saldo em caixa hoje" valor={proj.comSaldo ? brl(proj.saldoInicial) : "Não informado"} tom={proj.comSaldo && proj.saldoInicial < 0 ? "perigo" : "neutro"}
          detalhe={proj.comSaldo ? `Contas bancárias · desde ${curta(caixa.desde ?? hoje)}` : "A projeção parte de zero"} href="/gestao/financeiro/contas"
        />
        <Kpi rotulo={`Entra até ${curta(fim)}`} valor={brl(soma(t.entra))} tom="verde"
          detalhe={extra(t.entra) > 0 ? `${brl(t.entra.lancado)} em contas + ${brl(extra(t.entra))} previsto` : "Só contas lançadas"} />
        <Kpi rotulo={`Sai até ${curta(fim)}`} valor={brl(soma(t.sai))}
          detalhe={extra(t.sai) > 0 ? `${brl(t.sai.lancado)} em contas + ${brl(extra(t.sai))} previsto e estimado` : "Só contas lançadas"} />
        <Kpi rotulo={`Saldo em ${curta(fim)}`} valor={brl(saldoFim)} tom={saldoFim < 0 ? "perigo" : "verde"}
          detalhe={temAtraso ? `Inclui ${brl(at.liquido)} de vencidos` : "Saldo de hoje + entra − sai"} />
      </div>

      {negativo && (
        <p role="status" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[.86rem] text-red-800">
          {proj.comSaldo ? "O caixa fica negativo" : "As saídas passam as entradas"} na semana de {negativo}
          {proj.comSaldo ? "." : " (sem saldo inicial, a conta parte de zero)."}
          {comEstimativa && estimados.length > 0 ? " Com a estimativa pelo histórico ligada." : ""}
        </p>
      )}
      {!proj.comSaldo && (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[.84rem] text-amber-900 sm:flex-row sm:items-center sm:justify-between">
          <p>Sem saldo inicial: a projeção parte de zero e mostra só o que entra menos o que sai.</p>
          {rContas.comSaldo && <BotaoLink href="/gestao/financeiro/contas">Informar saldo</BotaoLink>}
        </div>
      )}

      <Cartao
        titulo={`Caixa ${escala === "meses" ? "mês a mês" : "semana a semana"} · até ${dataBR(fim)}`}
        acao={
          <div className="flex flex-wrap justify-end gap-2">
            <nav aria-label="Escala" className="flex gap-1 rounded-full bg-black/5 p-1">
              {opcao("Semanas", hrefVisao("projecao", params({ escala: null })), escala === "semanas")}
              {opcao("Meses", hrefVisao("projecao", params({ escala: "meses", semanas: null })), escala === "meses")}
            </nav>
            {escala === "semanas" && (
              <nav aria-label="Horizonte" className="flex gap-1 rounded-full bg-black/5 p-1">
                {opcao(`${SEMANAS_MIN}`, hrefVisao("projecao", params({ semanas: String(SEMANAS_MIN) })), nSemanas === SEMANAS_MIN)}
                {opcao(`${SEMANAS_MAX}`, hrefVisao("projecao", params({ semanas: null })), nSemanas === SEMANAS_MAX)}
              </nav>
            )}
          </div>
        }
      >
        {nada ? (
          <p className="text-[.85rem] text-[var(--text-muted)]">Nenhuma conta, previsão ou estimativa até {dataBR(fim)}.</p>
        ) : (
          <>
            <GraficoFluxo
              pontos={pontos}
              rotulos={{ solido: "Contas lançadas", claro: "Previsões e estimativa", saldo: "Saldo", saldoProj: "Saldo projetado" }}
              altura={280}
              descricao={`Entradas e saídas ${escala === "meses" ? "por mês" : "por semana"} até ${dataBR(fim)}, com o saldo projetado no fim de cada período. A tabela abaixo tem os mesmos números.`}
            />

            {/* Celular: cartões */}
            <ul className="mt-5 space-y-3 sm:hidden">
              {temAtraso && (
                <li className="rounded-2xl border border-red-200 bg-red-50/70 p-3.5 text-[.82rem]">
                  <p className="font-semibold text-red-800">Vencido e não baixado</p>
                  <p className="mt-1 tabular-nums text-red-800">Entra {brl(soma(at.entra))} · sai {brl(soma(at.sai))}</p>
                </li>
              )}
              {proj.periodos.map((p, i) => (
                <li key={p.inicio} className="rounded-2xl border border-[var(--border)] p-3.5">
                  <div className="flex items-baseline justify-between gap-3 text-[.82rem]">
                    <span className="font-medium text-[var(--text-secondary)]">{rotuloPeriodo(p, i)}</span>
                    <span className={`font-semibold tabular-nums ${tomSaldo(p.saldo)}`}>{brl(p.saldo)}</span>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-3 text-right text-[.8rem]">
                    <div><p className="text-[.7rem] text-[var(--text-muted)]">Entra</p><Valor c={p.entra} tom="entra" /></div>
                    <div><p className="text-[.7rem] text-[var(--text-muted)]">Sai</p><Valor c={p.sai} tom="sai" /></div>
                  </div>
                </li>
              ))}
            </ul>

            {/* Do sm para cima: tabela */}
            <div className="mt-5 hidden sm:block">
              <table className="w-full text-left">
                <caption className="sr-only">Projeção de caixa: entra, sai, saldo do período e saldo no fim</caption>
                <thead>
                  <tr className="text-[.7rem] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    <th scope="col" className="border-b border-[var(--border)] px-3 pb-2.5 font-semibold">{escala === "meses" ? "Mês" : "Semana"}</th>
                    <th scope="col" className="border-b border-[var(--border)] px-3 pb-2.5 text-right font-semibold">Entra</th>
                    <th scope="col" className="border-b border-[var(--border)] px-3 pb-2.5 text-right font-semibold">Sai</th>
                    <th scope="col" className="border-b border-[var(--border)] px-3 pb-2.5 text-right font-semibold">No período</th>
                    <th scope="col" className="border-b border-[var(--border)] px-3 pb-2.5 text-right font-semibold">Saldo no fim</th>
                  </tr>
                </thead>
                <tbody className="text-[.86rem]">
                  {proj.comSaldo && (
                    <tr>
                      <th scope="row" className="border-b border-[var(--border)] px-3 py-3 font-medium text-[var(--text-secondary)]">Hoje · saldo em caixa</th>
                      <td className="border-b border-[var(--border)] px-3 py-3" colSpan={3} />
                      <td className={`border-b border-[var(--border)] px-3 py-3 text-right font-semibold tabular-nums ${tomSaldo(proj.saldoInicial)}`}>{brl(proj.saldoInicial)}</td>
                    </tr>
                  )}
                  {temAtraso && (
                    <tr className="bg-red-50/60">
                      <th scope="row" className="border-b border-[var(--border)] px-3 py-3 font-medium text-red-800">
                        <Link
                          href={hrefLista({ status: "aberto", base: "venc", ate: somaDias(hoje, -1), titulo: "Vencido e não baixado", volta: hrefVisao("projecao", params({})) })}
                          className="underline-offset-2 hover:underline"
                        >
                          Vencido e não baixado
                        </Link>
                      </th>
                      <td className="border-b border-[var(--border)] px-3 py-3 text-right"><Valor c={at.entra} tom="entra" /></td>
                      <td className="border-b border-[var(--border)] px-3 py-3 text-right"><Valor c={at.sai} tom="sai" /></td>
                      <td className={`border-b border-[var(--border)] px-3 py-3 text-right font-semibold tabular-nums ${tomSaldo(at.liquido)}`}>{brl(at.liquido)}</td>
                      <td className={`border-b border-[var(--border)] px-3 py-3 text-right font-semibold tabular-nums ${tomSaldo(proj.saldoInicial + at.liquido)}`}>{brl(proj.saldoInicial + at.liquido)}</td>
                    </tr>
                  )}
                  {proj.periodos.map((p, i) => (
                    <tr key={p.inicio} className={proj.negativo?.inicio === p.inicio ? "bg-red-50/40" : undefined}>
                      <th scope="row" className="border-b border-[var(--border)] px-3 py-3 align-top font-medium text-[var(--text-secondary)]">{rotuloPeriodo(p, i)}</th>
                      <td className="border-b border-[var(--border)] px-3 py-3 text-right align-top"><Valor c={p.entra} tom="entra" /></td>
                      <td className="border-b border-[var(--border)] px-3 py-3 text-right align-top"><Valor c={p.sai} tom="sai" /></td>
                      <td className={`border-b border-[var(--border)] px-3 py-3 text-right align-top font-semibold tabular-nums ${tomSaldo(p.liquido)}`}>{brl(p.liquido)}</td>
                      <td className={`border-b border-[var(--border)] px-3 py-3 text-right align-top font-semibold tabular-nums ${tomSaldo(p.saldo)}`}>{brl(p.saldo)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <p className="mt-4 text-[.75rem] text-[var(--text-muted)]">
          Contas lançadas em destaque; previsões em itálico; estimativa em itálico âmbar. O vencido e não baixado entra logo no começo.
          {" "}
          <Link href={hrefLista({ status: "aberto", base: "venc", ate: hoje, titulo: "Em aberto até hoje", volta: hrefVisao("projecao", params({})) })} className="font-semibold text-[var(--primary-hover)] underline-offset-2 hover:underline">
            Ver contas em aberto até hoje
          </Link>
        </p>
      </Cartao>

      {rTit.gerencial && (
        <Cartao
          titulo="Estimativa pelo histórico"
          acao={
            <Link href={hrefVisao("projecao", params({ estimativa: comEstimativa ? "0" : null }))} scroll={false}
              className="text-[.8rem] font-semibold text-[var(--primary-hover)] underline-offset-2 hover:underline">
              {comEstimativa ? "Desligar" : "Ligar"}
            </Link>
          }
        >
          <p className="text-[.82rem] text-[var(--text-secondary)]">
            Gasto que se repete e ainda não foi lançado: para cada categoria com conta em pelo menos 2 dos 3 últimos meses fechados
            ({rotuloMes(janelaHistorico(hoje).inicio, true)} a {rotuloMes(janelaHistorico(hoje).fim, true)}), a projeção completa até a média mensal,
            no dia em que a conta costuma vencer. Mês com previsão lançada para a categoria fica com a previsão. É estimativa, não conta.
          </p>
          {recorrentes.length === 0 ? (
            <p className="mt-3 text-[.82rem] text-[var(--text-muted)]">Nenhuma categoria com gasto recorrente nos 3 últimos meses.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[var(--border)]">
              {recorrentes.map((r) => {
                const somaEstimada = estimados.filter((e) => e.categoriaId === r.categoriaId).reduce((s, e) => s + e.valor, 0);
                return (
                  <li key={r.categoriaId} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 text-[.82rem]">
                    <span className="min-w-0 text-[var(--text-primary)]">
                      {nomeCategoria.get(r.categoriaId) ?? "Categoria"}
                      <span className="text-[var(--text-muted)]"> · média {brl(r.media)} por mês · costuma vencer no dia {r.dia} · {r.meses} de 3 meses</span>
                    </span>
                    <span className={`tabular-nums ${somaEstimada > 0 ? "font-semibold text-[#8a6208]" : "text-[var(--text-muted)]"}`}>
                      {comEstimativa ? (somaEstimada > 0 ? `${brl(somaEstimada)} estimado até ${curta(fim)}` : "já lançado ou previsto") : "desligada"}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Cartao>
      )}
    </div>
  );
}
