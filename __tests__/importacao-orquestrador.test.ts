/**
 * Gravação em blocos (lib/importacao/orquestrador.ts) contra um banco FALSO
 * que modela a semântica das RPCs da migration 179: trava por cliente, um lote
 * em andamento por cliente, upsert pela chave do código, bloco idempotente,
 * conferência relida do "banco" e desfazer. Os três bugs da carga de 17/11:
 *   1. "já existe?" com teto de 1.000 linhas  → paginação + carga repetida
 *   2. duas cargas ao mesmo tempo             → recusa no início + trava + chave
 *   3. corte em ~300 s e reenvio              → blocos curtos, idempotentes, desfazer
 */

import { executarImportacao, type Resposta, type ServidorImportacao, type PedidoInicio } from "@/lib/importacao/orquestrador";
import { chaveCodigo } from "@/lib/importacao/codigo";
import { compararTotais, dividirEmBlocos, paraLinhaRpc, TAMANHO_BLOCO } from "@/lib/importacao/blocos";
import { lerTodasAsPaginas } from "@/lib/importacao/paginacao";
import { processarPlanilha } from "@/lib/importacao/processar";
import { lerArquivoPlanilha } from "@/lib/importacao/leitura";
import type {
  Conferencia, Existente, LinhaRpc, Previa, ResultadoDesfazer, TotaisBloco, TotaisImportacao,
} from "@/lib/importacao/tipos";
import { gerarRebanho, montarRelatorio, paraCsv, HOJE_FIXTURE } from "./fixtures/importacao-multbovinos";

// ── Banco falso ───────────────────────────────────────────────────────────────

type AnimalF = {
  id: string; client: string; codigo: string; chave: string; ordem: number;
  sexo: string | null; categoria: string | null; nascimento: string | null; status: string;
  pai: string | null; mae: string | null; lote: string | null;
};
type PesagemF = { id: string; animal: string; data: string; peso: number };
type ItemF = {
  tabela: "animals" | "weights"; registro: string; acao: "criado" | "atualizado" | "igual";
  antes: Record<string, unknown> | null; depois: Record<string, unknown>;
};
type LoteF = {
  id: string; client: string; status: "em_andamento" | "concluida" | "desfeita";
  previa: TotaisImportacao; blocos: Map<number, TotaisBloco>; itens: ItemF[]; ordem: number;
};

type Falhas = {
  timeoutNoBloco?: number;
  perderRespostaNoBloco?: number;
  falharNoBloco?: number;
  /** Bug simulado no servidor: deixa de gravar a 1ª linha do bloco 1. */
  descartarUmaLinha?: boolean;
  /** Desliga a recusa de "importação em andamento" (para provar a trava + chave). */
  permitirParalelo?: boolean;
};

const tick = () => new Promise<void>(r => setImmediate(r));

class BancoFalso {
  animais: AnimalF[] = [];
  pesagens: PesagemF[] = [];
  lotes = new Map<string, LoteF>();
  blocosRecebidos: number[] = [];
  private seq = 0;
  private travas = new Map<string, Promise<void>>();
  private jaFalhou = new Set<string>();

  constructor(private falhas: Falhas = {}) {}

  private novoId(p: string) { return `${p}-${++this.seq}`; }

  /** pg_advisory_xact_lock(179, cliente): uma escrita por cliente por vez. */
  private async comTrava<T>(client: string, fazer: () => T): Promise<T> {
    const anterior = this.travas.get(client) ?? Promise.resolve();
    let liberar!: () => void;
    const minha = new Promise<void>(r => { liberar = r; });
    this.travas.set(client, anterior.then(() => minha));
    await anterior;
    try { await tick(); return fazer(); } finally { liberar(); }
  }

  private maisAntigo(client: string, chave: string): AnimalF | undefined {
    return this.animais.filter(a => a.client === client && a.chave === chave).sort((a, b) => a.ordem - b.ordem)[0];
  }

  /** Leitura paginada com teto de 1.000 por página, como o PostgREST. */
  pagina(client: string, de: number, ate: number, teto = 1000) {
    const meus = this.animais.filter(a => a.client === client).sort((a, b) => a.ordem - b.ordem);
    return Promise.resolve({ data: meus.slice(de, Math.min(ate + 1, de + teto)), error: null });
  }

