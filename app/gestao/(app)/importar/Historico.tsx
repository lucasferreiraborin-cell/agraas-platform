import { dataBR, num } from "@/lib/gestao/format";
import { explicarDiferenca } from "@/lib/importacao/blocos";
import type { Diferenca, TotaisImportacao } from "@/lib/importacao/tipos";
import { Selo, Vazio } from "../ui";
import BotaoDesfazer from "./BotaoDesfazer";

export type LoteImportacao = {
  id: string;
  arquivo: string;
  status: "em_andamento" | "concluida" | "desfeita" | "interrompida";
  totais_previa: TotaisImportacao | null;
  totais_gravados: (TotaisImportacao & { campos_divergentes?: number }) | null;
  conferencia: Diferenca[] | null;
  erro: string | null;
  score_status: "aguardando" | "ok" | "pendente";
  criado_por_email: string | null;
  created_at: string;
  atualizado_em: string;
  concluido_em: string | null;
  desfeito_em: string | null;
};

const PARADA_MS = 10 * 60 * 1000;

/** Em andamento sem atividade há 10 min = aba fechada no meio (o banco libera o próximo lote). */
function estaParado(l: LoteImportacao): boolean {
  return l.status === "em_andamento" && Date.now() - new Date(l.atualizado_em).getTime() > PARADA_MS;
}

function horaBR(iso: string | null): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

function dataHora(iso: string | null): string {
  if (!iso) return "—";
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
  return `${dataBR(dia)} às ${horaBR(iso)}`;
}

function selo(l: LoteImportacao, parada: boolean) {
  if (l.status === "concluida") return <Selo tom="verde">Concluída · conferida</Selo>;
  if (l.status === "desfeita") return <Selo>Desfeita</Selo>;
  if (l.status === "interrompida" || parada) return <Selo tom="alerta">Interrompida</Selo>;
  return <Selo tom="alerta">Em andamento</Selo>;
}

/** Lista das importações do cliente, com Desfazer. Servidor; o botão é cliente. */
export default function Historico({ lotes }: { lotes: LoteImportacao[] }) {
  if (lotes.length === 0) {
    return <Vazio titulo="Nenhuma importação ainda" texto="Cada arquivo importado aparece aqui, com os totais conferidos e a opção de desfazer." />;
  }
  return (
    <ul className="divide-y divide-[var(--border)]">
      {lotes.map(l => {
        const t = l.totais_gravados ?? l.totais_previa;
        const parada = estaParado(l);
        const podeDesfazer = l.status === "concluida" || l.status === "interrompida" || parada;
        const diferencas = Array.isArray(l.conferencia) ? l.conferencia : [];
        return (
          <li key={l.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="max-w-full truncate text-[.92rem] font-semibold text-[var(--text-primary)]" title={l.arquivo}>{l.arquivo}</p>
                {selo(l, parada)}
              </div>
              <p className="text-[.78rem] text-[var(--text-muted)]">
                {dataHora(l.created_at)}{l.criado_por_email ? ` · ${l.criado_por_email}` : ""}
              </p>
              {t && (
                <p className="text-[.83rem] text-[var(--text-secondary)]">
                  {num(t.linhas_validas)} animais · {num(t.novos)} novos · {num(t.existentes)} já cadastrados
                  {t.pesagens > 0 ? ` · ${num(t.pesagens)} pesagens` : ""}
                </p>
              )}
              {l.status === "concluida" && l.score_status === "pendente" && (
                <p className="text-[.78rem] text-[var(--text-muted)]">Score dos animais: pendente — será calculado quando a atualização do banco for aplicada.</p>
              )}
              {l.status === "desfeita" && l.desfeito_em && (
                <p className="text-[.78rem] text-[var(--text-muted)]">Desfeita em {dataHora(l.desfeito_em)}{l.erro ? ` — ${l.erro}` : ""}</p>
              )}
              {l.status !== "desfeita" && l.erro && <p className="text-[.78rem] text-[#8a6208]">{l.erro}</p>}
              {diferencas.length > 0 && (
                <ul className="mt-1 list-disc pl-5 text-[.78rem] text-[var(--text-secondary)]">
                  {diferencas.slice(0, 4).map(d => <li key={d.campo}>{explicarDiferenca(d)}</li>)}
                </ul>
              )}
            </div>
            {podeDesfazer && (
              <div className="shrink-0">
                <BotaoDesfazer batchId={l.id} arquivo={l.arquivo} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
