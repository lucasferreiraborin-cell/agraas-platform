import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ChevronDown } from "lucide-react";
import PublicShell from "@/app/components/ui/PublicShell";
import HeroParallaxImage from "@/app/components/ui/HeroParallaxImage";
import { FadeIn, StaggerContainer, StaggerItem } from "@/app/components/ui/Motion";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import {
  ATIVIDADES_ATENDIDAS, EMPRESA, FAQ_GESTAO, GESTAO, RASTREIO, RASTREIO_PUBLICO, SITE_URL,
  faqJsonLd, gestaoJsonLd,
} from "@/lib/site/conteudo";
import { GUIAS } from "@/lib/site/guias";
import { FOTOS } from "@/lib/site/fotos";
import Image from "next/image";

// Página pública do Agraas Gestão (03/12/2026). Antes, "Gestão rural" no menu
// levava direto ao login — quem chegava pelo site não via o que o produto faz.

const URL_PAGINA = `${SITE_URL}${GESTAO.caminho}`;
const DESCRICAO =
  "Mini ERP para fazenda: nota fiscal, estoque, diesel por máquina, contas a pagar e a receber e resultado por atividade, para pecuária e agricultura. Feito para ser operado por duas pessoas.";

export const metadata: Metadata = {
  title: "Agraas Gestão — mini ERP para fazenda",
  description: DESCRICAO,
  alternates: { canonical: URL_PAGINA },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: URL_PAGINA,
    siteName: EMPRESA.nome,
    title: "Agraas Gestão — a gestão da fazenda inteira, operada por duas pessoas",
    description: DESCRICAO,
  },
};

// Fotos (03/12/2026): pivô central com talhões na abertura — a imagem do resultado
// por talhão; Nelore no pasto ao lado de "pecuária e agricultura".
const IMG_HERO = FOTOS.pivoTalhoes.src;
const IMG_PECUARIA = FOTOS.neloreEmPasto;
const CONTATO = `mailto:${EMPRESA.email}?subject=${encodeURIComponent("Quero conhecer o Agraas Gestão")}`;

const btnPrimario =
  "group inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-7 py-[14px] text-[.9375rem] font-semibold text-white shadow-[var(--shadow-green)] transition-all hover:bg-[var(--primary-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

