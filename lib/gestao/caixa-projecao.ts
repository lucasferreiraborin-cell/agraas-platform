/**
 * Caixa do Agraas Gestão (Financeiro 2.0): saldo das contas bancárias,
 * estimativa pelo histórico e projeção semanal/mensal partindo do saldo em
 * caixa. Puro, sem banco. Testes: __tests__/gestao-caixa-projecao.test.ts.
 *
 * Datas em ISO (yyyy-mm-dd) já no fuso de Brasília; "hoje" vem de hojeISO().
 * Nada aqui chama new Date() sem argumento.
 *
 * Três camadas na projeção, sempre separadas:
 *   lancado  — contas em aberto (status 'aberto');
 *   previsto — previsões recorrentes (status 'previsto', migration 183);
 *   estimado — "estimado pelo histórico": categorias com gasto recorrente e
 *              sem previsão no mês. É estimativa, marcada como tal e desligável.
 */

import { diasEntre, limitesDoMes, somaDias } from "./format";
import { arred, toNum, type Periodo } from "./resultado";

/** O mínimo de um título para caixa e projeção. */
export type TituloCaixa = {
  id: string;
  tipo: string;
  valor: number | string;
  vencimento: string;
  status: string;
  data_baixa?: string | null;
  valor_baixa?: number | string | null;
  categoria_id?: string | null;
  bank_account_id?: string | null;
};

const valorBaixado = (t: TituloCaixa) => toNum(t.valor_baixa ?? t.valor);

/* ───────────────────────────── Meses ───────────────────────────── */

/** "2026-12" de uma data ISO. */
export const mesDe = (iso: string) => iso.slice(0, 7);

/** Primeiro dia do mês `delta` meses depois do mês de `iso` ("yyyy-mm-01"). */
export function inicioDoMes(iso: string, delta = 0): string {
  const [y, m] = iso.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 10);
}

/** Período do mês inteiro `delta` meses depois do mês de `iso`. */
export function periodoDoMes(iso: string, delta = 0): Periodo {
  return limitesDoMes(inicioDoMes(iso, delta));
}

const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** "dez" ou, com ano, "dez/26". */
export function rotuloMes(mesOuIso: string, comAno = false): string {
  const [y, m] = mesOuIso.split("-").map(Number);
  const nome = MESES_CURTOS[(m - 1 + 12) % 12];
  return comAno ? `${nome}/${String(y).slice(2)}` : nome;
}

/* ───────────────────────────── Contas bancárias ───────────────────────────── */

export type ContaBancaria = {
  id: string;
  banco_codigo: string;
  banco_nome: string;
  agencia: string;
  conta: string;
  tipo: string | null;
  descricao: string | null;
  ativo: boolean;
  /** Migration 186. null = não informado (ou 186 ainda não aplicada). */
  saldo_inicial: number | null;
  saldo_em: string | null;
};

export type SaldoConta = {
  conta: ContaBancaria;
  /** Saldo informado (com data). */
  informado: boolean;
  /** Saldo hoje: informado + recebimentos − pagamentos baixados na conta depois da data. */
  saldo: number;
  entradas: number;
  saidas: number;
};

export type SaldoCaixa = {
  contas: SaldoConta[];
  /** Soma das contas ativas com saldo informado. */
  total: number;
  /** Pelo menos uma conta ativa tem saldo informado. */
  informado: boolean;
  /** Contas ativas sem saldo informado (fora do total). */
  semSaldo: number;
  /** Data mais antiga entre os saldos informados. */
  desde: string | null;
};

/** "Banco do Brasil · ag 1234 · cc 56789-0" ou a descrição dada pelo produtor. */
export function nomeDaConta(c: Pick<ContaBancaria, "banco_nome" | "agencia" | "conta" | "descricao">): string {
  const d = c.descricao?.trim();
  if (d) return d;
  return [c.banco_nome?.trim(), c.agencia ? `ag ${c.agencia}` : "", c.conta ? `cc ${c.conta}` : ""].filter(Boolean).join(" · ");
}

/**
 * Saldo de hoje por conta. O saldo informado vale para o FIM do dia saldo_em:
 * só entram as baixas da própria conta com data_baixa depois dele (e até hoje).
 * Conta inativa fica na lista, mas fora do total.
 */
