import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site/conteudo";

// Áreas logadas: nada aqui é conteúdo público, e tudo redireciona para o login.
const PRIVADO = ["/api/", "/admin/", "/painel", "/gestao/", "/contador", "/controladoria", "/comprador", "/banco"];

// Robôs de busca e de resposta de IA nomeados de propósito (03/12/2026, GEO):
// a Agraas QUER aparecer nas respostas do ChatGPT, Claude, Perplexity, Gemini,
// Copilot e Google. Cada um tem o seu robô de busca (que decide se o site pode
// ser citado) e o seu robô de treino. Liberar os dois é decisão de negócio: o
// site é material de divulgação, e um modelo que já conhece a Agraas a cita mais.
const ROBOS_IA = [
  "OAI-SearchBot", "ChatGPT-User", "GPTBot",          // OpenAI
  "Claude-SearchBot", "Claude-User", "ClaudeBot",     // Anthropic
  "PerplexityBot", "Perplexity-User",                 // Perplexity
  "Google-Extended", "Googlebot", "Bingbot",          // Google (Gemini/AI Overviews) e Bing/Copilot
  "Applebot", "Applebot-Extended", "CCBot",           // Apple Intelligence e Common Crawl
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: ROBOS_IA, allow: "/", disallow: PRIVADO },
      { userAgent: "*", allow: "/", disallow: PRIVADO },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