  async existentes(client: string): Promise<Map<string, Existente>> {
    const todos = await lerTodasAsPaginas((de, ate) => this.pagina(client, de, ate));
    const m = new Map<string, Existente>();
    for (const a of todos) {
      const atual = m.get(a.chave);
      if (atual) atual.n++;
      else m.set(a.chave, { n: 1, categoria: a.categoria, sexo: a.sexo });
    }
    return m;
  }

  servidor(client: string): ServidorImportacao {
    return {
      iniciar: (p: PedidoInicio) => this.comTrava(client, (): Resposta<{ batchId: string }> => {
        const andamento = [...this.lotes.values()].find(l => l.client === client && l.status === "em_andamento");
        if (andamento && !this.falhas.permitirParalelo) {
          return { ok: false, erro: "Já há uma importação desta fazenda em andamento.", codigo: "em_andamento" };
        }
        const id = this.novoId("lote");
        this.lotes.set(id, { id, client, status: "em_andamento", previa: p.totais, blocos: new Map(), itens: [], ordem: this.seq });
        return { ok: true, dados: { batchId: id } };
      }),

      enviarBloco: async ({ batchId, bloco, linhas }) => {
        if (this.falhas.timeoutNoBloco === bloco && !this.jaFalhou.has(`t${bloco}`)) {
          this.jaFalhou.add(`t${bloco}`);
          return { ok: false, erro: "canceling statement due to statement timeout", codigo: "timeout", transitorio: true };
        }
        if (this.falhas.falharNoBloco === bloco) return { ok: false, erro: "bloco recusado", codigo: "bloco_invalido" };
        const lote = this.lotes.get(batchId)!;
        const r = await this.comTrava(client, () => this.gravarBloco(lote, bloco, linhas));
        if (r.ok && !r.dados.repetido) this.blocosRecebidos.push(linhas.length);
        if (r.ok && this.falhas.perderRespostaNoBloco === bloco && !this.jaFalhou.has(`p${bloco}`)) {
          this.jaFalhou.add(`p${bloco}`);
          throw new Error("fetch failed");               // gravou, mas a resposta se perdeu
        }
        return r;
      },

      conferir: (batchId: string) => this.comTrava(client, (): Resposta<Conferencia> => {
        const lote = this.lotes.get(batchId)!;
        const gravado = this.totais(lote);
        const diferencas = compararTotais(lote.previa, gravado);
        if (diferencas.length === 0) {
          lote.status = "concluida";
          return { ok: true, dados: { bateu: true, previa: lote.previa, gravado, diferencas } };
        }
        const desfeito = this.desfazerLote(lote);
        return { ok: true, dados: { bateu: false, previa: lote.previa, gravado, diferencas, desfeito } };
      }),

      desfazer: (batchId: string) => this.comTrava(client, (): Resposta<ResultadoDesfazer> => {
        const lote = this.lotes.get(batchId)!;
        if (lote.status === "desfeita") return { ok: true, dados: { ja_desfeita: true } };
        const meus = new Set(lote.itens.map(i => i.registro));
        const posterior = [...this.lotes.values()].some(l =>
          l.client === lote.client && l.id !== lote.id && l.status !== "desfeita" && l.ordem > lote.ordem
          && l.itens.some(i => meus.has(i.registro)));
        if (posterior) return { ok: false, erro: "desfaça antes a importação mais recente", codigo: "posterior" };
        return { ok: true, dados: this.desfazerLote(lote) };
      }),
    };
  }

