import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { createSupabaseServiceClient } from "@/lib/supabase-service";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import PublicShell from "@/app/components/ui/PublicShell";
import FAQSection from "@/app/components/landing/FAQSection";
import {
  ATIVIDADES_ATENDIDAS, DESCRICAO_EMPRESA, EMPRESA, FAQ_GERAL, GESTAO, RASTREIO, RASTREIO_PUBLICO, faqJsonLd,
} from "@/lib/site/conteudo";
import { FOTOS } from "@/lib/site/fotos";
import { FadeIn, StaggerContainer, StaggerItem } from "@/app/components/ui/Motion";
import { MapPin, ArrowRight } from "lucide-react";

// 03/12/2026: página inicial refeita na ordem Gestão (foco) → como começa →
// marketplace (secundário) → perguntas → chamada final. O Rastreio sai da página
// enquanto RASTREIO_PUBLICO estiver desligado (decisão do mesmo dia).
// Só entra o que o produto faz hoje, lido de lib/site/conteudo.ts. Saíram: números de
// mercado sem fonte, a seção "janela regulatória", o caso da fazenda piloto e as
// promessas de RFID, app de campo e DRE automático.
export const metadata: Metadata = {
  title: {
    absolute: RASTREIO_PUBLICO
      ? "Agraas — gestão da fazenda e rastreio do rebanho, na mesma conta"
      : "Agraas — a fazenda organizada, da nota fiscal ao resultado",
  },
  description: DESCRICAO_EMPRESA,
  alternates: { canonical: "/" },
};

type ListingRow = {
  id: string;
  title: string;
  listing_type: string;
  price_per_unit: number;
  unit: string;
  location_city: string | null;
  location_state: string | null;
  score_agraas: number | null;
};

const TYPE_LABEL: Record<string, string> = {
  animal: "Animal",
  safra: "Safra",
  insumo: "Insumo",
  maquinario: "Maquinário",
  equipamento: "Equipamento",
};

const fmt = (v: number) =>
  v.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });

// Fotos (03/12/2026): curadoria em lib/site/fotos.ts — Brasil, escala de produção,
// sem marca aparente. Antes: um PNG de 2,6 MB do gado com brinco e uma colheitadeira
// em baixa resolução.
const IMG = {
  hero: FOTOS.colheitaAerea,
  gestao: FOTOS.pulverizadores,
  pecuaria: FOTOS.neloreEmPasto,
  agricultura: FOTOS.sojaMadura,
  final: FOTOS.fazendaEntardecer,
};

export const revalidate = 300;

async function fetchLandingData() {
  const db = createSupabaseServiceClient();
  const { data: listings } = await db
    .from("marketplace_listings")
    .select("id, title, listing_type, price_per_unit, unit, location_city, location_state, score_agraas")
    .eq("status", "ativo")
    .order("created_at", { ascending: false })
    .limit(3);

  return { mkItems: (listings ?? []) as ListingRow[] };
}

const ENTRAR = RASTREIO_PUBLICO ? "/entrar" : GESTAO.entrar;
const FOCO_BRANCO = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
const FOCO_VERDE = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]";

