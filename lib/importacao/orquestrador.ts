/**
 * Orquestra a gravação: iniciar → blocos → conferir → (desfazer). Puro: o
 * servidor é injetado (Server Actions na tela; um banco falso nos testes).
 *
 * Garantias do lado do cliente:
 *   · bloco numerado: se a resposta se perde na rede e o bloco é reenviado,
 *     o banco devolve o resultado já gravado ("repetido") em vez de gravar de novo;
 *   · bloco que estoura o tempo do banco (57014 — nada foi gravado) é dividido
 *     ao meio e segue;
 *   · qualquer falha definitiva desfaz o que esta importação gravou;
 *   · a conferência é do banco (conferir_importacao relê o que ficou gravado e
 *     desfaz sozinha se não bater com a prévia).
 */

import type {
  Conferencia, LinhaAnimal, LinhaRpc, ResultadoDesfazer, TotaisBloco, TotaisImportacao,
} from "@/lib/importacao/tipos";
import { dividirEmBlocos, paraLinhaRpc, TAMANHO_BLOCO } from "@/lib/importacao/blocos";

export type Resposta<T> =
  | { ok: true; dados: T }
  | { ok: false; erro: string; codigo?: string; transitorio?: boolean };

export type PedidoInicio = {
  arquivo: string;
  formato: string;
  perfil: string;
  propertyId: string | null;
  totais: TotaisImportacao;
};

export type ServidorImportacao = {
  iniciar(p: PedidoInicio): Promise<Resposta<{ batchId: string }>>;
  enviarBloco(p: { batchId: string; bloco: number; linhas: LinhaRpc[] }): Promise<Resposta<TotaisBloco>>;
  conferir(batchId: string): Promise<Resposta<Conferencia>>;
  desfazer(batchId: string, motivo: string): Promise<Resposta<ResultadoDesfazer>>;
};

export type Progresso = {
  fase: "iniciando" | "gravando" | "conferindo" | "desfazendo";
  linhasGravadas: number;
  linhasTotal: number;
  blocosGravados: number;
};

export type Execucao =
  | { estado: "concluida"; batchId: string; conferencia: Conferencia; acumulado: TotaisBloco }
  | { estado: "recusada"; motivo: string; codigo?: string }
  | { estado: "desfeita"; batchId: string; motivo: string; conferencia?: Conferencia; acumulado: TotaisBloco }
  /** Falhou e o desfazer automático também: o lote fica no histórico para desfazer. */
  | { estado: "pendente"; batchId: string; motivo: string };

export type OpcoesExecucao = {
  tamanhoBloco?: number;
  tentativas?: number;
  aoProgredir?: (p: Progresso) => void;
  esperar?: (ms: number) => Promise<void>;
};

const BLOCO_MINIMO = 25;

export function totaisBlocoZerados(): TotaisBloco {
  return {
    bloco: null, linhas: 0, criados: 0, atualizados: 0, iguais: 0,
    pesagens_criadas: 0, pesagens_atualizadas: 0, pesagens_iguais: 0, pais: 0, maes: 0,
  };
}

function somar(a: TotaisBloco, b: TotaisBloco) {
  a.linhas += b.linhas; a.criados += b.criados; a.atualizados += b.atualizados; a.iguais += b.iguais;
  a.pesagens_criadas += b.pesagens_criadas; a.pesagens_atualizadas += b.pesagens_atualizadas;
  a.pesagens_iguais += b.pesagens_iguais; a.pais += b.pais; a.maes += b.maes;
}

function falhaDeRede(e: unknown): Resposta<never> {
  const msg = e instanceof Error ? e.message : String(e);
  return { ok: false, erro: `falha de conexão (${msg})`, codigo: "rede", transitorio: true };
}

