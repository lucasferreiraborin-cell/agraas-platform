import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ChevronDown } from "lucide-react";
import PublicShell from "@/app/components/ui/PublicShell";
import HeroParallaxImage from "@/app/components/ui/HeroParallaxImage";
import { FadeIn, StaggerContainer, StaggerItem } from "@/app/components/ui/Motion";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import {
  EMPRESA, FAQ_RASTREIO, GESTAO, RASTREIO, RASTREIO_PUBLICO, SITE_URL, faqJsonLd, rastreioJsonLd,
} from "@/lib/site/conteudo";
import { FOTOS } from "@/lib/site/fotos";

// Página pública do Agraas Rastreio (03/12/2026), no mesmo formato de /gestao-rural.
// Conteúdo vem de lib/site/conteudo.ts (RASTREIO, FAQ_RASTREIO): só o que o produto faz hoje.

const URL_PAGINA = `${SITE_URL}${RASTREIO.caminho}`;
const DESCRICAO =
  "Passaporte digital de cada animal: identidade, pesagens, sanidade com carência e histórico, com o Score Agraas atualizado conforme os eventos. Rastreio individual de bovinos.";

export const metadata: Metadata = {
  title: "Agraas Rastreio — passaporte digital do rebanho",
  description: DESCRICAO,
  alternates: { canonical: URL_PAGINA },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: URL_PAGINA,
    siteName: EMPRESA.nome,
    title: "Agraas Rastreio — o passaporte digital de cada animal",
    description: DESCRICAO,
  },
};

// 03/12/2026: a foto antiga (PNG de 2,6 MB) saiu; usa a curadoria de lib/site/fotos.ts.
const IMG_HERO = FOTOS.neloreEmPasto.src;
const CONTATO = `mailto:${EMPRESA.email}?subject=${encodeURIComponent("Quero conhecer o Agraas Rastreio")}`;

// O que cada pilar do Score considera (lib/agraas-analytics e /scores).
const PILARES = [
  { titulo: "Produtivo", texto: "Ganho de peso diário e peso em relação à idade." },
  { titulo: "Sanidade", texto: "Histórico sanitário, carência e recência das aplicações." },
  { titulo: "Rastreabilidade", texto: "Identificação, genealogia e eventos registrados do animal." },
  { titulo: "Certificações", texto: "Proporção de animais com certificação ativa." },
];

const btnPrimario =
  "group inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-7 py-[14px] text-[.9375rem] font-semibold text-white shadow-[var(--shadow-green)] transition-all hover:bg-[var(--primary-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

