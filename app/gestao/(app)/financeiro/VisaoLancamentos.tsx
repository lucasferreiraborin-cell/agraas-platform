import Link from "next/link";
import type { GestaoContexto } from "@/lib/gestao/contexto";
import { brl, dataBR } from "@/lib/gestao/format";
import { NATUREZAS, NATUREZA_ROTULO, type Natureza } from "@/lib/gestao/financeiro-visoes";
import { filtrarPorContraparte } from "@/lib/gestao/financeiro-painel";
import { nomeDaConta, type ContaBancaria } from "@/lib/gestao/caixa-projecao";
import { toNum } from "@/lib/gestao/resultado";
import { Cartao, EmAtivacao, Vazio } from "../ui";
import { LinhaTitulo, type ContaOpcao, type Titulo as Linha } from "./LinhaTitulo";
import { carregarCategorias, carregarEventosDeBaixa, carregarLancamentos, responsavelDoTitulo, type FiltroLancamentos } from "./dados";
import { carregarCentrosFin } from "./dados-painel";
import { hrefLista, voltaSegura, type FiltroLista } from "./links";

/**
 * Lista filtrada: o detalhamento de cada número da visão geral e do
 * resultado (visao=lancamentos). Os filtros chegam pela URL e são os mesmos
 * que somaram o número; a soma no topo tem de fechar com ele.
 */

