import type { Metadata } from "next";
import Link from "next/link";
import { contextoGestao, tabelaAusente } from "@/lib/gestao/contexto";
import { atividade } from "@/lib/gestao/atividades";
import { brl, hojeISO, limitesDoMes, mesPorExtenso, num, somaDias } from "@/lib/gestao/format";
import {
  arred, mesDaQuery, resultadoPorCentro, resumoCaixa, toNum, valorDiesel,
  type AbastecimentoRow, type CentroRow, type TituloRow,
} from "@/lib/gestao/resultado";
import { carregarExtrasDoResultado } from "@/lib/gestao/custo-leitura";
import { contarNotasAConferir } from "../estoque/entrada/dados";
import { hrefLista } from "../financeiro/links";
import { Cartao, EmAtivacao, Kpi, Selo, Tabela, Titulo, btnPrimario, btnSecundario, td, th } from "../ui";
import SeletorMes from "./SeletorMes";

export const metadata: Metadata = { title: "Fechamento" };
export const dynamic = "force-dynamic";

type Pendencia = { id: string; texto: string; qtd: number; href: string; acao: string };

/** Erros devolvidos pelas rotas de download (pacote, CSV e "seus dados"). */
const ERROS: Record<string, string> = {
  pacote: "Não foi possível gerar o pacote do mês agora. Tente de novo em instantes.",
  dados: "Não foi possível gerar o arquivo com todos os seus dados agora. Tente de novo em instantes.",
  ativacao: "O módulo ainda está em ativação. Tente em instantes.",
};

