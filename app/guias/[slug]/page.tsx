import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import PublicShell from "@/app/components/ui/PublicShell";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { EMPRESA, GESTAO, SITE_URL } from "@/lib/site/conteudo";
import { GUIAS, guiaJsonLd, guiaPorSlug, guiaUrl } from "@/lib/site/guias";

// Guias práticos (03/12/2026): abrem com a resposta e seguem com o passo a passo.

export function generateStaticParams() {
  return GUIAS.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const g = guiaPorSlug((await params).slug);
  if (!g) return {};
  return {
    title: g.titulo,
    description: g.descricao,
    alternates: { canonical: guiaUrl(g) },
    openGraph: {
      type: "article",
      locale: "pt_BR",
      url: guiaUrl(g),
      siteName: EMPRESA.nome,
      title: g.titulo,
      description: g.descricao,
      publishedTime: g.publicado,
    },
  };
}

function dataPorExtenso(iso: string) {
  const [a, m, d] = iso.split("-").map(Number);
  const meses = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  return `${d} de ${meses[m - 1]} de ${a}`;
}

export default async function GuiaPage({ params }: { params: Promise<{ slug: string }> }) {
  const g = guiaPorSlug((await params).slug);
  if (!g) notFound();

  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: EMPRESA.nome, item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Guias", item: `${SITE_URL}/guias` },
      { "@type": "ListItem", position: 3, name: g.titulo, item: guiaUrl(g) },
    ],
  };

  const outros = GUIAS.filter((o) => o.slug !== g.slug);

  const content = (
    <article className="bg-white">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([guiaJsonLd(g), breadcrumb]) }}
      />
      <div className="mx-auto max-w-[760px] px-6 py-16 lg:py-24">
        <nav aria-label="Trilha" className="text-[.8125rem] text-[var(--text-muted)]">
          <Link href="/guias" className="hover:text-[var(--primary)] hover:underline">Guias</Link>
        </nav>
        <h1 className="mt-4 text-[clamp(1.9rem,4.4vw,2.9rem)] font-medium leading-[1.08] tracking-[-.025em] text-[var(--text-primary)] [text-wrap:balance]">
          {g.titulo}
        </h1>
        <p className="mt-3 text-[.8125rem] text-[var(--text-muted)]">
          Por {EMPRESA.nome} · <time dateTime={g.publicado}>{dataPorExtenso(g.publicado)}</time>
        </p>

        <div className="relative mt-8 aspect-[16/9] w-full overflow-hidden rounded-2xl bg-[var(--surface-soft)]">
          <Image src={g.foto.src} alt={g.foto.alt} fill priority sizes="(min-width: 800px) 712px, 100vw" className="object-cover" />
        </div>

        {/* A resposta vem primeiro. */}
        <p className="mt-8 rounded-2xl border-l-4 border-[var(--primary)] bg-[var(--surface-soft)] p-6 text-[1.0625rem] leading-[1.75] text-[var(--text-primary)]">
          {g.resposta}
        </p>

        <h2 className="mt-14 text-[1.5rem] font-medium tracking-[-.015em] text-[var(--text-primary)]">Passo a passo</h2>
        <ol className="mt-6 space-y-8">
          {g.passos.map((p, i) => (
            <li key={p.titulo} className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-4">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--primary-soft)] text-[.875rem] font-semibold text-[var(--primary-hover)]">
                {i + 1}
              </span>
              <div>
                <h3 className="text-[1.0625rem] font-semibold leading-[1.35] text-[var(--text-primary)]">{p.titulo}</h3>
                <p className="mt-2 text-[1rem] leading-[1.75] text-[var(--text-secondary)]">{p.texto}</p>
              </div>
            </li>
          ))}
        </ol>

        <h2 className="mt-14 text-[1.5rem] font-medium tracking-[-.015em] text-[var(--text-primary)]">Erros comuns</h2>
        <ul className="mt-6 list-disc space-y-3 pl-5 text-[1rem] leading-[1.7] text-[var(--text-secondary)] marker:text-[var(--primary)]">
          {g.erros.map((e) => <li key={e}>{e}</li>)}
        </ul>

        <aside className="mt-14 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)] p-7">
          <h2 className="text-[1.125rem] font-semibold text-[var(--text-primary)]">Como fica no {GESTAO.nome}</h2>
          <p className="mt-3 text-[.9375rem] leading-[1.75] text-[var(--text-secondary)]">{g.noAgraas}</p>
          <Link
            href={GESTAO.caminho}
            className="group mt-5 inline-flex items-center gap-2 text-[.9375rem] font-semibold text-[var(--primary)] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
          >
            Conhecer o {GESTAO.nome}
            <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
          </Link>
        </aside>

        <div className="mt-14 border-t border-[var(--border)] pt-8">
          <p className="text-[.8125rem] font-semibold uppercase tracking-[.14em] text-[var(--text-muted)]">Outros guias</p>
          <ul className="mt-4 space-y-2">
            {outros.map((o) => (
              <li key={o.slug}>
                <Link href={`/guias/${o.slug}`} className="text-[1rem] font-medium text-[var(--primary)] underline-offset-4 hover:underline">
                  {o.titulo}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </article>
  );

  return user ? <main>{content}</main> : <PublicShell>{content}</PublicShell>;
}
