/**
 * Motor de importação de animais — tipos. Tudo em lib/importacao é puro (sem
 * I/O, roda no navegador e no Jest), exceto leitura.ts, que usa os leitores de
 * lib/planilha (Node) e só pode ser importado no servidor.
 *
 * Contrato com o banco (migration 179): TotaisImportacao é o que a prévia
 * promete e o que conferir_importacao() relê do banco depois da carga. Mudou
 * uma chave aqui, muda em _importacao_totais() e em iniciar_importacao().
 */

export const CAMPOS = [
  "codigo", "numero_registro", "nome", "sexo", "nascimento", "raca", "categoria",
  "ordem_parto", "tipo", "situacao", "pasto", "lote_alimentar", "grau_sangue",
  "pai", "mae", "peso", "data_peso", "peso_nascer", "idade_meses", "observacoes",
] as const;
export type Campo = (typeof CAMPOS)[number];

export const ROTULO_CAMPO: Record<Campo, string> = {
  codigo: "Brinco / código",
  numero_registro: "Nº de registro",
  nome: "Nome",
  sexo: "Sexo",
  nascimento: "Nascimento",
  raca: "Raça",
  categoria: "Categoria",
  ordem_parto: "Ordem de parto",
  tipo: "Tipo",
  situacao: "Situação",
  pasto: "Pasto",
  lote_alimentar: "Lote alimentar",
  grau_sangue: "Grau de sangue",
  pai: "Pai",
  mae: "Mãe",
  peso: "Peso (kg)",
  data_peso: "Data da pesagem",
  peso_nascer: "Peso ao nascer (kg)",
  idade_meses: "Idade (meses)",
  observacoes: "Observações",
};

/** Campo → índice da coluna na planilha. */
export type Mapeamento = Partial<Record<Campo, number>>;

/** De onde vieram as células — muda a leitura de número (xlsx grava "1234.5"). */
export type Origem = "xlsx" | "csv" | "html" | "xml";

export type Sexo = "Male" | "Female";
/** Vocabulário de animals.status que o app entende (formatStatus em /animais). */
export type StatusAnimal = "active" | "inactive" | "sold" | "slaughtered";
export type Reprodutivo = "prenha" | "lactante" | "seca" | "vazia";

export type Nivel = "aviso" | "bloqueio";
export type Ocorrencia = { linha: number; nivel: Nivel; campo: Campo | null; motivo: string };

/** O que já existe no banco para uma chave de código (o cadastro mais antigo). */
export type Existente = { n: number; categoria: string | null; sexo: string | null };

/** Linha válida, normalizada, pronta para gravar. */
export type LinhaAnimal = {
  /** Número da linha no arquivo (o que o Excel mostra). */
  linha: number;
  codigo: string;
  /** chaveCodigo(codigo) — igual a public.chave_codigo_animal. */
  chave: string;
  existente: boolean;
  nome: string | null;
  numero_registro: string | null;
  sexo: Sexo | null;
  nascimento: string | null;
  raca: string | null;
  categoria: string | null;
  categoria_derivada: boolean;
  status: StatusAnimal | null;
  peso_nascer: number | null;
  observacoes: string | null;
  /** Só preenchido quando o pai/mãe está na planilha ou no rebanho. */
  pai_codigo: string | null;
  mae_codigo: string | null;
  mae_inferida: boolean;
  peso: number | null;
  data_peso: string | null;
  /** Campos sem coluna própria em animals → animals.dados_importados. */
  extras: Record<string, string>;
};

/** Linha como a RPC importar_animais_lote espera (jsonb_to_recordset). */
export type LinhaRpc = {
  linha: number;
  codigo: string;
  nome: string | null;
  numero_registro: string | null;
  sexo: Sexo | null;
  nascimento: string | null;
  raca: string | null;
  categoria: string | null;
  status: StatusAnimal | null;
  peso_nascer: number | null;
  observacoes: string | null;
  pai_codigo: string | null;
  mae_codigo: string | null;
  peso: number | null;
  data_peso: string | null;
  extras: Record<string, string> | null;
};

/** Totais de controle: prévia × banco. Chaves fixas (ver iniciar_importacao). */
export type TotaisImportacao = {
  linhas_validas: number;
  novos: number;
  existentes: number;
  machos: number;
  femeas: number;
  sem_sexo: number;
  por_categoria: Record<string, number>;
  pesagens: number;
  soma_peso_kg: number;
  com_pai: number;
  com_mae: number;
};

export const CHAVES_TOTAIS: ReadonlyArray<keyof TotaisImportacao> = [
  "linhas_validas", "novos", "existentes", "machos", "femeas", "sem_sexo",
  "por_categoria", "pesagens", "soma_peso_kg", "com_pai", "com_mae",
];

export type ResumoPrevia = {
  /** Linhas de dados abaixo do cabeçalho (sem as vazias). */
  linhas_lidas: number;
  bloqueadas: number;
  /** Rodapé, subtítulo, cabeçalho repetido, linha repetida idêntica. */
  ignoradas: number;
  com_aviso: number;
  categorias_derivadas: number;
  maes_inferidas: number;
  /** Pai/mãe que não está no rebanho — guardado como texto. */
  pais_so_texto: number;
  /** Códigos da planilha que já aparecem mais de uma vez no banco (D-11). */
  duplicados_na_base: number;
  /** Pesos sem data (nem na planilha, nem informada na tela) — não entram. */
  pesos_sem_data: number;
  /** Categoria sem conta CPC 29 específica (cai na genérica 1.1.06). */
  categorias_genericas: number;
};

export type Previa = {
  origem: Origem;
  /** Índice (0-based) da linha de cabeçalho nas linhas brutas. */
  indiceCabecalho: number;
  /** Número da linha de cabeçalho no arquivo. */
  linhaCabecalho: number;
  cabecalho: string[];
  mapeamento: Mapeamento;
  /** true quando o cabeçalho bateu com o perfil conhecido (Multbovinos e afins). */
  reconhecido: boolean;
  /** Linhas válidas, já em ordem de gravação (pais antes dos filhos). */
  linhas: LinhaAnimal[];
  ocorrencias: Ocorrencia[];
  totais: TotaisImportacao;
  resumo: ResumoPrevia;
  /** Há coluna de peso sem data: a tela pede a data das pesagens. */
  pedeDataPesagem: boolean;
};

/** Resultado de um bloco gravado (importar_animais_lote). */
export type TotaisBloco = {
  bloco: number | null;
  linhas: number;
  criados: number;
  atualizados: number;
  iguais: number;
  pesagens_criadas: number;
  pesagens_atualizadas: number;
  pesagens_iguais: number;
  pais: number;
  maes: number;
  repetido?: boolean;
};

export type Diferenca = { campo: string; previa: unknown; gravado: unknown };

export type ResultadoDesfazer = {
  animais_removidos?: number;
  animais_restaurados?: number;
  campos_mantidos?: number;
  pesagens_removidas?: number;
  pesagens_restauradas?: number;
  ja_desfeita?: boolean;
};

/** Resposta de recalcular_scores_importacao. */
export type ResultadoScore = { processados: number; total: number; fim: boolean; score_status: "aguardando" | "ok" | "pendente" };

/** Resposta de conferir_importacao. */
export type Conferencia = {
  bateu: boolean;
  previa: TotaisImportacao;
  gravado: TotaisImportacao & { campos_divergentes?: number };
  diferencas: Diferenca[];
  desfeito?: ResultadoDesfazer;
};
