import Link from "next/link";
import type { GestaoContexto } from "@/lib/gestao/contexto";
import { ATIVIDADES } from "@/lib/gestao/atividades";
import { diasEntre } from "@/lib/gestao/format";
import { inicioDoMes, periodoDoMes, rotuloMes } from "@/lib/gestao/caixa-projecao";
import { montarDemonstrativo, periodoDosMeses, type Drill, type LinhaDemo, type Regime } from "@/lib/gestao/demonstrativo";
import { carregarPartesDasNotas, idsDeNota } from "@/lib/gestao/custo-leitura";
import { EmAtivacao, Vazio, btnSecundario, campo } from "../ui";
import { carregarCategorias } from "./dados";
import { carregarCentrosFin, carregarConsumo, carregarTitulosFin } from "./dados-painel";
import { hrefLista } from "./links";
import { GraficoResultadoMensal, type PontoResultado } from "../graficos-gestao";
import { OPCOES_MESES, lerFiltroResultado, lerParametrosResultado, type BuscaResultado } from "./resultado-parametros";

/** Resultado gerencial mês a mês (Financeiro 2.0). Valores calculados no servidor. */

const NUM0 = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const PCT1 = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1, minimumFractionDigits: 1 });

function qs(p: { regime: Regime; n: number; ate: string; filtro: string }, hojeMes: string): string {
  const sp = new URLSearchParams({ visao: "resultado" });
  if (p.regime !== "competencia") sp.set("regime", p.regime);
  if (p.n !== 6) sp.set("meses", String(p.n));
  if (p.ate !== hojeMes) sp.set("ate", p.ate);
  if (p.filtro) sp.set("filtro", p.filtro);
  return sp.toString();
}

