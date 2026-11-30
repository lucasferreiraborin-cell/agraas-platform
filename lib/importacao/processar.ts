/**
 * Planilha bruta → prévia. Puro: recebe as linhas (string[][]) e o que já
 * existe no banco; devolve linhas normalizadas, ocorrências por linha
 * (aviso = entra com ressalva; bloqueio = não entra) e os totais de controle
 * que a conferência relê do banco depois da carga.
 */

import type {
  Campo, Existente, LinhaAnimal, Mapeamento, Ocorrencia, Origem, Previa, Reprodutivo,
  ResumoPrevia, Sexo, StatusAnimal, TotaisImportacao,
} from "@/lib/importacao/tipos";
import { chaveCodigo, limparCodigo, maeDoCodigo } from "@/lib/importacao/codigo";
import { cortar, limparTexto, normalizarRotulo, semAcento } from "@/lib/importacao/texto";
import { centesimos, idadeEmMeses, parseData, parseInteiro, parseNumero } from "@/lib/importacao/valores";
import {
  CONTA_DA_CATEGORIA, derivarCategoria, normalizarCategoria, normalizarRaca,
  normalizarSexo, normalizarSituacao, sexoDaCategoria,
} from "@/lib/importacao/animal";
import { detectarCabecalho, ehCabecalhoRepetido, sugerirMapeamento } from "@/lib/importacao/perfil";

export type OpcoesProcessamento = {
  origem: Origem;
  /** Hoje (America/Sao_Paulo), ISO — valida datas futuras e calcula idade. */
  hoje: string;
  /** chave do código → o que já existe no banco (cadastro mais antigo). */
  existentes: ReadonlyMap<string, Existente>;
  /** Números das linhas no arquivo (default: posição + 1). */
  numeros?: number[];
  mapeamento?: Mapeamento;
  /** Índice (0-based) do cabeçalho; default: detectado. */
  indiceCabecalho?: number;
  /** Data das pesagens quando a planilha não traz a data do peso. */
  dataPesagem?: string | null;
  importarPesos?: boolean;
};

const LIMITES = {
  codigo: 60, nome: 120, registro: 60, raca: 60, categoria: 60, observacoes: 1000, extra: 120,
  pesoMin: 10, pesoMax: 1500, pesoNascerMin: 5, pesoNascerMax: 100,
  nascimentoMin: "1980-01-01", pesagemMin: "1990-01-01",
};

/** "A123", "1031/26", "BER-001", "T-01", "4521": cara de brinco. "Pasto 3" não. */
export function pareceCodigo(v: string): boolean {
  return /^[A-Za-z]{0,4}[-\s./]?\d[\dA-Za-z./-]*$/.test(limparTexto(v));
}

/** Linha de total/rodapé de relatório ("Total de animais: 1.450"). */
function ehRodape(celulas: string[]): boolean {
  const primeira = celulas.map(limparTexto).find(Boolean) ?? "";
  return /^(total|qtd|quantidade|registros|n[ºo°] de animais|emitido|pagina)\b/i.test(semAcento(primeira));
}

type Bruta = {
  linha: number;
  codigo: string;
  chave: string;
  assinatura: string;
  paiTexto: string;
  maeTexto: string;
  /** Sexo veio da categoria, não da coluna sexo. */
  sexoDeduzido: boolean;
  dados: Omit<LinhaAnimal, "pai_codigo" | "mae_codigo" | "mae_inferida" | "linha" | "codigo" | "chave" | "existente">;
};

