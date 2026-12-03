// Fonte única dos fatos públicos da Agraas (03/12/2026).
//
// Página inicial, página do Agraas Gestão, dados estruturados (schema.org) e
// /llms.txt leem daqui. Um fato muda num lugar só e sai igual em todos — é o que
// buscadores e motores de resposta de IA (ChatGPT, Gemini, Claude, Perplexity)
// leem para descrever a empresa.
//
// Regra: só entra o que o produto faz HOJE e foi testado pelo site. Nada de
// número sem fonte, plano que não está à venda ou integração que não existe.
// Promessa que o produto não cumpre vira citação errada nas IAs.

/**
 * Decisão do Lucas, 03/12/2026: a parte de Rastreio fica OCULTA no site público e a
 * ênfase vai toda para o Agraas Gestão. Com `false`: sem Rastreio no menu, no rodapé,
 * na página inicial, no sitemap, em /llms.txt e nos dados estruturados; /rastreio
 * redireciona para /gestao-rural e /entrar para /gestao/entrar. O login (/login), o
 * painel e o passaporte público seguem funcionando para quem já é cliente.
 * Para voltar a divulgar o Rastreio, troque para `true`.
 */
export const RASTREIO_PUBLICO = false;

export const SITE_URL = "https://www.agraas.com.br";

export const EMPRESA = {
  nome: "Agraas",
  razaoSocial: "Agraas Tecnologia LTDA",
  cnpj: "69.862.138/0001-04",
  cidade: "São Paulo",
  uf: "SP",
  fundacao: "2025",
  email: "contato@agraas.com.br",
} as const;

/** Uma frase: o que a Agraas é. Vai para meta description, schema.org e llms.txt. */
export const DESCRICAO_EMPRESA = RASTREIO_PUBLICO
  ? "A Agraas é a plataforma de gestão do produtor rural brasileiro: o Agraas Gestão organiza nota fiscal, estoque, diesel, contas e resultado por atividade, e o Agraas Rastreio acompanha cada animal com passaporte digital — tudo na mesma conta."
  : "A Agraas é a plataforma de gestão do produtor rural brasileiro. O Agraas Gestão organiza nota fiscal, estoque, diesel por máquina, contas a pagar e a receber e resultado por atividade, para pecuária e agricultura.";

export const ATIVIDADES_ATENDIDAS =
  "bovinos de corte e de leite, ovinos, caprinos, suínos, aves, grãos, café, cana-de-açúcar, hortifrúti, frutas e florestal";

export type Recurso = { titulo: string; texto: string };

export const GESTAO = {
  nome: "Agraas Gestão",
  caminho: "/gestao-rural",
  entrar: "/gestao/entrar",
  resumo:
    "Mini ERP da fazenda para pecuária e agricultura, feito para ser operado por duas pessoas: quem lança e quem decide.",
  recursos: [
    {
      titulo: "Nota fiscal que vira lançamento",
      texto:
        "O XML da NF-e entra direto, e a nota também pode ser fotografada pelo celular. Fornecedor, itens e valores viram conta a pagar e entrada de estoque — você só confere.",
    },
    {
      titulo: "Estoque e almoxarifado",
      texto:
        "Entrada pela nota, saída pelo uso, alerta de estoque mínimo e o valor parado em estoque à vista.",
    },
    {
      titulo: "Diesel por máquina",
      texto:
        "A compra vai para o tanque; cada abastecimento sai do estoque ligado à máquina, ao centro de custo e ao responsável. A compra não é custo — o abastecimento é.",
    },
    {
      titulo: "Contas a pagar e a receber",
      texto:
        "Contas com e sem nota, recorrência mensal, saldo previsto dos próximos dias e pagamento com registro de quem fez e por quê.",
    },
    {
      titulo: "Resultado por atividade",
      texto:
        "Cada lote, talhão ou galpão é um centro de custo: custo, receita e margem por atividade, com custo por cabeça ou por hectare.",
    },
    {
      titulo: "Fechamento para o contador",
      texto:
        "No fim do mês, o pacote sai em Excel, organizado por categoria, pronto para o escritório contábil.",
    },
  ] satisfies Recurso[],
  passos: [
    { titulo: "O que a fazenda produz", texto: "Marque as atividades. Cada uma vira um lugar para ver quanto custa e quanto rende." },
    { titulo: "As máquinas", texto: "Tratores, caminhonetes, colheitadeiras. Com elas cadastradas, o diesel passa a ter custo por máquina." },
    { titulo: "As notas", texto: "Envie as notas de compra e venda; o Agraas lê e organiza." },
    { titulo: "Pronto", texto: "A fazenda está montada: contas, estoque e resultado por atividade começam a aparecer." },
  ] satisfies Recurso[],
} as const;