  private gravarBloco(lote: LoteF, bloco: number, linhas: LinhaRpc[]): Resposta<TotaisBloco> {
    if (lote.status !== "em_andamento") return { ok: false, erro: "importação encerrada", codigo: "encerrada" };
    const ja = lote.blocos.get(bloco);
    if (ja) return { ok: true, dados: { ...ja, repetido: true } };

    const t: TotaisBloco = { bloco, linhas: linhas.length, criados: 0, atualizados: 0, iguais: 0,
      pesagens_criadas: 0, pesagens_atualizadas: 0, pesagens_iguais: 0, pais: 0, maes: 0 };
    const tocados: Array<{ l: LinhaRpc; a: AnimalF; item: ItemF }> = [];

    linhas.forEach((l, i) => {
      if (this.falhas.descartarUmaLinha && bloco === 1 && i === 0) return;
      const chave = chaveCodigo(l.codigo);
      const ex = this.maisAntigo(lote.client, chave);
      const informado: Record<string, unknown> = {};
      if (l.sexo) informado.sex = l.sexo;
      if (l.categoria) informado.category = l.categoria;
      if (l.nascimento) informado.birth_date = l.nascimento;
      if (!ex) {
        const a: AnimalF = { id: this.novoId("an"), client: lote.client, codigo: l.codigo, chave, ordem: this.seq,
          sexo: l.sexo, categoria: l.categoria, nascimento: l.nascimento, status: l.status ?? "active",
          pai: null, mae: null, lote: lote.id };
        this.animais.push(a);
        t.criados++;
        tocados.push({ l, a, item: { tabela: "animals", registro: a.id, acao: "criado", antes: null, depois: { ...informado } } });
      } else {
        const antes: Record<string, unknown> = {};
        const atual: Record<string, unknown> = { sex: ex.sexo, category: ex.categoria, birth_date: ex.nascimento };
        for (const [k, v] of Object.entries(informado)) if (atual[k] !== v) antes[k] = atual[k];
        if (Object.keys(antes).length) {
          if ("sex" in antes) ex.sexo = l.sexo;
          if ("category" in antes) ex.categoria = l.categoria;
          if ("birth_date" in antes) ex.nascimento = l.nascimento;
          t.atualizados++;
        } else t.iguais++;
        tocados.push({ l, a: ex, item: { tabela: "animals", registro: ex.id, acao: Object.keys(antes).length ? "atualizado" : "igual", antes, depois: { ...informado } } });
      }
    });

    for (const { l, a, item } of tocados) {
      for (const [cod, campo, chaveDepois] of [[l.pai_codigo, "pai", "sire_animal_id"], [l.mae_codigo, "mae", "dam_animal_id"]] as const) {
        if (!cod) continue;
        const p = this.maisAntigo(lote.client, chaveCodigo(cod));
        if (!p || p.id === a.id) continue;
        if (a[campo] !== p.id) { item.antes = { ...(item.antes ?? {}), [chaveDepois]: a[campo] }; a[campo] = p.id; }
        item.depois[chaveDepois] = p.id;
        if (campo === "pai") t.pais++; else t.maes++;
      }
      lote.itens.push(item);
      if (l.peso != null && l.data_peso) {
        const w = this.pesagens.find(x => x.animal === a.id && x.data === l.data_peso);
        if (!w) {
          const nova = { id: this.novoId("w"), animal: a.id, data: l.data_peso, peso: l.peso };
          this.pesagens.push(nova);
          t.pesagens_criadas++;
          lote.itens.push({ tabela: "weights", registro: nova.id, acao: "criado", antes: null, depois: { weight: l.peso } });
        } else if (w.peso !== l.peso) {
          lote.itens.push({ tabela: "weights", registro: w.id, acao: "atualizado", antes: { weight: w.peso }, depois: { weight: l.peso } });
          w.peso = l.peso;
          t.pesagens_atualizadas++;
        } else {
          t.pesagens_iguais++;
          lote.itens.push({ tabela: "weights", registro: w.id, acao: "igual", antes: null, depois: { weight: l.peso } });
        }
      }
    }
    lote.blocos.set(bloco, t);
    return { ok: true, dados: t };
  }

