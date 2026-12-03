import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import PublicShell from "@/app/components/ui/PublicShell";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { EMPRESA, GESTAO, SITE_URL } from "@/lib/site/conteudo";
import { GUIAS } from "@/lib/site/guias";

const DESCRICAO =
  "Guias práticos para a gestão da fazenda: controle de diesel, custo por hectare e por cabeça e fechamento do mês para o contador.";

export const metadata: Metadata = {
  title: "Guias de gestão rural",
  description: DESCRICAO,
  alternates: { canonical: `${SITE_URL}/guias` },
};

export default async function GuiasPage() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: "Guias de gestão rural",
      description: DESCRICAO,
      url: `${SITE_URL}/guias`,
      inLanguage: "pt-BR",
      isPartOf: { "@id": `${SITE_URL}/#site` },
      hasPart: GUIAS.map((g) => ({ "@type": "Article", headline: g.titulo, url: `${SITE_URL}/guias/${g.slug}` })),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: EMPRESA.nome, item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "Guias", item: `${SITE_URL}/guias` },
      ],
    },
  ];

  const content = (
    <section className="bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <div className="mx-auto max-w-[760px] px-6 py-16 lg:py-24">
        <h1 className="text-[clamp(1.9rem,4.4vw,2.9rem)] font-medium leading-[1.08] tracking-[-.025em] text-[var(--text-primary)]">
          Guias de gestão rural
        </h1>
        <p className="mt-4 text-[1rem] leading-[1.75] text-[var(--text-secondary)]">
          Respostas diretas e o passo a passo para o dia a dia da fazenda. Para ver como isso funciona na prática, conheça o{" "}
          <Link href={GESTAO.caminho} className="font-semibold text-[var(--primary)] underline-offset-4 hover:underline">{GESTAO.nome}</Link>.
        </p>
        <ul className="mt-12 space-y-5">
          {GUIAS.map((g) => (
            <li key={g.slug}>
              <Link
                href={`/guias/${g.slug}`}
                className="group grid grid-cols-1 overflow-hidden rounded-2xl border border-[var(--border)] transition-colors hover:border-[var(--border-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] sm:grid-cols-[220px_1fr]"
              >
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-[var(--surface-soft)] sm:aspect-auto sm:h-full">
                  <Image
                    src={g.foto.src}
                    alt={g.foto.alt}
                    fill
                    sizes="(min-width: 640px) 220px, 100vw"
                    className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                  />
                </div>
                <div className="p-7">
                  <h2 className="text-[1.25rem] font-semibold leading-[1.3] text-[var(--text-primary)]">{g.titulo}</h2>
                  <p className="mt-3 text-[.9375rem] leading-[1.7] text-[var(--text-secondary)]">{g.descricao}</p>
                  <span className="mt-4 inline-flex items-center gap-2 text-[.9375rem] font-semibold text-[var(--primary)]">
                    Ler o guia <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );

  return user ? <main>{content}</main> : <PublicShell>{content}</PublicShell>;
}