export const RASTREIO = {
  nome: "Agraas Rastreio",
  /** Página pública do produto. */
  caminho: "/rastreio",
  /** Login do produto. */
  entrar: "/login",
  resumo:
    "Passaporte digital de cada animal: identidade, pesagens, sanidade e histórico, com o Score Agraas atualizado conforme os eventos do animal.",
  recursos: [
    { titulo: "Passaporte individual", texto: "Identidade, origem, eventos e histórico de cada animal, com página pública de consulta que abre sem cadastro." },
    { titulo: "Pesagens", texto: "Pesagem por animal, com histórico e ganho de peso." },
    { titulo: "Sanidade e carência", texto: "Vacinas e aplicações com carência calculada e calendário sanitário." },
    {
      titulo: "Score Agraas",
      texto:
        "Calculado sobre os pilares do Documento 237 da Embrapa — produtivo, sanidade, rastreabilidade e certificações; o pilar reprodutivo está em preparação. Pesos fixos, composição à vista, e o passaporte público mostra o mesmo número que você vê.",
    },
  ] satisfies Recurso[],
} as const;

export type Pergunta = { q: string; a: string };

/** Perguntas da página do Agraas Gestão. Também viram FAQPage em schema.org. */
const FAQ_GESTAO_BASE: Pergunta[] = [
  {
    q: "O que é o Agraas Gestão?",
    a: "Um mini ERP para fazenda: nota fiscal, estoque, diesel, contas a pagar e a receber e resultado por atividade num lugar só, pensado para ser operado por duas pessoas — quem lança e quem decide. Roda no navegador, no computador e no celular.",
  },
  {
    q: "Serve para pecuária e para agricultura?",
    a: `Sim. Cada parte da fazenda vira um centro de custo com a sua atividade: ${ATIVIDADES_ATENDIDAS}, além das estruturas de apoio. O resultado sai por atividade, com custo por cabeça ou por hectare.`,
  },
  {
    q: "Preciso digitar as notas fiscais?",
    a: "Não. O XML da NF-e entra direto e a nota também pode ser fotografada pelo celular. Fornecedor, itens e valores viram conta a pagar e entrada de estoque; você só confere.",
  },
  {
    q: "Como funciona o controle de diesel?",
    a: "A compra de diesel entra no estoque do tanque. Cada abastecimento registra máquina, litros e responsável, sai do estoque e vira custo do centro de custo onde a máquina trabalhou. A compra em si não é custo; o abastecimento é.",
  },
  {
    q: "O que o contador recebe?",
    a: "No fechamento do mês, um pacote em Excel com as contas classificadas por categoria e as notas do período. A escrituração continua com o contador: a Agraas organiza a informação, não presta serviço contábil nem consultoria tributária.",
  },
  {
    q: "Consigo trazer o rebanho que já está em planilha?",
    a: "Sim. O importador lê a planilha, mostra uma prévia, confere linha a linha e só grava depois da sua confirmação — e a importação pode ser desfeita.",
  },
  {
    q: "Funciona sem internet?",
    a: "Ainda não. O Agraas Gestão roda no navegador do celular e do computador e precisa de conexão no momento do lançamento.",
  },
  {
    q: "Quem vê os meus dados?",
    a: "Só a sua conta. Cada cliente enxerga apenas os próprios dados, com isolamento feito no banco de dados, e pagamentos e estornos ficam registrados com usuário e motivo.",
  },
];