export type BuscaLista = {
  tipo?: string; status?: string; base?: string; de?: string; ate?: string; categoria?: string; grupo?: string;
  natureza?: string; centro?: string; atividade?: string; cp?: string; conta?: string; titulo?: string; volta?: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const limpo = (v: string | undefined, max: number) => (v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export async function VisaoLancamentos({ ctx, hoje, sp, contas }: {
  ctx: Pick<GestaoContexto, "supabase" | "clientId" | "userId">; hoje: string; sp: BuscaLista; contas: ContaBancaria[];
}) {
  const { supabase, clientId, userId } = ctx;
  const tipo = sp.tipo === "pagar" || sp.tipo === "receber" ? sp.tipo : undefined;
  const status: FiltroLancamentos["status"] =
    sp.status === "aberto" ? ["aberto"] : sp.status === "pago" ? ["pago"] : sp.status === "previsto" ? ["previsto"] : ["aberto", "pago"];
  const base: "venc" | "baixa" = sp.base === "baixa" && sp.status === "pago" ? "baixa" : "venc";
  const de = sp.de && ISO.test(sp.de) ? sp.de : undefined;
  const ate = sp.ate && ISO.test(sp.ate) ? sp.ate : undefined;
  const categoria = sp.categoria === "sem" || (sp.categoria && UUID.test(sp.categoria)) ? sp.categoria : undefined;
  const grupo = limpo(sp.grupo, 60) || undefined;
  const natureza = sp.natureza && (NATUREZAS as string[]).includes(sp.natureza) ? (sp.natureza as Natureza) : undefined;
  // "sem" = contas sem centro de custo (pendência do Fechamento, com o "Classificar" em cada linha).
  const centro = sp.centro === "sem" || (sp.centro && UUID.test(sp.centro)) ? sp.centro : undefined;
  const atividade = limpo(sp.atividade, 40) || undefined;
  const cp = limpo(sp.cp, 200) || undefined;
  const conta = sp.conta && UUID.test(sp.conta) ? sp.conta : undefined;
  const voltar = voltaSegura(sp.volta) ?? "/gestao/financeiro";

  const [rCats, centros, eventos] = await Promise.all([
    carregarCategorias(supabase, clientId),
    carregarCentrosFin(supabase, clientId),
    carregarEventosDeBaixa(supabase, clientId),
  ]);
  const nomeCategoria = new Map(rCats.categorias.map((c) => [c.id, c.nome]));
  const idsDoGrupo = grupo ? rCats.categorias.filter((c) => c.grupo === grupo).map((c) => c.id) : undefined;
  const categorias: FiltroLancamentos["categorias"] = categoria === "sem" ? "sem" : categoria ? [categoria] : idsDoGrupo;
  const centrosFiltro: FiltroLancamentos["centros"] = centro === "sem" ? "sem" : centro ? [centro] : atividade ? centros.filter((c) => c.atividade === atividade).map((c) => c.id) : undefined;
  const centrosAtivos = centros.filter((c) => c.ativo);

  const r = await carregarLancamentos(supabase, clientId, {
    tipo, status, base, de, ate, categorias, natureza, centros: centrosFiltro, conta, limite: cp ? 2000 : 500,
  });
  if (r.erro === "ausente") return <EmAtivacao modulo="Contas a pagar e receber" />;
  if (r.erro) return <Vazio titulo="Não foi possível carregar a lista" texto="Atualize a página em instantes. Se persistir, avise o suporte." />;

  const linhas: Linha[] = cp ? filtrarPorContraparte(r.linhas, cp) : r.linhas;
  // Pela baixa (caixa): o valor baixado. Pelo vencimento (competência): o valor da conta — o mesmo que somou o número.
  const valorDe = (t: Linha) => (base === "baixa" && t.status === "pago" ? toNum(t.valor_baixa ?? t.valor) : toNum(t.valor));
  const total = linhas.reduce((s, t) => s + valorDe(t), 0);
  const pagoTotal = linhas.filter((t) => t.status === "pago").reduce((s, t) => s + valorDe(t), 0);
  const abertoTotal = linhas.filter((t) => t.status === "aberto").reduce((s, t) => s + valorDe(t), 0);
  const cheio = !cp && r.linhas.length >= 500;

  const opcoes: ContaOpcao[] = contas.map((c) => ({ id: c.id, nome: nomeDaConta(c), ativo: c.ativo }));
  const filtroAtual: FiltroLista = {
    tipo, status: sp.status as FiltroLista["status"], base, de, ate, categoria, grupo, natureza, centro, atividade, cp, conta,
    titulo: limpo(sp.titulo, 120) || undefined, volta: voltaSegura(sp.volta) ?? undefined,
  };
  const aqui = hrefLista(filtroAtual);

  const rotuloStatus = status.length === 2 ? "pagas e em aberto" : status[0] === "aberto" ? "em aberto" : status[0] === "pago" ? (tipo === "receber" ? "recebidas" : "pagas") : "previsões";
  const periodo = de && ate
    ? `${base === "baixa" ? "baixa" : "vencimento"} de ${dataBR(de)} a ${dataBR(ate)}`
    : de ? `${base === "baixa" ? "baixa" : "vencimento"} a partir de ${dataBR(de)}`
      : ate ? `${base === "baixa" ? "baixa" : "vencimento"} até ${dataBR(ate)}` : null;
  const filtros = [
    tipo === "pagar" ? "A pagar" : tipo === "receber" ? "A receber" : "A pagar e a receber",
    rotuloStatus,
    periodo,
    categoria === "sem" ? "sem categoria" : categoria ? nomeCategoria.get(categoria) ?? "categoria" : null,
    grupo ? `grupo ${grupo}` : null,
    natureza ? NATUREZA_ROTULO[natureza].split(" (")[0].toLowerCase() : null,
    centro === "sem" ? "sem centro de custo" : centro ? `centro ${centros.find((c) => c.id === centro)?.nome ?? ""}`.trim() : null,
    atividade ? `atividade ${atividade}` : null,
    conta ? `conta ${opcoes.find((c) => c.id === conta)?.nome ?? ""}`.trim() : null,
  ].filter(Boolean).join(" · ");
  const titulo = limpo(sp.titulo, 120) || "Lançamentos";

  return (
    <div className="space-y-4">
      <p>
        <Link href={voltar} className="text-[.84rem] font-semibold text-[var(--primary-hover)] underline-offset-2 hover:underline">← Voltar</Link>
      </p>
      <Cartao
        titulo={titulo}
        acao={<span className="text-right text-[.9rem] font-semibold tabular-nums text-[var(--text-primary)]">{brl(total)}</span>}
      >
        <p className="mb-1 text-[.8rem] text-[var(--text-secondary)]">{filtros}.</p>
        <p className="mb-4 text-[.78rem] text-[var(--text-muted)]">
          {linhas.length} {linhas.length === 1 ? "conta" : "contas"}
          {pagoTotal > 0 && abertoTotal > 0 ? ` · ${brl(pagoTotal)} ${tipo === "receber" ? "recebido" : "pago"} · ${brl(abertoTotal)} em aberto` : ""}
          {base === "baixa" ? " · pelo valor baixado" : status.includes("pago") ? " · pelo valor da conta (a baixa pode ter juros ou desconto)" : ""}
        </p>
        {linhas.length === 0 ? (
          <p className="text-[.85rem] text-[var(--text-muted)]">Nenhuma conta neste recorte.</p>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {linhas.map((t) => (
              <LinhaTitulo
                key={t.id} t={t} hoje={hoje} voltar={aqui} gerencial={r.gerencial} contas={opcoes}
                categoria={t.categoria_id ? nomeCategoria.get(t.categoria_id) ?? null : null}
                responsavel={responsavelDoTitulo(t, eventos, userId)}
                categorias={rCats.ausente ? undefined : rCats.categorias}
                centros={centrosAtivos}
              />
            ))}
          </ul>
        )}
        {cheio && <p className="mt-4 text-[.78rem] text-[var(--text-muted)]">Mostrando as 500 primeiras contas deste recorte.</p>}
      </Cartao>
    </div>
  );
}
