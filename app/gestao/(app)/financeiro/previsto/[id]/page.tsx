import Link from "next/link";
import { contextoGestao, recursoAusente } from "@/lib/gestao/contexto";
import { brl, dataBR } from "@/lib/gestao/format";
import { documentoLimpo, normalizarNome } from "@/lib/gestao/financeiro-visoes";
import { Cartao, EmAtivacao, Selo, Titulo, Vazio, btnPrimario, btnSecundario, campo, rotuloCampo } from "../../../ui";
import { listarNotas, type NotaUnificada } from "../../../notas/dados";
import { cancelarPrevisto, oficializarPrevisto } from "../../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Previsão" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ERROS: Record<string, string> = {
  valor: "Informe o valor real, maior que zero.",
  data: "Informe uma data de vencimento válida.",
  nota: "Escolha uma nota desta conta.",
  "nota-rejeitada": "Essa nota foi rejeitada ou arquivada: escolha outra.",
  "nota-parcela": "Essa nota já tem uma conta sem número de parcela. Oficialize pelo valor.",
  ativacao: "O módulo ainda está em ativação. Tente em instantes.",
  falha: "Não foi possível salvar agora. Tente de novo.",
};

type Previsto = {
  id: string; tipo: string; descricao: string; contraparte_nome: string | null; contraparte_doc: string | null;
  valor: number | string; vencimento: string; status: string; categoria_id: string | null; recorrencia_id: string | null;
  categorias_gerenciais: { nome: string } | Array<{ nome: string }> | null;
};

function rotuloNota(n: NotaUnificada): string {
  return [
    n.numero ? `NF-e ${n.numero}` : "Nota sem número",
    n.emitente,
    n.data ? dataBR(n.data) : null,
    n.valor != null ? brl(n.valor) : null,
  ].filter(Boolean).join(" · ");
}

