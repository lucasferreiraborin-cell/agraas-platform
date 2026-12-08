import Link from "next/link";
import { contextoGestao } from "@/lib/gestao/contexto";
import { brl, dataBR, hojeISO, somaDias } from "@/lib/gestao/format";
import { BANCOS, rotuloBanco } from "@/lib/gestao/bancos";
import { nomeDaConta, saldoDasContas, type SaldoConta } from "@/lib/gestao/caixa-projecao";
import { BotaoLink, Cartao, EmAtivacao, Selo, Titulo, btnPrimario, btnSecundario, campo, rotuloCampo } from "../../ui";
import { carregarContasBancarias, carregarTitulosFin } from "../dados-painel";
import { hrefLista } from "../links";
import { alternarConta, atualizarSaldo, salvarConta } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Contas bancárias" };

type Busca = { aviso?: string; erro?: string };

const AVISOS: Record<string, string> = {
  criada: "Conta cadastrada.",
  atualizada: "Dados da conta atualizados.",
  saldo: "Saldo atualizado. A projeção de caixa já parte dele.",
  "sem-saldo": "Conta cadastrada. O saldo por conta ainda está em ativação: informe-o quando a ativação terminar.",
  desativada: "Conta desativada. Ela sai do saldo em caixa e da baixa; as baixas antigas continuam ligadas a ela.",
  reativada: "Conta reativada.",
};
const ERROS: Record<string, string> = {
  banco: "Informe o banco: escolha da lista ou digite o nome.",
  agencia: "Informe a agência.",
  conta: "Informe o número da conta.",
  saldo: "Saldo inválido. Use números, como 12.500,00 ou -800,00 (cheque especial).",
  data: "Data do saldo inválida. Use uma data até hoje.",
  ativacao: "O cadastro de contas ainda está em ativação. Tente em instantes.",
  falha: "Não foi possível salvar agora. Tente de novo.",
  "nao-encontrada": "Conta não encontrada. A lista foi atualizada.",
};
const TIPO_ROTULO: Record<string, string> = { corrente: "Conta corrente", poupanca: "Poupança", rural: "Conta rural" };

function CamposConta({ prefixo, padrao }: { prefixo: string; padrao?: SaldoConta["conta"] }) {
  const bancoPadrao = padrao ? (padrao.banco_codigo ? `${padrao.banco_codigo} · ${padrao.banco_nome}` : padrao.banco_nome) : "";
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div className="sm:col-span-2">
        <label htmlFor={`${prefixo}-banco`} className={rotuloCampo}>Banco</label>
        <input id={`${prefixo}-banco`} name="banco" list="lista-bancos" required autoComplete="off" defaultValue={bancoPadrao}
          placeholder="Ex.: 001 · Banco do Brasil" className={campo} />
      </div>
      <div>
        <label htmlFor={`${prefixo}-agencia`} className={rotuloCampo}>Agência</label>
        <input id={`${prefixo}-agencia`} name="agencia" required maxLength={12} inputMode="numeric" autoComplete="off" defaultValue={padrao?.agencia ?? ""} className={campo} />
      </div>
      <div>
        <label htmlFor={`${prefixo}-conta`} className={rotuloCampo}>Conta</label>
        <input id={`${prefixo}-conta`} name="conta" required maxLength={24} autoComplete="off" defaultValue={padrao?.conta ?? ""} placeholder="Com o dígito" className={campo} />
      </div>
      <div>
        <label htmlFor={`${prefixo}-tipo`} className={rotuloCampo}>Tipo</label>
        <select id={`${prefixo}-tipo`} name="tipo" defaultValue={padrao?.tipo ?? "corrente"} className={campo}>
          <option value="corrente">Conta corrente</option>
          <option value="rural">Conta rural</option>
          <option value="poupanca">Poupança</option>
        </select>
      </div>
      <div className="sm:col-span-2 lg:col-span-3">
        <label htmlFor={`${prefixo}-descricao`} className={rotuloCampo}>Como você chama esta conta (opcional)</label>
        <input id={`${prefixo}-descricao`} name="descricao" maxLength={60} autoComplete="off" defaultValue={padrao?.descricao ?? ""}
          placeholder="Ex.: Conta do custeio" className={campo} />
      </div>
    </div>
  );
}

function CamposSaldo({ prefixo, hoje, desligado, saldo, em }: { prefixo: string; hoje: string; desligado?: boolean; saldo?: number | null; em?: string | null }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <label htmlFor={`${prefixo}-saldo`} className={rotuloCampo}>Saldo (R$)</label>
        <input id={`${prefixo}-saldo`} name="saldo" inputMode="decimal" autoComplete="off" disabled={desligado}
          defaultValue={saldo != null ? saldo.toFixed(2).replace(".", ",") : ""} placeholder="Ex.: 25.300,00" className={campo} />
      </div>
      <div>
        <label htmlFor={`${prefixo}-em`} className={rotuloCampo}>No fim do dia</label>
        <input id={`${prefixo}-em`} name="saldo_em" type="date" max={hoje} disabled={desligado} defaultValue={em ?? hoje} className={campo} />
      </div>
    </div>
  );
}

