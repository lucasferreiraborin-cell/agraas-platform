import Link from "next/link";
import { brl, dataBR, diasEntre } from "@/lib/gestao/format";
import { categoriaServeParaConta } from "@/lib/gestao/financeiro-visoes";
import { Selo, btnPrimario, btnSecundario, campo, rotuloCampo } from "../ui";
import { classificarTitulo, darBaixa, desfazerBaixa } from "./actions";
import { OpcoesCentro, type CentroOpcao } from "./SelectCentro";

/** Categoria para o "Classificar" (ativas do cliente). */
export type CategoriaOpcao = { id: string; nome: string; grupo: string; tipo: string; ativo: boolean };

export type Titulo = {
  id: string;
  tipo: "pagar" | "receber";
  descricao: string;
  contraparte_nome: string | null;
  numero_parcela: string | null;
  valor: number | string;
  vencimento: string;
  status: string;
  data_baixa: string | null;
  valor_baixa: number | string | null;
  forma_pagamento: string | null;
  origem: string;
  centro: string | null;
  // Lidas quando existem (172 em diante); opcionais para quem monta o título à mão.
  contraparte_doc?: string | null;
  natureza?: string | null;
  centro_custo_id?: string | null;
  bank_account_id?: string | null;
  fiscal_invoice_id?: string | null;
  fiscal_note_id?: string | null;
  notas?: string | null;
  created_at?: string | null;
  // Migration 183 (financeiro gerencial). Ausentes antes dela.
  categoria_id?: string | null;
  fornecedor_id?: string | null;
  recorrencia_id?: string | null;
  criado_por?: string | null;
};

/** Quem lançou e quem deu (ou desfez) a baixa, já em texto ("Você em 30/11"). */
export type Responsavel = { lancou?: string | null; baixou?: string | null };

/** Conta bancária para a baixa (bank_accounts). Inativa só aparece no nome da baixa antiga. */
export type ContaOpcao = { id: string; nome: string; ativo: boolean };

const FORMAS = ["Pix", "Boleto", "Transferência", "Dinheiro", "Cartão"];

function prazo(venc: string, hoje: string): { texto: string; vencido: boolean } {
  const d = diasEntre(hoje, venc);
  if (d === 0) return { texto: "vence hoje", vencido: false };
  if (d > 0) return { texto: `vence em ${d} ${d === 1 ? "dia" : "dias"}`, vencido: false };
  const a = Math.abs(d);
  return { texto: `venceu há ${a} ${a === 1 ? "dia" : "dias"}`, vencido: true };
}

/**
 * Uma conta na lista. `gerencial` = migration 183 aplicada: o desfazer pede o
 * motivo (vai para a auditoria). Previsão não tem baixa: o botão leva para
 * oficializar. Sem 183 e sem responsável, a linha é a mesma de antes.
 * Baixa e conta bancária: sem conta cadastrada, igual a antes; com uma só,
 * ela vem escolhida; com mais de uma, o produtor escolhe (ou "fora do banco").
 */
/**
 * "Classificar": categoria + centro de custo da conta (a conta que veio de
 * nota chega sem os dois). Só com a 183 (categorias) e para conta em aberto
 * ou paga; a action valida que os dois são do próprio cliente.
 */