  /** Mesma conta de _importacao_totais(): sobre o que FICOU gravado. */
  private totais(lote: LoteF): TotaisImportacao {
    const ia = lote.itens.filter(i => i.tabela === "animals").map(i => ({ i, a: this.animais.find(x => x.id === i.registro) }));
    const iw = lote.itens.filter(i => i.tabela === "weights").map(i => this.pesagens.find(w => w.id === i.registro));
    const porCategoria: Record<string, number> = {};
    for (const { i, a } of ia) if ("category" in i.depois && a?.categoria) porCategoria[a.categoria] = (porCategoria[a.categoria] ?? 0) + 1;
    return {
      linhas_validas: ia.length,
      novos: ia.filter(x => x.i.acao === "criado" && x.a?.lote === lote.id).length,
      existentes: ia.filter(x => x.i.acao !== "criado" && x.a).length,
      machos: ia.filter(x => "sex" in x.i.depois && x.a?.sexo === "Male").length,
      femeas: ia.filter(x => "sex" in x.i.depois && x.a?.sexo === "Female").length,
      sem_sexo: ia.filter(x => x.a && !("sex" in x.i.depois)).length,
      por_categoria: porCategoria,
      pesagens: iw.filter(Boolean).length,
      soma_peso_kg: iw.reduce((s, w) => s + (w ? Math.round(w.peso * 100) : 0), 0) / 100,
      com_pai: ia.filter(x => "sire_animal_id" in x.i.depois && x.a?.pai === x.i.depois.sire_animal_id).length,
      com_mae: ia.filter(x => "dam_animal_id" in x.i.depois && x.a?.mae === x.i.depois.dam_animal_id).length,
    };
  }

  private desfazerLote(lote: LoteF): ResultadoDesfazer {
    const criadas = new Set(lote.itens.filter(i => i.tabela === "weights" && i.acao === "criado").map(i => i.registro));
    const antes = this.pesagens.length;
    this.pesagens = this.pesagens.filter(w => !criadas.has(w.id));
    for (const i of lote.itens) {
      if (i.tabela === "weights" && i.acao === "atualizado") {
        const w = this.pesagens.find(x => x.id === i.registro);
        if (w && w.peso === i.depois.weight) w.peso = i.antes!.weight as number;
      }
      if (i.tabela === "animals" && i.acao === "atualizado") {
        const a = this.animais.find(x => x.id === i.registro);
        if (!a || !i.antes) continue;
        if ("sex" in i.antes) a.sexo = i.antes.sex as string | null;
        if ("category" in i.antes) a.categoria = i.antes.category as string | null;
        if ("birth_date" in i.antes) a.nascimento = i.antes.birth_date as string | null;
        if ("sire_animal_id" in i.antes) a.pai = i.antes.sire_animal_id as string | null;
        if ("dam_animal_id" in i.antes) a.mae = i.antes.dam_animal_id as string | null;
      }
    }
    const removidos = this.animais.filter(a => a.lote === lote.id).length;
    this.animais = this.animais.filter(a => a.lote !== lote.id);
    lote.status = "desfeita";
    return { animais_removidos: removidos, pesagens_removidas: antes - this.pesagens.length };
  }

  /** Códigos repetidos por cliente (o que a 180 proíbe). */
  repetidos(client: string): number {
    const c = new Map<string, number>();
    for (const a of this.animais.filter(x => x.client === client)) c.set(a.chave, (c.get(a.chave) ?? 0) + 1);
    return [...c.values()].filter(n => n > 1).length;
  }
}

// ── Fixture e helpers ─────────────────────────────────────────────────────────

const CLIENTE = "cliente-teste";
const rebanho = gerarRebanho(1450, 179);
const arquivo = paraCsv(montarRelatorio(rebanho));
const semEspera = { esperar: () => Promise.resolve() };

async function previaContra(banco: BancoFalso): Promise<Previa> {
  const bruta = lerArquivoPlanilha(arquivo, "animais.csv");
  return processarPlanilha(bruta.linhas, {
    origem: bruta.formato, hoje: HOJE_FIXTURE, existentes: await banco.existentes(CLIENTE), numeros: bruta.numeros,
  });
}

function entrada(previa: Previa) {
  return { arquivo: "animais.csv", formato: "csv", perfil: "multbovinos", propertyId: null, totais: previa.totais, linhas: previa.linhas };
}

// ── Testes ────────────────────────────────────────────────────────────────────