export default async function ContasBancariasPage({ searchParams }: { searchParams: Promise<Busca> }) {
  const sp = await searchParams;
  const { supabase, clientId } = await contextoGestao();
  const hoje = hojeISO();
  const rContas = await carregarContasBancarias(supabase, clientId);

  const titulo = (
    <Titulo
      titulo="Contas bancárias"
      subtitulo="O saldo de cada conta. É dele que a projeção de caixa parte."
      acao={<BotaoLink href="/gestao/financeiro">Voltar ao financeiro</BotaoLink>}
    />
  );
  if (rContas.indisponivel) return <>{titulo}<EmAtivacao modulo="Contas bancárias" /></>;

  const datas = rContas.contas.map((c) => c.saldo_em).filter((d): d is string => !!d).sort();
  const rTit = datas.length ? await carregarTitulosFin(supabase, clientId, datas[0]) : null;
  // 08/12/2026: as contas aparecem mesmo sem a 186 (colunas de saldo). Antes a página
  // passava [] e a lista ficava vazia depois de "Conta cadastrada." — sem a 186,
  // saldo_inicial vem null e cada conta aparece com "Saldo em ativação".
  const caixa = saldoDasContas(rContas.contas, rTit?.linhas ?? [], hoje);
  const aviso = sp.aviso ? AVISOS[sp.aviso] : undefined;
  const erro = sp.erro ? ERROS[sp.erro] : undefined;
  const ativas = caixa.contas.filter((c) => c.conta.ativo);
  const inativas = caixa.contas.filter((c) => !c.conta.ativo);

  const cartaoConta = (s: SaldoConta) => {
    const c = s.conta;
    const nome = nomeDaConta(c);
    const dadosBanco = [c.descricao ? `${c.banco_nome}${c.banco_codigo ? ` (${c.banco_codigo})` : ""}` : null, `ag ${c.agencia}`, `cc ${c.conta}`, TIPO_ROTULO[c.tipo ?? "corrente"] ?? null]
      .filter(Boolean).join(" · ");
    return (
      <li key={c.id} className={`rounded-3xl border border-[var(--border)] bg-white p-4 shadow-[var(--shadow-soft)] sm:p-5 ${c.ativo ? "" : "opacity-70"}`}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 text-[.95rem] font-semibold text-[var(--text-primary)]">
              <span className="[overflow-wrap:anywhere]">{nome}</span>
              {!c.ativo && <Selo>Desativada</Selo>}
            </p>
            <p className="mt-0.5 text-[.78rem] text-[var(--text-muted)]">{dadosBanco}</p>
          </div>
          <div className="shrink-0 sm:text-right">
            {s.informado ? (
              <>
                <p className="text-[.72rem] font-medium text-[var(--text-muted)]">Saldo hoje</p>
                <p className={`text-[1.4rem] font-semibold tracking-[-0.02em] ${s.saldo < 0 ? "text-[var(--danger)]" : "text-[var(--text-primary)]"}`}>{brl(s.saldo)}</p>
              </>
            ) : (
              <p className="text-[.84rem] font-semibold text-[#8a6208]">{rContas.comSaldo ? "Saldo não informado" : "Saldo em ativação"}</p>
            )}
          </div>
        </div>
        {s.informado && (
          <p className="mt-2 text-[.78rem] text-[var(--text-secondary)]">
            Informado {brl(c.saldo_inicial)} no fim de {dataBR(c.saldo_em)}
            {s.entradas > 0 ? ` · + ${brl(s.entradas)} recebido` : ""}
            {s.saidas > 0 ? ` · − ${brl(s.saidas)} pago` : ""}
            {s.entradas + s.saidas > 0 ? " depois" : " · nenhuma baixa nesta conta depois"}
            {s.entradas + s.saidas > 0 && c.saldo_em && (
              <>
                {" · "}
                <Link
                  href={hrefLista({ conta: c.id, status: "pago", base: "baixa", de: somaDias(c.saldo_em, 1), ate: hoje, titulo: `Baixas em ${nome} desde ${dataBR(somaDias(c.saldo_em, 1)).slice(0, 5)}` })}
                  className="font-semibold text-[var(--primary-hover)] underline-offset-2 hover:underline"
                >
                  Ver baixas
                </Link>
              </>
            )}
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          {c.ativo && rContas.comSaldo && (
            <details className="group w-full sm:w-auto">
              <summary className={`${btnSecundario} cursor-pointer list-none px-3 py-2 text-[.8rem] [&::-webkit-details-marker]:hidden`}>
                {s.informado ? "Atualizar saldo" : "Informar saldo"}
              </summary>
              <form action={atualizarSaldo} className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)] p-4">
                <input type="hidden" name="id" value={c.id} />
                <p className="mb-3 text-[.8rem] text-[var(--text-secondary)]">
                  Pegue o saldo no extrato ou no aplicativo do banco. As baixas desta conta depois dessa data entram sozinhas.
                </p>
                <CamposSaldo prefixo={`s-${c.id}`} hoje={hoje} saldo={c.saldo_inicial} em={hoje} />
                <button type="submit" className={`${btnPrimario} mt-3 w-full sm:w-auto`}><span className="text-[.85rem]">Salvar saldo</span></button>
              </form>
            </details>
          )}
          {c.ativo && (
            <details className="group w-full sm:w-auto">
              <summary className={`${btnSecundario} cursor-pointer list-none px-3 py-2 text-[.8rem] [&::-webkit-details-marker]:hidden`}>Editar dados</summary>
              <form action={salvarConta} className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)] p-4">
                <input type="hidden" name="id" value={c.id} />
                <CamposConta prefixo={`e-${c.id}`} padrao={c} />
                <button type="submit" className={`${btnPrimario} mt-3 w-full sm:w-auto`}><span className="text-[.85rem]">Salvar dados</span></button>
              </form>
            </details>
          )}
          <form action={alternarConta}>
            <input type="hidden" name="id" value={c.id} />
            <input type="hidden" name="ativo" value={c.ativo ? "0" : "1"} />
            <button type="submit" className={`${btnSecundario} px-3 py-2 text-[.8rem]`}>{c.ativo ? "Desativar" : "Reativar"}</button>
          </form>
        </div>
      </li>
    );
  };

  return (
    <>
      {titulo}
      {aviso && <p role="status" className="mb-4 rounded-xl border border-[var(--border)] bg-[var(--primary-soft)] px-4 py-3 text-[.85rem] text-[var(--primary-hover)]">{aviso}</p>}
      {erro && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[.85rem] text-red-700">{erro}</p>}
      {!rContas.comSaldo && (
        <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[.84rem] text-amber-900">
          O saldo por conta está em ativação. Você já pode cadastrar as contas; o campo de saldo libera quando a ativação terminar.
        </p>
      )}

      <datalist id="lista-bancos">
        {BANCOS.map((b) => <option key={b.codigo} value={rotuloBanco(b)} />)}
      </datalist>

      <div className="space-y-5">
        {caixa.informado && (
          <section aria-label="Saldo em caixa" className="rounded-3xl border border-[var(--border)] bg-white p-5 shadow-[var(--shadow-soft)] sm:p-6">
            <p className="text-[.78rem] font-medium text-[var(--text-muted)]">Saldo em caixa hoje</p>
            <p className={`mt-1 text-[2rem] font-semibold tracking-[-0.03em] sm:text-[2.4rem] ${caixa.total < 0 ? "text-[var(--danger)]" : "text-[var(--text-primary)]"}`}>{brl(caixa.total)}</p>
            <p className="mt-0.5 text-[.8rem] text-[var(--text-muted)]">
              Soma das contas ativas com saldo informado{caixa.semSaldo > 0 ? `; ${caixa.semSaldo} ${caixa.semSaldo === 1 ? "conta ainda sem saldo" : "contas ainda sem saldo"}` : ""}.
            </p>
          </section>
        )}

        {ativas.length > 0 && <ul className="space-y-3">{ativas.map(cartaoConta)}</ul>}

        <Cartao titulo={ativas.length ? "Nova conta" : "Cadastre sua primeira conta"}>
          <form action={salvarConta} className="space-y-4">
            {ativas.length === 0 && (
              <p className="text-[.84rem] text-[var(--text-secondary)]">
                Banco, agência e conta, e o saldo de hoje (ou de qualquer dia). Na hora de dar baixa numa conta a pagar ou a receber,
                você diz por qual conta o dinheiro passou, e o saldo se atualiza sozinho.
              </p>
            )}
            <CamposConta prefixo="nova" />
            <fieldset className="rounded-2xl border border-[var(--border)] p-4">
              <legend className="px-1 text-[.78rem] font-semibold text-[var(--text-secondary)]">Saldo</legend>
              <CamposSaldo prefixo="nova" hoje={hoje} desligado={!rContas.comSaldo} />
              <p className="mt-2 text-[.76rem] text-[var(--text-muted)]">
                Pode ser negativo (cheque especial). Deixe em branco para informar depois.
              </p>
            </fieldset>
            <button type="submit" className={`${btnPrimario} w-full sm:w-auto`}><span className="text-[.85rem]">Cadastrar conta</span></button>
          </form>
        </Cartao>

        {inativas.length > 0 && (
          <section aria-labelledby="inativas">
            <h2 id="inativas" className="mb-2 text-[.9rem] font-semibold text-[var(--text-secondary)]">Desativadas</h2>
            <ul className="space-y-3">{inativas.map(cartaoConta)}</ul>
          </section>
        )}
      </div>
    </>
  );
}
