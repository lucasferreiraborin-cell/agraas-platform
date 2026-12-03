import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import PublicShell from "@/app/components/ui/PublicShell";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { redirect } from "next/navigation";
import { GESTAO, RASTREIO, RASTREIO_PUBLICO } from "@/lib/site/conteudo";

// Porta única de entrada (03/12/2026). O "Entrar" do site levava só ao Rastreio;
// o login do Gestão — o produto do momento — ficava escondido atrás de
// "Gestão rural". Mesma conta nos dois: aqui a pessoa só escolhe onde cair.

export const metadata: Metadata = {
  title: "Entrar",
  description: "Entre no Agraas Gestão (gestão da fazenda) ou no Agraas Rastreio (passaporte dos animais). A conta é a mesma.",
  robots: { index: false, follow: true },
};

const OPCOES = [
  {
    href: GESTAO.entrar,
    nome: GESTAO.nome,
    texto: "Nota fiscal, estoque, diesel, contas e resultado por atividade.",
    destaque: true,
  },
  {
    href: RASTREIO.entrar,
    nome: RASTREIO.nome,
    texto: "Passaporte, pesagens, sanidade e Score de cada animal.",
    destaque: false,
  },
];

export default async function EntrarPage() {
  // 03/12/2026: sem Rastreio no site público, não há o que escolher — vai direto ao Gestão.
  if (!RASTREIO_PUBLICO) redirect(GESTAO.entrar);

  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  const content = (
    <section className="bg-[var(--bg)]">
      <div className="mx-auto max-w-[760px] px-6 py-20 lg:py-28">
        <h1 className="text-[clamp(1.8rem,4vw,2.6rem)] font-medium leading-[1.1] tracking-[-.02em] text-[var(--text-primary)]">
          {user ? "Para onde você quer ir?" : "Entrar na Agraas"}
        </h1>
        <p className="mt-3 text-[1rem] leading-[1.7] text-[var(--text-secondary)]">
          A conta é a mesma nos dois — escolha por onde começar.
        </p>
        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {OPCOES.map((o) => (
            <a
              key={o.href}
              // <a> e não <Link>: o Gestão tem layout raiz próprio (navegação completa).
              href={user && o.href === GESTAO.entrar ? "/gestao" : user && o.href === RASTREIO.entrar ? "/painel" : o.href}
              className={`group flex flex-col justify-between rounded-2xl border p-7 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] ${
                o.destaque
                  ? "border-[var(--primary)] bg-[var(--primary-soft)] hover:bg-[var(--primary-soft)]/70"
                  : "border-[var(--border)] bg-white hover:border-[var(--border-strong)]"
              }`}
            >
              <span>
                <span className="block text-[1.125rem] font-semibold text-[var(--text-primary)]">{o.nome}</span>
                <span className="mt-2 block text-[.9375rem] leading-[1.65] text-[var(--text-secondary)]">{o.texto}</span>
              </span>
              <span className="mt-6 inline-flex items-center gap-2 text-[.9375rem] font-semibold text-[var(--primary)]">
                Entrar <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
              </span>
            </a>
          ))}
        </div>
        {!user && (
          <p className="mt-8 text-[.9rem] text-[var(--text-secondary)]">
            Ainda não tem conta?{" "}
            <Link href="/cadastro" className="font-semibold text-[var(--primary)] underline-offset-4 hover:underline">
              Criar conta
            </Link>{" "}
            ·{" "}
            <Link href={GESTAO.caminho} className="font-semibold text-[var(--primary)] underline-offset-4 hover:underline">
              Conhecer o {GESTAO.nome}
            </Link>
          </p>
        )}
      </div>
    </section>
  );

  return user ? <main>{content}</main> : <PublicShell>{content}</PublicShell>;
}