/** Pergunta extra, só quando o Rastreio está público. */
const FAQ_GESTAO_RASTREIO: Pergunta[] = [
  {
    q: "E o rastreio dos animais?",
    a: "Está na mesma conta. O Agraas Rastreio guarda o passaporte de cada animal — identidade, pesagens, vacinas e histórico — e o Score Agraas é recalculado a cada evento.",
  },
];

export const FAQ_GESTAO: Pergunta[] = RASTREIO_PUBLICO
  ? [...FAQ_GESTAO_BASE, ...FAQ_GESTAO_RASTREIO]
  : FAQ_GESTAO_BASE;

/** Perguntas da página inicial: versão só Gestão (padrão) e versão com Rastreio. */
const FAQ_GERAL_COM_RASTREIO: Pergunta[] = [
  {
    q: "O que a Agraas faz?",
    a: "Dois produtos na mesma conta: o Agraas Gestão, mini ERP da fazenda (nota fiscal, estoque, diesel, contas e resultado por atividade), e o Agraas Rastreio, o passaporte digital de cada animal.",
  },
  {
    q: "A Agraas substitui o sistema que eu uso hoje?",
    a: "Para a gestão do dia a dia da fazenda, sim: nota, estoque, combustível, contas e resultado por atividade ficam num lugar só. A emissão de notas e a escrituração contábil continuam onde estão — a Agraas lê o XML autorizado e entrega o fechamento organizado para o contador.",
  },
  {
    q: "A Agraas atende além da pecuária bovina?",
    a: `Sim. O Agraas Gestão atende pecuária e agricultura: ${ATIVIDADES_ATENDIDAS}. O rastreio individual de animais é focado em bovinos.`,
  },
  {
    q: "Quanto tempo leva para começar?",
    a: "A configuração guiada tem quatro passos: o que a fazenda produz, as máquinas, as notas e pronto. O rebanho pode vir de planilha, com prévia e conferência antes de gravar.",
  },
  {
    q: "E a parte fiscal?",
    a: "A Agraas lê a NF-e autorizada de compra e de venda e organiza o lançamento e o fechamento do mês. A conferência fiscal final é do contador — a Agraas não presta consultoria tributária nem promete recuperação de tributos.",
  },
  {
    q: "Meus dados ficam seguros e são meus?",
    a: "Sim. Cada cliente só enxerga os próprios dados, com isolamento feito no banco de dados, e é possível baixar tudo a qualquer momento: um arquivo .zip com uma planilha CSV por assunto, o XML de cada nota e um LEIAME explicando as colunas.",
  },
  {
    q: "Funciona sem internet no campo?",
    a: "Ainda não. A Agraas roda no navegador do celular e do computador e precisa de conexão no momento do lançamento.",
  },
  {
    q: "O Score Agraas é auditável?",
    a: "A composição fica à vista. O Score parte dos pilares do Documento 237 da Embrapa (produtivo, sanidade, rastreabilidade e certificações; o reprodutivo está em preparação), com pesos fixos, e o passaporte público mostra o mesmo número que você vê.",
  },
  {
    q: "Posso trazer dados de outros sistemas?",
    a: "Sim, por planilha (com modelo pronto) e pelo XML das notas fiscais. Integrações diretas com outros sistemas são avaliadas caso a caso.",
  },
  {
    q: "O que é o marketplace da Agraas?",
    a: "Um espaço para anunciar e encontrar animais, safras, insumos, máquinas e equipamentos do agro. A consulta aos anúncios é aberta e a negociação acontece entre comprador e vendedor. Para condições de uso, fale com contato@agraas.com.br.",
  },
];

