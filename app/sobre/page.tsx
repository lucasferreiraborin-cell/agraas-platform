import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import PublicShell from "@/app/components/ui/PublicShell";
import HeroParallaxImage from "@/app/components/ui/HeroParallaxImage";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { FadeIn, StaggerContainer, StaggerItem } from "@/app/components/ui/Motion";
import { FileText, Layers, ClipboardCheck, ArrowRight } from "lucide-react";
import { FOTOS } from "@/lib/site/fotos";

export const metadata: Metadata = {
  title: "Sobre nós",
  description:
    "Fundada em 2025 em São Paulo. A Agraas faz a gestão da fazenda caber em duas pessoas: nota fiscal, estoque, diesel, contas e resultado por atividade num só lugar.",
};

// Fotos (03/12/2026): curadoria em lib/site/fotos.ts, servidas do próprio site.
const IMG = {
  hero:     FOTOS.colheitadeiraPoeira.src,
  manifest: FOTOS.fazendaEntardecer.src,
};

const BELIEFS = [
  {
    Icon: FileText,
    title: "A informação entra uma vez",
    text: "Uma nota fiscal já traz fornecedor, itens e valores. Digitar de novo é retrabalho e fonte de erro; o que a nota diz deve virar conta, estoque e custo sem outra digitação.",
  },
  {
    Icon: Layers,
    title: "Custo se enxerga por atividade",
    text: "Sem saber quanto cada lote, talhão ou galpão custa e rende, a margem vira palpite. O resultado precisa sair por atividade, e o que é comum a todas fica separado.",
  },
  {
    Icon: ClipboardCheck,
    title: "A escrituração é do contador",
    text: "A Agraas organiza a informação e entrega o fechamento do mês pronto. Quem escritura e confere o lado fiscal continua sendo o contador.",
  },
];