export function saldoDasContas(contas: ContaBancaria[], titulos: TituloCaixa[], hoje: string): SaldoCaixa {
  const porConta = new Map<string, TituloCaixa[]>();
  for (const t of titulos) {
    if (t.status !== "pago" || !t.bank_account_id || !t.data_baixa) continue;
    const l = porConta.get(t.bank_account_id) ?? [];
    l.push(t);
    porConta.set(t.bank_account_id, l);
  }
  let total = 0;
  let semSaldo = 0;
  let desde: string | null = null;
  const lista: SaldoConta[] = contas.map((conta) => {
    const informado = conta.saldo_inicial != null && !!conta.saldo_em;
    let entradas = 0;
    let saidas = 0;
    if (informado) {
      for (const t of porConta.get(conta.id) ?? []) {
        const d = t.data_baixa as string;
        if (d <= (conta.saldo_em as string) || d > hoje) continue;
        if (t.tipo === "receber") entradas += valorBaixado(t);
        else if (t.tipo === "pagar") saidas += valorBaixado(t);
      }
    }
    const saldo = informado ? arred(toNum(conta.saldo_inicial) + entradas - saidas) : 0;
    if (conta.ativo) {
      if (informado) {
        total += saldo;
        if (!desde || (conta.saldo_em as string) < desde) desde = conta.saldo_em;
      } else semSaldo += 1;
    }
    return { conta, informado, saldo, entradas: arred(entradas), saidas: arred(saidas) };
  });
  const ativosInformados = lista.filter((s) => s.conta.ativo && s.informado).length;
  return { contas: lista, total: arred(total), informado: ativosInformados > 0, semSaldo, desde };
}

/* ───────────────────────────── Estimativa pelo histórico ───────────────────────────── */

export type Recorrente = {
  categoriaId: string;
  /** Média mensal dos meses com gasto na janela (3 meses fechados). */
  media: number;
  /** Dia típico do vencimento (mediana), 1–31. */
  dia: number;
  /** Meses da janela com gasto (2 ou 3). */
  meses: number;
};

export type ItemEstimado = {
  categoriaId: string;
  vencimento: string;
  valor: number;
  /** "yyyy-mm" do mês estimado. */
  mes: string;
};

/** Janela do histórico: os 3 meses fechados antes do mês de `hoje`. */
export function janelaHistorico(hoje: string): Periodo {
  return { inicio: inicioDoMes(hoje, -3), fim: somaDias(inicioDoMes(hoje), -1) };
}

const real = (t: TituloCaixa) => t.status === "aberto" || t.status === "pago";

/**
 * Categorias de gasto recorrente: conta a pagar com categoria, em aberto ou
 * paga, vencendo em pelo menos 2 dos 3 últimos meses fechados. Valor mensal =
 * média dos meses COM gasto (PREMISSA: um mês sem a conta na janela costuma
 * ser conta ainda não lançada, não gasto zero; sensibilidade: para uma conta
 * bimestral a estimativa dobra — erra para o lado do caixa apertado).
 */
export function recorrentesPorHistorico(titulos: TituloCaixa[], hoje: string): Recorrente[] {
  const j = janelaHistorico(hoje);
  const porCat = new Map<string, { meses: Map<string, number>; dias: number[] }>();
  for (const t of titulos) {
    if (t.tipo !== "pagar" || !real(t) || !t.categoria_id) continue;
    if (t.vencimento < j.inicio || t.vencimento > j.fim) continue;
    let c = porCat.get(t.categoria_id);
    if (!c) { c = { meses: new Map(), dias: [] }; porCat.set(t.categoria_id, c); }
    const m = mesDe(t.vencimento);
    c.meses.set(m, (c.meses.get(m) ?? 0) + toNum(t.valor));
    c.dias.push(Number(t.vencimento.slice(8, 10)));
  }
  const lista: Recorrente[] = [];
  for (const [categoriaId, c] of porCat) {
    const valores = [...c.meses.values()].filter((v) => v > 0);
    if (valores.length < 2) continue;
    const dias = [...c.dias].sort((a, b) => a - b);
    const dia = dias[Math.floor((dias.length - 1) / 2)];
    lista.push({ categoriaId, media: arred(valores.reduce((s, v) => s + v, 0) / valores.length), dia, meses: valores.length });
  }
  return lista.sort((a, b) => b.media - a.media || a.categoriaId.localeCompare(b.categoriaId));
}

/**
 * Camada "estimado pelo histórico", de hoje até `ate`. Por categoria
 * recorrente e mês: se o mês já tem PREVISÃO da categoria, nada (a previsão do
 * produtor vale); senão completa o que falta para a média, descontando o que
 * já está lançado no mês (em aberto ou pago, pelo vencimento). Cai no dia
 * típico; no mês corrente, se o dia já passou, cai hoje.
 */