export default async function GestaoRuralPage() {
  // Logado já tem o cabeçalho da plataforma (layout raiz) — mesmo padrão de /sobre.
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: EMPRESA.nome, item: SITE_URL },
      { "@type": "ListItem", position: 2, name: GESTAO.nome, item: URL_PAGINA },
    ],
  };

  const content = (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([gestaoJsonLd(), faqJsonLd(FAQ_GESTAO), breadcrumb]) }}
      />

      {/* ═══ HERO ═══════════════════════════════════════════════════════════ */}
      <section className="relative isolate overflow-hidden">
        <HeroParallaxImage src={IMG_HERO} alt="" intensity={0.2} />
        <div
          className="absolute inset-0 -z-10"
          style={{
            background:
              "linear-gradient(110deg, var(--sidebar-2) 0%, rgba(15,53,23,.86) 48%, rgba(15,53,23,.4) 100%)",
          }}
        />
        <div className="mx-auto max-w-[1200px] px-6 py-24 lg:px-10 lg:py-32">
          <FadeIn>
            <p className="text-[.75rem] font-semibold uppercase tracking-[.22em] text-white/70">{GESTAO.nome}</p>
            <h1 className="mt-5 max-w-[860px] text-[clamp(2.1rem,5vw,3.8rem)] font-medium leading-[1.02] tracking-[-.03em] text-white">
              A gestão da fazenda inteira, num sistema que duas pessoas operam.
            </h1>
            <p className="mt-6 max-w-[640px] text-[1.0625rem] leading-[1.75] text-white/85">
              Nota fiscal, estoque, diesel, contas e resultado por atividade — para pecuária e agricultura.
              Quem lança registra; quem decide enxerga custo e margem de cada parte da fazenda.
            </p>
          </FadeIn>
          <FadeIn delay={0.12}>
            <div className="mt-10 flex flex-col gap-3 sm:flex-row">
              <Link href={GESTAO.entrar} className={btnPrimario}>
                Entrar no {GESTAO.nome}
                <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
              </Link>
              <a
                href={CONTATO}
                className="inline-flex items-center justify-center rounded-xl border-2 border-white/70 px-7 py-[12px] text-[.9375rem] font-semibold text-white transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                Quero conhecer
              </a>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* ═══ O QUE FAZ ══════════════════════════════════════════════════════ */}
      <section className="bg-white" aria-labelledby="o-que-faz">
        <div className="mx-auto max-w-[1200px] px-6 py-20 lg:px-10 lg:py-28">
          <FadeIn>
            <h2 id="o-que-faz" className="max-w-[720px] text-[clamp(1.7rem,3.4vw,2.5rem)] font-medium leading-[1.1] tracking-[-.02em] text-[var(--text-primary)]">
              Da nota fiscal ao resultado de cada atividade.
            </h2>
            <p className="mt-4 max-w-[640px] text-[1rem] leading-[1.75] text-[var(--text-secondary)]">
              Cada lançamento entra uma vez e aparece onde precisa: no estoque, nas contas, no custo do lote ou do talhão e no fechamento do mês.
            </p>
          </FadeIn>
          <StaggerContainer className="mt-14 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {GESTAO.recursos.map((r, i) => (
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

      {/* ═══ PECUÁRIA E AGRICULTURA ═════════════════════════════════════════ */}
      <section className="bg-[var(--surface-soft)]" aria-labelledby="atividades">
        <div className="mx-auto grid max-w-[1200px] grid-cols-1 items-center gap-10 px-6 py-20 lg:grid-cols-[1fr_1.1fr] lg:gap-16 lg:px-10 lg:py-24">
          <FadeIn>
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white">
              <Image src={IMG_PECUARIA.src} alt={IMG_PECUARIA.alt} fill sizes="(min-width: 1024px) 540px, 100vw" className="object-cover" />
            </div>
          </FadeIn>
          <FadeIn delay={0.1}>
            <h2 id="atividades" className="text-[clamp(1.6rem,3vw,2.2rem)] font-medium leading-[1.12] tracking-[-.02em] text-[var(--text-primary)]">
              Pecuária e agricultura na mesma conta.
            </h2>
            <div className="mt-6 space-y-5 text-[1rem] leading-[1.8] text-[var(--text-secondary)]">
              <p>
                Cada parte da fazenda vira um centro de custo com a sua atividade: {ATIVIDADES_ATENDIDAS}, além das estruturas de apoio da fazenda.
              </p>
              <p>
                O resultado sai por atividade, com custo por cabeça na pecuária e por hectare na lavoura — e o que é comum a todas fica separado, sem distorcer a margem de nenhuma.
              </p>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* ═══ COMO COMEÇA ════════════════════════════════════════════════════ */}
      <section className="bg-white" aria-labelledby="como-comeca">
        <div className="mx-auto max-w-[1200px] px-6 py-20 lg:px-10 lg:py-24">
          <FadeIn>
            <h2 id="como-comeca" className="text-[clamp(1.6rem,3vw,2.2rem)] font-medium leading-[1.12] tracking-[-.02em] text-[var(--text-primary)]">
              Quatro passos para a fazenda estar montada.
            </h2>
          </FadeIn>
          <ol className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {GESTAO.passos.map((p, i) => (
              <li key={p.titulo} className="rounded-2xl border border-[var(--border)] p-6">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--primary-soft)] text-[.875rem] font-semibold text-[var(--primary-hover)]">
                  {i + 1}
                </span>
                <h3 className="mt-4 text-[1rem] font-semibold text-[var(--text-primary)]">{p.titulo}</h3>
                <p className="mt-2 text-[.9rem] leading-[1.65] text-[var(--text-secondary)]">{p.texto}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {RASTREIO_PUBLICO && (
      <section style={{ backgroundColor: "#0f3517" }} aria-labelledby="rastreio">
        <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-12 px-6 py-20 lg:grid-cols-[1fr_1.2fr] lg:px-10 lg:py-24">
          <FadeIn>
            <p className="text-[.75rem] font-semibold uppercase tracking-[.22em] text-white/60">{RASTREIO.nome}</p>
            <h2 id="rastreio" className="mt-4 text-[clamp(1.6rem,3vw,2.2rem)] font-medium leading-[1.12] tracking-[-.02em] text-white">
              E cada animal com o seu passaporte.
            </h2>
            <p className="mt-5 max-w-[460px] text-[1rem] leading-[1.75] text-white/80">{RASTREIO.resumo}</p>
            <Link
              href={RASTREIO.caminho}
              className="mt-8 inline-flex items-center gap-2 text-[.9375rem] font-semibold text-white underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-white"
            >
              Conhecer o {RASTREIO.nome} <ArrowRight size={15} />
            </Link>
          </FadeIn>
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {RASTREIO.recursos.map((r) => (
              <li key={r.titulo} className="rounded-2xl border border-white/10 bg-white/[.04] p-6">
                <h3 className="text-[1rem] font-semibold text-white">{r.titulo}</h3>
                <p className="mt-2 text-[.9rem] leading-[1.65] text-white/75">{r.texto}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
      )}

      {/* ═══ GUIAS ══════════════════════════════════════════════════════════ */}
      <section className="bg-[var(--surface-soft)]" aria-labelledby="guias">
        <div className="mx-auto max-w-[1200px] px-6 py-20 lg:px-10 lg:py-24">
          <h2 id="guias" className="text-[clamp(1.6rem,3vw,2.2rem)] font-medium leading-[1.12] tracking-[-.02em] text-[var(--text-primary)]">
            Guias para o dia a dia da fazenda
          </h2>
          <ul className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
            {GUIAS.map((g) => (
              <li key={g.slug}>
                <Link
                  href={`/guias/${g.slug}`}
                  className="block h-full rounded-2xl border border-[var(--border)] bg-white p-6 transition-colors hover:border-[var(--border-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
                >
                  <h3 className="text-[1rem] font-semibold leading-[1.4] text-[var(--text-primary)]">{g.titulo}</h3>
                  <p className="mt-2 text-[.9rem] leading-[1.65] text-[var(--text-secondary)]">{g.descricao}</p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ═══ PERGUNTAS ══════════════════════════════════════════════════════ */}
      {/* <details> mantém as respostas no HTML: buscador e IA leem todas, não só a aberta. */}
      <section className="bg-white" aria-labelledby="perguntas">
        <div className="mx-auto max-w-[880px] px-6 py-20 lg:py-24">
          <h2 id="perguntas" className="text-[clamp(1.6rem,3vw,2.2rem)] font-medium leading-[1.12] tracking-[-.02em] text-[var(--text-primary)]">
            Perguntas sobre o {GESTAO.nome}
          </h2>
          <div className="mt-10 space-y-3">
            {FAQ_GESTAO.map((p, i) => (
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
            Quer ver com os números da sua fazenda?
          </h2>
          <p className="mx-auto mt-4 max-w-[520px] text-[1rem] leading-[1.75] text-[var(--text-secondary)]">
            Fale com a gente: montamos a sua fazenda no {GESTAO.nome} com as suas notas e as suas atividades.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <a href={CONTATO} className={btnPrimario}>
              Falar com a Agraas <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
            </a>
            <Link
              href={GESTAO.entrar}
              className="inline-flex items-center justify-center rounded-xl border-2 border-[var(--primary)] bg-white px-7 py-[12px] text-[.9375rem] font-semibold text-[var(--primary)] transition hover:bg-[var(--primary-soft)]"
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