function Classificar({ t, voltar, categorias, centros }: {
  t: Titulo; voltar: string; categorias: CategoriaOpcao[]; centros: CentroOpcao[];
}) {
  const servem = categorias.filter((c) => c.ativo && categoriaServeParaConta(t.tipo, c.tipo));
  const grupos = [...new Set(servem.map((c) => c.grupo || "Categorias"))];
  const falta = [!t.categoria_id ? "categoria" : null, !t.centro_custo_id ? "centro" : null].filter(Boolean).join(" e ");
  return (
    <details className="group w-full open:basis-full sm:w-auto">
      <summary className={`${btnSecundario} w-full cursor-pointer list-none px-3 py-2 text-[.8rem] sm:w-auto [&::-webkit-details-marker]:hidden`}>
        Classificar{falta ? <span className="ml-1 text-[.72rem] font-normal text-[#8a6208]">(sem {falta})</span> : null}
      </summary>
      <form action={classificarTitulo} className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)] p-4">
        <input type="hidden" name="id" value={t.id} />
        <input type="hidden" name="voltar" value={voltar} />
        <p className="mb-3 text-[.85rem] text-[var(--text-secondary)]">
          Em que categoria e em que centro de custo esta conta entra. Vale para o resultado e para o fechamento do mês.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={`cat-${t.id}`} className={rotuloCampo}>Categoria</label>
            <select id={`cat-${t.id}`} name="categoria" required defaultValue={t.categoria_id ?? ""} className={campo}>
              <option value="" disabled>Escolha a categoria</option>
              {grupos.map((g) => (
                <optgroup key={g} label={g}>
                  {servem.filter((c) => (c.grupo || "Categorias") === g).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </optgroup>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`cc-${t.id}`} className={rotuloCampo}>Centro de custo</label>
            <select id={`cc-${t.id}`} name="centro" required defaultValue={t.centro_custo_id ?? ""} className={campo}>
              <option value="" disabled>Escolha o centro</option>
              <OpcoesCentro centros={centros} />
            </select>
          </div>
        </div>
        <button type="submit" className={`${btnPrimario} mt-3 w-full sm:w-auto`}>
          <span className="text-[.85rem]">Salvar classificação</span>
        </button>
      </form>
    </details>
  );
}

export function LinhaTitulo({ t, hoje, voltar, gerencial = false, categoria, responsavel, contas = [], categorias, centros }: {
  t: Titulo; hoje: string; voltar: string; gerencial?: boolean; categoria?: string | null; responsavel?: Responsavel | null;
  contas?: ContaOpcao[];
  /** Com categorias e centros (183 aplicada), a linha ganha o "Classificar". */
  categorias?: CategoriaOpcao[];
  centros?: CentroOpcao[];
}) {
  const podeClassificar = gerencial && !!categorias && categorias.length > 0 && !!centros && centros.length > 0
    && (t.status === "aberto" || t.status === "pago");
  const pago = t.status === "pago";
  const previsto = t.status === "previsto";
  const p = prazo(t.vencimento, hoje);
  const rotuloContraparte = t.contraparte_nome || (t.tipo === "pagar" ? "Fornecedor não informado" : "Cliente não informado");
  const verbo = t.tipo === "pagar" ? "pagamento" : "recebimento";
  const quem = [responsavel?.lancou ? `Lançada por ${responsavel.lancou}` : null, responsavel?.baixou ?? null].filter(Boolean).join(" · ");
  const ativas = contas.filter((c) => c.ativo);
  const contaDaBaixa = t.bank_account_id ? contas.find((c) => c.id === t.bank_account_id)?.nome ?? null : null;

  return (
    <li className={`py-3.5 first:pt-0 last:pb-0 ${previsto ? "border-l-2 border-dashed border-[var(--border-strong)] pl-3" : ""}`}>
      <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <p className="truncate text-[.92rem] font-semibold text-[var(--text-primary)]" title={rotuloContraparte}>
            {rotuloContraparte}
          </p>
          <p className="mt-0.5 text-[.84rem] text-[var(--text-secondary)] [overflow-wrap:anywhere]">
            {t.descricao}
            {t.numero_parcela && !/parcela/i.test(t.descricao ?? "") && <span className="text-[var(--text-muted)]"> · parcela {t.numero_parcela}</span>}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[.78rem] text-[var(--text-muted)]">
            {pago ? (
              <span>Baixa em {dataBR(t.data_baixa)}{t.forma_pagamento ? ` · ${t.forma_pagamento}` : ""}{contaDaBaixa ? ` · ${contaDaBaixa}` : ""} · venc. {dataBR(t.vencimento)}</span>
            ) : previsto ? (
              <span>Previsto para {dataBR(t.vencimento)}{p.vencido ? " · data passou" : ""}</span>
            ) : (
              <span>
                {dataBR(t.vencimento)} ·{" "}
                <span className={p.vencido ? "font-semibold text-[var(--danger)]" : ""}>{p.texto}</span>
              </span>
            )}
            {categoria && <span>· {categoria}</span>}
            {t.centro && <span>· {t.centro}</span>}
            {previsto && <Selo tom="alerta">Previsão</Selo>}
            {t.recorrencia_id && <Selo>Todo mês</Selo>}
            {t.origem === "nfe" && (
              <Link href="/gestao/notas" aria-label="Origem: NF-e. Abrir notas fiscais" className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]">
                <Selo tom="verde">NF-e</Selo>
              </Link>
            )}
          </p>
          {quem && <p className="mt-1 text-[.74rem] text-[var(--text-muted)]">{quem}</p>}
        </div>
        <p className={`shrink-0 text-[1rem] font-semibold tabular-nums sm:text-right ${previsto ? "text-[var(--text-secondary)]" : "text-[var(--text-primary)]"}`}>
          {previsto && <span className="sr-only">Valor previsto: </span>}
          {brl(pago ? (t.valor_baixa ?? t.valor) : t.valor)}
        </p>
      </div>

      {previsto ? (
        <div className="mt-2.5">
          <Link
            href={`/gestao/financeiro/previsto/${t.id}?voltar=${encodeURIComponent(voltar)}`}
            className={`${btnSecundario} w-full px-3 py-2 text-[.8rem] sm:w-auto`}
          >
            Oficializar ou cancelar
          </Link>
        </div>
      ) : (
        <div className="mt-2.5 flex flex-wrap items-start gap-2">
        <details className="group w-full open:basis-full sm:w-auto">
          <summary className={`${btnSecundario} w-full cursor-pointer list-none px-3 py-2 text-[.8rem] sm:w-auto [&::-webkit-details-marker]:hidden`}>
            {pago ? "Desfazer baixa" : t.tipo === "pagar" ? "Pagar" : "Recebido"}
          </summary>

          {pago ? (
            <form action={desfazerBaixa} className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)] p-4">
              <input type="hidden" name="id" value={t.id} />
              <input type="hidden" name="voltar" value={voltar} />
              <p className="text-[.85rem] text-[var(--text-secondary)]">
                O título volta para &ldquo;em aberto&rdquo; e o {verbo} registrado em {dataBR(t.data_baixa)} é apagado.
              </p>
              {gerencial && (
                <div className="mt-3">
                  <input type="hidden" name="gerencial" value="1" />
                  <label htmlFor={`m-${t.id}`} className={rotuloCampo}>Motivo (fica no histórico)</label>
                  <input
                    id={`m-${t.id}`} name="motivo" required minLength={3} maxLength={300} autoComplete="off"
                    placeholder="Ex.: pago em duplicidade, data errada" className={campo}
                  />
                </div>
              )}
              <button type="submit" className={`${btnPrimario} mt-3 w-full sm:w-auto`}>
                <span className="text-[.85rem]">Confirmar: voltar para em aberto</span>
              </button>
            </form>
          ) : (
            <form action={darBaixa} className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)] p-4">
              <input type="hidden" name="id" value={t.id} />
              <input type="hidden" name="voltar" value={voltar} />
              <p className="mb-3 text-[.85rem] text-[var(--text-secondary)]">
                Confirme os dados do {verbo}. Você pode desfazer depois.
              </p>
              {ativas.length === 1 && (
                <p className="mb-3 text-[.8rem] text-[var(--text-muted)]">
                  <input type="hidden" name="conta" value={ativas[0].id} />
                  {t.tipo === "pagar" ? "Sai da conta" : "Entra na conta"} <span className="font-semibold text-[var(--text-secondary)]">{ativas[0].nome}</span>.
                </p>
              )}
              <div className={`grid gap-3 ${ativas.length > 1 ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-3"}`}>
                {ativas.length > 1 && (
                  <div>
                    <label htmlFor={`c-${t.id}`} className={rotuloCampo}>{t.tipo === "pagar" ? "Sai da conta" : "Entra na conta"}</label>
                    <select id={`c-${t.id}`} name="conta" required defaultValue="" className={campo}>
                      <option value="" disabled>Escolha a conta</option>
                      {ativas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                      <option value="fora">Fora do banco (dinheiro em mãos)</option>
                    </select>
                  </div>
                )}
                <div>
                  <label htmlFor={`d-${t.id}`} className={rotuloCampo}>Data</label>
                  <input id={`d-${t.id}`} name="data_baixa" type="date" required max={hoje} defaultValue={hoje} className={campo} />
                </div>
                <div>
                  <label htmlFor={`v-${t.id}`} className={rotuloCampo}>Valor (R$)</label>
                  <input
                    id={`v-${t.id}`} name="valor_baixa" required inputMode="decimal" autoComplete="off"
                    defaultValue={Number(t.valor).toFixed(2).replace(".", ",")} className={campo}
                  />
                </div>
                <div>
                  <label htmlFor={`f-${t.id}`} className={rotuloCampo}>Forma</label>
                  <select id={`f-${t.id}`} name="forma_pagamento" required defaultValue="Pix" className={campo}>
                    {FORMAS.map((f) => <option key={f} value={f}>{f}</option>)}
                  </select>
                </div>
              </div>
              <button type="submit" className={`${btnPrimario} mt-3 w-full sm:w-auto`}>
                <span className="text-[.85rem]">{t.tipo === "pagar" ? "Confirmar pagamento" : "Confirmar recebimento"}</span>
              </button>
            </form>
          )}
        </details>
        {podeClassificar && <Classificar t={t} voltar={voltar} categorias={categorias!} centros={centros!} />}
        </div>
      )}
    </li>
  );
}