describe("gravação em blocos — caminho feliz", () => {
  it("grava tudo, confere e bate 100%", async () => {
    const banco = new BancoFalso();
    const previa = await previaContra(banco);
    const fases: string[] = [];
    const r = await executarImportacao(entrada(previa), banco.servidor(CLIENTE), { ...semEspera, aoProgredir: p => fases.push(p.fase) });
    expect(r.estado).toBe("concluida");
    expect(banco.animais).toHaveLength(previa.totais.linhas_validas);
    expect(banco.pesagens).toHaveLength(previa.totais.pesagens);
    expect(banco.blocosRecebidos.every(n => n <= TAMANHO_BLOCO)).toBe(true);
    expect(fases[0]).toBe("iniciando");
    expect(fases.at(-1)).toBe("conferindo");
    if (r.estado === "concluida") expect(r.conferencia.diferencas).toEqual([]);
  });

  it("bloco cabe numa Server Action (≤ 200 linhas e bem abaixo de 1 MB)", async () => {
    const previa = await previaContra(new BancoFalso());
    const blocos = dividirEmBlocos(previa.linhas.map(paraLinhaRpc));
    expect(blocos.length).toBe(Math.ceil(previa.linhas.length / TAMANHO_BLOCO));
    for (const b of blocos) expect(Buffer.byteLength(JSON.stringify(b))).toBeLessThan(200_000);
  });
});

describe("bug 1 — carga repetida não duplica (e lê o banco além de 1.000)", () => {
  it("a 2ª carga do mesmo arquivo: 0 novos, todos já cadastrados, nenhum código repetido", async () => {
    const banco = new BancoFalso();
    const r1 = await executarImportacao(entrada(await previaContra(banco)), banco.servidor(CLIENTE), semEspera);
    expect(r1.estado).toBe("concluida");
    const total = banco.animais.length;
    expect(total).toBeGreaterThan(1000);

    const previa2 = await previaContra(banco);
    expect(previa2.totais.novos).toBe(0);
    expect(previa2.totais.existentes).toBe(total);
    const r2 = await executarImportacao(entrada(previa2), banco.servidor(CLIENTE), semEspera);
    expect(r2.estado).toBe("concluida");
    expect(banco.animais).toHaveLength(total);
    expect(banco.repetidos(CLIENTE)).toBe(0);
    if (r2.estado === "concluida") expect(r2.acumulado).toMatchObject({ criados: 0, pesagens_criadas: 0 });
  });

  it("o select único do caminho antigo via só 1.000; a leitura paginada vê todos", async () => {
    const banco = new BancoFalso();
    await executarImportacao(entrada(await previaContra(banco)), banco.servidor(CLIENTE), semEspera);
    const umSelect = await banco.pagina(CLIENTE, 0, 1_000_000);
    expect(umSelect.data).toHaveLength(1000);
    const todos = await lerTodasAsPaginas((de, ate) => banco.pagina(CLIENTE, de, ate));
    expect(todos).toHaveLength(banco.animais.length);
    // Servidor com teto menor (500) que o pedido (1.000): continua lendo até a página vazia.
    const teto500 = await lerTodasAsPaginas((de, ate) => banco.pagina(CLIENTE, de, ate, 500));
    expect(teto500).toHaveLength(banco.animais.length);
  });
});

describe("bug 2 — duas cargas ao mesmo tempo", () => {
  it("a segunda é recusada no início; nenhum animal duplicado", async () => {
    const banco = new BancoFalso();
    const previa = await previaContra(banco);
    const [a, b] = await Promise.all([
      executarImportacao(entrada(previa), banco.servidor(CLIENTE), semEspera),
      executarImportacao(entrada(previa), banco.servidor(CLIENTE), semEspera),
    ]);
    const estados = [a.estado, b.estado].sort();
    expect(estados).toEqual(["concluida", "recusada"]);
    const recusada = a.estado === "recusada" ? a : b;
    if (recusada.estado === "recusada") expect(recusada.codigo).toBe("em_andamento");
    expect(banco.animais).toHaveLength(previa.totais.linhas_validas);
    expect(banco.repetidos(CLIENTE)).toBe(0);
  });

  it("mesmo se as duas rodassem juntas, trava + chave não duplicam e a perdedora se desfaz sem apagar a outra", async () => {
    const banco = new BancoFalso({ permitirParalelo: true });
    const previa = await previaContra(banco);
    const [a, b] = await Promise.all([
      executarImportacao(entrada(previa), banco.servidor(CLIENTE), { ...semEspera, tamanhoBloco: 100 }),
      executarImportacao(entrada(previa), banco.servidor(CLIENTE), { ...semEspera, tamanhoBloco: 100 }),
    ]);
    expect(banco.repetidos(CLIENTE)).toBe(0);
    // A prévia das duas dizia "N novos"; quem chegou depois em algum bloco vê
    // parte como "já cadastrado" → a conferência não bate → ela se desfaz.
    const concluidas = [a, b].filter(r => r.estado === "concluida").length;
    expect(concluidas).toBeLessThanOrEqual(1);
    expect([a, b].every(r => r.estado === "concluida" || r.estado === "desfeita")).toBe(true);
    // Os animais criados pela perdedora saem; os da vencedora ficam (se houver vencedora).
    if (concluidas === 1) expect(banco.animais).toHaveLength(previa.totais.linhas_validas);
  });
});

