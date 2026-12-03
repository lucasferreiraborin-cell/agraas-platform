import Link from "next/link";
import { contextoGestao, tabelaAusente } from "@/lib/gestao/contexto";
import { hojeISO } from "@/lib/gestao/format";
import { mapaDeSugestoes, naturezaSugerida } from "@/lib/gestao/financeiro-visoes";
import { Cartao, EmAtivacao, Titulo, btnPrimario } from "../../ui";
import { semearCategoriasFinanceiro } from "../actions";
import { carregarCategorias, carregarFornecedores, carregarHistoricoCategorias, financeiroGerencialAtivo } from "../dados";
import type { CentroOpcao } from "../SelectCentro";
import { NovoForm, type DadosGerencial } from "./NovoForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Novo lançamento" };

const ERROS: Record<string, string> = {
  ativacao: "As categorias ainda estão em ativação. Tente em instantes.",
  categorias: "Não foi possível criar as categorias agora. Tente de novo.",
};

export default async function NovoLancamentoPage({
  searchParams,
}: {
  searchParams: Promise<{ tipo?: string; aviso?: string; erro?: string }>;
}) {
  const { tipo, aviso, erro } = await searchParams;
  const tipoInicial = tipo === "receber" ? "receber" : "pagar";
  const ctx = await contextoGestao();

  const [{ data, error }, gerencialAtivo] = await Promise.all([
    ctx.supabase
      .from("centros_custo")
      .select("id, nome, atividade")
      .eq("client_id", ctx.clientId)
      .eq("ativo", true)
      .order("nome"),
    financeiroGerencialAtivo(ctx.supabase, ctx.clientId),
  ]);

  if (tabelaAusente(error)) {
    return (
      <>
        <Titulo titulo="Novo lançamento" />
        <EmAtivacao modulo="Contas a pagar e receber" />
      </>
    );
  }

  const centros = ((data ?? []) as unknown as CentroOpcao[]);
  const voltar = <Link href={`/gestao/financeiro?tipo=${tipoInicial}&visao=todas`} className="text-[.85rem] font-semibold text-[var(--primary)] hover:underline">Voltar</Link>;

  // Sem a 183: o formulário de sempre (sem categoria), como está no ar.
  if (!gerencialAtivo) {
    return (
      <>
        <Titulo titulo="Novo lançamento" subtitulo="Conta a pagar ou a receber, à vista ou parcelada." acao={voltar} />
        <div className="max-w-2xl">
          <Cartao>
            <NovoForm centros={centros} tipoInicial={tipoInicial} hoje={hojeISO()} />
          </Cartao>
          <p className="mt-3 text-[.78rem] text-[var(--text-muted)]">Categoria, fornecedor e contas que se repetem todo mês: em ativação.</p>
        </div>
      </>
    );
  }

  const [cats, fornecedores, historico] = await Promise.all([
    carregarCategorias(ctx.supabase, ctx.clientId),
    carregarFornecedores(ctx.supabase, ctx.clientId),
    carregarHistoricoCategorias(ctx.supabase, ctx.clientId),
  ]);
  const ativas = cats.categorias.filter((c) => c.ativo);
  const idsAtivos = new Set(ativas.map((c) => c.id));
  const dados: DadosGerencial = {
    categorias: ativas.map((c) => ({ id: c.id, nome: c.nome, grupo: c.grupo, tipo: c.tipo, natureza: naturezaSugerida(c) })),
    fornecedores,
    sugestoes: {
      pagar: mapaDeSugestoes(historico, { ativas: idsAtivos, tipo: "pagar" }),
      receber: mapaDeSugestoes(historico, { ativas: idsAtivos, tipo: "receber" }),
    },
  };

  return (
    <>
      <Titulo
        titulo="Nova conta"
        subtitulo="A pagar ou a receber, sem nota fiscal. Toda conta diz para onde vai o dinheiro — nunca “Outros”."
        acao={voltar}
      />
      <div className="max-w-2xl space-y-4">
        {aviso === "categorias" && (
          <p role="status" className="rounded-xl border border-[var(--border)] bg-[var(--primary-soft)] px-4 py-3 text-[.85rem] text-[var(--primary-hover)]">
            Categorias criadas a partir da sugestão. Escolha a desta conta.
          </p>
        )}
        {erro && ERROS[erro] && (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[.85rem] text-red-700">{ERROS[erro]}</p>
        )}
        {cats.ausente ? (
          <EmAtivacao modulo="Categorias" />
        ) : ativas.length === 0 ? (
          <Cartao titulo="Antes da primeira conta: as categorias">
            <p className="text-[.88rem] text-[var(--text-secondary)]">
              Toda conta precisa de uma categoria que você e o contador reconheçam (Diesel, Salários e encargos, Venda de gado...).
              Use a lista sugerida em um clique — dá para renomear, desativar e criar outras depois. Nenhuma se chama “Outros”.
            </p>
            <form action={semearCategoriasFinanceiro} className="mt-4">
              <input type="hidden" name="tipo" value={tipoInicial} />
              <button type="submit" className={btnPrimario}><span className="text-[.85rem]">Usar a lista sugerida</span></button>
            </form>
          </Cartao>
        ) : (
          <Cartao>
            <NovoForm centros={centros} tipoInicial={tipoInicial} hoje={hojeISO()} gerencial={dados} />
          </Cartao>
        )}
      </div>
    </>
  );
}