function Segmento({ itens }: { itens: Array<{ rotulo: string; href: string; ativo: boolean }> }) {
  return (
    <nav className="flex gap-1 rounded-full bg-black/5 p-1">
      {itens.map((i) => (
        <Link
          key={i.rotulo} href={i.href} aria-current={i.ativo ? "page" : undefined} scroll={false}
          className={`whitespace-nowrap rounded-full px-3 py-1.5 text-[.78rem] font-semibold transition focus-visible:outline-2 focus-visible:outline-[var(--primary)] ${
            i.ativo ? "bg-white text-[var(--primary-hover)] shadow-[var(--shadow-soft)]" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          {i.rotulo}
        </Link>
      ))}
    </nav>
  );
}

export async function VisaoResultado({ ctx, hoje, sp }: {
  ctx: Pick<GestaoContexto, "supabase" | "clientId">; hoje: string; sp: BuscaResultado;
}) {
  const { supabase, clientId } = ctx;
  const { regime, n, ate, meses } = lerParametrosResultado(sp, hoje);
  const periodo = periodoDosMeses(meses);
  const hojeMes = hoje.slice(0, 7);

  const [rTit, rCats, consumo, centros] = await Promise.all([
    carregarTitulosFin(supabase, clientId, periodo.inicio),
    carregarCategorias(supabase, clientId),
    carregarConsumo(supabase, clientId, periodo.inicio, periodo.fim),
    carregarCentrosFin(supabase, clientId),
  ]);
  if (rTit.erro === "ausente") return <EmAtivacao modulo="Resultado" />;
  if (rTit.erro) return <Vazio titulo="Não foi possível montar o resultado" texto="Atualize a página em instantes. Se persistir, avise o suporte." />;

  const filtro = lerFiltroResultado(sp.filtro, centros);
  const idsCentros = filtro.centro ? new Set([filtro.centro]) : filtro.atividade
    ? new Set(centros.filter((c) => c.atividade === filtro.atividade).map((c) => c.id)) : null;

  // Conta de nota cujo item entrou no estoque: essa parte sai do custo (vira custo no consumo).
  const partesNotas = await carregarPartesDasNotas(supabase, clientId, idsDeNota(rTit.linhas));
  const demo = montarDemonstrativo({
    titulos: rTit.linhas, categorias: rCats.categorias, consumos: consumo.consumos, diesel: consumo.diesel,
    meses, regime, centros: idsCentros, partesNotas,
  });

  const estado = { regime, n, ate, filtro: filtro.codigo };
  const href = (patch: Partial<typeof estado>) => `/gestao/financeiro?${qs({ ...estado, ...patch }, hojeMes)}`;
  const aqui = href({});
  const planilha = `/gestao/financeiro/resultado/planilha?${qs(estado, hojeMes).replace(/^visao=resultado&?/, "")}`;
  const mesAnterior = inicioDoMes(`${ate}-01`, -1).slice(0, 7);
  const mesSeguinte = inicioDoMes(`${ate}-01`, 1).slice(0, 7);

  const hrefDrill = (d: Drill, de: string, fim: string, titulo: string): string | null => {
    if (d.fonte === "titulos") {
      return hrefLista({
        tipo: d.tipo, status: regime === "caixa" ? "pago" : "real", base: regime === "caixa" ? "baixa" : "venc", de, ate: fim,
        categoria: d.categoria, grupo: d.grupo, natureza: d.natureza, centro: filtro.centro, atividade: filtro.atividade, titulo, volta: aqui,
      });
    }
    if (d.fonte === "estoque") {
      const dias = diasEntre(de, hoje);
      return `/gestao/estoque/movimentacoes?tipo=saidas&dias=${dias <= 30 ? 30 : dias <= 90 ? 90 : 365}`;
    }
    return "/gestao/maquinas";
  };

  const celula = (l: LinhaDemo, v: number, de: string, fim: string, quando: string) => {
    const texto = v === 0 ? "—" : NUM0.format(v);
    const negativo = v < 0 && (l.tipo === "resultado");
    const classe = `${v === 0 ? "text-[var(--text-muted)]" : negativo ? "text-[var(--danger)]" : ""}`;
    const destino = v !== 0 && l.drill ? hrefDrill(l.drill, de, fim, `${l.rotulo} · ${quando}`) : null;
    return destino
      ? <Link href={destino} className={`rounded underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-[var(--primary)] ${classe}`}>{texto}</Link>
      : <span className={classe}>{texto}</span>;
  };

  const estiloLinha = (l: LinhaDemo) => {
    if (l.tipo === "resultado") return { tr: "bg-[var(--primary-soft)]/50", th: "bg-[#f1f7ec] font-semibold text-[var(--text-primary)]", td: "font-semibold border-t border-[var(--border-strong)]" };
    if (l.tipo === "secao") return { tr: "", th: "bg-white font-semibold text-[var(--text-primary)] pt-4", td: "font-semibold pt-4" };
    if (l.tipo === "grupo") return { tr: "", th: "bg-white font-medium text-[var(--text-primary)] pl-4", td: "font-medium" };
    if (l.tipo === "memoria") return { tr: "", th: "bg-white italic text-[var(--text-muted)] pt-4", td: "italic text-[var(--text-muted)] pt-4" };
    return { tr: "", th: "bg-white text-[var(--text-secondary)] pl-8", td: "text-[var(--text-secondary)]" };
  };

  const opcoesFiltro = (
    <>
      <option value="">Todos os centros</option>
      <optgroup label="Atividade">
        {ATIVIDADES.filter((a) => centros.some((c) => c.atividade === a.codigo)).map((a) => <option key={a.codigo} value={`a:${a.codigo}`}>{a.nome}</option>)}
      </optgroup>
      {centros.length > 0 && (
        <optgroup label="Centro de custo">
          {centros.map((c) => <option key={c.id} value={`c:${c.id}`}>{c.nome}{c.ativo ? "" : " (inativo)"}</option>)}
        </optgroup>
      )}
    </>
  );

  return (
    <div className="space-y-5">
      {/* Controles */}
      <div className="flex flex-col gap-3 rounded-3xl border border-[var(--border)] bg-white p-4 shadow-[var(--shadow-soft)] sm:p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Segmento itens={[
            { rotulo: "Competência", href: href({ regime: "competencia" }), ativo: regime === "competencia" },
            { rotulo: "Caixa", href: href({ regime: "caixa" }), ativo: regime === "caixa" },
          ]} />
          <Segmento itens={OPCOES_MESES.map((m) => ({ rotulo: `${m} meses`, href: href({ n: m }), ativo: n === m }))} />
          <nav aria-label="Mês final" className="flex items-center gap-1">
            <Link href={href({ ate: mesAnterior })} scroll={false} aria-label="Mês anterior" className="rounded-full px-2.5 py-1.5 text-[.9rem] text-[var(--text-secondary)] hover:bg-black/5">‹</Link>
            <span className="min-w-[96px] text-center text-[.8rem] font-semibold text-[var(--text-primary)]">até {rotuloMes(ate, true)}</span>
            {ate < hojeMes
              ? <Link href={href({ ate: mesSeguinte })} scroll={false} aria-label="Mês seguinte" className="rounded-full px-2.5 py-1.5 text-[.9rem] text-[var(--text-secondary)] hover:bg-black/5">›</Link>
              : <span aria-hidden className="px-2.5 py-1.5 text-[.9rem] text-[var(--text-muted)] opacity-40">›</span>}
          </nav>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <form method="get" className="flex items-center gap-2">
            <input type="hidden" name="visao" value="resultado" />
            {regime !== "competencia" && <input type="hidden" name="regime" value={regime} />}
            {n !== 6 && <input type="hidden" name="meses" value={String(n)} />}
            {ate !== hojeMes && <input type="hidden" name="ate" value={ate} />}
            <label htmlFor="r-filtro" className="sr-only">Centro de custo ou atividade</label>
            <select id="r-filtro" name="filtro" defaultValue={filtro.codigo} className={`${campo} w-auto max-w-[220px] py-2 text-[.82rem]`}>
              {opcoesFiltro}
            </select>
            <button type="submit" className={`${btnSecundario} px-3 py-2 text-[.8rem]`}>Filtrar</button>
          </form>
          <a href={planilha} className={`${btnSecundario} px-3 py-2 text-[.8rem]`} download>Baixar planilha</a>
        </div>
      </div>

      {demo.vazio ? (
        <Vazio
          titulo={`Nada lançado de ${rotuloMes(meses[0], true)} a ${rotuloMes(meses[meses.length - 1], true)}`}
          texto={filtro.codigo ? "Neste filtro não há contas, consumo nem diesel. Tente todos os centros." : regime === "caixa" ? "Nenhuma conta foi paga ou recebida no período. Veja em competência." : "Lance contas ou envie notas para o resultado aparecer."}
        />
      ) : (
        <section aria-labelledby="dre-titulo" className="rounded-3xl border border-[var(--border)] bg-white shadow-[var(--shadow-soft)]">
          <div className="flex flex-col gap-1 border-b border-[var(--border)] px-4 py-4 sm:flex-row sm:items-baseline sm:justify-between sm:px-6">
            <h2 id="dre-titulo" className="text-[.95rem] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
              Resultado {regime === "caixa" ? "pelo caixa" : "por competência"} · {rotuloMes(meses[0], true)} a {rotuloMes(meses[meses.length - 1], true)}
            </h2>
            <p className="text-[.76rem] text-[var(--text-muted)]">{filtro.rotulo} · valores em R$ · toque num número para ver as contas</p>
          </div>
          {/* 04/12/2026: receita × custo × resultado mês a mês, um eixo só, antes da tabela. */}
          {(() => {
            const linha = (id: string) => demo.linhas.find((l) => l.id === id);
            const rec = linha("receitas"), cus = linha("custos"), res = linha("resultado-operacional");
            if (!rec || !cus || !res) return null;
            const pontos: PontoResultado[] = meses.map((m, i) => ({
              chave: m, rotulo: rotuloMes(m), titulo: `${rotuloMes(m, true)}${m === hojeMes ? " · mês em curso" : ""}`,
              receita: rec.valores[i] ?? 0, custo: cus.valores[i] ?? 0, resultado: res.valores[i] ?? 0,
            }));
            return (
              <div className="border-b border-[var(--border)] px-4 py-5 sm:px-6">
                <GraficoResultadoMensal
                  pontos={pontos}
                  descricao={`Receita, custo e resultado operacional de ${rotuloMes(meses[0], true)} a ${rotuloMes(meses[meses.length - 1], true)}. Os números estão na tabela abaixo.`}
                />
              </div>
            );
          })()}
          <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-0 text-[.8rem] tabular-nums" style={{ minWidth: 220 + 92 * (meses.length + 2) }}>
              <caption className="sr-only">Resultado gerencial mês a mês, com total e percentual da receita</caption>
              <thead>
                <tr className="text-[.68rem] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  <th scope="col" className="sticky left-0 z-10 border-b border-[var(--border)] bg-white px-4 py-2.5 text-left font-semibold sm:px-6">Linha</th>
                  {meses.map((m) => (
                    <th key={m} scope="col" className={`border-b border-[var(--border)] px-3 py-2.5 text-right font-semibold ${m === hojeMes ? "text-[var(--text-secondary)]" : ""}`}>
                      {rotuloMes(m, true)}{m === hojeMes ? "*" : ""}
                    </th>
                  ))}
                  <th scope="col" className="border-b border-[var(--border)] px-3 py-2.5 text-right font-semibold">Total</th>
                  <th scope="col" className="border-b border-[var(--border)] px-3 py-2.5 pr-4 text-right font-semibold sm:pr-6">% receita</th>
                </tr>
              </thead>
              <tbody>
                {demo.linhas.map((l) => {
                  const e = estiloLinha(l);
                  return (
                    <tr key={l.id} className={e.tr}>
                      <th scope="row" className={`sticky left-0 z-10 min-w-[140px] max-w-[160px] border-b border-[var(--border)] px-4 py-2 text-left sm:max-w-[280px] sm:px-6 ${e.th}`}>
                        <span className="flex items-baseline gap-2">
                          {l.codigo && <span className="shrink-0 text-[.72rem] font-normal tabular-nums text-[var(--text-muted)]">{l.codigo}</span>}
                          <span className="[overflow-wrap:anywhere]">{l.tipo === "resultado" ? `= ${l.rotulo}` : l.rotulo}</span>
                        </span>
                      </th>
                      {l.valores.map((v, i) => {
                        const p = periodoDoMes(`${meses[i]}-01`);
                        return (
                          <td key={meses[i]} className={`border-b border-[var(--border)] px-3 py-2 text-right ${e.td}`}>
                            {celula(l, v, p.inicio, p.fim, rotuloMes(meses[i], true))}
                          </td>
                        );
                      })}
                      <td className={`border-b border-[var(--border)] px-3 py-2 text-right ${e.td} font-semibold`}>
                        {celula(l, l.total, periodo.inicio, periodo.fim, `${rotuloMes(meses[0], true)} a ${rotuloMes(meses[meses.length - 1], true)}`)}
                      </td>
                      <td className={`border-b border-[var(--border)] px-3 py-2 pr-4 text-right sm:pr-6 ${l.tipo === "memoria" ? "" : "text-[var(--text-muted)]"}`}>
                        {l.tipo === "memoria" || l.pctReceita == null || l.total === 0 ? "" : `${PCT1.format(l.pctReceita * 100)}%`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="space-y-1 px-4 py-4 text-[.75rem] text-[var(--text-muted)] sm:px-6">
            <p>
              {regime === "caixa"
                ? "Caixa: contas pelo dia em que foram pagas ou recebidas, pelo valor baixado. "
                : "Competência: contas pelo vencimento, pagas ou não. "}
              Previsões e contas canceladas não entram.
            </p>
            <p>
              Compra para o estoque não é custo: o custo entra quando o item é usado (consumo do estoque, pelo custo médio) e o diesel
              quando é abastecido, nos dois regimes pela data do uso. Na conta de uma nota, a parte que entrou no estoque vai para a
              linha de memória; a parte em aplicação direta (máquina ou centro) é custo na compra.
            </p>
            <p>Ao abrir a lista de uma linha, a conta de nota aparece pelo valor cheio; a parte que foi para o estoque está na memória.</p>
            {meses.includes(hojeMes) && <p>* Mês em andamento.</p>}
            {filtro.codigo && <p>Com filtro, só entra o que tem centro de custo dentro dele; o que não tem centro fica de fora.</p>}
            {(consumo.semEstoque || consumo.semFrota) && <p>Consumo do estoque ou diesel indisponível agora: essas linhas podem estar faltando.</p>}
            {rTit.truncado && <p>Há mais contas do que esta tela lê de uma vez: os totais podem estar incompletos.</p>}
          </div>
        </section>
      )}
    </div>
  );
}