const FAQ_GERAL_GESTAO: Pergunta[] = [
  {
    q: "O que a Agraas faz?",
    a: "A Agraas é um mini ERP da fazenda, o Agraas Gestão: nota fiscal, estoque, diesel por máquina, contas a pagar e a receber e resultado por atividade, para pecuária e agricultura, pensado para ser operado por duas pessoas.",
  },
  {
    q: "A Agraas substitui o sistema que eu uso hoje?",
    a: "Para a gestão do dia a dia da fazenda, sim: nota, estoque, combustível, contas e resultado por atividade ficam num lugar só. A emissão de notas e a escrituração contábil continuam onde estão — a Agraas lê o XML autorizado e entrega o fechamento organizado para o contador.",
  },
  {
    q: "A Agraas atende além da pecuária bovina?",
    a: `Sim. O Agraas Gestão atende pecuária e agricultura: ${ATIVIDADES_ATENDIDAS}.`,
  },
  {
    q: "Quanto tempo leva para começar?",
    a: "A configuração guiada tem quatro passos: o que a fazenda produz, as máquinas, as notas e pronto. O rebanho pode vir de planilha, com prévia e conferência antes de gravar.",
  },
  {
    q: "E a parte fiscal?",
    a: "A Agraas lê a NF-e autorizada de compra e de venda e organiza o lançamento e o fechamento do mês. A conferência fiscal final é do contador — a Agraas não presta consultoria tributária nem promete recuperação de tributos.",
  },
  {
    q: "Meus dados ficam seguros e são meus?",
    a: "Sim. Cada cliente só enxerga os próprios dados, com isolamento feito no banco de dados, e é possível baixar tudo a qualquer momento: um arquivo .zip com uma planilha CSV por assunto, o XML de cada nota e um LEIAME explicando as colunas.",
  },
  {
    q: "Funciona sem internet no campo?",
    a: "Ainda não. A Agraas roda no navegador do celular e do computador e precisa de conexão no momento do lançamento.",
  },
  {
    q: "Posso trazer dados de outros sistemas?",
    a: "Sim, por planilha (com modelo pronto) e pelo XML das notas fiscais. Integrações diretas com outros sistemas são avaliadas caso a caso.",
  },
  {
    q: "O que é o marketplace da Agraas?",
    a: "Um espaço para anunciar e encontrar animais, safras, insumos, máquinas e equipamentos do agro. A consulta aos anúncios é aberta e a negociação acontece entre comprador e vendedor. Para condições de uso, fale com contato@agraas.com.br.",
  },
];

/** Perguntas da página inicial. */
export const FAQ_GERAL: Pergunta[] = RASTREIO_PUBLICO ? FAQ_GERAL_COM_RASTREIO : FAQ_GERAL_GESTAO;

/** Perguntas da página do Agraas Rastreio. Só o que o produto faz hoje. */
export const FAQ_RASTREIO: Pergunta[] = [
  {
    q: "O que é o Agraas Rastreio?",
    a: "O passaporte digital de cada animal: identidade, origem, pesagens, vacinas e aplicações, eventos e histórico, com o Score Agraas atualizado conforme os eventos do animal. Roda no navegador, no computador e no celular.",
  },
  {
    q: "O que fica no passaporte do animal?",
    a: "Identidade e origem do animal, pesagens com ganho de peso, vacinas e aplicações com a carência calculada, calendário sanitário e o histórico dos eventos.",
  },
  {
    q: "Como funciona o Score Agraas?",
    a: "O Score parte dos pilares do Documento 237 da Embrapa: produtivo, sanidade, rastreabilidade e certificações. O pilar reprodutivo está em preparação. Os pesos são fixos e a composição do número fica à vista.",
  },
  {
    q: "Quem pode ver o passaporte de um animal?",
    a: "Cada animal tem uma página pública de consulta, que abre sem cadastro para quem receber o link. O painel completo, com todos os dados de manejo, é só da conta do produtor.",
  },
  {
    q: "O Agraas Rastreio serve para outras espécies?",
    a: "O rastreio individual é focado em bovinos. A gestão da fazenda, no Agraas Gestão, atende também outras criações e a agricultura.",
  },
  {
    q: "Consigo trazer o rebanho que já está em planilha?",
    a: "Sim. O importador lê a planilha, mostra uma prévia, confere linha a linha e só grava depois da sua confirmação.",
  },
  {
    q: "O Rastreio e o Gestão usam a mesma conta?",
    a: "Sim. A conta é a mesma; cada produto tem a sua entrada. O Agraas Gestão cuida de nota fiscal, estoque, diesel, contas e resultado por atividade.",
  },
  {
    q: "Funciona sem internet no curral?",
    a: "Ainda não. O Agraas Rastreio roda no navegador e precisa de conexão no momento do lançamento.",
  },
];