export default async function SobrePage() {
  // Usuário logado já tem o chrome autenticado (sidebar) do layout raiz —
  // mesmo bug de cabeçalho duplicado achado e corrigido em /marketplace e
  // na landing nesta sessão (09/11/2026).
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  const content = (
    <>
      {/* ═══ HERO ═══════════════════════════════════════════════════════════ */}
      <section className="relative isolate overflow-hidden">
        <HeroParallaxImage src={IMG.hero} alt="" intensity={0.2} />
        <div
          className="absolute inset-0 -z-10"
          style={{
            background:
              "linear-gradient(110deg, var(--sidebar-2) 0%, rgba(15,53,23,.82) 45%, rgba(15,53,23,.35) 100%)",
          }}
        />

        <div className="mx-auto max-w-[1200px] px-6 py-28 lg:px-10 lg:py-36">
          <FadeIn>
            <h1 className="max-w-[880px] text-[clamp(2.2rem,5.2vw,4rem)] font-medium leading-[1] tracking-[-.03em] text-white">
              A gestão da fazenda não precisa caber numa planilha e em um grupo de WhatsApp.
            </h1>
          </FadeIn>
        </div>
      </section>

      {/* ═══ POR QUE EXISTIMOS ══════════════════════════════════════════════ */}
      <section className="bg-white">
        <div className="mx-auto max-w-[760px] px-6 py-24 lg:py-32">
          <FadeIn>
            <h2 className="text-[clamp(1.8rem,3.5vw,2.6rem)] font-medium leading-[1.1] tracking-[-.02em] text-[var(--text-primary)]">
              Por que a Agraas existe.
            </h2>
          </FadeIn>

          <FadeIn delay={0.15}>
            <div className="mt-10 space-y-6 text-[1.0625rem] leading-[1.85] text-[var(--text-secondary)]">
              <p>
                A rotina de uma fazenda gera papel o tempo todo. As notas fiscais se acumulam na gaveta e no e-mail. O diesel sai do tanque sem que se saiba para qual máquina e para qual atividade. O custo de cada lote ou talhão fica desconhecido até alguém sentar para refazer a conta. E as contas a pagar e a receber ficam espalhadas entre planilha, caderno e mensagem de WhatsApp.
              </p>
              <p>
                Em geral, quem cuida disso é o próprio produtor ou uma pessoa só, entre uma tarefa de campo e outra. Os sistemas de gestão existentes costumam pedir uma equipe para alimentá-los, e o dado acaba atrasado ou incompleto.
              </p>
              <p className="text-[var(--text-primary)]">
                A Agraas existe para que duas pessoas operem a gestão da fazenda: quem lança e quem decide. A nota fiscal entra e vira conta a pagar, entrada de estoque e custo da atividade. O abastecimento sai do tanque e vai para a máquina. No fim do mês, o fechamento segue organizado para o contador.
              </p>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* ═══ BELIEFS ════════════════════════════════════════════════════════ */}
      <section className="bg-[var(--bg)]">
        <div className="mx-auto max-w-[1200px] px-6 py-24 lg:px-10 lg:py-32">
          <FadeIn>
            <h2 className="mx-auto max-w-[720px] text-center text-[clamp(1.8rem,3.5vw,2.6rem)] font-medium leading-[1.1] tracking-[-.02em] text-[var(--text-primary)]">
              No que acreditamos.
            </h2>
          </FadeIn>

          <StaggerContainer
            className="mt-16 grid gap-6 md:grid-cols-3"
            staggerChildren={0.1}
          >
            {BELIEFS.map((b) => (
              <StaggerItem key={b.title}>
                <div className="h-full rounded-2xl border border-[var(--border)] bg-white p-8 shadow-[var(--shadow-soft)] transition-shadow hover:shadow-[var(--shadow-card)]">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--primary-soft)]">
                    <b.Icon size={20} className="text-[var(--primary)]" />
                  </div>
                  <h3 className="mt-6 text-[1.0625rem] font-semibold leading-[1.3] text-[var(--text-primary)]">
                    {b.title}
                  </h3>
                  <p className="mt-4 text-[.9375rem] leading-[1.75] text-[var(--text-muted)]">
                    {b.text}
                  </p>
                </div>
              </StaggerItem>
            ))}
          </StaggerContainer>
        </div>
      </section>

      {/* ═══ MANIFESTO ═════════════════════════════════════════════════════ */}
      <section className="relative isolate overflow-hidden">
        <Image
          src={IMG.manifest}
          alt=""
          fill
          loading="lazy"
          sizes="100vw"
          quality={78}
          className="absolute inset-0 -z-10 object-cover"
        />
        <div
          className="absolute inset-0 -z-10"
          style={{
            background:
              "linear-gradient(135deg, var(--sidebar) 0%, var(--sidebar-2) 100%)",
            // 0,92 escondia a foto quase inteira; 0,8 deixa o entardecer aparecer e o texto legível.
            opacity: 0.8,
          }}
        />

        <div className="mx-auto max-w-[880px] px-6 py-28 text-center lg:py-36">
          <FadeIn>
            <p className="mx-auto max-w-[720px] text-[clamp(1.4rem,3vw,2.2rem)] font-medium leading-[1.35] tracking-[-.015em] text-white">
              &ldquo;Organizar a gestão da fazenda para que o produtor saiba, atividade por atividade, quanto custa e quanto rende.&rdquo;
            </p>
          </FadeIn>
        </div>
      </section>

      {/* ═══ A EMPRESA ══════════════════════════════════════════════════════ */}
      <section className="bg-white">
        <div className="mx-auto max-w-[760px] px-6 py-24 lg:py-32">
          <FadeIn>
            <h2 className="text-[clamp(1.8rem,3.5vw,2.6rem)] font-medium leading-[1.1] tracking-[-.02em] text-[var(--text-primary)]">
              Fundada em 2025, em São Paulo.
            </h2>
          </FadeIn>

          <FadeIn delay={0.15}>
            <div className="mt-8 space-y-5 text-[1.0625rem] leading-[1.85] text-[var(--text-secondary)]">
              <p>
                A Agraas foi fundada em 2025, em São Paulo, por cinco sócios. O Agraas Gestão é o nosso produto: um mini ERP da fazenda para pecuária e agricultura, que roda no navegador do computador e do celular.
              </p>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* ═══ TIME — 5 fundadores reais ═══════════════════════════════════════ */}
      <section className="bg-[var(--bg)]">
        <div className="mx-auto max-w-[1200px] px-6 py-24 lg:px-10 lg:py-28">
          <div className="max-w-[720px]">
            <FadeIn>
              <h2 className="text-[clamp(1.8rem,3.5vw,2.6rem)] font-medium leading-[1.1] tracking-[-.02em] text-[var(--text-primary)]">
                Quem está construindo a Agraas.
              </h2>
            </FadeIn>
            <FadeIn delay={0.1}>
              <p className="mt-5 max-w-[620px] text-[1rem] leading-[1.75] text-[var(--text-secondary)]">
                Os cinco sócios que fundaram a empresa.
              </p>
            </FadeIn>
          </div>

          <StaggerContainer
            className="mt-12 grid gap-5 md:grid-cols-3"
            staggerChildren={0.08}
          >
            {[
              { name: "Lucas Ferreira Borin", initials: "LF", role: "CEO e Co-founder" },
              { name: "Eduardo de Paola",     initials: "EP", role: "Co-founder" },
              { name: "Pedro Salim",          initials: "PS", role: "Co-founder" },
              { name: "Pedro Maluli",         initials: "PM", role: "Co-founder" },
              { name: "Frederico Maluli",     initials: "FM", role: "Co-founder" },
            ].map((p) => (
              <StaggerItem key={p.name}>
                <div className="flex h-full items-center gap-5 rounded-2xl border border-[var(--border)] bg-white p-6 shadow-[var(--shadow-soft)] transition-colors hover:border-[var(--primary)]/25">
                  <div
                    className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full text-white"
                    style={{
                      background:
                        "linear-gradient(135deg, var(--primary) 0%, var(--sidebar-2) 100%)",
                    }}
                  >
                    <span className="text-[1rem] font-semibold tracking-[-.01em]">
                      {p.initials}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[1rem] font-semibold leading-[1.25] tracking-[-.01em] text-[var(--text-primary)]">
                      {p.name}
                    </p>
                    <p className="mt-1.5 text-[.8125rem] text-[var(--text-muted)]">
                      {p.role}
                    </p>
                  </div>
                </div>
              </StaggerItem>
            ))}
          </StaggerContainer>
        </div>
      </section>

      {/* ═══ CTA FINAL ══════════════════════════════════════════════════════ */}
      <section className="bg-white">
        <div className="mx-auto max-w-[760px] px-6 py-20 lg:py-24">
          <FadeIn>
            <h2 className="text-[clamp(1.6rem,3vw,2.2rem)] font-medium leading-[1.15] tracking-[-.02em] text-[var(--text-primary)]">
              Vamos construir junto.
            </h2>
            <p className="mt-4 max-w-[520px] text-[1rem] leading-[1.75] text-[var(--text-muted)]">
              Produtor, contador, parceiro ou investidor: a porta está aberta.
            </p>
          </FadeIn>
          <FadeIn delay={0.15}>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link
                href="/cadastro"
                className="group inline-flex items-center gap-2 rounded-xl bg-[var(--primary)] px-7 py-[14px] text-[.9375rem] font-semibold text-white shadow-[var(--shadow-green)] transition-all hover:bg-[var(--primary-hover)]"
              >
                Criar conta
                <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
              </Link>
              <a
                href="mailto:contato@agraas.com.br"
                className="rounded-xl border-2 border-[var(--primary)] bg-white px-7 py-[14px] text-[.9375rem] font-semibold text-[var(--primary)] transition hover:bg-[var(--primary-soft)]"
              >
                contato@agraas.com.br
              </a>
            </div>
          </FadeIn>
        </div>
      </section>
    </>
  );

  return user ? <main>{content}</main> : <PublicShell>{content}</PublicShell>;
}
