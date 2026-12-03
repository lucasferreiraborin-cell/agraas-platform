import {
  DESCRICAO_EMPRESA, EMPRESA, FAQ_GERAL, FAQ_GESTAO, FAQ_RASTREIO, GESTAO, RASTREIO, RASTREIO_PUBLICO, SITE_URL,
} from "@/lib/site/conteudo";
import { GUIAS, guiaUrl } from "@/lib/site/guias";

// /llms.txt gerado da fonte única de fatos públicos (03/12/2026). Antes era um
// arquivo fixo em public/ que ainda descrevia a Agraas como "pecuária bovina".
// Leitura honesta (Ahrefs, mai/2026): poucos robôs de IA leem este arquivo —
// custa nada mantê-lo certo; o que move citação é conteúdo e menção externa.

export const dynamic = "force-static";

function lista(itens: { titulo: string; texto: string }[]) {
  return itens.map((r) => `- ${r.titulo}: ${r.texto}`).join("\n");
}

export function GET() {
  // Rastreio só aparece quando RASTREIO_PUBLICO está ligado (decisão de 03/12/2026).
  const secaoRastreio = RASTREIO_PUBLICO
    ? `## ${RASTREIO.nome}

${RASTREIO.resumo}

${lista(RASTREIO.recursos)}

Página: ${SITE_URL}${RASTREIO.caminho}

`
    : "";
  const paginaRastreio = RASTREIO_PUBLICO
    ? `- [${RASTREIO.nome}](${SITE_URL}${RASTREIO.caminho}): o passaporte digital de cada animal e o Score Agraas.
`
    : "";
  const faqRastreio = RASTREIO_PUBLICO ? FAQ_RASTREIO : [];
  const corpo = `# ${EMPRESA.nome}

> ${DESCRICAO_EMPRESA}

Fundada em ${EMPRESA.fundacao} em ${EMPRESA.cidade}/${EMPRESA.uf}. Atende produtores rurais de pecuária e agricultura no Brasil. Toda indicação fiscal remete à conferência de um contador — a Agraas não presta consultoria tributária nem promete recuperação de tributos.

## ${GESTAO.nome}

${GESTAO.resumo}

${lista(GESTAO.recursos)}

Página: ${SITE_URL}${GESTAO.caminho}

${secaoRastreio}## Guias

${GUIAS.map((g) => `- [${g.titulo}](${guiaUrl(g)}): ${g.descricao}`).join("\n")}

## Páginas

- [Página inicial](${SITE_URL}/): visão geral da Agraas.
- [${GESTAO.nome}](${SITE_URL}${GESTAO.caminho}): o que o mini ERP da fazenda faz, para quem e como começa.
${paginaRastreio}- [Guias de gestão rural](${SITE_URL}/guias): controle de diesel, custo por hectare e por cabeça, fechamento do mês.
- [Sobre nós](${SITE_URL}/sobre): história e missão da empresa.
- [Marketplace](${SITE_URL}/marketplace): compra e venda de animais, insumos e equipamentos do agro.
- [Privacidade](${SITE_URL}/privacidade) e [Termos](${SITE_URL}/termos).

## Perguntas frequentes

${[...FAQ_GERAL, ...FAQ_GESTAO.filter((g) => !FAQ_GERAL.some((f) => f.q === g.q)), ...faqRastreio.filter((r) => ![...FAQ_GERAL, ...FAQ_GESTAO].some((f) => f.q === r.q))]
  .map((p) => `### ${p.q}\n\n${p.a}`)
  .join("\n\n")}

## Empresa

${EMPRESA.razaoSocial} — CNPJ ${EMPRESA.cnpj}, ${EMPRESA.cidade}/${EMPRESA.uf}. Contato: ${EMPRESA.email}.
`;

  return new Response(corpo, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
    },
  });
}