export default async function PrevistoPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ voltar?: string; erro?: string }>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const voltar = sp.voltar && sp.voltar.startsWith("/gestao/financeiro") && !sp.voltar.startsWith("//") ? sp.voltar : "/gestao/financeiro";
  const linkVoltar = <Link href={voltar} className="text-[.85rem] font-semibold text-[var(--primary)] hover:underline">Voltar</Link>;
  const ctx = await contextoGestao();

  if (!UUID.test(id)) {
    return (<><Titulo titulo="Previsão" acao={linkVoltar} /><Vazio titulo="Previsão não encontrada" texto="Volte para as contas e tente de novo." /></>);
  }

  const { data, error } = await ctx.supabase.from("titulos_financeiros")
    .select("id, tipo, descricao, contraparte_nome, contraparte_doc, valor, vencimento, status, categoria_id, recorrencia_id, categorias_gerenciais(nome)")
    .eq("id", id).eq("client_id", ctx.clientId).maybeSingle();
  if (error && recursoAusente(error)) {
    return (<><Titulo titulo="Previsão" acao={linkVoltar} /><EmAtivacao modulo="Lançamentos previstos" /></>);
  }
  const t = data as unknown as Previsto | null;
  if (error || !t || t.status !== "previsto") {
    if (error) console.error("[gestao/financeiro/previsto]", error.code, error.message);
    return (
      <>
        <Titulo titulo="Previsão" acao={linkVoltar} />
        <Vazio
          titulo={t ? "Esta previsão já foi resolvida" : "Previsão não encontrada"}
          texto={t ? "Ela já foi oficializada ou cancelada. A conta, se houver, está na lista." : "Volte para as contas e tente de novo."}
          acao={<Link href={voltar} className={btnSecundario}>Ver contas</Link>}
        />
      </>
    );
  }

  const cat = Array.isArray(t.categorias_gerenciais) ? t.categorias_gerenciais[0] : t.categorias_gerenciais;
  const ehPagar = t.tipo === "pagar";
  const valorTexto = Number(t.valor).toFixed(2).replace(".", ",");

  const [notas, serie] = await Promise.all([
    listarNotas(ctx.supabase, ctx.clientId, 150),
    t.recorrencia_id
      ? ctx.supabase.from("titulos_financeiros").select("id", { count: "exact", head: true })
        .eq("client_id", ctx.clientId).eq("recorrencia_id", t.recorrencia_id).eq("status", "previsto").gte("vencimento", t.vencimento)
      : Promise.resolve({ count: 0, error: null }),
  ]);
  const nSerie = serie.error ? 0 : serie.count ?? 0;

  // Notas que podem ser desta previsão: mesmo CNPJ ou mesmo nome primeiro.
  const docAlvo = documentoLimpo(t.contraparte_doc);
  const nomeAlvo = normalizarNome(t.contraparte_nome);
  const validas = notas.notas.filter((n) => n.statusRotulo !== "Rejeitada" && n.statusRotulo !== "Arquivada");
  const doFornecedor = (n: NotaUnificada) =>
    (docAlvo && documentoLimpo(n.emitenteCnpj) === docAlvo) || (nomeAlvo && normalizarNome(n.emitente) === nomeAlvo);
  const sugeridas = validas.filter(doFornecedor).slice(0, 20);
  const outras = validas.filter((n) => !doFornecedor(n)).slice(0, 60);
  const erro = sp.erro ? ERROS[sp.erro] : undefined;

  return (
    <>
      <Titulo titulo="Previsão" subtitulo="Chegou a conta ou a nota? Oficialize. Não vai acontecer? Cancele." acao={linkVoltar} />
      <div className="max-w-2xl space-y-5">
        {erro && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[.85rem] text-red-700">{erro}</p>}

        <Cartao>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="text-[1rem] font-semibold text-[var(--text-primary)] [overflow-wrap:anywhere]">
                {t.contraparte_nome || (ehPagar ? "Fornecedor não informado" : "Cliente não informado")}
              </p>
              <p className="mt-0.5 text-[.88rem] text-[var(--text-secondary)] [overflow-wrap:anywhere]">{t.descricao}</p>
              <p className="mt-1.5 flex flex-wrap items-center gap-2 text-[.78rem] text-[var(--text-muted)]">
                <span>{ehPagar ? "A pagar" : "A receber"} · previsto para {dataBR(t.vencimento)}</span>
                {cat?.nome && <span>· {cat.nome}</span>}
                <Selo tom="alerta">Previsão</Selo>
                {t.recorrencia_id && <Selo>Todo mês</Selo>}
              </p>
            </div>
            <p className="shrink-0 text-[1.2rem] font-semibold tabular-nums text-[var(--text-secondary)]">{brl(t.valor)}</p>
          </div>
        </Cartao>

        <Cartao titulo={ehPagar ? "Chegou a conta" : "Confirmado o recebimento"}>
          <p className="mb-4 text-[.85rem] text-[var(--text-secondary)]">
            Vira conta em aberto com o valor e o vencimento reais. Depois é só dar baixa quando {ehPagar ? "pagar" : "receber"}.
          </p>
          <form action={oficializarPrevisto} className="space-y-4">
            <input type="hidden" name="id" value={t.id} />
            <input type="hidden" name="voltar" value={voltar} />
            <input type="hidden" name="modo" value="valor" />
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="of-valor" className={rotuloCampo}>Valor real (R$)</label>
                <input id="of-valor" name="valor" required inputMode="decimal" autoComplete="off" defaultValue={valorTexto} className={campo} />
              </div>
              <div>
                <label htmlFor="of-venc" className={rotuloCampo}>Vencimento</label>
                <input id="of-venc" name="vencimento" type="date" required defaultValue={t.vencimento} className={campo} />
              </div>
            </div>
            <button type="submit" className={`${btnPrimario} w-full sm:w-auto`}><span className="text-[.85rem]">Oficializar</span></button>
          </form>
        </Cartao>

        <Cartao titulo="Chegou a nota fiscal">
          <p className="mb-4 text-[.85rem] text-[var(--text-secondary)]">
            Se a nota já gerou as contas dela, esta previsão sai da projeção e as contas da nota ficam com a categoria e o centro desta
            previsão. Se a nota ainda não tem conta, esta previsão vira a conta da nota.
          </p>
          {notas.ausente || validas.length === 0 ? (
            <p className="text-[.85rem] text-[var(--text-muted)]">
              Nenhuma nota nesta conta ainda. <Link href="/gestao/notas" className="font-semibold text-[var(--primary-hover)] underline-offset-2 hover:underline">Enviar nota</Link>
            </p>
          ) : (
            <form action={oficializarPrevisto} className="space-y-4">
              <input type="hidden" name="id" value={t.id} />
              <input type="hidden" name="voltar" value={voltar} />
              <input type="hidden" name="modo" value="nota" />
              <div>
                <label htmlFor="of-nota" className={rotuloCampo}>Nota</label>
                <select id="of-nota" name="nota" required defaultValue="" className={campo}>
                  <option value="" disabled>Escolha a nota</option>
                  {sugeridas.length > 0 && (
                    <optgroup label="Do mesmo fornecedor">
                      {sugeridas.map((n) => <option key={n.id} value={n.id}>{rotuloNota(n)}</option>)}
                    </optgroup>
                  )}
                  <optgroup label={sugeridas.length > 0 ? "Outras notas recentes" : "Notas recentes"}>
                    {outras.map((n) => <option key={n.id} value={n.id}>{rotuloNota(n)}</option>)}
                  </optgroup>
                </select>
              </div>
              <button type="submit" className={`${btnSecundario} w-full sm:w-auto`}><span className="text-[.85rem]">Ligar à nota</span></button>
            </form>
          )}
        </Cartao>

        <Cartao titulo="Não vai acontecer">
          <p className="mb-4 text-[.85rem] text-[var(--text-secondary)]">
            A previsão sai da projeção de caixa. O cancelamento fica no histórico, com quem fez e quando.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <form action={cancelarPrevisto}>
              <input type="hidden" name="id" value={t.id} />
              <input type="hidden" name="voltar" value={voltar} />
              <input type="hidden" name="escopo" value="este" />
              <button type="submit" className={`${btnSecundario} w-full sm:w-auto`}><span className="text-[.85rem]">Cancelar esta previsão</span></button>
            </form>
            {t.recorrencia_id && nSerie > 1 && (
              <form action={cancelarPrevisto}>
                <input type="hidden" name="id" value={t.id} />
                <input type="hidden" name="voltar" value={voltar} />
                <input type="hidden" name="escopo" value="seguintes" />
                <button type="submit" className={`${btnSecundario} w-full sm:w-auto`}>
                  <span className="text-[.85rem]">Cancelar esta e as próximas ({nSerie})</span>
                </button>
              </form>
            )}
          </div>
        </Cartao>
      </div>
    </>
  );
}