/** FAQPage (schema.org) a partir de uma lista de perguntas. */
export function faqJsonLd(perguntas: Pergunta[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: perguntas.map((p) => ({
      "@type": "Question",
      name: p.q,
      acceptedAnswer: { "@type": "Answer", text: p.a },
    })),
  };
}

/** Organization + WebSite (schema.org) — vai no <head> das páginas públicas. */
export function organizacaoJsonLd() {
  return [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": `${SITE_URL}/#organizacao`,
      name: EMPRESA.nome,
      legalName: EMPRESA.razaoSocial,
      url: SITE_URL,
      logo: `${SITE_URL}/icon`,
      description: DESCRICAO_EMPRESA,
      foundingDate: EMPRESA.fundacao,
      address: {
        "@type": "PostalAddress",
        addressLocality: EMPRESA.cidade,
        addressRegion: EMPRESA.uf,
        addressCountry: "BR",
      },
      taxID: EMPRESA.cnpj,
      email: EMPRESA.email,
      areaServed: { "@type": "Country", name: "Brasil" },
      knowsAbout: [
        "gestão rural",
        "ERP para fazenda",
        "controle de diesel na fazenda",
        "custo por hectare",
        "custo por cabeça",
        "nota fiscal do produtor rural",
        ...(RASTREIO_PUBLICO ? ["rastreabilidade bovina"] : []),
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": `${SITE_URL}/#site`,
      url: SITE_URL,
      name: EMPRESA.nome,
      inLanguage: "pt-BR",
      publisher: { "@id": `${SITE_URL}/#organizacao` },
    },
  ];
}

/** SoftwareApplication (schema.org) do Agraas Rastreio. Mesma regra: sem preço
 *  nem avaliação inventados. */
export function rastreioJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "@id": `${SITE_URL}${RASTREIO.caminho}#software`,
    name: RASTREIO.nome,
    url: `${SITE_URL}${RASTREIO.caminho}`,
    applicationCategory: "BusinessApplication",
    applicationSubCategory: "Rastreabilidade de rebanho bovino",
    operatingSystem: "Web (navegador no computador e no celular)",
    inLanguage: "pt-BR",
    description: RASTREIO.resumo,
    featureList: RASTREIO.recursos.map((r) => r.titulo),
    publisher: { "@id": `${SITE_URL}/#organizacao` },
  };
}

/** SoftwareApplication (schema.org) do Agraas Gestão. Sem preço nem nota de
 *  avaliação: não há preço público e não há avaliações — não se inventa. */
export function gestaoJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "@id": `${SITE_URL}${GESTAO.caminho}#software`,
    name: GESTAO.nome,
    url: `${SITE_URL}${GESTAO.caminho}`,
    applicationCategory: "BusinessApplication",
    applicationSubCategory: "ERP para fazenda",
    operatingSystem: "Web (navegador no computador e no celular)",
    inLanguage: "pt-BR",
    description: GESTAO.resumo,
    featureList: GESTAO.recursos.map((r) => r.titulo),
    publisher: { "@id": `${SITE_URL}/#organizacao` },
  };
}
