import type { MetadataRoute } from "next";
import { GESTAO, RASTREIO, RASTREIO_PUBLICO, SITE_URL } from "@/lib/site/conteudo";
import { GUIAS } from "@/lib/site/guias";

export default function sitemap(): MetadataRoute.Sitemap {
  const paginas: { rota: string; prioridade: number; frequencia: "daily" | "weekly" | "monthly" }[] = [
    { rota: "", prioridade: 1, frequencia: "weekly" },
    { rota: GESTAO.caminho, prioridade: 0.9, frequencia: "weekly" },
    ...(RASTREIO_PUBLICO ? [{ rota: RASTREIO.caminho, prioridade: 0.8, frequencia: "weekly" as const }] : []),
    { rota: "/guias", prioridade: 0.7, frequencia: "monthly" },
    ...GUIAS.map((g) => ({ rota: `/guias/${g.slug}`, prioridade: 0.7, frequencia: "monthly" as const })),
    { rota: "/sobre", prioridade: 0.7, frequencia: "monthly" },
    { rota: "/marketplace", prioridade: 0.6, frequencia: "daily" },
    { rota: "/privacidade", prioridade: 0.3, frequencia: "monthly" },
    { rota: "/termos", prioridade: 0.3, frequencia: "monthly" },
  ];

  return paginas.map(({ rota, prioridade, frequencia }) => ({
    url: `${SITE_URL}${rota}`,
    lastModified: new Date(),
    changeFrequency: frequencia,
    priority: prioridade,
  }));
}