export default async function Fechamento({ searchParams }: { searchParams: Promise<{ mes?: string; erro?: string }> }) {
  const sp = await searchParams;
  const erro = sp.erro ? ERROS[sp.erro] : undefined;
  const { supabase, clientId } = await contextoGestao();
  const hoje = hojeISO();
  const mes = mesDaQuery(sp.mes, hoje);
  const periodo = limitesDoMes(mes);
  const mesQuery = mes.slice(0, 7);
  // Vencido no fechamento: venceu antes de hoje e dentro (ou antes) do mês.
  const venceAte = [periodo.fim, somaDias(hoje, -1)].sort()[0];

  const [titulosQ, vencidosQ, semCentroQ, abastQ, centrosQ, notasAConferir] = await Promise.all([
    supabase.from("titulos_financeiros")
      .select("tipo, valor, status, vencimento, data_baixa, valor_baixa, centro_custo_id, natureza, fiscal_invoice_id, fiscal_note_id")
      // aberto/pago (e não "≠ cancelado"): previsão (183) não entra no fechamento.
      .eq("client_id", clientId).in("status", ["aberto", "pago"])
      .or(`and(vencimento.gte.${periodo.inicio},vencimento.lte.${periodo.fim}),and(data_baixa.gte.${periodo.inicio},data_baixa.lte.${periodo.fim})`)
      .limit(5000),
    supabase.from("titulos_financeiros").select("id", { count: "exact", head: true })
      .eq("client_id", clientId).eq("status", "aberto").lte("vencimento", venceAte),
    supabase.from("titulos_financeiros").select("id", { count: "exact", head: true })
      .eq("client_id", clientId).in("status", ["aberto", "pago"]).is("centro_custo_id", null)
      .gte("vencimento", periodo.inicio).lte("vencimento", periodo.fim),
    supabase.from("abastecimentos").select("id, data, litros, preco_litro, centro_custo_id")
      .eq("client_id", clientId).gte("data", periodo.inicio).lte("data", periodo.fim).limit(5000),
    supabase.from("centros_custo").select("id, nome, tipo, atividade, cultura, safra, area_ha, cabecas")
      .eq("client_id", clientId).eq("ativo", true).order("nome"),
    // Mesmo critério e mesmo número do Início e do Estoque (notaAConferir).
    contarNotasAConferir(supabase, clientId, hoje),
  ]);

  if (tabelaAusente(titulosQ.error) && tabelaAusente(abastQ.error)) {
    return (
      <div>
        <Titulo titulo="Fechamento" subtitulo="Confira o mês e leve o pacote ao contador" />
        <EmAtivacao modulo="Fechamento" />
      </div>
    );
  }

  const titulos = (titulosQ.error ? [] : titulosQ.data ?? []) as unknown as TituloRow[];
  const centros = (centrosQ.error ? [] : centrosQ.data ?? []) as unknown as CentroRow[];
  const cont = (q: { error: unknown; count: number | null }) => (q.error ? 0 : q.count ?? 0);

  // Mesma regra do Resultado e das Atividades: consumo do estoque, diesel pelo custo do tanque,
  // e a parte da nota que entrou no estoque fora do custo da compra.
  const extras = await carregarExtrasDoResultado(
    supabase, clientId, periodo, titulos,
    (abastQ.error ? [] : abastQ.data ?? []) as unknown as Array<AbastecimentoRow & { id: string }>,
  );
  const abast = extras.abastecimentos;
  const caixa = resumoCaixa(titulos, periodo);
  const r = resultadoPorCentro(centros, titulos, abast, periodo, { consumos: extras.consumos, partesNotas: extras.partesNotas });
  const litros = abast.reduce((s, a) => s + toNum(a.litros), 0);
  const dieselReais = arred(abast.reduce((s, a) => s + valorDiesel(a), 0));

  const pendencias: Pendencia[] = [
    { id: "venc", texto: "Contas vencidas sem baixa", qtd: cont(vencidosQ), href: "/gestao/financeiro?tipo=pagar&visao=vencidos", acao: "Dar baixa" },
    // Abre só as contas do mês sem centro, cada uma com o "Classificar" (categoria + centro).
    {
      id: "tsc", texto: "Contas sem centro de custo", qtd: cont(semCentroQ), acao: "Classificar",
      href: hrefLista({ status: "real", base: "venc", de: periodo.inicio, ate: periodo.fim, centro: "sem", titulo: `Contas sem centro de custo · ${mesPorExtenso(mes)}` }),
    },
    { id: "asc", texto: "Abastecimentos sem centro de custo", qtd: abast.filter((a) => !a.centro_custo_id).length, href: "/gestao/maquinas", acao: "Classificar" },
    { id: "nf", texto: "Notas a conferir", qtd: notasAConferir.total, href: notasAConferir.href, acao: "Conferir" },
  ];
  const total = pendencias.reduce((s, p) => s + p.qtd, 0);

  const comMovimento = r.linhas.filter((l) => l.custo > 0 || l.receita > 0);

  return (
    <div>
      <Titulo
        titulo="Fechamento"
        subtitulo="Resolva as pendências, confira os totais e leve o pacote ao contador."
        acao={
          <a href={`/gestao/fechamento/pacote?mes=${mesQuery}`} className={btnPrimario}>
            Baixar pacote do contador
          </a>
        }
      />

      {erro && (
        <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[.85rem] text-red-700">{erro}</p>
      )}

      <SeletorMes caminho="/gestao/fechamento" mes={mes} id="mes-fechamento" />

      <Cartao
        titulo="Pendências"
        acao={total === 0 ? <Selo tom="verde">Pronto para fechar</Selo> : <Selo tom="alerta">{total} a resolver</Selo>}
        className="mb-6"
      >
        <ul className="divide-y divide-[var(--border)]">
          {pendencias.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  aria-hidden
                  className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[.75rem] font-semibold ${
                    p.qtd === 0 ? "bg-[var(--primary-soft)] text-[var(--primary-hover)]" : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {p.qtd === 0 ? "✓" : p.qtd > 99 ? "99+" : p.qtd}
                </span>
                <p className="min-w-0 text-[.9rem] text-[var(--text-primary)]">
                  {p.texto}
                  <span className="sr-only">: {p.qtd === 0 ? "nenhuma" : p.qtd}</span>
                </p>
              </div>
              {p.qtd > 0 && (
                <Link href={p.href} className={`${btnSecundario} shrink-0 !px-3 !py-2`}>{p.acao}</Link>
              )}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[.75rem] text-[var(--text-muted)]">
          Contas vencidas contam até hoje, inclusive de meses anteriores.
        </p>
      </Cartao>

      <section aria-labelledby="totais" className="mb-6">
        <h2 id="totais" className="mb-3 text-[.95rem] font-semibold text-[var(--text-primary)]">
          Totais de {mesPorExtenso(mes)}
        </h2>
        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
          <Kpi rotulo="Pago" valor={brl(caixa.saidas)} detalhe="Contas pagas no mês" />
          <Kpi rotulo="Recebido" valor={brl(caixa.entradas)} detalhe="Contas recebidas no mês" />
          <Kpi rotulo="Saldo" valor={brl(caixa.saldo)} tom={caixa.saldo < 0 ? "perigo" : "verde"} />
          <Kpi rotulo="Diesel" valor={brl(dieselReais)} detalhe={`${num(litros)} L abastecidos`} />
        </div>
      </section>

      <Cartao titulo="Resultado por centro" className="mb-6">
        {comMovimento.length === 0 && r.semCentro.custo === 0 && r.semCentro.receita === 0 && r.ajustes === 0 ? (
          <p className="py-2 text-[.9rem] text-[var(--text-muted)]">Sem movimento por centro neste mês.</p>
        ) : (
          <Tabela>
            <thead>
              <tr>
                <th className={th} scope="col">Centro</th>
                <th className={`${th} text-right`} scope="col">Custo</th>
                <th className={`${th} text-right`} scope="col">Receita</th>
                <th className={`${th} text-right`} scope="col">Margem</th>
              </tr>
            </thead>
            <tbody>
              {comMovimento.map((l) => (
                <tr key={l.centro.id}>
                  <td className={td}>
                    <span className="block font-medium">{l.centro.nome}</span>
                    <span className="block text-[.75rem] text-[var(--text-muted)]">{atividade(l.centro.atividade).nome}</span>
                  </td>
                  <td className={`${td} text-right tabular-nums`}>{brl(l.custo)}</td>
                  <td className={`${td} text-right tabular-nums`}>{brl(l.receita)}</td>
                  <td className={`${td} text-right font-semibold tabular-nums ${l.margem < 0 ? "text-[var(--danger)]" : ""}`}>{brl(l.margem)}</td>
                </tr>
              ))}
              {(r.semCentro.custo > 0 || r.semCentro.receita > 0) && (
                <tr>
                  <td className={`${td} italic text-[var(--text-secondary)]`}>Sem centro de custo</td>
                  <td className={`${td} text-right tabular-nums`}>{brl(r.semCentro.custo)}</td>
                  <td className={`${td} text-right tabular-nums`}>{brl(r.semCentro.receita)}</td>
                  <td className={`${td} text-right tabular-nums`}>{brl(r.semCentro.receita - r.semCentro.custo)}</td>
                </tr>
              )}
              {r.ajustes > 0 && (
                <tr>
                  <td className={td}>
                    <span className="block font-medium">Perdas e ajustes do estoque</span>
                    <span className="block text-[.75rem] text-[var(--text-muted)]">Conferência do tanque e contagens</span>
                  </td>
                  <td className={`${td} text-right tabular-nums`}>{brl(r.ajustes)}</td>
                  <td className={`${td} text-right tabular-nums`}>{brl(0)}</td>
                  <td className={`${td} text-right font-semibold tabular-nums text-[var(--danger)]`}>{brl(-r.ajustes)}</td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-[var(--border-strong)]">
                <th className={`${td} text-left font-semibold`} scope="row">Total do mês</th>
                <td className={`${td} text-right font-semibold tabular-nums`}>{brl(r.total.custo)}</td>
                <td className={`${td} text-right font-semibold tabular-nums`}>{brl(r.total.receita)}</td>
                <td className={`${td} text-right font-semibold tabular-nums ${r.total.margem < 0 ? "text-[var(--danger)]" : ""}`}>{brl(r.total.margem)}</td>
              </tr>
            </tfoot>
          </Tabela>
        )}
        <p className="mt-3 text-[.75rem] text-[var(--text-muted)]">
          Contas pelo vencimento no mês, mais o que saiu do estoque e o diesel abastecido (pelo custo do tanque). Compra que entrou
          no estoque vira custo na saída, não na compra. É a mesma conta das Atividades e do Resultado.
        </p>
      </Cartao>

      <Cartao titulo="Para o contador" className="mb-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <a href={`/gestao/fechamento/pacote?mes=${mesQuery}`} className={btnSecundario}>
            Planilha do mês (Excel)
          </a>
          <a href={`/gestao/fechamento/exportar?mes=${mesQuery}`} className={btnSecundario}>
            Contas e diesel em CSV
          </a>
          <span className={`${btnSecundario} cursor-default opacity-60`} aria-disabled="true">
            Livro caixa e IR rural · em preparação
          </span>
        </div>
        <p className="mt-3 text-[.78rem] text-[var(--text-muted)]">
          A planilha separa o mês em abas: pagamentos e recebimentos pela data da baixa (com CPF/CNPJ, nota, parcela,
          forma, conta e centro), contas em aberto, notas do mês, diesel por máquina e um resumo com totais em fórmula.
          O CSV traz contas e abastecimentos com “;” e vírgula decimal.
        </p>
      </Cartao>

      <Cartao titulo="Seus dados são seus">
        <p className="text-[.9rem] text-[var(--text-primary)]">
          Baixe tudo quando quiser: centros de custo, contas a pagar e receber, contas bancárias, máquinas,
          abastecimentos e notas com itens.
        </p>
        <p className="mt-1 text-[.78rem] text-[var(--text-muted)]">
          Um arquivo .zip com uma planilha CSV por assunto, o XML de cada nota e um LEIAME explicando cada coluna.
          Abre no Excel; serve para guardar, levar ao contador ou usar em outro sistema.
        </p>
        <div className="mt-4">
          <a href="/gestao/fechamento/meus-dados" className={btnSecundario}>
            Baixar todos os meus dados
          </a>
        </div>
      </Cartao>
    </div>
  );
}