export function estimarPorHistorico(titulos: TituloCaixa[], hoje: string, ate: string): ItemEstimado[] {
  const recorrentes = recorrentesPorHistorico(titulos, hoje);
  if (recorrentes.length === 0 || ate < hoje) return [];
  const chave = (cat: string, mes: string) => `${cat}|${mes}`;
  const lancado = new Map<string, number>();
  const comPrevisao = new Set<string>();
  for (const t of titulos) {
    if (t.tipo !== "pagar" || !t.categoria_id) continue;
    const k = chave(t.categoria_id, mesDe(t.vencimento));
    if (t.status === "previsto") comPrevisao.add(k);
    else if (real(t)) lancado.set(k, (lancado.get(k) ?? 0) + toNum(t.valor));
  }
  const itens: ItemEstimado[] = [];
  const mesHoje = mesDe(hoje);
  for (let delta = 0; ; delta++) {
    const ini = inicioDoMes(hoje, delta);
    if (ini > ate) break;
    const mes = mesDe(ini);
    const { fim } = limitesDoMes(ini);
    for (const r of recorrentes) {
      const k = chave(r.categoriaId, mes);
      if (comPrevisao.has(k)) continue;
      const falta = arred(r.media - (lancado.get(k) ?? 0));
      if (falta <= 0.005) continue;
      let dia = `${mes}-${String(Math.min(r.dia, Number(fim.slice(8, 10)))).padStart(2, "0")}`;
      if (mes === mesHoje && dia < hoje) dia = hoje;
      if (dia > ate) continue;
      itens.push({ categoriaId: r.categoriaId, vencimento: dia, valor: falta, mes });
    }
  }
  return itens.sort((a, b) => a.vencimento.localeCompare(b.vencimento) || b.valor - a.valor);
}

/* ───────────────────────────── Projeção ───────────────────────────── */

export type Camadas = { lancado: number; previsto: number; estimado: number };
const camadasVazias = (): Camadas => ({ lancado: 0, previsto: 0, estimado: 0 });
const somaCamadas = (c: Camadas) => arred(c.lancado + c.previsto + c.estimado);
const fecharCamadas = (c: Camadas): Camadas => ({ lancado: arred(c.lancado), previsto: arred(c.previsto), estimado: arred(c.estimado) });

export type Fluxo = {
  entra: Camadas;
  sai: Camadas;
  /** Entradas − saídas, todas as camadas. */
  liquido: number;
};

export type PeriodoProjetado = Fluxo & Periodo & {
  /** Saldo no fim do período: saldo inicial + atraso + líquidos até aqui. */
  saldo: number;
};

export type ProjecaoCaixa = {
  /** Saldo em caixa hoje (0 quando não informado). */
  saldoInicial: number;
  /** Partiu de um saldo informado (false = partiu de zero). */
  comSaldo: boolean;
  /** Contas vencidas e previsões com data passada: entram logo no início. */
  atraso: Fluxo;
  periodos: PeriodoProjetado[];
  /** Primeiro período que termina com saldo negativo. */
  negativo: PeriodoProjetado | null;
  /** A camada estimada entrou com algum valor. */
  usouEstimativa: boolean;
  /** Soma dos períodos (sem o atraso). */
  totais: Fluxo;
};

function fecharFluxo(entra: Camadas, sai: Camadas): Fluxo {
  const e = fecharCamadas(entra);
  const s = fecharCamadas(sai);
  return { entra: e, sai: s, liquido: arred(somaCamadas(e) - somaCamadas(s)) };
}

/** Semanas de 7 dias a partir de hoje (hoje incluído). */
export function semanasDesde(hoje: string, n: number): Periodo[] {
  return Array.from({ length: Math.max(1, Math.floor(n)) }, (_, i) => ({ inicio: somaDias(hoje, i * 7), fim: somaDias(hoje, i * 7 + 6) }));
}

/** O resto do mês corrente (de hoje ao último dia) e os `n − 1` meses seguintes inteiros. */
export function mesesDesde(hoje: string, n: number): Periodo[] {
  return Array.from({ length: Math.max(1, Math.floor(n)) }, (_, i) => {
    const p = periodoDoMes(hoje, i);
    return i === 0 ? { inicio: hoje, fim: p.fim } : p;
  });
}

/** Blocos de dias corridos a partir de hoje: [hoje, hoje+30−1], [hoje+30, hoje+60−1]… */
export function blocosDeDias(hoje: string, tamanho: number, n: number): Periodo[] {
  return Array.from({ length: n }, (_, i) => ({ inicio: somaDias(hoje, i * tamanho), fim: somaDias(hoje, (i + 1) * tamanho - 1) }));
}

