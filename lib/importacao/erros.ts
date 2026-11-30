/**
 * Erro do PostgREST/Postgres → mensagem curta para a tela + se vale repetir.
 * Puro. As mensagens-código (importacao_em_andamento, bloco_invalido…) são as
 * que as funções da migration 179 levantam.
 */

export type ErroBanco = { code?: string; message?: string; details?: string | null; hint?: string | null };
export type Falha = { ok: false; erro: string; codigo: string; transitorio?: boolean };

const PASSAGEIROS = new Set(["55P03", "40001", "40P01", "23505", "08000", "08001", "08003", "08006", "57P01", "57P03", "53300"]);

export function traduzirErroImportacao(e: ErroBanco | null | undefined): Falha {
  const msg = e?.message ?? "";
  const code = e?.code ?? "";
  const det = e?.details ? String(e.details) : "";

  if (code === "PGRST202" || code === "PGRST205" || code === "42883" || code === "42P01"
      || /could not find the function|schema cache|does not exist/i.test(msg)) {
    return { ok: false, codigo: "em_ativacao", erro: "A importação ainda está sendo ligada à sua conta. Tente de novo mais tarde." };
  }
  switch (msg) {
    case "importacao_em_andamento":
      return {
        ok: false, codigo: "em_andamento",
        erro: `Já há uma importação desta fazenda em andamento${det ? ` (${det}${e?.hint ? `, iniciada às ${e.hint}` : ""})` : ""}. Espere terminar — se a aba foi fechada, ela libera sozinha em 10 minutos e aparece no histórico para desfazer.`,
      };
    case "importacao_encerrada":
      return { ok: false, codigo: "encerrada", erro: "Esta importação já foi encerrada (concluída ou desfeita em outra aba)." };
    case "bloco_invalido":
      return { ok: false, codigo: "bloco_invalido", erro: `O banco recusou parte dos dados: ${det || "formato inválido"}.` };
    case "previa_invalida":
      return { ok: false, codigo: "previa_invalida", erro: "A prévia chegou incompleta. Envie o arquivo de novo." };
    case "propriedade_invalida":
      return { ok: false, codigo: "propriedade_invalida", erro: "A propriedade escolhida não é desta conta." };
    case "desfazer_bloqueado":
      return {
        ok: false, codigo: "desfazer_bloqueado",
        erro: `Não dá para desfazer: animais desta importação já têm registros feitos depois dela${det ? ` — ${det}` : ""}. Nada foi alterado.`,
      };
    case "importacao_posterior":
      return { ok: false, codigo: "posterior", erro: "Desfaça antes a importação mais recente, que mexeu nos mesmos animais." };
    case "importacao_nao_encontrada":
      return { ok: false, codigo: "nao_encontrada", erro: "Importação não encontrada." };
    case "sem_cliente":
      return { ok: false, codigo: "sem_cliente", erro: "Sua conta ainda não tem fazenda vinculada." };
  }
  if (/forbidden/i.test(msg)) return { ok: false, codigo: "proibido", erro: "Esta importação não é da sua conta." };
  if (code === "57014") return { ok: false, codigo: "timeout", erro: "O banco demorou demais neste bloco.", transitorio: true };
  if (PASSAGEIROS.has(code) || /fetch failed|network|ECONNRESET|ETIMEDOUT|socket/i.test(msg)) {
    return { ok: false, codigo: "transitorio", erro: "Falha passageira de conexão com o banco.", transitorio: true };
  }
  return { ok: false, codigo: code || "desconhecido", erro: `Falha ao gravar no banco${code ? ` (código ${code})` : ""}.` };
}