export function processarPlanilha(brutas: string[][], op: OpcoesProcessamento): Previa {
  const numeros = op.numeros ?? brutas.map((_, i) => i + 1);
  const deteccao = op.indiceCabecalho != null
    ? { indice: Math.max(0, Math.min(op.indiceCabecalho, Math.max(0, brutas.length - 1))), reconhecido: false }
    : detectarCabecalho(brutas);
  const indiceCabecalho = deteccao.indice;
  const cabecalho = (brutas[indiceCabecalho] ?? []).map(limparTexto);
  const cabecalhoNorm = cabecalho.map(normalizarRotulo);
  const sugestao = sugerirMapeamento(cabecalho, brutas.slice(indiceCabecalho + 1, indiceCabecalho + 60));
  const mapeamento: Mapeamento = op.mapeamento ?? sugestao.mapeamento;
  const reconhecido = op.mapeamento ? false : sugestao.reconhecido;
  const importarPesos = op.importarPesos !== false;
  const temColunaDataPeso = mapeamento.data_peso != null;

  const ocorrencias: Ocorrencia[] = [];
  const resumo: ResumoPrevia = {
    linhas_lidas: 0, bloqueadas: 0, ignoradas: 0, com_aviso: 0, categorias_derivadas: 0,
    maes_inferidas: 0, pais_so_texto: 0, duplicados_na_base: 0, pesos_sem_data: 0, categorias_genericas: 0,
  };
  let pesoSemDataNaPlanilha = 0;

  const validas: Bruta[] = [];
  const primeiraPorChave = new Map<string, Bruta>();

  for (let i = indiceCabecalho + 1; i < brutas.length; i++) {
    const celulas = brutas[i] ?? [];
    const linha = numeros[i] ?? i + 1;
    const preenchidas = celulas.filter(c => limparTexto(c)).length;
    if (preenchidas === 0) continue;
    if (ehCabecalhoRepetido(celulas, cabecalhoNorm)) { resumo.ignoradas++; continue; }

    const ler = (c: Campo) => {
      const idx = mapeamento[c];
      return idx == null ? "" : limparTexto(celulas[idx] ?? "");
    };
    const codigoBruto = ler("codigo");

    if (!codigoBruto || ehRodape([codigoBruto])) {
      // Rodapé ("Total: 1.450") e subtítulo de grupo ("Pasto 3") não são animal.
      if (ehRodape(celulas) || preenchidas <= 1) { resumo.ignoradas++; continue; }
      resumo.linhas_lidas++;
      resumo.bloqueadas++;
      ocorrencias.push({ linha, nivel: "bloqueio", campo: "codigo", motivo: "linha sem brinco/código do animal" });
      continue;
    }
    // Subtítulo de grupo ("Pasto 3", "Lote Engorda") sozinho na coluna do brinco.
    if (preenchidas === 1 && !pareceCodigo(codigoBruto)) { resumo.ignoradas++; continue; }
    resumo.linhas_lidas++;

    const avisosDaLinha: Ocorrencia[] = [];
    const aviso = (campo: Campo | null, motivo: string) => avisosDaLinha.push({ linha, nivel: "aviso", campo, motivo });
    const bloquear = (campo: Campo | null, motivo: string) => {
      resumo.bloqueadas++;
      ocorrencias.push({ linha, nivel: "bloqueio", campo, motivo });
    };

    const codigo = limparCodigo(codigoBruto);
    const chave = chaveCodigo(codigo);
    if (!chave) { bloquear("codigo", "código vazio depois da limpeza"); continue; }
    if (codigo.length > LIMITES.codigo) { bloquear("codigo", `código com mais de ${LIMITES.codigo} caracteres`); continue; }

    // ── Sexo, situação, categoria ────────────────────────────────────────────
    const sexoTxt = ler("sexo");
    let sexo: Sexo | null = null;
    const sexoLido = normalizarSexo(sexoTxt);
    if (sexoLido === undefined) aviso("sexo", `sexo não reconhecido: "${cortar(sexoTxt, 30)}"`);
    else sexo = sexoLido;

    const situacaoTxt = ler("situacao");
    const situacao = normalizarSituacao(situacaoTxt);
    let status: StatusAnimal | null = situacao.status;
    const reprodutivo: Reprodutivo | null = situacao.reprodutivo;
    if (!situacao.reconhecida) {
      aviso("situacao", `situação não reconhecida: "${cortar(situacaoTxt, 30)}" — entra como ativo`);
      status = null;
    }

    // ── Datas e idade ────────────────────────────────────────────────────────
    let nascimento: string | null = null;
    const nascTxt = ler("nascimento");
    if (nascTxt) {
      const d = parseData(nascTxt, op.hoje);
      if (!d.iso) aviso("nascimento", `${d.erro ?? "data inválida"} — nascimento não importado`);
      else if (d.iso > op.hoje) aviso("nascimento", `nascimento no futuro (${d.iso}) — não importado`);
      else if (d.iso < LIMITES.nascimentoMin) aviso("nascimento", `nascimento antes de 1980 (${d.iso}) — não importado`);
      else {
        nascimento = d.iso;
        if (d.aviso) aviso("nascimento", d.aviso);
      }
    }
    let idadeMeses: number | null = nascimento ? idadeEmMeses(nascimento, op.hoje) : null;
    const idadeTxt = ler("idade_meses");
    if (idadeMeses == null && idadeTxt) {
      const n = parseNumero(idadeTxt, op.origem);
      if (n != null && n >= 0 && n < 400) idadeMeses = Math.floor(n);
    }

    const ordemTxt = ler("ordem_parto");
    const ordemParto = ordemTxt ? parseInteiro(ordemTxt, op.origem) : null;
    if (ordemTxt && (ordemParto == null || ordemParto > 30)) aviso("ordem_parto", `ordem de parto não reconhecida: "${cortar(ordemTxt, 20)}"`);
    const tipoTxt = ler("tipo");

    const categoriaTxt = ler("categoria");
    const lida = normalizarCategoria(categoriaTxt, sexo, reprodutivo);
    let categoria = lida.categoria;
    let categoriaDerivada = false;
    if (categoria && !lida.reconhecida) {
      aviso("categoria", `categoria "${cortar(categoria, 30)}" sem conta contábil específica — vai para a conta genérica de animais (1.1.06)`);
    }
    if (!categoria) {
      const der = derivarCategoria({ sexo, idadeMeses, ordemParto: ordemParto != null && ordemParto <= 30 ? ordemParto : null, reprodutivo, tipo: tipoTxt });
      if (der) {
        categoria = der.categoria;
        categoriaDerivada = true;
        aviso("categoria", der.motivo);
      } else {
        aviso("categoria", "sem categoria e sem dados para deduzir — vai para a conta genérica de animais (1.1.06)");
      }
    }
    let sexoDeduzido = false;
    if (!sexo) {
      const doCat = sexoDaCategoria(categoria);
      if (doCat) {
        sexo = doCat;
        sexoDeduzido = true;
        aviso("sexo", "sexo deduzido da categoria");
      }
    } else {
      const doCat = sexoDaCategoria(categoria);
      if (doCat && doCat !== sexo) aviso("categoria", `categoria "${categoria}" não combina com o sexo informado`);
    }

    // ── Pesos ────────────────────────────────────────────────────────────────
    let peso: number | null = null;
    let dataPeso: string | null = null;
    const pesoTxt = ler("peso");
    if (pesoTxt && importarPesos) {
      const p = parseNumero(pesoTxt, op.origem);
      if (p == null) aviso("peso", `peso não reconhecido: "${cortar(pesoTxt, 20)}" — não importado`);
      else if (p < LIMITES.pesoMin || p > LIMITES.pesoMax) aviso("peso", `peso fora da faixa de 10 a 1.500 kg (${p}) — não importado`);
      else {
        const dTxt = ler("data_peso");
        let data: string | null = null;
        if (dTxt) {
          const d = parseData(dTxt, op.hoje);
          if (d.iso) data = d.iso;
          else aviso("data_peso", `${d.erro ?? "data inválida"} — peso não importado`);
        } else {
          if (temColunaDataPeso || !op.dataPesagem) pesoSemDataNaPlanilha++;
          data = op.dataPesagem ?? null;
        }
        if (!data) {
          if (!dTxt) { resumo.pesos_sem_data++; aviso("peso", "peso sem data da pesagem — não importado"); }
        } else if (data > op.hoje) aviso("data_peso", `pesagem no futuro (${data}) — peso não importado`);
        else if (data < LIMITES.pesagemMin) aviso("data_peso", `pesagem antes de 1990 (${data}) — peso não importado`);
        else if (nascimento && data < nascimento) aviso("data_peso", "pesagem antes do nascimento — peso não importado");
        else {
          peso = centesimos(p) / 100;
          dataPeso = data;
        }
      }
    }

    let pesoNascer: number | null = null;
    const pnTxt = ler("peso_nascer");
    if (pnTxt) {
      const p = parseNumero(pnTxt, op.origem);
      if (p == null || p < LIMITES.pesoNascerMin || p > LIMITES.pesoNascerMax) aviso("peso_nascer", `peso ao nascer fora da faixa de 5 a 100 kg ("${cortar(pnTxt, 20)}") — não importado`);
      else pesoNascer = centesimos(p) / 100;
    }

    // ── Textos e extras (animals.dados_importados) ───────────────────────────
    const nome = cortar(ler("nome"), LIMITES.nome) || null;
    const numeroRegistro = cortar(ler("numero_registro"), LIMITES.registro) || null;
    const raca = normalizarRaca(cortar(ler("raca"), LIMITES.raca));
    const observacoes = cortar(ler("observacoes"), LIMITES.observacoes) || null;
    const extras: Record<string, string> = {};
    const guardar = (k: string, v: string) => { if (v) extras[k] = cortar(v, LIMITES.extra); };
    if (ordemParto != null && ordemParto <= 30) extras.ordem_parto = String(ordemParto);
    guardar("tipo", tipoTxt);
    guardar("situacao", situacaoTxt);
    guardar("pasto", ler("pasto"));
    guardar("lote_alimentar", ler("lote_alimentar"));
    guardar("grau_sangue", ler("grau_sangue"));
    if (categoriaTxt && categoriaTxt !== categoria) guardar("categoria_origem", categoriaTxt);
    if (idadeTxt && !nascimento) guardar("idade_meses", idadeTxt);

    const dados: Bruta["dados"] = {
      nome, numero_registro: numeroRegistro, sexo, nascimento, raca,
      categoria: categoria ? cortar(categoria, LIMITES.categoria) : null, categoria_derivada: categoriaDerivada,
      status, peso_nascer: pesoNascer, observacoes, peso, data_peso: dataPeso, extras,
    };
    const assinatura = JSON.stringify([dados, ler("pai"), ler("mae")]);

    // ── Código repetido na própria planilha ──────────────────────────────────
    const primeira = primeiraPorChave.get(chave);
    if (primeira) {
      if (primeira.assinatura === assinatura) {
        resumo.ignoradas++;
        resumo.linhas_lidas--;
        ocorrencias.push({ linha, nivel: "aviso", campo: "codigo", motivo: `linha repetida (igual à linha ${primeira.linha}) — ignorada` });
      } else {
        bloquear("codigo", `código repetido na planilha (já na linha ${primeira.linha}) — vale a primeira`);
      }
      continue;
    }

    const bruta: Bruta = {
      linha, codigo, chave, assinatura, sexoDeduzido, dados,
      paiTexto: cortar(ler("pai"), LIMITES.extra), maeTexto: cortar(ler("mae"), LIMITES.extra),
    };
    primeiraPorChave.set(chave, bruta);
    validas.push(bruta);
    ocorrencias.push(...avisosDaLinha);
  }

  // ── Já cadastrados: o que a planilha INFORMA sobrescreve; o que o motor
  // DEDUZIU (categoria por idade, sexo pela categoria) não passa por cima do
  // que já está no banco — só preenche vazio.
  const linhas: LinhaAnimal[] = validas.map(b => {
    const ex = op.existentes.get(b.chave);
    const d = { ...b.dados, extras: { ...b.dados.extras } };
    if (ex && ex.n > 1) resumo.duplicados_na_base++;
    if (ex?.categoria && d.categoria_derivada) { d.categoria = null; d.categoria_derivada = false; }
    if (ex?.sexo && b.sexoDeduzido) d.sexo = null;
    return {
      ...d, linha: b.linha, codigo: b.codigo, chave: b.chave, existente: !!ex,
      pai_codigo: null, mae_codigo: null, mae_inferida: false,
    };
  });

  // ── Genealogia: pai/mãe só viram vínculo se o animal está aqui ou no rebanho
  const chavesValidas = new Set(linhas.map(l => l.chave));
  const resolvivel = (k: string) => !!k && (chavesValidas.has(k) || op.existentes.has(k));

  // Padrão "mãe/ano" no código: só usa se o ano bate com o nascimento em ≥ 80%.
  let comAno = 0;
  let anoConfere = 0;
  for (const [i, l] of linhas.entries()) {
    if (validas[i].maeTexto) continue;
    const m = maeDoCodigo(l.codigo, l.nascimento);
    if (m && m.anoConfere != null) { comAno++; if (m.anoConfere) anoConfere++; }
  }
  const inferirMae = comAno >= 3 && anoConfere / comAno >= 0.8;

  linhas.forEach((l, i) => {
    const b = validas[i];
    if (b.paiTexto) {
      const k = chaveCodigo(b.paiTexto);
      if (k === l.chave) ocorrencias.push({ linha: l.linha, nivel: "aviso", campo: "pai", motivo: "pai igual ao próprio animal — ignorado" });
      else if (resolvivel(k)) l.pai_codigo = b.paiTexto;
      else { l.extras.pai = b.paiTexto; resumo.pais_so_texto++; ocorrencias.push({ linha: l.linha, nivel: "aviso", campo: "pai", motivo: "pai não está no rebanho — guardado como texto" }); }
    }
    if (b.maeTexto) {
      const k = chaveCodigo(b.maeTexto);
      if (k === l.chave) ocorrencias.push({ linha: l.linha, nivel: "aviso", campo: "mae", motivo: "mãe igual ao próprio animal — ignorada" });
      else if (resolvivel(k)) l.mae_codigo = b.maeTexto;
      else { l.extras.mae = b.maeTexto; resumo.pais_so_texto++; ocorrencias.push({ linha: l.linha, nivel: "aviso", campo: "mae", motivo: "mãe não está no rebanho — guardada como texto" }); }
    } else if (inferirMae) {
      const m = maeDoCodigo(l.codigo, l.nascimento);
      if (m && m.anoConfere !== false) {
        const k = chaveCodigo(m.mae);
        if (k !== l.chave && resolvivel(k)) {
          l.mae_codigo = m.mae;
          l.mae_inferida = true;
          l.extras.mae_inferida = m.mae;
          resumo.maes_inferidas++;
          ocorrencias.push({ linha: l.linha, nivel: "aviso", campo: "mae", motivo: "mãe deduzida do código (padrão mãe/ano)" });
        }
      }
    }
  });

  const ordenadas = ordenarPaisPrimeiro(linhas, ocorrencias);

  // ── Totais e resumo ──────────────────────────────────────────────────────────
  const totais = calcularTotais(ordenadas);
  for (const l of ordenadas) {
    if (l.categoria_derivada) resumo.categorias_derivadas++;
    if (l.categoria && !CONTA_DA_CATEGORIA[l.categoria]) resumo.categorias_genericas++;
    if (!l.categoria) resumo.categorias_genericas++;
  }
  resumo.com_aviso = new Set(ocorrencias.filter(o => o.nivel === "aviso").map(o => o.linha)).size;

  return {
    origem: op.origem,
    indiceCabecalho,
    linhaCabecalho: numeros[indiceCabecalho] ?? indiceCabecalho + 1,
    cabecalho,
    mapeamento,
    reconhecido,
    linhas: ordenadas,
    ocorrencias: ocorrencias.sort((a, b) => a.linha - b.linha),
    totais,
    resumo,
    pedeDataPesagem: importarPesos && mapeamento.peso != null && pesoSemDataNaPlanilha > 0,
  };
}

