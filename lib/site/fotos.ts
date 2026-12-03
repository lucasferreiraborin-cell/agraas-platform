// Fotos do site público (03/12/2026). Fonte única: página inicial, Gestão,
// Sobre nós e guias leem daqui.
//
// Curadoria: Brasil e escala de produção (soja, pivô central, Nelore, máquinas
// no campo), sem marca aparente e sem pessoa identificável. Arquivos servidos
// do próprio site (public/images/site), não de outro domínio.
//
// Licença: Unsplash License — uso comercial livre, sem atribuição obrigatória
// (https://unsplash.com/license). A origem de cada foto fica registrada abaixo.

export type Foto = { src: string; alt: string; origem: string };

export const FOTOS = {
  colheitaAerea: {
    src: "/images/site/colheita-aerea.jpg",
    alt: "Colheitadeiras colhendo soja numa lavoura extensa, vistas de cima",
    origem: "https://unsplash.com/photos/_pBBkarmFTs",
  },
  pivoTalhoes: {
    src: "/images/site/pivo-talhoes.jpg",
    alt: "Vista aérea de talhões com pivô central: lavoura verde ao lado de lavoura madura",
    origem: "https://unsplash.com/photos/gRT-IRygEhg",
  },
  pulverizadores: {
    src: "/images/site/pulverizadores.jpg",
    alt: "Pulverizadores trabalhando em fila numa lavoura verde, vistos de cima",
    origem: "https://unsplash.com/photos/jAt6cN6zl8M",
  },
  colheitadeiraPoeira: {
    src: "/images/site/colheitadeira-poeira.jpg",
    alt: "Colheitadeira trabalhando no fim da tarde, com poeira dourada no ar",
    origem: "https://unsplash.com/photos/FJGZFxtQWko",
  },
  fazendaEntardecer: {
    src: "/images/site/fazenda-entardecer.jpg",
    alt: "Fazenda ao entardecer, com lavoura, árvores e estrada de terra",
    origem: "https://unsplash.com/photos/8gCYB-AphOY",
  },
  tratorAnoitecer: {
    src: "/images/site/trator-anoitecer.jpg",
    alt: "Trator com faróis acesos trabalhando no campo ao anoitecer",
    origem: "https://unsplash.com/photos/_G10bOt74J4",
  },
  sojaMadura: {
    src: "/images/site/soja-madura.jpg",
    alt: "Soja madura, pronta para a colheita",
    origem: "https://unsplash.com/photos/gU9584AznU4",
  },
  neloreEmPasto: {
    src: "/images/site/nelore-pasto.jpg",
    alt: "Rebanho Nelore no pasto, com vaqueiro a cavalo",
    origem: "https://unsplash.com/photos/3v4auSKIOFs",
  },
} as const satisfies Record<string, Foto>;