export default async function LandingPage() {
  const { mkItems } = await fetchLandingData();

  // Usuário logado já tem o chrome autenticado (sidebar) do layout raiz —
  // PublicShell por cima duplicava cabeçalho/rodapé público.
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  const content = (
    <>
      {/* Perguntas frequentes em schema.org: as respostas do acordeão só entram no
          HTML quando abertas; aqui buscador e IA leem todas. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd(FAQ_GERAL)) }}
      />

      {/* ═══ [1] HERO ════════════════════════════════════ */}
      <section className="relative isolate overflow-hidden">
        <Image
          src={IMG.hero.src}
          alt=""
          fill
          priority
          sizes="100vw"
          quality={85}
          className="absolute inset-0 -z-10 object-cover"
        />
        {/* Contraste do texto sobre a foto: véu uniforme no celular (o texto ocupa a
            largura toda) e gradiente da esquerda para a direita no computador. */}
        <div aria-hidden className="absolute inset-0 -z-10 bg-[rgba(15,53,23,.82)] sm:hidden" />
        <div
          aria-hidden
          className="absolute inset-0 -z-10 hidden sm:block"
          style={{
            background:
              // 03/12: lado direito mais claro — a foto aparece onde não há texto.
              "linear-gradient(100deg, rgba(15,53,23,.9) 0%, rgba(15,53,23,.74) 45%, rgba(15,53,23,.32) 100%)",
          }}
        />

        <div className="relative mx-auto max-w-[1100px] px-6 pt-20 pb-24 lg:px-10 lg:pt-28 lg:pb-32">
          <FadeIn>
            <p className="text-[.75rem] font-semibold uppercase tracking-[.22em] text-white/80">
              {RASTREIO_PUBLICO ? `${GESTAO.nome} · ${RASTREIO.nome}` : GESTAO.nome}
            </p>
          </FadeIn>

          <FadeIn delay={0.1}>
            <h1 className="mt-6 max-w-[860px] text-[clamp(2.2rem,5.8vw,4.6rem)] font-medium leading-[1.02] tracking-[-.035em] text-white [text-wrap:balance]">
              {RASTREIO_PUBLICO
                ? "A gestão da fazenda e o rastreio do rebanho — numa conta só."
                : "A fazenda organizada, da nota fiscal ao resultado de cada atividade"}
            </h1>
          </FadeIn>

          <FadeIn delay={0.25}>
            <p className="mt-7 max-w-[620px] text-[1.125rem] leading-[1.7] text-white">
              {RASTREIO_PUBLICO
                ? `Nota fiscal, estoque, diesel, contas e resultado por atividade no ${GESTAO.nome}; o passaporte de cada animal no ${RASTREIO.nome}. Para pecuária e agricultura.`
                : "Notas, estoque, diesel por máquina e contas num só lugar, para pecuária e agricultura. Quem lança registra; quem decide enxerga o custo e a margem de cada parte da fazenda."}
            </p>
          </FadeIn>

          <FadeIn delay={0.4}>
            <div className="mt-10 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <Link
                href={GESTAO.caminho}
                className={`group inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-7 py-[14px] text-[.9375rem] font-semibold text-white transition-colors hover:bg-[var(--primary-hover)] ${FOCO_BRANCO}`}
              >
                Conhecer o {GESTAO.nome}
                <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
              </Link>
              <Link
                href={RASTREIO_PUBLICO ? RASTREIO.caminho : ENTRAR}
                className={`inline-flex items-center justify-center rounded-xl border-2 border-white px-7 py-[12px] text-[.9375rem] font-semibold text-white transition-colors hover:bg-white/10 ${FOCO_BRANCO}`}
              >
                {RASTREIO_PUBLICO ? `Conhecer o ${RASTREIO.nome}` : "Entrar"}
              </Link>
            </div>
            {RASTREIO_PUBLICO && (
              <p className="mt-6 text-[.875rem] text-white/80">
                Já tem conta?{" "}
                <Link href="/entrar" className={`font-semibold text-white underline underline-offset-4 ${FOCO_BRANCO}`}>
                  Entrar
                </Link>
              </p>
            )}
          </FadeIn>
        </div>
      </section>

      {/* ═══ [2] O QUE O GESTÃO RESOLVE ══════════════════════════════════════ */}
      <section className="bg-white" aria-labelledby="gestao">
        <div className="mx-auto max-w-[1200px] px-6 py-20 lg:px-10 lg:py-28">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[1.1fr_.9fr] lg:gap-16">
            <FadeIn>
              <p className="text-[.8125rem] font-semibold text-[var(--primary)]">{GESTAO.nome}</p>
              <h2 id="gestao" className="mt-3 max-w-[640px] text-[clamp(1.8rem,3.6vw,2.7rem)] font-medium leading-[1.1] tracking-[-.02em] text-[var(--text-primary)] [text-wrap:balance]">
                Da nota fiscal ao resultado de cada atividade.
              </h2>
              <p className="mt-5 max-w-[600px] text-[1rem] leading-[1.8] text-[var(--text-secondary)]">
                {GESTAO.resumo} Cada lançamento entra uma vez e aparece onde precisa: no estoque, nas contas, no custo do lote ou do talhão e no fechamento do mês.
              </p>
            </FadeIn>
            <FadeIn delay={0.1}>
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl bg-[var(--surface-soft)]">
                <Image
                  src={IMG.gestao.src}
                  alt={IMG.gestao.alt}
                  fill
                  sizes="(min-width: 1024px) 480px, 100vw"
                  className="object-cover"
                />
              </div>
            </FadeIn>
          </div>

          <StaggerContainer className="mt-14 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3" staggerChildren={0.06}>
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

          <FadeIn delay={0.1}>
            <Link
              href={GESTAO.caminho}
              className={`group mt-10 inline-flex items-center gap-2 text-[.9375rem] font-semibold text-[var(--primary)] underline-offset-4 hover:underline ${FOCO_VERDE}`}
            >
              Ver tudo o que o {GESTAO.nome} faz
              <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
            </Link>
          </FadeIn>
        </div>
      </section>

      {/* ═══ [3] COMO COMEÇA ═════════════════════════════════════════════════ */}
      <section className="bg-[var(--surface-soft)]" aria-labelledby="como-comeca">
        <div className="mx-auto max-w-[1200px] px-6 py-20 lg:px-10 lg:py-24">
          <FadeIn>
            <h2 id="como-comeca" className="max-w-[720px] text-[clamp(1.7rem,3.2vw,2.4rem)] font-medium leading-[1.12] tracking-[-.02em] text-[var(--text-primary)]">
              Quatro passos para a fazenda estar montada.
            </h2>
            <p className="mt-4 max-w-[620px] text-[1rem] leading-[1.75] text-[var(--text-secondary)]">
              A configuração é guiada. O rebanho que já está em planilha pode vir de lá, com prévia e conferência antes de gravar.
            </p>
          </FadeIn>
          <ol className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {GESTAO.passos.map((p, i) => (
              <li key={p.titulo} className="rounded-2xl border border-[var(--border)] bg-white p-6">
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

      {/* ═══ [3b] PECUÁRIA E AGRICULTURA — fotos lado a lado ═══════════════════ */}
      <section className="bg-white" aria-labelledby="atividades">
        <div className="mx-auto max-w-[1200px] px-6 py-20 lg:px-10 lg:py-24">
          <FadeIn>
            <h2 id="atividades" className="max-w-[720px] text-[clamp(1.7rem,3.2vw,2.4rem)] font-medium leading-[1.12] tracking-[-.02em] text-[var(--text-primary)] [text-wrap:balance]">
              Pecuária e agricultura na mesma conta.
            </h2>
            <p className="mt-4 max-w-[680px] text-[1rem] leading-[1.75] text-[var(--text-secondary)]">
              Cada parte da fazenda vira um centro de custo com a sua atividade: {ATIVIDADES_ATENDIDAS}.
            </p>
          </FadeIn>
          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2">
            {[
              { titulo: "Pecuária", texto: "Custo por cabeça, lote a lote.", foto: IMG.pecuaria },
              { titulo: "Agricultura", texto: "Custo por hectare, talhão a talhão.", foto: IMG.agricultura },
            ].map((c) => (
              <FadeIn key={c.titulo}>
                <figure className="group relative aspect-[4/3] overflow-hidden rounded-2xl bg-[var(--surface-soft)]">
                  <Image
                    src={c.foto.src}
                    alt={c.foto.alt}
                    fill
                    sizes="(min-width: 768px) 580px, 100vw"
                    className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                  />
                  <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgba(15,53,23,0)_45%,rgba(15,53,23,.85)_100%)]" />
                  <figcaption className="absolute inset-x-0 bottom-0 p-6 text-white">
                    <p className="text-[1.25rem] font-semibold tracking-[-.01em]">{c.titulo}</p>
                    <p className="mt-1 text-[.9375rem] text-white/85">{c.texto}</p>
                  </figcaption>
                </figure>
              </FadeIn>
            ))}
          </div>
        </div>
      </section>

      {/* ═══ [4] RASTREIO — só com RASTREIO_PUBLICO ═══ */}
      {RASTREIO_PUBLICO && (
      <section style={{ backgroundColor: "var(--sidebar-2)" }} aria-labelledby="rastreio">
        <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-12 px-6 py-20 lg:grid-cols-[1fr_1.2fr] lg:px-10 lg:py-24">
          <FadeIn>
            <p className="text-[.8125rem] font-semibold text-white/65">{RASTREIO.nome}</p>
            <h2 id="rastreio" className="mt-3 text-[clamp(1.7rem,3.2vw,2.4rem)] font-medium leading-[1.12] tracking-[-.02em] text-white [text-wrap:balance]">
              Depois da gestão, cada animal com o seu passaporte.
            </h2>
            <p className="mt-5 max-w-[460px] text-[1rem] leading-[1.75] text-white/80">{RASTREIO.resumo}</p>
            <Link
              href={RASTREIO.caminho}
              className={`group mt-8 inline-flex items-center gap-2 text-[.9375rem] font-semibold text-white underline-offset-4 hover:underline ${FOCO_BRANCO}`}
            >
              Conhecer o {RASTREIO.nome}
              <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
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

      {/* ═══ [5] MARKETPLACE — SECUNDÁRIO ════════════════════════════════════ */}
      <section className="bg-[var(--bg)]" aria-labelledby="marketplace">
        <div className="mx-auto max-w-[1200px] px-6 py-20 lg:px-10 lg:py-24">
          <FadeIn>
            <div className="max-w-[760px]">
              <h2 id="marketplace" className="text-[clamp(1.6rem,3vw,2.2rem)] font-medium leading-[1.12] tracking-[-.02em] text-[var(--text-primary)] [text-wrap:balance]">
                Marketplace: anunciar e encontrar o que o agro negocia.
              </h2>
              <p className="mt-4 max-w-[640px] text-[1rem] leading-[1.8] text-[var(--text-secondary)]">
                Animais, safras, insumos, máquinas e equipamentos. A consulta aos anúncios é aberta e a negociação acontece entre comprador e vendedor.
              </p>
            </div>
          </FadeIn>

          {mkItems.length > 0 && (
            <StaggerContainer className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3" staggerChildren={0.05}>
              {mkItems.map((l) => (
                <StaggerItem key={l.id}>
                  <Link
                    href={`/marketplace/${l.id}`}
                    className={`group flex h-full flex-col rounded-2xl border border-[var(--border)] bg-white p-6 transition-colors hover:border-[var(--border-strong)] ${FOCO_VERDE}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md border border-[var(--border)] bg-[var(--surface-soft)] px-2.5 py-1 text-[.6875rem] font-semibold uppercase tracking-[.06em] text-[var(--text-secondary)]">
                        {TYPE_LABEL[l.listing_type] ?? l.listing_type}
                      </span>
                      {RASTREIO_PUBLICO && l.score_agraas != null && (
                        <span className="rounded-md bg-[var(--primary-soft)] px-2 py-0.5 text-[.6875rem] font-bold text-[var(--primary-hover)]">
                          Score {l.score_agraas}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-4 line-clamp-2 text-[.9375rem] font-semibold leading-snug text-[var(--text-primary)] transition-colors group-hover:text-[var(--primary)]">
                      {l.title}
                    </h3>
                    <p className="mt-3 text-[1.25rem] font-semibold text-[var(--primary)]">
                      {fmt(l.price_per_unit)}
                      <span className="ml-1 text-[.75rem] font-normal text-[var(--text-muted)]">/{l.unit}</span>
                    </p>
                    {l.location_city && (
                      <div className="mt-auto flex items-center gap-1.5 pt-3 text-[.75rem] text-[var(--text-muted)]">
                        <MapPin size={11} aria-hidden />
                        {l.location_city}-{l.location_state}
                      </div>
                    )}
                  </Link>
                </StaggerItem>
              ))}
            </StaggerContainer>
          )}

          <FadeIn delay={0.1}>
            <Link
              href="/marketplace"
              className={`group mt-10 inline-flex items-center gap-2 text-[.9375rem] font-semibold text-[var(--primary)] underline-offset-4 hover:underline ${FOCO_VERDE}`}
            >
              Ver os anúncios
              <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
            </Link>
          </FadeIn>
        </div>
      </section>

      {/* ═══ [6] PERGUNTAS ═══════════════════════════════════════════════════ */}
      <FAQSection />

      {/* ═══ [7] CHAMADA FINAL ═══════════════════════════════════════════════ */}
      <section className="relative isolate overflow-hidden" style={{ backgroundColor: "var(--sidebar-2)" }}>
        <Image src={IMG.final.src} alt="" fill sizes="100vw" className="absolute inset-0 -z-10 object-cover" />
        <div
          aria-hidden
          className="absolute inset-0 -z-10"
          style={{ background: "linear-gradient(180deg, rgba(15,53,23,.88) 0%, rgba(15,53,23,.78) 55%, rgba(15,53,23,.92) 100%)" }}
        />
        <div className="mx-auto max-w-[960px] px-6 py-24 lg:py-32">
          <FadeIn>
            <h2 className="max-w-[760px] text-[clamp(2rem,4.6vw,3.4rem)] font-medium leading-[1.05] tracking-[-.03em] text-white [text-wrap:balance]">
              Comece pela nota fiscal. O resto da fazenda se organiza.
            </h2>
            <p className="mt-6 max-w-[540px] text-[1.0625rem] leading-[1.75] text-white/80">
              {RASTREIO_PUBLICO
                ? `Uma conta serve para o ${GESTAO.nome} e para o ${RASTREIO.nome}.`
                : "Monte a fazenda com as suas notas e as suas atividades. A configuração é guiada e o fechamento do mês sai organizado para o contador."}
            </p>
          </FadeIn>

          <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-2">
            <FadeIn delay={0.1}>
              <div className="flex h-full flex-col rounded-2xl border border-white/15 bg-white/[.04] p-8">
                <p className="text-[.8125rem] font-semibold text-white/65">Produtor rural</p>
                <h3 className="mt-3 text-[1.25rem] font-semibold leading-[1.3] text-white">Monte a sua fazenda.</h3>
                <p className="mt-3 text-[.9375rem] leading-[1.7] text-white/75">
                  {RASTREIO_PUBLICO ? "Crie a conta e entre no produto que você precisa agora." : "Crie a conta e comece pela primeira nota fiscal."}
                </p>
                <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <Link
                    href="/cadastro"
                    className={`group inline-flex w-fit items-center gap-2 rounded-xl bg-[var(--primary)] px-6 py-3 text-[.9375rem] font-semibold text-white transition-colors hover:bg-[var(--primary-hover)] ${FOCO_BRANCO}`}
                  >
                    Criar conta
                    <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
                  </Link>
                  <Link href={ENTRAR} className={`text-[.9375rem] font-semibold text-white underline underline-offset-4 ${FOCO_BRANCO}`}>
                    Já tenho conta
                  </Link>
                </div>
              </div>
            </FadeIn>

            <FadeIn delay={0.2}>
              <div className="flex h-full flex-col rounded-2xl border border-white/15 bg-white/[.04] p-8">
                <p className="text-[.8125rem] font-semibold text-white/65">Contadores, parceiros e investidores</p>
                <h3 className="mt-3 text-[1.25rem] font-semibold leading-[1.3] text-white">Conversa direta com a equipe.</h3>
                <p className="mt-3 text-[.9375rem] leading-[1.7] text-white/75">
                  Escritório contábil, cooperativa, instituição financeira ou investidor: fale com a gente.
                </p>
                <a
                  href={`mailto:${EMPRESA.email}?subject=${encodeURIComponent("Conversa institucional — Agraas")}`}
                  className={`mt-6 inline-flex w-fit items-center rounded-xl border-2 border-white px-6 py-[10px] text-[.9375rem] font-semibold text-white transition-colors hover:bg-white/10 ${FOCO_BRANCO}`}
                >
                  Falar com a equipe
                </a>
              </div>
            </FadeIn>
          </div>
        </div>
      </section>
    </>
  );

  return user ? <main>{content}</main> : <PublicShell>{content}</PublicShell>;
}