/**
 * Pais antes dos filhos (Kahn, estável): a gravação é em blocos, e o banco
 * resolve pai/mãe pelo que já está gravado — filho no bloco 1 com mãe no
 * bloco 5 ficaria sem mãe. Ciclo (dado errado) perde o vínculo que o fecha.
 */
export function ordenarPaisPrimeiro(linhas: LinhaAnimal[], ocorrencias: Ocorrencia[]): LinhaAnimal[] {
  const porChave = new Map(linhas.map((l, i) => [l.chave, i]));
  const pendentes = new Array<number>(linhas.length).fill(0);
  const filhos = new Map<number, number[]>();
  linhas.forEach((l, i) => {
    for (const cod of [l.pai_codigo, l.mae_codigo]) {
      if (!cod) continue;
      const p = porChave.get(chaveCodigo(cod));
      if (p == null || p === i) continue;
      pendentes[i]++;
      const lista = filhos.get(p) ?? [];
      lista.push(i);
      filhos.set(p, lista);
    }
  });

  const saida: number[] = [];
  const colocado = new Array<boolean>(linhas.length).fill(false);
  const fila: number[] = [];
  linhas.forEach((_, i) => { if (pendentes[i] === 0) fila.push(i); });
  let cabeca = 0;
  const avancar = () => {
    while (cabeca < fila.length) {
      const i = fila[cabeca++];
      if (colocado[i]) continue;
      colocado[i] = true;
      saida.push(i);
      for (const f of filhos.get(i) ?? []) {
        pendentes[f]--;
        if (pendentes[f] === 0) fila.push(f);
      }
    }
  };
  avancar();

  // Ciclo: solta o vínculo com pai/mãe ainda não colocado e segue.
  for (let i = 0; i < linhas.length; i++) {
    if (colocado[i]) continue;
    const l = linhas[i];
    for (const campo of ["pai_codigo", "mae_codigo"] as const) {
      const cod = l[campo];
      if (!cod) continue;
      const p = porChave.get(chaveCodigo(cod));
      if (p != null && !colocado[p]) {
        l[campo] = null;
        if (campo === "mae_codigo" && l.mae_inferida) { l.mae_inferida = false; delete l.extras.mae_inferida; }
        ocorrencias.push({ linha: l.linha, nivel: "aviso", campo: campo === "pai_codigo" ? "pai" : "mae", motivo: "genealogia circular — vínculo ignorado" });
      }
    }
    fila.push(i);
    avancar();
  }
  return saida.map(i => linhas[i]);
}

/** Totais de controle — exatamente o que _importacao_totais() relê do banco. */
export function calcularTotais(linhas: LinhaAnimal[]): TotaisImportacao {
  const t: TotaisImportacao = {
    linhas_validas: linhas.length, novos: 0, existentes: 0, machos: 0, femeas: 0, sem_sexo: 0,
    por_categoria: {}, pesagens: 0, soma_peso_kg: 0, com_pai: 0, com_mae: 0,
  };
  let soma = 0;
  for (const l of linhas) {
    if (l.existente) t.existentes++; else t.novos++;
    if (l.sexo === "Male") t.machos++;
    else if (l.sexo === "Female") t.femeas++;
    else t.sem_sexo++;
    if (l.categoria) t.por_categoria[l.categoria] = (t.por_categoria[l.categoria] ?? 0) + 1;
    if (l.peso != null && l.data_peso) { t.pesagens++; soma += centesimos(l.peso); }
    if (l.pai_codigo) t.com_pai++;
    if (l.mae_codigo) t.com_mae++;
  }
  t.soma_peso_kg = soma / 100;
  return t;
}