/**
 * Projeção de caixa em períodos consecutivos a partir de hoje. Entram contas
 * em aberto e previsões (pagas e canceladas ficam de fora) e, se dada, a
 * camada estimada. O que venceu e não foi baixado entra no saldo logo no
 * início (atraso). Sem saldo informado, parte de zero.
 */
export function projetarCaixa(o: {
  titulos: TituloCaixa[];
  estimados?: ItemEstimado[];
  hoje: string;
  periodos: Periodo[];
  saldoInicial: number | null;
}): ProjecaoCaixa {
  const { hoje, periodos } = o;
  const brutos = periodos.map((p) => ({ p, entra: camadasVazias(), sai: camadasVazias() }));
  const at = { entra: camadasVazias(), sai: camadasVazias() };
  const fim = periodos.length ? periodos[periodos.length - 1].fim : hoje;
  const indice = (iso: string) => {
    for (let i = 0; i < brutos.length; i++) if (iso >= brutos[i].p.inicio && iso <= brutos[i].p.fim) return i;
    return -1;
  };
  const somar = (alvo: { entra: Camadas; sai: Camadas }, tipo: string, camada: keyof Camadas, v: number) => {
    if (tipo === "receber") alvo.entra[camada] += v;
    else if (tipo === "pagar") alvo.sai[camada] += v;
  };

  for (const t of o.titulos) {
    const camada: keyof Camadas | null = t.status === "aberto" ? "lancado" : t.status === "previsto" ? "previsto" : null;
    if (!camada) continue;
    if (t.vencimento < hoje) { somar(at, t.tipo, camada, toNum(t.valor)); continue; }
    if (t.vencimento > fim) continue;
    const i = indice(t.vencimento);
    if (i >= 0) somar(brutos[i], t.tipo, camada, toNum(t.valor));
  }
  let usouEstimativa = false;
  for (const e of o.estimados ?? []) {
    if (e.vencimento < hoje || e.vencimento > fim) continue;
    const i = indice(e.vencimento);
    if (i < 0) continue;
    brutos[i].sai.estimado += e.valor;
    if (e.valor > 0) usouEstimativa = true;
  }

  const comSaldo = o.saldoInicial != null && Number.isFinite(o.saldoInicial);
  const saldoInicial = comSaldo ? arred(o.saldoInicial as number) : 0;
  const atraso = fecharFluxo(at.entra, at.sai);
  let acc = arred(saldoInicial + atraso.liquido);
  let negativo: PeriodoProjetado | null = null;
  const tot = { entra: camadasVazias(), sai: camadasVazias() };
  const lista: PeriodoProjetado[] = brutos.map((b) => {
    const f = fecharFluxo(b.entra, b.sai);
    acc = arred(acc + f.liquido);
    for (const k of ["lancado", "previsto", "estimado"] as const) { tot.entra[k] += f.entra[k]; tot.sai[k] += f.sai[k]; }
    const p: PeriodoProjetado = { ...b.p, ...f, saldo: acc };
    if (!negativo && acc < 0) negativo = p;
    return p;
  });
  return { saldoInicial, comSaldo, atraso, periodos: lista, negativo, usouEstimativa, totais: fecharFluxo(tot.entra, tot.sai) };
}

/* ───────────────────────────── Caixa mês a mês ───────────────────────────── */

export type PontoMensal = {
  /** "yyyy-mm". */
  mes: string;
  /** Realizado: recebido e pago no mês (pela data da baixa). */
  entradas: number;
  saidas: number;
  /** A acontecer no mês: contas em aberto, previsões e estimativa (o atraso entra no mês corrente). */
  entradasPrevistas: number;
  saidasPrevistas: number;
  /** Saldo no fim do mês, refeito a partir do saldo de hoje (meses fechados). */
  saldoRealizado: number | null;
  /** Saldo projetado no fim do mês (mês corrente em diante; o último mês fechado liga as duas linhas). */
  saldoProjetado: number | null;
  passado: boolean;
  corrente: boolean;
};

/**
 * Seis meses de caixa realizado e seis de previsto, com o saldo no fim de
 * cada mês. Passado: o que foi baixado (data_baixa). Mês corrente: o baixado
 * até hoje + o que ainda vence até o fim do mês + o atraso. Futuro: contas,
 * previsões e estimativa pelo vencimento.
 *
 * Saldo dos meses fechados = saldo de hoje − as baixas depois do fim do mês
 * (PREMISSA: todo dinheiro passa pelas contas e toda baixa foi lançada; sem
 * isso o passado fica aproximado). Sem saldo informado, só a linha projetada,
 * partindo de zero.
 */
