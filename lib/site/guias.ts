import { EMPRESA, SITE_URL } from "./conteudo";
import { FOTOS, type Foto } from "./fotos";

// Guias práticos (03/12/2026). Cada guia abre com a resposta e segue com o passo a
// passo operacional. Regras: sem estatística sem fonte, sem afirmação de lei sem a
// norma citada (aqui nenhum guia afirma norma: obrigação fiscal é com o contador) e
// o trecho "No Agraas Gestão" só descreve o que a tela faz hoje.

export type Guia = {
  slug: string;
  titulo: string;
  /** Meta description e resumo na lista de guias. */
  descricao: string;
  /** A resposta, logo na abertura. */
  resposta: string;
  passos: { titulo: string; texto: string }[];
  erros: string[];
  noAgraas: string;
  publicado: string; // AAAA-MM-DD
  /** Foto do cartão na lista, do topo do guia e do schema Article (03/12/2026). */
  foto: Foto;
};

export const GUIAS: Guia[] = [
  {
    slug: "controle-de-diesel-na-fazenda",
    titulo: "Como controlar o diesel na fazenda",
    descricao:
      "Passo a passo para controlar o diesel da fazenda: tanque como estoque, abastecimento por máquina e custo por atividade.",
    resposta:
      "Controle o diesel tratando o tanque como estoque e registrando cada abastecimento com máquina, litros, data e responsável. A compra aumenta o saldo do tanque; o abastecimento diminui o saldo e é ele que vira custo. É assim que se descobre quanto cada máquina e cada atividade da fazenda consomem.",
    passos: [
      {
        titulo: "Trate o tanque como um estoque",
        texto:
          "Cada compra de diesel entra como entrada, com litros e valor da nota. O saldo do tanque é a soma das entradas menos a soma dos abastecimentos. Sem esse saldo, não há como saber se o diesel que sumiu foi consumido ou perdido.",
      },
      {
        titulo: "Cadastre as máquinas e a forma de medir o uso",
        texto:
          "Tratores e colheitadeiras costumam ser medidos por horímetro; caminhonetes e caminhões, por odômetro. Defina qual vale para cada máquina e mantenha a mesma medida sempre, para o consumo ser comparável ao longo do tempo.",
      },
      {
        titulo: "Registre todo abastecimento na hora",
        texto:
          "Anote máquina, litros, data, leitura do horímetro ou odômetro e quem abasteceu. A regra que funciona na prática é simples: abastecimento sem registro não acontece. Quanto mais perto do tanque o lançamento for feito, menos informação se perde.",
      },
      {
        titulo: "Aponte onde a máquina trabalhou",
        texto:
          "Ligue cada abastecimento ao centro de custo: o talhão, o lote, o galpão ou a estrutura de apoio. É essa ligação que transforma litros em custo por atividade e mostra, por exemplo, quanto de diesel uma lavoura gastou na safra.",
      },
      {
        titulo: "Compare o saldo do sistema com o tanque",
        texto:
          "De tempos em tempos, meça o tanque e compare com o saldo registrado. Diferença que se repete indica abastecimento fora do registro, erro de lançamento ou perda, e vale investigar na origem.",
      },
      {
        titulo: "Calcule o consumo por máquina",
        texto:
          "Divida os litros pelas horas trabalhadas (horímetro) ou pelos quilômetros rodados (odômetro) em cada período. Compare cada máquina com ela mesma: um salto no consumo costuma apontar regulagem, manutenção atrasada ou uso diferente do habitual.",
      },
    ],
    erros: [
      "Tratar a compra de diesel como custo: a compra só enche o tanque, o custo acontece quando o diesel é usado.",
      "Abastecer sem informar a máquina, o que impede o custo por máquina e o consumo por hora.",
      "Registrar litros sem a leitura do horímetro ou do odômetro, o que impede calcular consumo.",
      "Deixar o abastecimento sem centro de custo, de modo que o diesel não chega ao resultado de nenhuma atividade.",
      "Misturar no mesmo tanque o diesel de veículos particulares sem separar o lançamento.",
    ],
    foto: FOTOS.tratorAnoitecer,
    noAgraas:
      "No Agraas Gestão, a nota de compra do diesel entra no estoque do tanque. Em Máquinas e diesel, cada abastecimento é registrado com máquina, litros e responsável, sai do estoque e vira custo do centro de custo em que a máquina trabalhou. A tela de cada máquina mostra o consumo ao longo do tempo e o diesel dividido por centro de custo, e o fechamento do mês avisa quando há abastecimento sem centro de custo.",
    publicado: "2026-12-03",
  },
  {
    slug: "custo-por-hectare-e-por-cabeca",
    titulo: "Custo por hectare e custo por cabeça: como calcular na fazenda",
    descricao:
      "Como calcular o custo por hectare na lavoura e o custo por cabeça na criação, com centros de custo e custos comuns separados.",
    resposta:
      "O custo por hectare é o custo total da lavoura no período dividido pela área plantada; o custo por cabeça é o custo total da criação no período dividido pelo número de cabeças. Para o número ser confiável, cada gasto precisa ser lançado na atividade que o gerou, e os custos comuns da fazenda precisam ficar separados em vez de serem diluídos sem critério.",
    passos: [
      {
        titulo: "Defina as atividades como centros de custo",
        texto:
          "Cada lavoura ou talhão por safra, cada lote ou categoria do rebanho e cada galpão é um lugar onde o custo e a receita são acompanhados. Sem esse recorte, a fazenda só enxerga um custo total, que não diz o que dá resultado.",
      },
      {
        titulo: "Escolha o denominador e mantenha o critério",
        texto:
          "Na lavoura, o denominador é a área da safra em hectares. Na criação, é o número de cabeças; se o rebanho varia muito no período, use a média do período em vez da contagem final. O importante é registrar o critério e usar o mesmo nas comparações.",
      },
      {
        titulo: "Lance cada gasto direto no centro de custo",
        texto:
          "Insumos, diesel das máquinas que trabalharam na área, serviços contratados e mão de obra de uma atividade vão direto para o centro dela. Quanto mais gasto direto estiver classificado, menos o resultado depende de estimativa.",
      },
      {
        titulo: "Separe os custos comuns",
        texto:
          "Administração, energia da sede e manutenção geral servem a várias atividades. Decida de forma explícita: ou manter esses custos à parte, olhando a margem antes e depois deles, ou ratear por um critério declarado (área, número de cabeças ou receita). O que não se deve fazer é espalhar sem critério, porque isso distorce a margem de todas as atividades.",
      },
      {
        titulo: "Respeite o ciclo da atividade",
        texto:
          "O gasto de uma safra pertence a essa safra, mesmo quando é pago em outro mês. Para comparar safras ou lotes, use o mesmo corte de datas e o mesmo critério de classificação em todos.",
      },
      {
        titulo: "Divida, compare e olhe a margem",
        texto:
          "Exemplo ilustrativo, com números inventados só para mostrar a conta: uma lavoura de 100 ha com R$ 300.000 de custo tem custo de R$ 3.000 por hectare; se a receita foi de R$ 360.000, a receita é de R$ 3.600 por hectare e a margem, R$ 600 por hectare. A mesma lógica vale para a criação, dividindo por cabeça.",
      },
    ],
    erros: [
      "Usar a área errada: um erro no hectare ou no número de cabeças muda o custo unitário inteiro.",
      "Deixar gastos sem centro de custo, o que faz o custo por hectare ou por cabeça sair menor que o real.",
      "Ratear os custos comuns por um critério que muda de uma comparação para outra.",
      "Comparar safras ou lotes com cortes de data ou critérios de classificação diferentes.",
      "Olhar só o custo e esquecer a receita: o custo unitário baixo não garante margem.",
    ],
    foto: FOTOS.pivoTalhoes,
    noAgraas:
      "No Agraas Gestão, cada lavoura, lote ou galpão é um centro de custo com a sua atividade, safra, área em hectares ou número de cabeças. As contas e o diesel de cada parte da fazenda se acumulam no centro, e a tela Atividades mostra custo, receita e margem, com custo por hectare na lavoura e por cabeça na criação. O que não tem centro de custo aparece à parte, para ser classificado.",
    publicado: "2026-12-03",
  },
  {
    slug: "fechamento-do-mes-para-o-contador",
    titulo: "Fechamento do mês da fazenda para o contador",
    descricao:
      "Passo a passo do fechamento mensal da fazenda: pendências, totais, notas, resultado por atividade e o pacote para o escritório contábil.",
    resposta:
      "Feche o mês em etapas: resolva as pendências (contas vencidas sem baixa, lançamentos sem classificação e notas a conferir), confira os totais pagos e recebidos com o extrato do banco, revise o resultado por atividade e entregue ao contador um pacote organizado. A escrituração e a apuração de tributos continuam com o contador; a fazenda entrega a informação em ordem.",
    passos: [
      {
        titulo: "Dê baixa no que já foi pago e recebido",
        texto:
          "Conta que foi paga, mas continua aberta, distorce o saldo e o fluxo do mês. Comece pelas contas vencidas sem baixa e registre a data e o valor realmente pagos ou recebidos.",
      },
      {
        titulo: "Classifique tudo",
        texto:
          "Toda conta e todo abastecimento precisam de categoria e de centro de custo. O que fica sem classificação chega ao contador como dúvida e ao resultado por atividade como diferença sem explicação.",
      },
      {
        titulo: "Confira as notas fiscais do mês",
        texto:
          "Veja se as notas de compra e de venda do período foram lançadas e conferidas. Procure nota sem conta correspondente e conta de compra sem nota, e peça a segunda via ao fornecedor quando faltar.",
      },
      {
        titulo: "Compare os totais com o extrato do banco",
        texto:
          "O total pago e o total recebido no mês devem bater com o extrato das contas bancárias. Diferença quase sempre é lançamento esquecido, valor digitado errado ou baixa na data errada.",
      },
      {
        titulo: "Revise o resultado por atividade",
        texto:
          "Antes de fechar, olhe custo, receita e margem de cada lavoura, lote ou galpão. Um custo muito fora do habitual costuma ser um lançamento no centro errado, e é melhor corrigir agora do que depois de entregar ao contador.",
      },
      {
        titulo: "Entregue o pacote no formato combinado",
        texto:
          "Combine com o contador o formato e o prazo: cada escritório tem a sua rotina. Um pacote útil traz pagamentos e recebimentos do mês, contas em aberto, notas do período e o diesel por máquina, de preferência em planilha, para ele não precisar redigitar.",
      },
    ],
    erros: [
      "Fechar o mês com contas vencidas sem baixa e sem avisar o contador.",
      "Mandar a pilha de notas sem a conta e a classificação correspondentes.",
      "Corrigir um lançamento depois de entregar o pacote, sem avisar o escritório.",
      "Deixar para fazer tudo no último dia: o ideal é classificar durante o mês e usar o fechamento só para conferir.",
    ],
    foto: FOTOS.sojaMadura,
    noAgraas:
      "No Agraas Gestão, a tela Fechamento lista as pendências do mês (contas vencidas sem baixa, contas e abastecimentos sem centro de custo e notas a conferir), mostra o total pago, o recebido, o saldo e o diesel, e o resultado por centro de custo. Dali sai a planilha do mês em Excel, com pagamentos e recebimentos pela data da baixa, contas em aberto, notas do mês, diesel por máquina e um resumo com totais em fórmula, além de contas e diesel em CSV. As obrigações e os prazos fiscais de cada produtor são orientados pelo contador, e o Agraas não presta consultoria tributária.",
    publicado: "2026-12-03",
  },
];

export function guiaPorSlug(slug: string) {
  return GUIAS.find((g) => g.slug === slug);
}

export function guiaUrl(g: Guia) {
  return `${SITE_URL}/guias/${g.slug}`;
}

/** Article (schema.org) de um guia. */
export function guiaJsonLd(g: Guia) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: g.titulo,
    description: g.descricao,
    inLanguage: "pt-BR",
    datePublished: g.publicado,
    dateModified: g.publicado,
    mainEntityOfPage: guiaUrl(g),
    image: `${SITE_URL}${g.foto.src}`,
    author: { "@id": `${SITE_URL}/#organizacao` },
    publisher: { "@id": `${SITE_URL}/#organizacao` },
    about: g.titulo,
    isPartOf: { "@type": "WebSite", "@id": `${SITE_URL}/#site`, name: EMPRESA.nome },
  };
}