export default async function RastreioPage() {
  // 03/12/2026: Rastreio oculto no site público (RASTREIO_PUBLICO em lib/site/conteudo.ts).
  if (!RASTREIO_PUBLICO) redirect(GESTAO.caminho);

  // Logado já tem o cabeçalho da plataforma (layout raiz) — mesmo padrão de /sobre.
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: EMPRESA.nome, item: SITE_URL },
      { "@type": "ListItem", position: 2, name: RASTREIO.nome, item: URL_PAGINA },
    ],
  };

  const content = (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([rastreioJsonLd(), faqJsonLd(FAQ_RASTREIO), breadcrumb]) }}
      />

      {/* ═══ HERO ═══════════════════════════════════════════════════════════ */}
      <section className="relative isolate overflow-hidden">
        <HeroParallaxImage src={IMG_HERO} alt="" intensity={0.2} />
        <div
          className="absolute inset-0 -z-10"
          style={{
            background:
              "linear-gradient(110deg, var(--sidebar-2) 0%, rgba(15,53,23,.86) 48%, rgba(15,53,23,.45) 100%)",
          }}
        />
        <div className="mx-auto max-w-[1200px] px-6 py-24 lg:px-10 lg:py-32">
          <FadeIn>
            <p className="text-[.75rem] font-semibold uppercase tracking-[.22em] text-white/70">{RASTREIO.nome}</p>
            <h1 className="mt-5 max-w-[860px] text-[clamp(2.1rem,5vw,3.8rem)] font-medium leading-[1.02] tracking-[-.03em] text-white [text-wrap:balance]">
              Cada animal com a sua história, do cadastro ao histórico completo.
            </h1>
            <p className="mt-6 max-w-[640px] text-[1.0625rem] leading-[1.75] text-white/90">
              Identidade, pesagens, sanidade e Score Agraas num passaporte digital por animal — para bovinos, na mesma conta da gestão da fazenda.
            </p>
          </FadeIn>
          <FadeIn delay={0.12}>
            <div className="mt-10 flex flex-col gap-3 sm:flex-row">
              <Link href={RASTREIO.entrar} className={btnPrimario}>
                Entrar no {RASTREIO.nome}
                <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
              </Link>
              <Link
                href="/cadastro"
                className="inline-flex items-center justify-center rounded-xl border-2 border-white/70 px-7 py-[12px] text-[.9375rem] font-semibold text-white transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                Criar conta
              </Link>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* ═══ O QUE FAZ ══════════════════════════════════════════════════════ */}
      <section className="bg-white" aria-labelledby="o-que-faz">
        <div className="mx-auto max-w-[1200px] px-6 py-20 lg:px-10 lg:py-28">
          <FadeIn>
            <h2 id="o-que-faz" className="max-w-[720px] text-[clamp(1.7rem,3.4vw,2.5rem)] font-medium leading-[1.1] tracking-[-.02em] text-[var(--text-primary)]">
              O que o passaporte guarda.
            </h2>
            <p className="mt-4 max-w-[640px] text-[1rem] leading-[1.75] text-[var(--text-secondary)]">{RASTREIO.resumo}</p>
          </FadeIn>
          <StaggerContainer className="mt-14 grid grid-cols-1 gap-5 sm:grid-cols-2">
            {RASTREIO.recursos.map((r, i) => (
              <StaggerItem key={r.titulo}>
                <article className="h-full rounded-2xl border border-[var(--border)] bg-white p-7 transition-colors hover:border-[var(--border-strong)]">
                  <p className="text-[.75rem] font-semibold tabular-nums text-[var(--primary)]">{String(i + 1).padStart(2, "0")}</p>
                  <h3 className="mt-3 text-[1.0625rem] font-semibold leading-[1.35] text-[var(--text-primary)]">{r.titulo}</h3>
                  <p className="mt-3 text-[.9375rem] leading-[1.7] text-[var(--text-secondary)]">{r.texto}</p>
                </article>
              </StaggerItem>
            ))}
          </StaggerContainer>
        </div>
      </section>

      {/* ═══ SCORE ══════════════════════════════════════════════════════════ */}
      <section className="bg-[var(--surface-soft)]" aria-labelledby="score">
        <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-10 px-6 py-20 lg:grid-cols-[1fr_1.2fr] lg:px-10 lg:py-24">
          <FadeIn>
            <h2 id="score" className="text-[clamp(1.6rem,3vw,2.2rem)] font-medium leading-[1.12] tracking-[-.02em] text-[var(--text-primary)]">
              Um Score com a composição à vista.
            </h2>
            <p className="mt-5 max-w-[460px] text-[1rem] leading-[1.75] text-[var(--text-secondary)]">
              O Score Agraas parte dos pilares do Documento 237 da Embrapa. Os pesos são fixos, e o passaporte público mostra o mesmo número que o produtor vê no painel. O pilar reprodutivo está em preparação.
            </p>
          </FadeIn>
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {PILARES.map((p) => (
              <li key={p.titulo} className="rounded-2xl border border-[var(--border)] bg-white p-6">
                <h3 className="text-[1rem] font-semibold text-[var(--text-primary)]">{p.titulo}</h3>
                <p className="mt-2 text-[.9rem] leading-[1.65] text-[var(--text-secondary)]">{p.texto}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ═══ GESTÃO NA MESMA CONTA ══════════════════════════════════════════ */}
      <section style={{ backgroundColor: "var(--sidebar-2)" }} aria-labelledby="gestao">
        <div className="mx-auto max-w-[1200px] px-6 py-20 lg:px-10 lg:py-24">
          <FadeIn>
            <p className="text-[.75rem] font-semibold uppercase tracking-[.22em] text-white/60">{GESTAO.nome}</p>
            <h2 id="gestao" className="mt-4 max-w-[720px] text-[clamp(1.6rem,3vw,2.2rem)] font-medium leading-[1.12] tracking-[-.02em] text-white">
              E a fazenda inteira na mesma conta.
            </h2>
            <p className="mt-5 max-w-[560px] text-[1rem] leading-[1.75] text-white/80">{GESTAO.resumo}</p>
            <Link
              href={GESTAO.caminho}
              className="mt-8 inline-flex items-center gap-2 text-[.9375rem] font-semibold text-white underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-white"
            >
              Conhecer o {GESTAO.nome} <ArrowRight size={15} />
            </Link>
          </FadeIn>
        </div>
      </section>

      {/* ═══ PERGUNTAS ══════════════════════════════════════════════════════ */}
      {/* <details> mantém as respostas no HTML: buscador e IA leem todas, não só a aberta. */}
      <section className="bg-white" aria-labelledby="perguntas">
        <div className="mx-auto max-w-[880px] px-6 py-20 lg:py-24">
          <h2 id="perguntas" className="text-[clamp(1.6rem,3vw,2.2rem)] font-medium leading-[1.12] tracking-[-.02em] text-[var(--text-primary)]">
            Perguntas sobre o {RASTREIO.nome}
          </h2>
          <div className="mt-10 space-y-3">
            {FAQ_RASTREIO.map((p, i) => (
              <details
                key={p.q}
                open={i === 0}
                className="group rounded-2xl border border-[var(--border)] bg-white open:border-[var(--primary)]/30 open:bg-[var(--primary)]/[.02]"
              >
                <summary className="flex cursor-pointer list-none items-start justify-between gap-4 px-6 py-5 focus-visible:outline-2 focus-visible:outline-[var(--primary)] [&::-webkit-details-marker]:hidden">
                  <h3 className="text-[1rem] font-semibold leading-[1.45] text-[var(--text-primary)]">{p.q}</h3>
                  <ChevronDown size={18} aria-hidden className="mt-0.5 shrink-0 text-[var(--text-muted)] transition-transform group-open:rotate-180" />
                </summary>
                <p className="px-6 pb-5 text-[.9375rem] leading-[1.75] text-[var(--text-secondary)]">{p.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ CTA FINAL ══════════════════════════════════════════════════════ */}
      <section className="bg-[var(--surface-soft)]">
        <div className="mx-auto max-w-[880px] px-6 py-20 text-center lg:py-24">
          <h2 className="text-[clamp(1.6rem,3vw,2.2rem)] font-medium leading-[1.15] tracking-[-.02em] text-[var(--text-primary)]">
            Quer ver o passaporte do seu rebanho?
          </h2>
          <p className="mx-auto mt-4 max-w-[520px] text-[1rem] leading-[1.75] text-[var(--text-secondary)]">
            Fale com a gente ou crie a sua conta: o mesmo acesso serve para o {RASTREIO.nome} e para o {GESTAO.nome}.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <a href={CONTATO} className={btnPrimario}>
              Falar com a Agraas <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
            </a>
            <Link
              href={RASTREIO.entrar}
              className="inline-flex items-center justify-center rounded-xl border-2 border-[var(--primary)] bg-white px-7 py-[12px] text-[.9375rem] font-semibold text-[var(--primary)] transition hover:bg-[var(--primary-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
            >
              Já tenho conta
            </Link>
          </div>
        </div>
      </section>
    </>
  );

  return user ? <main>{content}</main> : <PublicShell>{content}</PublicShell>;
}