export function caixaMesAMes(o: {
  titulos: TituloCaixa[];
  estimados?: ItemEstimado[];
  hoje: string;
  saldoHoje: number | null;
  mesesAntes?: number;
  mesesDepois?: number;
}): PontoMensal[] {
  const { hoje } = o;
  const antes = Math.max(0, Math.floor(o.mesesAntes ?? 5));
  const depois = Math.max(0, Math.floor(o.mesesDepois ?? 6));
  const mesHoje = mesDe(hoje);
  const pontos: PontoMensal[] = [];
  for (let d = -antes; d <= depois; d++) {
    const mes = mesDe(inicioDoMes(hoje, d));
    pontos.push({
      mes, entradas: 0, saidas: 0, entradasPrevistas: 0, saidasPrevistas: 0,
      saldoRealizado: null, saldoProjetado: null, passado: mes < mesHoje, corrente: mes === mesHoje,
    });
  }
  const porMes = new Map(pontos.map((p) => [p.mes, p]));
  const primeiro = pontos[0].mes;
  const ultimo = pontos[pontos.length - 1].mes;

  for (const t of o.titulos) {
    if (t.status === "pago" && t.data_baixa && t.data_baixa <= hoje) {
      const p = porMes.get(mesDe(t.data_baixa));
      if (p) {
        if (t.tipo === "receber") p.entradas += valorBaixado(t);
        else if (t.tipo === "pagar") p.saidas += valorBaixado(t);
      }
      continue;
    }
    if (t.status !== "aberto" && t.status !== "previsto") continue;
    const mes = t.vencimento < hoje ? mesHoje : mesDe(t.vencimento);
    if (mes < primeiro || mes > ultimo) continue;
    const p = porMes.get(mes);
    if (!p) continue;
    if (t.tipo === "receber") p.entradasPrevistas += toNum(t.valor);
    else if (t.tipo === "pagar") p.saidasPrevistas += toNum(t.valor);
  }
  for (const e of o.estimados ?? []) {
    if (e.vencimento < hoje) continue;
    const p = porMes.get(mesDe(e.vencimento));
    if (p) p.saidasPrevistas += e.valor;
  }
  for (const p of pontos) {
    p.entradas = arred(p.entradas); p.saidas = arred(p.saidas);
    p.entradasPrevistas = arred(p.entradasPrevistas); p.saidasPrevistas = arred(p.saidasPrevistas);
  }

  const comSaldo = o.saldoHoje != null && Number.isFinite(o.saldoHoje);
  const s0 = comSaldo ? (o.saldoHoje as number) : 0;
  if (comSaldo) {
    // Para trás: saldo no fim do mês = saldo de hoje − líquido baixado depois do fim do mês.
    for (const p of pontos) {
      if (!p.passado) continue;
      const fimMes = limitesDoMes(`${p.mes}-01`).fim;
      let depoisDoFim = 0;
      for (const t of o.titulos) {
        if (t.status !== "pago" || !t.data_baixa || t.data_baixa <= fimMes || t.data_baixa > hoje) continue;
        depoisDoFim += t.tipo === "receber" ? valorBaixado(t) : t.tipo === "pagar" ? -valorBaixado(t) : 0;
      }
      p.saldoRealizado = arred(s0 - depoisDoFim);
    }
  }
  // Para frente: saldo de hoje + o que falta acontecer, mês a mês.
  let acc = s0;
  for (const p of pontos) {
    if (p.passado) continue;
    acc = arred(acc + p.entradasPrevistas - p.saidasPrevistas);
    p.saldoProjetado = acc;
  }
  // Liga as linhas: o último mês fechado também é o ponto de partida da projetada.
  if (comSaldo) {
    const ultimoFechado = [...pontos].reverse().find((p) => p.passado);
    if (ultimoFechado) ultimoFechado.saldoProjetado = ultimoFechado.saldoRealizado;
  }
  return pontos;
}

/** Semana (rótulo "dd/mm") em que o saldo projetado fica negativo, ou null. */
export function semanaNegativa(p: ProjecaoCaixa): string | null {
  if (!p.negativo) return null;
  return `${p.negativo.inicio.slice(8, 10)}/${p.negativo.inicio.slice(5, 7)}`;
}

/** Saldo projetado no fim do período que contém `iso` (ou o último, se passar do fim). */
export function saldoEm(p: ProjecaoCaixa, iso: string): number {
  if (p.periodos.length === 0) return arred(p.saldoInicial + p.atraso.liquido);
  for (const x of p.periodos) if (iso <= x.fim) return x.saldo;
  return p.periodos[p.periodos.length - 1].saldo;
}

/** Dias corridos de hoje até `iso`. */
export const diasAte = (hoje: string, iso: string) => diasEntre(hoje, iso);
