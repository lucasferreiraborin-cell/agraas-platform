import type { ReactNode } from "react";
import Link from "next/link";
import { RASTREIO_PUBLICO } from "@/lib/site/conteudo";

// Peças comuns dos dois logins (Agraas Gestão em /gestao/entrar e Agraas Rastreio
// em /login), 03/12/2026: mesma estrutura visual, mesmos campos, mesmo rodapé e o
// link cruzado para o outro produto.

export const authInput =
  "w-full rounded-xl border border-[var(--border-strong)] bg-white px-4 py-3 text-base sm:text-sm text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/15";

export const authBotao =
  "inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] py-3.5 text-[.9375rem] font-semibold text-white shadow-[var(--shadow-green)] transition-all hover:bg-[var(--primary-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-60";

export const authLabel = "mb-2 block text-[.8125rem] font-semibold text-[var(--text-primary)]";

export const authLink =
  "font-semibold text-[var(--primary)] hover:underline focus-visible:outline-2 focus-visible:outline-[var(--primary)]";

export const authErro =
  "rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[.8125rem] text-red-700";

const PRODUTOS_LOGIN = {
  gestao: { nome: "Agraas Gestão", entrar: "/gestao/entrar", outro: "rastreio" as const },
  rastreio: { nome: "Agraas Rastreio", entrar: "/login", outro: "gestao" as const },
};

export function AuthCabecalho({
  produto,
  titulo,
  descricao,
}: {
  produto: "gestao" | "rastreio";
  titulo: string;
  descricao: string;
}) {
  return (
    <div>
      <p className="text-[.85rem] font-semibold text-[var(--primary)]">{PRODUTOS_LOGIN[produto].nome}</p>
      <h1 className="mt-2 text-[1.8rem] font-semibold tracking-[-.02em] text-[var(--text-primary)]">{titulo}</h1>
      <p className="mt-2 text-[.9375rem] text-[var(--text-muted)]">{descricao}</p>
    </div>
  );
}

/** Rodapé dos logins: criar conta e atalho para o login do outro produto. */
export function AuthRodape({
  produto,
  recuperar,
}: {
  produto: "gestao" | "rastreio";
  /** Rastreio recupera a senha na própria tela; o Gestão manda para o /login. */
  recuperar?: ReactNode;
}) {
  const outro = PRODUTOS_LOGIN[PRODUTOS_LOGIN[produto].outro];
  return (
    <div className="mt-8 space-y-3 text-center text-[.8125rem] text-[var(--text-muted)]">
      {recuperar && <p>{recuperar}</p>}
      <p>
        Não tem conta?{" "}
        <Link href="/cadastro" className={authLink}>Criar conta</Link>
      </p>
      {produto === "gestao" && !RASTREIO_PUBLICO ? (
        // 03/12/2026: Rastreio oculto. Só uma linha discreta para quem já é cliente,
        // sem cara de oferta de produto.
        <p className="border-t border-[var(--border)] pt-4 text-[.75rem]">
          Já usa o rastreio de animais?{" "}
          {/* <a>: Gestão e Rastreio têm layout raiz diferente. */}
          <a href={outro.entrar} className="underline underline-offset-2 hover:text-[var(--text-secondary)] focus-visible:outline-2 focus-visible:outline-[var(--primary)]">
            Entre por aqui
          </a>
        </p>
      ) : (
        <p className="border-t border-[var(--border)] pt-4">
          Procurando o {outro.nome}?{" "}
          {/* <a>: Gestão e Rastreio têm layout raiz diferente. */}
          <a href={outro.entrar} className={authLink}>Entrar no {outro.nome}</a>
        </p>
      )}
    </div>
  );
}
