import Link from "next/link";
import type { GestaoContexto } from "@/lib/gestao/contexto";
import { brl, dataBR, somaDias } from "@/lib/gestao/format";
import {
  blocosDeDias, caixaMesAMes, estimarPorHistorico, inicioDoMes, janelaHistorico, periodoDoMes, projetarCaixa, rotuloMes,
  saldoDasContas, semanaNegativa, semanasDesde,
} from "@/lib/gestao/caixa-projecao";
import {
  PERIODOS, abertoNoPeriodo, baixadoNoPeriodo, faixasDeAtraso, gastosPorGrupo, lerPeriodo, maioresContrapartes,
  mesAteHojeComparado, periodosComparados, textoVariacao, variacao, type Faixa,
} from "@/lib/gestao/financeiro-painel";
import { BotaoLink, Cartao, EmAtivacao, Kpi, Vazio } from "../ui";
import { BarraComposicao, tomComposicao } from "../barras";
import { carregarCategorias } from "./dados";
import { carregarContasBancarias, carregarTitulosFin } from "./dados-painel";
import { GraficoFluxo, type PontoFluxo } from "./graficos";
import { hrefLista, hrefVisao } from "./links";

/** Visão geral do financeiro (Financeiro 2.0). Tudo calculado aqui no servidor. */

const BRL0 = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const brl0 = (v: number) => BRL0.format(Math.round(v));
// Celular (390 px): três cartões lado a lado não cabem "−R$ 28.410" — vai em formato curto ("−R$ 28,4 mil").
const BRL_CURTO = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", notation: "compact", maximumFractionDigits: 1 });
const brlCurto = (v: number) => BRL_CURTO.format(Math.round(v));
const curta = (iso: string) => dataBR(iso).slice(0, 5);
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const PCT = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 0 });

function Delta({ v, ruimQuandoSobe = false }: { v: number | null; ruimQuandoSobe?: boolean }) {
  if (v == null) return null;
  const t = textoVariacao(v);
  const sobe = v > 0.005;
  const desce = v < -0.005;
  const cor = !sobe && !desce
    ? "text-[var(--text-muted)]"
    : (sobe === ruimQuandoSobe) ? "text-[#8a6208]" : "text-[var(--primary-hover)]";
  return <span className={`text-[.74rem] font-semibold tabular-nums ${cor}`}>{sobe ? "▲" : desce ? "▼" : ""} {t}</span>;
}

