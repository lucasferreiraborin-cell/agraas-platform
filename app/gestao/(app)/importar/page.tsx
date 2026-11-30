import type { Metadata } from "next";
import { contextoGestao, tabelaAusente } from "@/lib/gestao/contexto";
import { hojeISO } from "@/lib/gestao/format";
import { Cartao, EmAtivacao, Titulo } from "../ui";
import Importador from "./Importador";
import Historico, { type LoteImportacao } from "./Historico";

export const metadata: Metadata = { title: "Importar animais" };
export const dynamic = "force-dynamic";

export default async function ImportarPage() {
  const { supabase, clientId } = await contextoGestao();

  // A conta admin enxerga todos os clientes pela RLS: sempre filtrar por client_id.
  const [propriedadesQ, lotesQ] = await Promise.all([
    supabase.from("properties").select("id, name").eq("client_id", clientId).order("name"),
    supabase
      .from("import_batches")
      .select("id, arquivo, status, totais_previa, totais_gravados, conferencia, erro, score_status, criado_por_email, created_at, atualizado_em, concluido_em, desfeito_em")
      .eq("client_id", clientId)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const emAtivacao = tabelaAusente(lotesQ.error);
  const propriedades = ((propriedadesQ.data ?? []) as Array<{ id: string; name: string | null }>)
    .map(p => ({ id: p.id, nome: p.name ?? "Propriedade sem nome" }));
  const lotes = (lotesQ.data ?? []) as unknown as LoteImportacao[];

  return (
    <div className="space-y-6">
      <Titulo
        titulo="Importar animais"
        subtitulo="Planilha do sistema que você usa hoje (.xlsx, .xls ou .csv). Você confere a prévia antes de gravar; no fim, o sistema confere o que ficou gravado."
      />

      {emAtivacao ? (
        <EmAtivacao modulo="Importação de animais" />
      ) : (
        <Importador propriedades={propriedades} hoje={hojeISO()} />
      )}

      {!emAtivacao && (
        <Cartao titulo="Importações anteriores">
          <Historico lotes={lotes} />
        </Cartao>
      )}
    </div>
  );
}
