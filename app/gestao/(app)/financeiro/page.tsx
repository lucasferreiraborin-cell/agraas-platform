import Link from "next/link";
import { contextoGestao, tabelaAusente } from "@/lib/gestao/contexto";
import { brl, dataBR, hojeISO, limitesDoMes, somaDias, diasEntre } from "@/lib/gestao/format";
import {
  agruparPorDia, porCategoria, porContraparte, previsoesAtrasadas, projecaoCaixa, proximosDias, rotuloDia,
  somaValores, vencemHoje, vencidos as filtrarVencidos, SEMANAS_MAX, SEMANAS_MIN,
} from "@/lib/gestao/financeiro-visoes";
import { BotaoLink, Cartao, EmAtivacao, Kpi, Titulo, Vazio, btnPrimario, btnSecundario, campo, rotuloCampo } from "../ui";
import { LinhaTitulo, type Titulo as Linha } from "./LinhaTitulo";
import { OpcoesCentro, type CentroOpcao } from "./SelectCentro";
import {
  LIMITE_ABERTOS, carregarAbertos, carregarCategorias, carregarEventosDeBaixa, carregarPagos, carregarParaProjecao,
  responsavelDoTitulo, type Leitura,
} from "./dados";
import { AbasFinanceiro, CartaoContraparte, ProjecaoSemanas, TabelaCategorias, TabelaSemCategoria, lerVisao } from "./ui-financeiro";

export const dynamic = "force-dynamic";
export const metadata = { title: "Contas a pagar e receber" };