describe("bug 3 — rede, tempo e falha no meio", () => {
  it("resposta perdida: o bloco reenviado devolve o já gravado e não grava de novo", async () => {
    const banco = new BancoFalso({ perderRespostaNoBloco: 3 });
    const previa = await previaContra(banco);
    const r = await executarImportacao(entrada(previa), banco.servidor(CLIENTE), semEspera);
    expect(r.estado).toBe("concluida");
    expect(banco.animais).toHaveLength(previa.totais.linhas_validas);
    if (r.estado === "concluida") expect(r.acumulado.linhas).toBe(previa.totais.linhas_validas);
  });

  it("bloco que estoura o tempo do banco (nada gravado) é dividido ao meio e segue", async () => {
    const banco = new BancoFalso({ timeoutNoBloco: 2 });
    const previa = await previaContra(banco);
    const r = await executarImportacao(entrada(previa), banco.servidor(CLIENTE), semEspera);
    expect(r.estado).toBe("concluida");
    expect(banco.blocosRecebidos).toContain(TAMANHO_BLOCO / 2);
    expect(banco.animais).toHaveLength(previa.totais.linhas_validas);
  });

  it("falha definitiva no bloco 4: desfaz o que já tinha gravado e o banco volta ao que era", async () => {
    const banco = new BancoFalso({ falharNoBloco: 4 });
    const previa = await previaContra(banco);
    const r = await executarImportacao(entrada(previa), banco.servidor(CLIENTE), semEspera);
    expect(r.estado).toBe("desfeita");
    if (r.estado === "desfeita") expect(r.motivo).toMatch(/bloco 4/);
    expect(banco.animais).toHaveLength(0);
    expect(banco.pesagens).toHaveLength(0);
  });

  it("a conferência pega o que o servidor deixou de gravar e desfaz sozinha", async () => {
    const banco = new BancoFalso({ descartarUmaLinha: true });
    const previa = await previaContra(banco);
    const r = await executarImportacao(entrada(previa), banco.servidor(CLIENTE), semEspera);
    expect(r.estado).toBe("desfeita");
    if (r.estado === "desfeita") {
      expect(r.conferencia?.bateu).toBe(false);
      expect(r.conferencia?.diferencas.map(d => d.campo)).toEqual(expect.arrayContaining(["linhas_validas", "novos"]));
    }
    expect(banco.animais).toHaveLength(0);
  });

  it("desfazer respeita a ordem: lote mais novo que mexeu nos mesmos animais vem primeiro", async () => {
    const banco = new BancoFalso();
    const r1 = await executarImportacao(entrada(await previaContra(banco)), banco.servidor(CLIENTE), semEspera);
    const r2 = await executarImportacao(entrada(await previaContra(banco)), banco.servidor(CLIENTE), semEspera);
    if (r1.estado !== "concluida" || r2.estado !== "concluida") throw new Error("pré-condição");
    const s = banco.servidor(CLIENTE);
    expect(await s.desfazer(r1.batchId, "teste")).toMatchObject({ ok: false, codigo: "posterior" });
    expect(await s.desfazer(r2.batchId, "teste")).toMatchObject({ ok: true });
    expect(await s.desfazer(r1.batchId, "teste")).toMatchObject({ ok: true });
    expect(banco.animais).toHaveLength(0);
  });
});