function SeletorPeriodo({ ativo, estimativa }: { ativo: string; estimativa: boolean }) {
  return (
    // Celular: quatro colunas iguais (antes o "12 meses" saía cortado à direita, sem rolagem visível).
    <nav aria-label="Período" className="grid w-full grid-cols-4 gap-1 rounded-full bg-black/5 p-1 sm:inline-flex sm:w-auto">
      {PERIODOS.map((p) => (
        <Link
          key={p.chave}
          href={hrefVisao("geral", { periodo: p.chave, estimativa: estimativa ? null : "0" }) + "#para-onde-vai"}
          aria-current={ativo === p.chave ? "page" : undefined}
          scroll={false}
          className={`whitespace-nowrap rounded-full px-1.5 py-1.5 text-center text-[.7rem] font-semibold transition focus-visible:outline-2 focus-visible:outline-[var(--primary)] sm:px-3 sm:text-[.76rem] ${
            ativo === p.chave ? "bg-white text-[var(--primary-hover)] shadow-[var(--shadow-soft)]" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          {p.rotulo}
        </Link>
      ))}
    </nav>
  );
}

function Barra({ pct, tom = "tinta" }: { pct: number; tom?: "tinta" | "claro" | "alerta" | "perigo" | "verde" }) {
  const cor = {
    tinta: "bg-[var(--text-primary)] opacity-70",
    claro: "bg-[var(--text-primary)] opacity-30",
    alerta: "bg-[var(--warning)]",
    perigo: "bg-[var(--danger)] opacity-80",
    verde: "bg-[var(--primary)] opacity-80",
  }[tom];
  return (
    <div aria-hidden className="h-1.5 w-full overflow-hidden rounded-full bg-black/[0.05]">
      <div className={`h-full rounded-full ${cor}`} style={{ width: `${Math.max(0, Math.min(100, pct * 100))}%`, minWidth: pct > 0 ? 3 : 0 }} />
    </div>
  );
}

function ListaFaixas({ faixas, tipo }: { faixas: Faixa[]; tipo: "pagar" | "receber" }) {
  const max = Math.max(1, ...faixas.map((f) => f.total));
  const vencido = faixas.filter((f) => f.chave !== "a-vencer").reduce((s, f) => s + f.total, 0);
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h3 className="text-[.84rem] font-semibold text-[var(--text-primary)]">{tipo === "pagar" ? "A pagar" : "A receber"}</h3>
        <span className={`text-[.78rem] tabular-nums ${vencido > 0 ? "font-semibold text-[var(--danger)]" : "text-[var(--text-muted)]"}`}>
          {vencido > 0 ? `${brl(vencido)} ${tipo === "pagar" ? "vencido" : "atrasado"}` : "Nada vencido"}
        </span>
      </div>
      <ul className="space-y-1">
        {faixas.map((f) => {
          const tom = f.chave === "a-vencer" ? "claro" : f.chave === "1-30" ? "alerta" : "perigo";
          const corpo = (
            <>
              <div className="flex items-baseline justify-between gap-3 text-[.8rem]">
                <span className="text-[var(--text-secondary)]">{f.rotulo}{f.chave !== "a-vencer" && f.qtd > 0 ? " de atraso" : ""}</span>
                <span className="tabular-nums">
                  <span className="text-[var(--text-muted)]">{f.qtd > 0 ? `${f.qtd} · ` : ""}</span>
                  <span className={`font-semibold ${f.total > 0 ? "text-[var(--text-primary)]" : "text-[var(--text-muted)]"}`}>{brl(f.total)}</span>
                </span>
              </div>
              <div className="mt-1"><Barra pct={f.total / max} tom={tom} /></div>
            </>
          );
          return (
            <li key={f.chave}>
              {f.qtd > 0 ? (
                <Link
                  href={hrefLista({ tipo, status: "aberto", base: "venc", de: f.de, ate: f.ate, titulo: `${tipo === "pagar" ? "A pagar" : "A receber"} · ${f.rotulo.toLowerCase()}${f.chave === "a-vencer" ? "" : " de atraso"}` })}
                  className="block rounded-xl px-2 py-1.5 transition hover:bg-[var(--surface-soft)] focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
                >
                  {corpo}
                </Link>
              ) : (
                <div className="px-2 py-1.5">{corpo}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ListaMaiores({ r, tipo, de, ate, rotuloPeriodo }: {
  r: ReturnType<typeof maioresContrapartes>; tipo: "pagar" | "receber"; de: string; ate: string; rotuloPeriodo: string;
}) {
  const vazio = tipo === "pagar" ? "Nenhuma conta a pagar no período." : "Nenhuma conta a receber no período.";
  if (r.itens.length === 0) return <p className="text-[.84rem] text-[var(--text-muted)]">{vazio}</p>;
  return (
    <>
      <ol className="space-y-1">
        {r.itens.map((c, i) => {
          const nome = c.nome ?? (tipo === "pagar" ? "Fornecedor não informado" : "Cliente não informado");
          return (
            <li key={c.chave}>
              <Link
                href={hrefLista({ tipo, status: "real", base: "venc", de, ate, cp: c.chave, titulo: `${nome} · ${rotuloPeriodo}` })}
                className="block rounded-xl px-2 py-1.5 transition hover:bg-[var(--surface-soft)] focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
              >
                <div className="flex items-baseline justify-between gap-3 text-[.82rem]">
                  <span className="min-w-0 truncate text-[var(--text-primary)]" title={nome}>
                    <span className="mr-1.5 tabular-nums text-[var(--text-muted)]">{i + 1}.</span>{nome}
                  </span>
                  <span className="shrink-0 tabular-nums">
                    <span className="font-semibold text-[var(--text-primary)]">{brl(c.total)}</span>
                    <span className="ml-1.5 text-[.74rem] text-[var(--text-muted)]">{PCT.format(c.pct)}</span>
                  </span>
                </div>
                <div className="mt-1"><Barra pct={c.pct} tom={tipo === "pagar" ? "tinta" : "verde"} /></div>
              </Link>
            </li>
          );
        })}
      </ol>
      {r.qtdDemais > 0 && (
        <p className="mt-2 px-2 text-[.76rem] text-[var(--text-muted)]">
          Demais {tipo === "pagar" ? "fornecedores" : "clientes"} ({r.qtdDemais}): {brl(r.demais)} · {PCT.format(r.total > 0 ? r.demais / r.total : 0)}
        </p>
      )}
    </>
  );
}

export async function VisaoGeral({ ctx, hoje, periodo: periodoParam, estimativa: estimativaParam }: {
  ctx: Pick<GestaoContexto, "supabase" | "clientId">; hoje: string; periodo?: string; estimativa?: string;
}) {
  const { supabase, clientId } = ctx;
  const periodo = lerPeriodo(periodoParam);
  const comEstimativa = estimativaParam !== "0";
  const cmp = periodosComparados(periodo, hoje);
  const mtd = mesAteHojeComparado(hoje);

  const [rContas, rCats] = await Promise.all([carregarContasBancarias(supabase, clientId), carregarCategorias(supabase, clientId)]);
  const datasSaldo = rContas.contas.map((c) => c.saldo_em).filter((d): d is string => !!d);
  const desde = [cmp.anterior.inicio, inicioDoMes(hoje, -5), janelaHistorico(hoje).inicio, mtd.anterior.inicio, ...datasSaldo].sort()[0];
  const rTit = await carregarTitulosFin(supabase, clientId, desde);

  if (rTit.erro === "ausente") return <EmAtivacao modulo="Visão geral do financeiro" />;
  if (rTit.erro) return <Vazio titulo="Não foi possível carregar o financeiro" texto="Atualize a página em instantes. Se persistir, avise o suporte." />;

  const titulos = rTit.linhas;
  const contasAtivas = rContas.contas.filter((c) => c.ativo);
  const caixa = saldoDasContas(rContas.comSaldo ? rContas.contas : [], titulos, hoje);
  const saldoHoje = caixa.informado ? caixa.total : null;
  const fimHorizonte = periodoDoMes(hoje, 6).fim;
  const estimados = comEstimativa && rTit.gerencial ? estimarPorHistorico(titulos, hoje, fimHorizonte) : [];

  const proj = projetarCaixa({ titulos, estimados, hoje, periodos: blocosDeDias(hoje, 30, 3), saldoInicial: saldoHoje });
  const semanas = projetarCaixa({ titulos, estimados, hoje, periodos: semanasDesde(hoje, 13), saldoInicial: saldoHoje });
  const negativo = saldoHoje != null ? semanaNegativa(semanas) : null;
  const pontos = caixaMesAMes({ titulos, estimados, hoje, saldoHoje });

  const { fim: fimMes } = periodoDoMes(hoje);
  const ontem = somaDias(hoje, -1);
  const aPagar = abertoNoPeriodo(titulos, "pagar", { inicio: hoje, fim: fimMes });
  const aReceber = abertoNoPeriodo(titulos, "receber", { inicio: hoje, fim: fimMes });
  const vencPagar = abertoNoPeriodo(titulos, "pagar", { inicio: "1900-01-01", fim: ontem });
  const vencReceber = abertoNoPeriodo(titulos, "receber", { inicio: "1900-01-01", fim: ontem });
  const pago = baixadoNoPeriodo(titulos, "pagar", mtd.atual);
  const pagoAntes = baixadoNoPeriodo(titulos, "pagar", mtd.anterior);
  const recebido = baixadoNoPeriodo(titulos, "receber", mtd.atual);
  const recebidoAntes = baixadoNoPeriodo(titulos, "receber", mtd.anterior);
  const trechoAnterior = `${mtd.anterior.inicio.slice(8, 10) === mtd.anterior.fim.slice(8, 10) ? curta(mtd.anterior.inicio) : `${Number(mtd.anterior.inicio.slice(8, 10))}–${curta(mtd.anterior.fim)}`}`;
  const vsTexto = (atual: number, antes: number) => {
    const v = variacao(atual, antes);
    return v == null ? (antes === 0 && atual > 0 ? `sem baixa em ${trechoAnterior}` : "") : `${textoVariacao(v)} vs ${trechoAnterior}`;
  };

  const gastos = rTit.gerencial && !rCats.ausente
    ? gastosPorGrupo(titulos, rCats.categorias, cmp.atual, cmp.anterior)
    : null;
  const maxGrupo = Math.max(1, ...(gastos?.grupos.map((g) => g.valor) ?? [0]), gastos?.semCategoria?.valor ?? 0);
  const faixas = faixasDeAtraso(titulos, hoje);
  const fornecedores = maioresContrapartes(titulos, "pagar", cmp.atual, 5);
  const clientes = maioresContrapartes(titulos, "receber", cmp.atual, 5);
  const nada = titulos.length === 0;

  const rotulosMes = { solido: "Realizado", claro: "Previsto", saldo: "Saldo no fim do mês", saldoProj: "Saldo projetado" };
  const dadosGrafico: PontoFluxo[] = pontos.map((p) => ({
    chave: p.mes,
    rotulo: p.mes.endsWith("-01") || p === pontos[0] ? rotuloMes(p.mes, true) : rotuloMes(p.mes),
    titulo: rotuloMes(p.mes, true),
    entradas: p.entradas, entradasClaro: p.entradasPrevistas, saidas: p.saidas, saidasClaro: p.saidasPrevistas,
    saldo: p.saldoRealizado, saldoProj: p.saldoProjetado, atual: p.corrente,
  }));
  const linkEstimativa = hrefVisao("geral", { periodo: periodo === "anterior" ? null : periodo, estimativa: comEstimativa ? "0" : null });

  return (
    <div className="space-y-5">
      {/* ─────────────── Caixa: saldo de hoje e projeção ─────────────── */}
      <section aria-labelledby="caixa-hoje" className="rounded-3xl border border-[var(--border)] bg-white p-5 shadow-[var(--shadow-soft)] sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h2 id="caixa-hoje" className="text-[.78rem] font-medium text-[var(--text-muted)]">Saldo em caixa hoje</h2>
            {!rContas.comSaldo || !caixa.informado ? (
              <>
                <p className="mt-1.5 text-[1.3rem] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">Informe o saldo das suas contas</p>
                <p className="mt-1 max-w-md text-[.82rem] text-[var(--text-secondary)]">
                  {!rContas.comSaldo
                    ? "O saldo por conta está em ativação. Enquanto isso, a projeção parte de zero."
                    : "Com o saldo de hoje, a projeção mostra quanto sobra (ou falta) em cada semana. Leva um minuto."}
                </p>
                {rContas.comSaldo && (
                  <div className="mt-3"><BotaoLink primario href="/gestao/financeiro/contas">{contasAtivas.length ? "Informar saldo" : "Cadastrar conta e saldo"}</BotaoLink></div>
                )}
              </>
            ) : (
              <>
                <p className={`mt-1 text-[2rem] font-semibold tracking-[-0.03em] sm:text-[2.5rem] ${caixa.total < 0 ? "text-[var(--danger)]" : "text-[var(--text-primary)]"}`}>
                  {brl(caixa.total)}
                </p>
                <p className="mt-0.5 text-[.8rem] text-[var(--text-muted)]">
                  {plural(caixa.contas.filter((c) => c.conta.ativo && c.informado).length, "conta", "contas")} · saldo informado desde {dataBR(caixa.desde)} mais as baixas lançadas
                  {caixa.semSaldo > 0 ? ` · ${plural(caixa.semSaldo, "conta sem saldo", "contas sem saldo")}` : ""}
                </p>
                <Link href="/gestao/financeiro/contas" className="mt-2 inline-flex text-[.8rem] font-semibold text-[var(--primary-hover)] underline-offset-2 hover:underline">
                  Ver por conta
                </Link>
              </>
            )}
          </div>
          <dl className="grid grid-cols-3 gap-2 sm:gap-3 lg:w-[58%] lg:shrink-0">
            {proj.periodos.map((p, i) => {
              const dias = (i + 1) * 30;
              return (
                <div key={p.fim} className="min-w-0 rounded-2xl bg-[var(--surface-soft)] p-3 ring-1 ring-[var(--border)] sm:p-4">
                  <dt className="text-[.72rem] font-medium text-[var(--text-muted)]">Em {dias} dias</dt>
                  <dd className={`mt-1 text-[.88rem] font-semibold leading-tight tracking-[-0.01em] [overflow-wrap:anywhere] sm:truncate sm:text-[1.25rem] ${p.saldo < 0 ? "text-[var(--danger)]" : "text-[var(--text-primary)]"}`} title={brl(p.saldo)}>
                    <span className="sm:hidden">{brlCurto(p.saldo)}</span>
                    <span className="hidden sm:inline">{brl0(p.saldo)}</span>
                  </dd>
                  <dd className="mt-0.5 text-[.7rem] text-[var(--text-muted)]">até {curta(p.fim)}</dd>
                </div>
              );
            })}
          </dl>
        </div>
        {negativo && (
          <p role="status" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[.84rem] text-red-800">
            O caixa fica negativo na semana de {negativo}.{" "}
            <Link href={hrefVisao("projecao", { estimativa: comEstimativa ? null : "0" })} className="font-semibold underline underline-offset-2">Ver a projeção por semana</Link>
          </p>
        )}
        {!caixa.informado && (
          <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[.82rem] text-amber-900">
            Sem saldo inicial: os valores acima são o que entra menos o que sai a partir de hoje, partindo de zero.
          </p>
        )}
        <p className="mt-3 text-[.74rem] text-[var(--text-muted)]">
          Projeção com as contas em aberto e as previsões{estimados.length > 0 ? ", mais a estimativa pelo histórico" : ""}. O que já venceu e não foi baixado entra logo no começo.{" "}
          {rTit.gerencial && (
            <Link href={linkEstimativa} scroll={false} className="font-semibold text-[var(--primary-hover)] underline-offset-2 hover:underline">
              {comEstimativa ? "Ver sem a estimativa" : "Incluir a estimativa pelo histórico"}
            </Link>
          )}
        </p>
      </section>

      {/* ─────────────── O mês ─────────────── */}
      <section aria-label="O mês" className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Kpi rotulo={`A pagar até ${curta(fimMes)}`} valor={brl(aPagar.total)} detalhe={plural(aPagar.qtd, "conta", "contas")}
          href={hrefLista({ tipo: "pagar", status: "aberto", base: "venc", de: hoje, ate: fimMes, titulo: `A pagar até ${curta(fimMes)}` })} />
        <Kpi rotulo={`A receber até ${curta(fimMes)}`} valor={brl(aReceber.total)} tom={aReceber.total > 0 ? "verde" : "neutro"} detalhe={plural(aReceber.qtd, "conta", "contas")}
          href={hrefLista({ tipo: "receber", status: "aberto", base: "venc", de: hoje, ate: fimMes, titulo: `A receber até ${curta(fimMes)}` })} />
        <Kpi rotulo="Vencido a pagar" valor={brl(vencPagar.total)} tom={vencPagar.total > 0 ? "perigo" : "neutro"}
          detalhe={vencPagar.qtd ? plural(vencPagar.qtd, "conta atrasada", "contas atrasadas") : "Nada em atraso"}
          href={hrefLista({ tipo: "pagar", status: "aberto", base: "venc", ate: ontem, titulo: "Vencido a pagar" })} />
        <Kpi rotulo="Atrasado a receber" valor={brl(vencReceber.total)} tom={vencReceber.total > 0 ? "alerta" : "neutro"}
          detalhe={vencReceber.qtd ? plural(vencReceber.qtd, "conta para cobrar", "contas para cobrar") : "Nada em atraso"}
          href={hrefLista({ tipo: "receber", status: "aberto", base: "venc", ate: ontem, titulo: "Atrasado a receber" })} />
        <Kpi rotulo={`Pago em ${rotuloMes(hoje)}`} valor={brl(pago.total)}
          detalhe={[plural(pago.qtd, "baixa", "baixas"), vsTexto(pago.total, pagoAntes.total)].filter(Boolean).join(" · ")}
          href={hrefLista({ tipo: "pagar", status: "pago", base: "baixa", de: mtd.atual.inicio, ate: hoje, titulo: `Pago em ${rotuloMes(hoje, true)}` })} />
        <Kpi rotulo={`Recebido em ${rotuloMes(hoje)}`} valor={brl(recebido.total)} tom={recebido.total > 0 ? "verde" : "neutro"}
          detalhe={[plural(recebido.qtd, "baixa", "baixas"), vsTexto(recebido.total, recebidoAntes.total)].filter(Boolean).join(" · ")}
          href={hrefLista({ tipo: "receber", status: "pago", base: "baixa", de: mtd.atual.inicio, ate: hoje, titulo: `Recebido em ${rotuloMes(hoje, true)}` })} />
      </section>

      {/* ─────────────── Caixa mês a mês ─────────────── */}
      <Cartao titulo="Caixa mês a mês" acao={<span className="text-right text-[.74rem] text-[var(--text-muted)]">6 meses realizados · 6 previstos</span>}>
        {nada ? (
          <p className="text-[.85rem] text-[var(--text-muted)]">Nenhuma conta lançada ainda. As notas de compra e os lançamentos aparecem aqui mês a mês.</p>
        ) : (
          <>
            <GraficoFluxo
              pontos={dadosGrafico}
              rotulos={rotulosMes}
              altura={300}
              descricao={`Entradas e saídas por mês, de ${rotuloMes(pontos[0].mes, true)} a ${rotuloMes(pontos[pontos.length - 1].mes, true)}, com o saldo no fim de cada mês. A tabela abaixo tem os mesmos números.`}
            />
            {!caixa.informado && (
              <p className="mt-3 text-[.76rem] text-[var(--text-muted)]">
                Sem saldo inicial, a linha mostra só o acumulado projetado a partir de hoje, partindo de zero.
              </p>
            )}
            <details className="group mt-4">
              <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-full text-[.8rem] font-semibold text-[var(--primary-hover)] focus-visible:outline-2 focus-visible:outline-[var(--primary)] [&::-webkit-details-marker]:hidden">
                <span className="group-open:hidden">Ver os números</span><span className="hidden group-open:inline">Esconder os números</span>
              </summary>
              <div className="-mx-4 mt-3 overflow-x-auto px-4 sm:mx-0 sm:px-0">
                <table className="w-full min-w-[620px] text-left text-[.8rem]">
                  <caption className="sr-only">Caixa mês a mês: realizado, previsto e saldo no fim do mês</caption>
                  <thead>
                    <tr className="text-[.68rem] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                      <th scope="col" className="border-b border-[var(--border)] py-2 pr-3 font-semibold">Mês</th>
                      <th scope="col" className="border-b border-[var(--border)] px-3 py-2 text-right font-semibold">Entrou</th>
                      <th scope="col" className="border-b border-[var(--border)] px-3 py-2 text-right font-semibold">Saiu</th>
                      <th scope="col" className="border-b border-[var(--border)] px-3 py-2 text-right font-semibold">A entrar</th>
                      <th scope="col" className="border-b border-[var(--border)] px-3 py-2 text-right font-semibold">A sair</th>
                      <th scope="col" className="border-b border-[var(--border)] py-2 pl-3 text-right font-semibold">Saldo no fim</th>
                    </tr>
                  </thead>
                  <tbody className="tabular-nums">
                    {pontos.map((p) => {
                      const { inicio, fim } = periodoDoMes(`${p.mes}-01`);
                      const saldoFim = p.saldoRealizado ?? (p.passado ? null : p.saldoProjetado);
                      const cel = (v: number, f: Parameters<typeof hrefLista>[0]) => v > 0
                        ? <Link href={hrefLista(f)} className="underline-offset-2 hover:underline">{brl(v)}</Link>
                        : <span className="text-[var(--text-muted)]">—</span>;
                      return (
                        <tr key={p.mes} className={p.corrente ? "bg-[var(--surface-soft)]" : undefined}>
                          <th scope="row" className="border-b border-[var(--border)] py-2 pr-3 font-medium text-[var(--text-secondary)]">
                            {rotuloMes(p.mes, true)}{p.corrente ? " · agora" : ""}
                          </th>
                          <td className="border-b border-[var(--border)] px-3 py-2 text-right">{cel(p.entradas, { tipo: "receber", status: "pago", base: "baixa", de: inicio, ate: fim, titulo: `Recebido em ${rotuloMes(p.mes, true)}` })}</td>
                          <td className="border-b border-[var(--border)] px-3 py-2 text-right">{cel(p.saidas, { tipo: "pagar", status: "pago", base: "baixa", de: inicio, ate: fim, titulo: `Pago em ${rotuloMes(p.mes, true)}` })}</td>
                          <td className="border-b border-[var(--border)] px-3 py-2 text-right italic text-[var(--text-secondary)]">{p.entradasPrevistas > 0 ? brl(p.entradasPrevistas) : <span className="not-italic text-[var(--text-muted)]">—</span>}</td>
                          <td className="border-b border-[var(--border)] px-3 py-2 text-right italic text-[var(--text-secondary)]">{p.saidasPrevistas > 0 ? brl(p.saidasPrevistas) : <span className="not-italic text-[var(--text-muted)]">—</span>}</td>
                          <td className={`border-b border-[var(--border)] py-2 pl-3 text-right font-semibold ${saldoFim != null && saldoFim < 0 ? "text-[var(--danger)]" : "text-[var(--text-primary)]"}`}>
                            {saldoFim != null ? brl(saldoFim) : <span className="font-normal text-[var(--text-muted)]">—</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-[.74rem] text-[var(--text-muted)]">
                Realizado pela data da baixa. A entrar e a sair: contas em aberto, previsões{estimados.length ? " e estimativa" : ""} pelo vencimento; o atrasado conta no mês atual.
                {caixa.informado ? " Saldo dos meses passados refeito a partir do saldo de hoje e das baixas lançadas." : ""}
              </p>
            </details>
          </>
        )}
      </Cartao>

      {/* ─────────────── Para onde vai o dinheiro + atrasos ─────────────── */}
      {/* grid-cols-1 = minmax(0,1fr): sem ele a coluna única do celular cresce até o
          conteúdo mais largo e a página rola de lado (visto em 390 px, 03/12). */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        <section id="para-onde-vai" aria-labelledby="para-onde-vai-t" className="scroll-mt-24 rounded-3xl border border-[var(--border)] bg-white shadow-[var(--shadow-soft)] lg:col-span-3">
          <div className="flex flex-col gap-3 border-b border-[var(--border)] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <h2 id="para-onde-vai-t" className="text-[.95rem] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">Para onde vai o dinheiro</h2>
            <SeletorPeriodo ativo={periodo} estimativa={comEstimativa} />
          </div>
          <div className="p-4 sm:p-6">
            {!gastos ? (
              <p className="text-[.85rem] text-[var(--text-muted)]">As categorias das contas ainda estão em ativação.</p>
            ) : gastos.total === 0 && gastos.totalAnterior === 0 ? (
              <p className="text-[.85rem] text-[var(--text-muted)]">Nenhuma conta a pagar em {cmp.rotulo}.</p>
            ) : (
              <>
                {/* 04/12/2026: total em destaque + barra de composição (inspiração: custo
                    realizado da Aegro, na forma que o guia de dataviz aprova — barra fina em
                    tons de uma cor, na ordem da lista; nome e valor ficam no texto). */}
                <div className="mb-5">
                  <p className="text-[.78rem] text-[var(--text-secondary)]">
                    Contas a pagar de <span className="font-semibold text-[var(--text-primary)]">{cmp.rotulo}</span>, pagas ou não
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
                    <span className="text-[1.7rem] font-semibold tracking-[-0.02em] tabular-nums text-[var(--text-primary)]">{brl(gastos.total)}</span>
                    <Delta v={variacao(gastos.total, gastos.totalAnterior)} ruimQuandoSobe />
                  </p>
                  <p className="text-[.74rem] text-[var(--text-muted)]">comparado com {cmp.rotuloAnterior} ({brl(gastos.totalAnterior)})</p>
                  <div className="mt-3">
                    <BarraComposicao
                      rotulo={`Composição das contas a pagar de ${cmp.rotulo} por grupo`}
                      partes={[
                        ...gastos.grupos.map((g) => ({ chave: g.grupo, valor: g.valor, titulo: `${g.grupo}: ${brl(g.valor)}` })),
                        ...(gastos.semCategoria ? [{ chave: "sem", valor: gastos.semCategoria.valor, titulo: `Sem categoria: ${brl(gastos.semCategoria.valor)}` }] : []),
                      ]}
                    />
                  </div>
                </div>
                <ul className="space-y-4">
                  {gastos.grupos.map((g, gi) => (
                    <li key={g.grupo}>
                      <Link
                        href={hrefLista({ tipo: "pagar", status: "real", base: "venc", de: cmp.atual.inicio, ate: cmp.atual.fim, grupo: g.grupo, titulo: `${g.grupo} · ${cmp.rotulo}` })}
                        className="block rounded-xl px-2 py-1.5 transition hover:bg-[var(--surface-soft)] focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
                      >
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="inline-flex min-w-0 items-center gap-2">
                            {/* Mesmo tom da parte na barra acima: índice entre as partes com valor. */}
                            {(() => {
                              const positivos = gastos.grupos.filter((x) => x.valor > 0);
                              const i = positivos.findIndex((x) => x.grupo === g.grupo);
                              const n = positivos.length + (gastos.semCategoria && gastos.semCategoria.valor > 0 ? 1 : 0);
                              return <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: i >= 0 ? tomComposicao(i, n) : "transparent", outline: i >= 0 ? undefined : "1px solid var(--border-strong)" }} />;
                            })()}
                            <span className="truncate text-[.88rem] font-semibold text-[var(--text-primary)]">{g.grupo}</span>
                            {gastos.total > 0 && g.valor > 0 && (
                              <span className="shrink-0 text-[.74rem] tabular-nums text-[var(--text-muted)]">{Math.round((g.valor / gastos.total) * 100)}%</span>
                            )}
                          </span>
                          <span className="shrink-0 text-right">
                            <span className="text-[.88rem] font-semibold tabular-nums text-[var(--text-primary)]">{brl(g.valor)}</span>{" "}
                            <Delta v={g.variacao} ruimQuandoSobe />
                          </span>
                        </div>
                        <div className="mt-1.5"><Barra pct={g.valor / maxGrupo} /></div>
                      </Link>
                      <ul className="mt-1 space-y-0.5 pl-3 sm:pl-4">
                        {g.categorias.filter((c) => c.valor > 0 || c.anterior > 0).map((c) => (
                          <li key={c.categoriaId ?? "sem"}>
                            <Link
                              href={hrefLista({ tipo: "pagar", status: "real", base: "venc", de: cmp.atual.inicio, ate: cmp.atual.fim, categoria: c.categoriaId ?? "sem", titulo: `${c.nome} · ${cmp.rotulo}` })}
                              className="flex items-baseline justify-between gap-3 rounded-lg px-2 py-1 text-[.8rem] transition hover:bg-[var(--surface-soft)] focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
                            >
                              <span className="min-w-0 truncate text-[var(--text-secondary)]">{c.nome}</span>
                              <span className="shrink-0 tabular-nums">
                                <span className="text-[var(--text-primary)]">{brl(c.valor)}</span>{" "}
                                {c.variacao != null ? <Delta v={c.variacao} ruimQuandoSobe /> : c.valor > 0 && c.anterior === 0 ? <span className="text-[.72rem] text-[var(--text-muted)]">novo</span> : null}
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                  {gastos.semCategoria && (
                    <li>
                      <Link
                        href={hrefLista({ tipo: "pagar", status: "real", base: "venc", de: cmp.atual.inicio, ate: cmp.atual.fim, categoria: "sem", titulo: `Sem categoria · ${cmp.rotulo}` })}
                        className="block rounded-xl px-2 py-1.5 transition hover:bg-[var(--surface-soft)] focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
                      >
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-[.88rem] font-semibold text-[var(--text-secondary)]">Sem categoria</span>
                          <span className="text-[.88rem] font-semibold tabular-nums text-[var(--text-primary)]">{brl(gastos.semCategoria.valor)}</span>
                        </div>
                        <div className="mt-1.5"><Barra pct={gastos.semCategoria.valor / maxGrupo} tom="claro" /></div>
                        <p className="mt-1 text-[.74rem] text-[var(--text-muted)]">Contas de nota fiscal ou lançadas antes da categoria. Classifique para entrar no grupo certo.</p>
                      </Link>
                    </li>
                  )}
                </ul>
              </>
            )}
          </div>
        </section>

        <Cartao titulo="Atrasos por faixa" className="lg:col-span-2">
          <div className="space-y-6">
            <ListaFaixas faixas={faixas.pagar} tipo="pagar" />
            <ListaFaixas faixas={faixas.receber} tipo="receber" />
          </div>
          <p className="mt-4 text-[.74rem] text-[var(--text-muted)]">Só contas em aberto, por dias desde o vencimento. Toque para ver as contas.</p>
        </Cartao>
      </div>

      {/* ─────────────── Maiores fornecedores e clientes ─────────────── */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <Cartao titulo="Maiores fornecedores" acao={<span className="text-[.74rem] text-[var(--text-muted)]">{cmp.rotulo}</span>}>
          <ListaMaiores r={fornecedores} tipo="pagar" de={cmp.atual.inicio} ate={cmp.atual.fim} rotuloPeriodo={cmp.rotulo} />
        </Cartao>
        <Cartao titulo="Maiores clientes" acao={<span className="text-[.74rem] text-[var(--text-muted)]">{cmp.rotulo}</span>}>
          <ListaMaiores r={clientes} tipo="receber" de={cmp.atual.inicio} ate={cmp.atual.fim} rotuloPeriodo={cmp.rotulo} />
        </Cartao>
      </div>
      <p className="text-[.74rem] text-[var(--text-muted)]">
        Fornecedores e clientes pelo vencimento, contas pagas ou não. Participação sobre o total do período.
        {rTit.truncado ? " Há mais contas do que esta tela lê de uma vez: os totais podem estar incompletos." : ""}
      </p>
    </div>
  );
}