export async function executarImportacao(
  entrada: PedidoInicio & { linhas: LinhaAnimal[] },
  servidor: ServidorImportacao,
  opcoes: OpcoesExecucao = {},
): Promise<Execucao> {
  const tentativas = Math.max(1, opcoes.tentativas ?? 3);
  const esperar = opcoes.esperar ?? ((ms: number) => new Promise<void>(r => setTimeout(r, ms)));
  const avisar = opcoes.aoProgredir ?? (() => {});
  const fila = dividirEmBlocos(entrada.linhas.map(paraLinhaRpc), opcoes.tamanhoBloco ?? TAMANHO_BLOCO);
  const linhasTotal = entrada.linhas.length;
  const acumulado = totaisBlocoZerados();
  let linhasGravadas = 0;
  let blocosGravados = 0;

  /** Repete chamada idempotente enquanto a falha for passageira. */
  async function comRepeticao<T>(fazer: () => Promise<Resposta<T>>): Promise<Resposta<T>> {
    let ultima: Resposta<T> = { ok: false, erro: "não executado" };
    for (let k = 0; k < tentativas; k++) {
      if (k > 0) await esperar(800 * 2 ** (k - 1));
      try { ultima = await fazer(); } catch (e) { ultima = falhaDeRede(e); }
      if (ultima.ok || !ultima.transitorio || ultima.codigo === "timeout") return ultima;
    }
    return ultima;
  }

  avisar({ fase: "iniciando", linhasGravadas, linhasTotal, blocosGravados });
  // iniciar NÃO repete: se a resposta se perdeu, um 2º iniciar seria recusado
  // ("importação em andamento") e o 1º lote expira sozinho em 10 minutos.
  let inicio: Resposta<{ batchId: string }>;
  try {
    inicio = await servidor.iniciar({
      arquivo: entrada.arquivo, formato: entrada.formato, perfil: entrada.perfil,
      propertyId: entrada.propertyId, totais: entrada.totais,
    });
  } catch (e) {
    inicio = falhaDeRede(e);
  }
  if (!inicio.ok) return { estado: "recusada", motivo: inicio.erro, codigo: inicio.codigo };
  const batchId = inicio.dados.batchId;

  async function abortar(motivo: string): Promise<Execucao> {
    avisar({ fase: "desfazendo", linhasGravadas, linhasTotal, blocosGravados });
    const d = await comRepeticao(() => servidor.desfazer(batchId, motivo));
    if (d.ok) return { estado: "desfeita", batchId, motivo, acumulado };
    return { estado: "pendente", batchId, motivo: `${motivo} O desfazer automático também falhou (${d.erro}) — desfaça pelo histórico.` };
  }

  let numero = 0;
  while (fila.length > 0) {
    const bloco = fila.shift()!;
    numero++;
    avisar({ fase: "gravando", linhasGravadas, linhasTotal, blocosGravados });
    const r = await comRepeticao(() => servidor.enviarBloco({ batchId, bloco: numero, linhas: bloco }));
    if (!r.ok && r.codigo === "timeout" && bloco.length > BLOCO_MINIMO) {
      // 57014: o banco desfez o bloco inteiro. Metade de cada vez, números novos.
      const meio = Math.ceil(bloco.length / 2);
      fila.unshift(bloco.slice(0, meio), bloco.slice(meio));
      continue;
    }
    if (!r.ok) return abortar(`O bloco ${numero} não foi gravado: ${r.erro}.`);
    somar(acumulado, r.dados);
    linhasGravadas += bloco.length;
    blocosGravados++;
  }

  avisar({ fase: "conferindo", linhasGravadas, linhasTotal, blocosGravados });
  const c = await comRepeticao(() => servidor.conferir(batchId));
  if (!c.ok) return abortar(`Não foi possível conferir o que foi gravado: ${c.erro}.`);
  if (c.dados.bateu) return { estado: "concluida", batchId, conferencia: c.dados, acumulado };
  return {
    estado: "desfeita", batchId, conferencia: c.dados, acumulado,
    motivo: "O que ficou gravado não bateu com a prévia — o banco desfez a importação inteira.",
  };
}