type Busca = {
  tipo?: string; visao?: string; centro?: string; de?: string; ate?: string; semanas?: string;
  aviso?: string; erro?: string; n?: string; p?: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const AVISOS: Record<string, string> = {
  baixa: "Baixa registrada.",
  desfeita: "Baixa desfeita. O título voltou para em aberto.",
  oficializado: "Previsão oficializada: agora é conta em aberto.",
  substituido: "A nota já tinha as contas dela: a previsão saiu da projeção e as contas da nota ficaram com a categoria da previsão.",
  ligado: "Previsão ligada à nota: agora ela é a conta dessa nota.",
};
const ERROS: Record<string, string> = {
  data: "Data da baixa inválida. Use uma data até hoje.",
  valor: "Valor da baixa inválido.",
  parcial: "Baixa parcial ainda não está disponível: informe o valor total do título.",
  forma: "Escolha a forma de pagamento.",
  motivo: "Informe o motivo do estorno (pelo menos 3 letras). Ele fica no histórico.",
  previsto: "Essa previsão já foi oficializada ou cancelada. A lista foi atualizada.",
  "nao-encontrado": "Título não encontrado ou já alterado. A lista foi atualizada.",
  falha: "Não foi possível salvar agora. Tente de novo.",
  ativacao: "O módulo ainda está em ativação. Tente em instantes.",
};

const soma = (ls: Linha[], campoValor: "valor" | "baixa" = "valor") =>
  ls.reduce((s, t) => s + Number(campoValor === "baixa" ? (t.valor_baixa ?? t.valor) : t.valor), 0);
const curta = (iso: string) => dataBR(iso).slice(0, 5);

function mensagemAviso(sp: Busca): string | undefined {
  const n = Math.max(0, Math.min(60, Number(sp.n) || 0));
  if (sp.aviso === "criado") return `${n > 1 ? `${n} parcelas lançadas` : "Lançamento salvo"}.`;
  if (sp.aviso === "recorrente") {
    const p = Math.max(0, Math.min(60, Number(sp.p) || 0));
    return p >= n
      ? `${n} meses lançados como previsão. Eles aparecem na projeção de caixa até você oficializar.`
      : `${n} meses lançados: o primeiro como conta e ${p} como previsão, na projeção de caixa.`;
  }
  if (sp.aviso === "previsto") {
    return n > 1
      ? `${n} previsões lançadas. Elas entram na projeção de caixa até você oficializar.`
      : "Previsão lançada. Ela entra na projeção de caixa até você oficializar.";
  }
  if (sp.aviso === "previsto-cancelado") return n === 1 ? "Previsão cancelada." : `${n} previsões canceladas.`;
  return sp.aviso ? AVISOS[sp.aviso] : undefined;
}

export default async function FinanceiroPage({ searchParams }: { searchParams: Promise<Busca> }) {
  const sp = await searchParams;
  const tipo: "pagar" | "receber" = sp.tipo === "receber" ? "receber" : "pagar";
  const visao = lerVisao(sp.visao);
  const todas = visao === "todas";
  const centroFiltro = todas && sp.centro && UUID.test(sp.centro) ? sp.centro : "";
  const de = todas && sp.de && ISO.test(sp.de) ? sp.de : "";
  const ate = todas && sp.ate && ISO.test(sp.ate) ? sp.ate : "";
  const filtrado = Boolean(centroFiltro || de || ate);
  const semanas = Number(sp.semanas) === SEMANAS_MIN ? SEMANAS_MIN : SEMANAS_MAX;

  const ctx = await contextoGestao();
  const { supabase, clientId } = ctx;
  const hoje = hojeISO();
  const { inicio: mesIni, fim: mesFim } = limitesDoMes(hoje);
  const mesCurto = MESES[Number(hoje.slice(5, 7)) - 1];
  const fim7 = somaDias(hoje, 6);
  const fim30 = somaDias(hoje, 29);
  const vazio: Promise<Leitura> = Promise.resolve({ linhas: [], erro: null, gerencial: false });

  const [rAbertos, rPagos, rSaldo, rCentros, rCats, eventos, rProj] = await Promise.all([
    carregarAbertos(supabase, clientId, tipo, { centro: centroFiltro, de, ate }),
    carregarPagos(supabase, clientId, tipo, mesIni, mesFim, centroFiltro || undefined),
    todas
      ? supabase.from("titulos_financeiros").select("tipo, valor, vencimento")
        .eq("client_id", clientId).eq("status", "aberto")
        .gte("vencimento", hoje).lte("vencimento", fim30).limit(2000)
      : Promise.resolve({ data: [], error: null }),
    supabase.from("centros_custo").select("id, nome, atividade")
      .eq("client_id", clientId).eq("ativo", true).order("nome"),
    carregarCategorias(supabase, clientId),
    carregarEventosDeBaixa(supabase, clientId),
    visao === "projecao" ? carregarParaProjecao(supabase, clientId, somaDias(hoje, semanas * 7 - 1)) : vazio,
  ]);

  const titulo = (
    <Titulo
      titulo="Contas a pagar e receber"
      subtitulo="O que vence, o que já foi pago e o caixa das próximas semanas."
      acao={<BotaoLink primario href={`/gestao/financeiro/novo?tipo=${tipo}`}>Novo lançamento</BotaoLink>}
    />
  );

  if (rAbertos.erro === "ausente" || rPagos.erro === "ausente" || tabelaAusente(rCentros.error)) {
    return (<>{titulo}<EmAtivacao modulo="Contas a pagar e receber" /></>);
  }
  if (rAbertos.erro || rPagos.erro || rProj.erro === "falha") {
    return (
      <>
        {titulo}
        <Vazio titulo="Não foi possível carregar os títulos" texto="Atualize a página em instantes. Se persistir, avise o suporte." />
      </>
    );
  }

  const gerencial = rAbertos.gerencial && rPagos.gerencial;
  const abertos = rAbertos.linhas.filter((t) => t.status === "aberto");
  const previstos = rAbertos.linhas.filter((t) => t.status === "previsto");
  const pagos = rPagos.linhas;
  const centros = ((rCentros.data ?? []) as unknown as CentroOpcao[]);
  const nomeCategoria = new Map(rCats.categorias.map((c) => [c.id, c.nome]));

  const vencidasLista = filtrarVencidos(abertos, hoje);
  const hojeLista = vencemHoje(abertos, hoje);
  const ehPagar = tipo === "pagar";

  const qsVoltar = new URLSearchParams({ tipo });
  if (!todas) qsVoltar.set("visao", visao);
  if (centroFiltro) qsVoltar.set("centro", centroFiltro);
  if (de) qsVoltar.set("de", de);
  if (ate) qsVoltar.set("ate", ate);
  if (visao === "projecao" && semanas !== SEMANAS_MAX) qsVoltar.set("semanas", String(semanas));
  const voltar = `/gestao/financeiro?${qsVoltar.toString()}`;

  const linha = (t: Linha) => (
    <LinhaTitulo
      key={t.id} t={t} hoje={hoje} voltar={voltar} gerencial={gerencial}
      categoria={t.categoria_id ? nomeCategoria.get(t.categoria_id) ?? null : null}
      responsavel={responsavelDoTitulo(t, eventos, ctx.userId)}
    />
  );
  const lista = (ts: Linha[]) => <ul className="divide-y divide-[var(--border)]">{ts.map(linha)}</ul>;

  const aviso = mensagemAviso(sp);
  const erro = sp.erro ? ERROS[sp.erro] : undefined;

  const aba = (cod: "pagar" | "receber", nome: string) => (
    <Link
      href={`/gestao/financeiro?tipo=${cod}${todas ? "" : `&visao=${visao}`}`}
      aria-current={tipo === cod ? "page" : undefined}
      className={`flex-1 rounded-full px-5 py-2.5 text-center text-[.88rem] font-semibold transition focus-visible:outline-2 focus-visible:outline-[var(--primary)] sm:flex-none ${
        tipo === cod ? "bg-white text-[var(--primary-hover)] shadow-[var(--shadow-soft)]" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      }`}
    >
      {nome}
    </Link>
  );

  const cabecalho = (
    <>
      {titulo}
      {aviso && <p role="status" className="mb-4 rounded-xl border border-[var(--border)] bg-[var(--primary-soft)] px-4 py-3 text-[.85rem] text-[var(--primary-hover)]">{aviso}</p>}
      {erro && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[.85rem] text-red-700">{erro}</p>}
      {visao !== "projecao" && (
        <nav aria-label="Tipo de conta" className="mb-4 flex gap-1 rounded-full bg-black/5 p-1 sm:inline-flex">
          {aba("pagar", "A pagar")}
          {aba("receber", "A receber")}
        </nav>
      )}
      <AbasFinanceiro ativo={visao} tipo={tipo} hoje={hojeLista.length} vencidos={vencidasLista.length} />
    </>
  );

  /* ───────────────────────── Hoje ───────────────────────── */
  if (visao === "hoje") {
    const previstosHoje = previstos.filter((t) => t.vencimento === hoje);
    return (
      <>
        {cabecalho}
        <div className="space-y-5">
          {vencidasLista.length > 0 && (
            <p role="status" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[.85rem] text-red-700">
              Além de hoje, {vencidasLista.length === 1 ? "1 conta está vencida" : `${vencidasLista.length} contas estão vencidas`} ({brl(soma(vencidasLista))}).{" "}
              <Link href={`/gestao/financeiro?tipo=${tipo}&visao=vencidos`} className="font-semibold underline underline-offset-2">Ver vencidos</Link>
            </p>
          )}
          {hojeLista.length === 0 ? (
            <Vazio
              titulo={ehPagar ? "Nada para pagar hoje" : "Nada para receber hoje"}
              texto="Veja o que vence nos próximos 15 dias para se planejar."
              acao={<BotaoLink href={`/gestao/financeiro?tipo=${tipo}&visao=15dias`}>Próximos 15 dias</BotaoLink>}
            />
          ) : (
            <Cartao
              titulo={`${ehPagar ? "Pagar hoje" : "Receber hoje"} (${hojeLista.length})`}
              acao={<span className="text-[.88rem] font-semibold tabular-nums text-[var(--text-secondary)]">{brl(somaValores(hojeLista))}</span>}
            >
              {lista(hojeLista)}
            </Cartao>
          )}
          {previstosHoje.length > 0 && (
            <Cartao titulo={`Previsões para hoje (${previstosHoje.length})`}>
              <p className="mb-3 text-[.82rem] text-[var(--text-muted)]">Chegou a conta? Oficialize para poder dar baixa.</p>
              {lista(previstosHoje)}
            </Cartao>
          )}
        </div>
      </>
    );
  }

  /* ───────────────────────── 15 dias ───────────────────────── */
  if (visao === "15dias") {
    const prox = proximosDias(rAbertos.linhas, hoje, 15);
    const dias = agruparPorDia(prox);
    const real = somaValores(prox.filter((t) => t.status === "aberto"));
    const prev = somaValores(prox.filter((t) => t.status === "previsto"));
    return (
      <>
        {cabecalho}
        {dias.length === 0 ? (
          <Vazio
            titulo="Nada vence nos próximos 15 dias"
            texto={ehPagar ? "Quando uma nota de compra entra, as parcelas aparecem aqui sozinhas." : "Lance vendas e valores a receber para acompanhar as próximas semanas."}
          />
        ) : (
          <div className="space-y-5">
            <p className="text-[.88rem] text-[var(--text-secondary)]">
              Até {dataBR(somaDias(hoje, 14))}: <span className="font-semibold tabular-nums text-[var(--text-primary)]">{brl(real)}</span>{" "}
              {ehPagar ? "a pagar" : "a receber"}
              {prev > 0 && <span className="italic text-[var(--text-muted)]"> + {brl(prev)} previsto</span>}.
            </p>
            {dias.map((d) => (
              <Cartao
                key={d.dia}
                titulo={rotuloDia(d.dia, hoje)}
                acao={
                  <span className="text-right text-[.86rem] tabular-nums">
                    <span className="font-semibold text-[var(--text-secondary)]">{brl(d.total)}</span>
                    {d.previsto > 0 && <span className="block text-[.74rem] italic text-[var(--text-muted)]">+ {brl(d.previsto)} previsto</span>}
                  </span>
                }
              >
                {lista(d.itens)}
              </Cartao>
            ))}
          </div>
        )}
      </>
    );
  }

  /* ───────────────────────── Vencidos ───────────────────────── */
  if (visao === "vencidos") {
    const atrasadas = previsoesAtrasadas(previstos, hoje);
    return (
      <>
        {cabecalho}
        <div className="space-y-5">
          {vencidasLista.length === 0 ? (
            <Vazio titulo="Nada vencido" texto={ehPagar ? "Todas as contas a pagar estão em dia." : "Nenhum recebimento atrasado."} />
          ) : (
            <Cartao
              titulo={`Vencidas (${vencidasLista.length})`}
              acao={<span className="text-[.88rem] font-semibold tabular-nums text-[var(--danger)]">{brl(soma(vencidasLista))}</span>}
            >
              {lista(vencidasLista)}
            </Cartao>
          )}
          {atrasadas.length > 0 && (
            <Cartao titulo={`Previsões com a data passada (${atrasadas.length})`}>
              <p className="mb-3 text-[.82rem] text-[var(--text-muted)]">
                Chegou a conta ou a nota? Oficialize. Não vai acontecer? Cancele — assim a projeção de caixa fica certa.
              </p>
              {lista(atrasadas)}
            </Cartao>
          )}
        </div>
      </>
    );
  }

  /* ─────────────────────── Por fornecedor / cliente ─────────────────────── */
  if (visao === "fornecedor") {
    const grupos = porContraparte([...rAbertos.linhas, ...pagos], hoje, { inicio: mesIni, fim: mesFim });
    return (
      <>
        {cabecalho}
        {grupos.length === 0 ? (
          <Vazio titulo={ehPagar ? "Nenhum fornecedor com conta" : "Nenhum cliente com conta"} texto={`Nada em aberto, previsto ou ${ehPagar ? "pago" : "recebido"} em ${mesCurto}.`} />
        ) : (
          <>
            <p className="mb-4 text-[.84rem] text-[var(--text-muted)]">
              Em aberto (inclui vencido), previsões e o que foi {ehPagar ? "pago" : "recebido"} em {mesCurto}. Toque para ver as contas.
            </p>
            <ul className="space-y-3">
              {grupos.map((g) => <CartaoContraparte key={g.chave} g={g} tipo={tipo} hoje={hoje} mes={mesCurto} />)}
            </ul>
          </>
        )}
      </>
    );
  }

  /* ───────────────────────── Por categoria ───────────────────────── */
  if (visao === "categoria") {
    if (!gerencial || rCats.ausente) {
      return (<>{cabecalho}<EmAtivacao modulo="Contas por categoria" /></>);
    }
    const r = porCategoria([...rAbertos.linhas, ...pagos], rCats.categorias, hoje, { inicio: mesIni, fim: mesFim });
    return (
      <>
        {cabecalho}
        {r.grupos.length === 0 && !r.semCategoria ? (
          <Vazio titulo="Nada por aqui" texto={`Nada em aberto, previsto ou ${ehPagar ? "pago" : "recebido"} em ${mesCurto}.`} />
        ) : (
          <div className="space-y-5">
            {r.grupos.map((g) => (
              <Cartao
                key={g.grupo}
                titulo={g.grupo}
                acao={<span className="text-[.86rem] font-semibold tabular-nums text-[var(--text-secondary)]">{brl(g.aberto)}</span>}
              >
                <TabelaCategorias grupo={g} tipo={tipo} mes={mesCurto} />
              </Cartao>
            ))}
            {r.semCategoria && (
              <Cartao titulo="Sem categoria">
                <p className="mb-3 text-[.82rem] text-[var(--text-muted)]">
                  Contas que vieram de nota fiscal ou foram lançadas antes da categoria ser obrigatória.
                </p>
                <TabelaSemCategoria linha={r.semCategoria} tipo={tipo} mes={mesCurto} />
              </Cartao>
            )}
          </div>
        )}
      </>
    );
  }

  /* ───────────────────────── Projeção ───────────────────────── */
  if (visao === "projecao") {
    const proj = projecaoCaixa(rProj.linhas, hoje, semanas);
    const t = proj.totais;
    const nada = proj.semanas.every((s) => s.receber + s.pagar + s.receberPrevisto + s.pagarPrevisto === 0)
      && proj.atraso.receber + proj.atraso.pagar + proj.atraso.receberPrevisto + proj.atraso.pagarPrevisto === 0;
    const opcao = (n: number) => (
      <Link
        href={`/gestao/financeiro?tipo=${tipo}&visao=projecao${n === SEMANAS_MAX ? "" : `&semanas=${n}`}`}
        aria-current={semanas === n ? "page" : undefined}
        className={`rounded-full px-3.5 py-1.5 text-[.8rem] font-semibold transition focus-visible:outline-2 focus-visible:outline-[var(--primary)] ${
          semanas === n ? "bg-white text-[var(--primary-hover)] shadow-[var(--shadow-soft)]" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        }`}
      >
        {n} semanas
      </Link>
    );
    return (
      <>
        {cabecalho}
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi rotulo={`A receber · ${semanas} semanas`} valor={brl(t.receber)} tom="verde"
              detalhe={t.receberPrevisto > 0 ? `+ ${brl(t.receberPrevisto)} previsto` : "Só contas lançadas"} />
            <Kpi rotulo={`A pagar · ${semanas} semanas`} valor={brl(t.pagar)}
              detalhe={t.pagarPrevisto > 0 ? `+ ${brl(t.pagarPrevisto)} previsto` : "Só contas lançadas"} />
            <Kpi rotulo="Saldo do período" valor={brl(t.saldo)} tom={t.saldo < 0 ? "perigo" : "verde"} detalhe="Entra menos sai, sem previsões" />
            <Kpi rotulo="Com previsões" valor={brl(t.saldoComPrevistos)} tom={t.saldoComPrevistos < 0 ? "perigo" : "neutro"}
              detalhe={gerencial ? "Despesas recorrentes previstas" : "Previsões em ativação"} />
          </div>
          <Cartao
            titulo={`Caixa semana a semana · até ${dataBR(proj.fim)}`}
            acao={<nav aria-label="Horizonte da projeção" className="flex gap-1 rounded-full bg-black/5 p-1">{opcao(SEMANAS_MIN)}{opcao(SEMANAS_MAX)}</nav>}
          >
            {nada ? (
              <p className="text-[.85rem] text-[var(--text-muted)]">Nenhuma conta ou previsão nas próximas {semanas} semanas.</p>
            ) : (
              <ProjecaoSemanas proj={proj} comPrevistos={gerencial} />
            )}
          </Cartao>
        </div>
      </>
    );
  }

  /* ───────────────────────── Todas (a tela de sempre) ───────────────────────── */
  const semana = abertos.filter((t) => t.vencimento >= hoje && t.vencimento <= fim7);
  const proximas = abertos.filter((t) => t.vencimento > fim7);
  const ate30 = abertos.filter((t) => t.vencimento >= hoje && t.vencimento <= fim30);
  const rotPago = ehPagar ? "Pago no mês" : "Recebido no mês";

  // Saldo projetado: 30 dias em blocos de 7 (o último com 2).
  const blocos = Array.from({ length: 5 }, (_, i) => {
    const ini = somaDias(hoje, i * 7);
    const fimB = i === 4 ? fim30 : somaDias(hoje, i * 7 + 6);
    return { ini, fim: fimB, receber: 0, pagar: 0 };
  });
  const saldoRows = (rSaldo.error ? [] : (rSaldo.data ?? [])) as { tipo: string; valor: number | string; vencimento: string }[];
  for (const r of saldoRows) {
    const i = Math.min(4, Math.floor(diasEntre(hoje, r.vencimento) / 7));
    if (i < 0) continue;
    blocos[i][r.tipo === "receber" ? "receber" : "pagar"] += Number(r.valor);
  }
  const totReceber = blocos.reduce((s, b) => s + b.receber, 0);
  const totPagar = blocos.reduce((s, b) => s + b.pagar, 0);
  const saldo = totReceber - totPagar;
  const maxBarra = Math.max(1, ...blocos.flatMap((b) => [b.receber, b.pagar]));

  const nenhum = abertos.length === 0 && pagos.length === 0 && previstos.length === 0;

  const grupos: { nome: string; itens: Linha[]; alerta?: boolean; baixa?: boolean }[] = [
    { nome: "Vencidas", itens: vencidasLista, alerta: true },
    { nome: "Esta semana", itens: semana },
    { nome: "Próximas", itens: proximas },
    { nome: ehPagar ? "Pagas no mês" : "Recebidas no mês", itens: pagos, baixa: true },
  ];

  return (
    <>
      {cabecalho}

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi rotulo="Vencido" valor={brl(soma(vencidasLista))} tom={vencidasLista.length ? "perigo" : "neutro"}
          detalhe={vencidasLista.length ? `${vencidasLista.length} ${vencidasLista.length === 1 ? "conta atrasada" : "contas atrasadas"}` : "Nada em atraso"} />
        <Kpi rotulo="Próximos 7 dias" valor={brl(soma(semana))} tom={semana.length ? "alerta" : "neutro"}
          detalhe={`${semana.length} ${semana.length === 1 ? "conta" : "contas"}`} />
        <Kpi rotulo="Próximos 30 dias" valor={brl(soma(ate30))}
          detalhe={`${ate30.length} ${ate30.length === 1 ? "conta" : "contas"}, inclui os 7 dias`} />
        <Kpi rotulo={rotPago} valor={brl(soma(pagos, "baixa"))} tom="verde"
          detalhe={`${pagos.length} ${pagos.length === 1 ? "baixa" : "baixas"}`} />
      </div>

      <Cartao titulo="Saldo projetado · próximos 30 dias" className="mb-5">
        {totReceber === 0 && totPagar === 0 ? (
          <p className="text-[.85rem] text-[var(--text-muted)]">Nenhum título a vencer nos próximos 30 dias.</p>
        ) : (
          <>
            <div className="mb-4 grid grid-cols-3 gap-3">
              <div className="min-w-0">
                <p className="text-[.74rem] font-medium text-[var(--text-muted)]">A receber</p>
                <p className="truncate text-[1.2rem] font-semibold tabular-nums text-[var(--primary)]" title={brl(totReceber)}>{brl(totReceber)}</p>
              </div>
              <div className="min-w-0">
                <p className="text-[.74rem] font-medium text-[var(--text-muted)]">A pagar</p>
                <p className="truncate text-[1.2rem] font-semibold tabular-nums text-[var(--text-primary)]" title={brl(totPagar)}>{brl(totPagar)}</p>
              </div>
              <div className="min-w-0">
                <p className="text-[.74rem] font-medium text-[var(--text-muted)]">Saldo</p>
                <p className={`truncate text-[1.2rem] font-semibold tabular-nums ${saldo < 0 ? "text-[var(--danger)]" : "text-[var(--primary)]"}`} title={brl(saldo)}>{brl(saldo)}</p>
              </div>
            </div>
            <ul className="space-y-3">
              {blocos.map((b) => {
                const liquido = b.receber - b.pagar;
                return (
                  <li key={b.ini}>
                    <div className="flex items-baseline justify-between gap-3 text-[.78rem]">
                      <span className="text-[var(--text-secondary)]">{curta(b.ini)} a {curta(b.fim)}</span>
                      <span className={`tabular-nums font-semibold ${liquido < 0 ? "text-[var(--danger)]" : "text-[var(--text-primary)]"}`}>
                        {brl(liquido)}
                      </span>
                    </div>
                    <div className="mt-1.5 space-y-1" aria-hidden="true">
                      <div className="h-2 rounded-full bg-black/5"><div className="h-2 rounded-full bg-[var(--primary)]" style={{ width: `${(b.receber / maxBarra) * 100}%` }} /></div>
                      <div className="h-2 rounded-full bg-black/5"><div className="h-2 rounded-full bg-[var(--danger)] opacity-70" style={{ width: `${(b.pagar / maxBarra) * 100}%` }} /></div>
                    </div>
                    <p className="sr-only">A receber {brl(b.receber)}, a pagar {brl(b.pagar)}.</p>
                  </li>
                );
              })}
            </ul>
            <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[.75rem] text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[var(--primary)]" />A receber</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[var(--danger)] opacity-70" />A pagar</span>
              <span>Títulos vencidos não entram.</span>
              <Link href={`/gestao/financeiro?tipo=${tipo}&visao=projecao`} className="font-semibold text-[var(--primary-hover)] underline-offset-2 hover:underline">
                Projeção por semana
              </Link>
            </p>
          </>
        )}
      </Cartao>

      <form method="get" className="mb-5 rounded-3xl border border-[var(--border)] bg-white p-4 shadow-[var(--shadow-soft)] sm:p-5">
        <input type="hidden" name="tipo" value={tipo} />
        <div className="grid gap-3 sm:grid-cols-4 sm:items-end">
          <div>
            <label htmlFor="f-centro" className={rotuloCampo}>Centro de custo</label>
            <select id="f-centro" name="centro" defaultValue={centroFiltro} className={campo}>
              <option value="">Todos</option>
              <OpcoesCentro centros={centros} />
            </select>
          </div>
          <div>
            <label htmlFor="f-de" className={rotuloCampo}>Vence a partir de</label>
            <input id="f-de" name="de" type="date" defaultValue={de} className={campo} />
          </div>
          <div>
            <label htmlFor="f-ate" className={rotuloCampo}>Vence até</label>
            <input id="f-ate" name="ate" type="date" defaultValue={ate} className={campo} />
          </div>
          <div className="flex gap-2">
            <button type="submit" className={`${btnPrimario} flex-1`}><span className="text-[.85rem]">Filtrar</span></button>
            {filtrado && <Link href={`/gestao/financeiro?tipo=${tipo}`} className={btnSecundario}>Limpar</Link>}
          </div>
        </div>
        {filtrado && <p className="mt-3 text-[.78rem] text-[var(--text-muted)]">Filtro ativo nos totais e nas listas acima. O saldo projetado considera todos os títulos.</p>}
      </form>

      {nenhum ? (
        filtrado ? (
          <Vazio titulo="Nada encontrado neste filtro" texto="Ajuste o centro ou o período para ver outros títulos."
            acao={<Link href={`/gestao/financeiro?tipo=${tipo}`} className={btnSecundario}>Limpar filtro</Link>} />
        ) : (
          <Vazio
            titulo={ehPagar ? "Nenhuma conta a pagar" : "Nenhuma conta a receber"}
            texto={ehPagar
              ? "As parcelas das notas de compra entram aqui sozinhas. Você também pode lançar uma conta à mão."
              : "Registre vendas e valores a receber para acompanhar o fluxo das próximas semanas."}
            acao={<BotaoLink primario href={`/gestao/financeiro/novo?tipo=${tipo}`}>Novo lançamento</BotaoLink>}
          />
        )
      ) : (
        <div className="space-y-5">
          {grupos.map((g) => (
            <Cartao
              key={g.nome}
              titulo={`${g.nome} (${g.itens.length})`}
              acao={g.itens.length ? <span className={`text-[.88rem] font-semibold tabular-nums ${g.alerta ? "text-[var(--danger)]" : "text-[var(--text-secondary)]"}`}>{brl(soma(g.itens, g.baixa ? "baixa" : "valor"))}</span> : undefined}
            >
              {g.itens.length === 0 ? (
                <p className="text-[.85rem] text-[var(--text-muted)]">Nada por aqui.</p>
              ) : (
                lista(g.itens)
              )}
            </Cartao>
          ))}
          {previstos.length > 0 && (
            <Cartao
              titulo={`Previsões (${previstos.length})`}
              acao={<span className="text-[.88rem] italic tabular-nums text-[var(--text-muted)]">{brl(soma(previstos))}</span>}
            >
              <p className="mb-3 text-[.82rem] text-[var(--text-muted)]">
                Despesas e receitas esperadas: entram na projeção de caixa, mas não nos totais acima nem no resultado. Oficialize quando a conta ou a nota chegar.
              </p>
              {lista(previstos)}
            </Cartao>
          )}
          {rAbertos.linhas.length >= LIMITE_ABERTOS && (
            <p className="text-[.78rem] text-[var(--text-muted)]">Mostrando os {LIMITE_ABERTOS} primeiros títulos em aberto. Use o filtro para ver os demais.</p>
          )}
        </div>
      )}
    </>
  );
}
