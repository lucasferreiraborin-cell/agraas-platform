"use client";

import { useState } from "react";
import { createBrowserClient } from "@supabase/ssr";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2 } from "lucide-react";
import AuthShell from "@/app/components/ui/AuthShell";
import {
  AuthCabecalho, AuthRodape, authBotao, authErro, authInput, authLabel, authLink,
} from "@/app/components/ui/AuthPieces";

// 03/12/2026: mensagem fixa (antes girava entre três frases, uma delas sobre
// "comprador do outro lado do mundo") e selos só do que o produto faz.
const MENSAGEM_LOGIN =
  "Cada animal com a sua história: identidade, pesagens, sanidade e Score Agraas — na mesma conta da gestão da fazenda.";
const MENSAGEM_RESET = "Recuperar o acesso é simples. Enviamos um link direto para seu e-mail.";

export default function LoginPage() {
  const [email, setEmail]       = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState("");

  const [showReset, setShowReset]         = useState(false);
  const [resetEmail, setResetEmail]       = useState("");
  const [resetLoading, setResetLoading]   = useState(false);
  const [resetSent, setResetSent]         = useState(false);
  const [resetError, setResetError]       = useState("");

  const router = useRouter();
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setError("E-mail ou senha incorretos.");
      setLoading(false);
      return;
    }
    router.push("/");
    router.refresh();
  }

  async function handleResetRequest(e: React.FormEvent) {
    e.preventDefault();
    setResetLoading(true);
    setResetError("");
    const { error } = await supabase.auth.resetPasswordForEmail(resetEmail, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setResetLoading(false);
    if (error) {
      setResetError("Não foi possível enviar o e-mail. Verifique o endereço.");
      return;
    }
    setResetSent(true);
  }

  const inputCls = authInput;

  return (
    <AuthShell
      produto="Rastreio"
      sidebarSubtitle="Passaporte digital do rebanho"
      sidebarMessage={showReset ? MENSAGEM_RESET : MENSAGEM_LOGIN}
      sidebarBadges={["Passaporte", "Pesagens", "Sanidade", "Score Agraas"]}
    >
      {!showReset ? (
        <>
          <AuthCabecalho
            produto="rastreio"
            titulo="Entrar no Agraas Rastreio"
            descricao="Passaporte digital, pesagens, sanidade e Score Agraas de cada animal."
          />

          <form onSubmit={handleLogin} className="mt-8 space-y-4">
            <div>
              <label htmlFor="r-email" className={authLabel}>
                E-mail
              </label>
              <input
                id="r-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className={inputCls}
                placeholder="seu@email.com"
                autoComplete="email"
              />
            </div>

            <div>
              <label htmlFor="r-senha" className={authLabel}>
                Senha
              </label>
              <input
                id="r-senha"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className={inputCls}
                placeholder="••••••••"
                autoComplete="current-password"
              />
            </div>

            {error && (
              <div role="alert" className={authErro}>
                {error}
              </div>
            )}

            <button type="submit" disabled={loading} className={authBotao}>
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Entrando
                </>
              ) : (
                <>
                  Entrar
                  <ArrowRight size={15} />
                </>
              )}
            </button>
          </form>

          <AuthRodape
            produto="rastreio"
            recuperar={
              <>
                Esqueceu a senha?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setShowReset(true);
                    setResetEmail(email);
                  }}
                  className={`${authLink} text-[.8125rem]`}
                >
                  Recuperar acesso
                </button>
              </>
            }
          />
        </>
      ) : (
        <>
          <button
            type="button"
            onClick={() => {
              setShowReset(false);
              setResetSent(false);
              setResetError("");
            }}
            className="mb-6 inline-flex items-center gap-1.5 text-[.8125rem] font-medium text-[var(--text-muted)] transition hover:text-[var(--text-secondary)]"
          >
            ← Voltar para o login
          </button>

          <div>
            <h1 className="text-[1.8rem] font-semibold tracking-[-.02em] text-[var(--text-primary)]">
              Redefinir senha
            </h1>
            <p className="mt-2 text-[.9375rem] text-[var(--text-muted)]">
              Enviaremos um link de redefinição para seu e-mail.
            </p>
          </div>

          {resetSent ? (
            <div className="mt-8 rounded-xl border border-[var(--primary)]/20 bg-[var(--primary-soft)] px-5 py-4 text-[.875rem] text-[var(--primary)]">
              ✓ Link enviado. Verifique sua caixa de entrada (e o spam).
            </div>
          ) : (
            <form onSubmit={handleResetRequest} className="mt-8 space-y-4">
              <div>
                <label className="mb-2 block text-[.8125rem] font-semibold text-[var(--text-primary)]">
                  E-mail
                </label>
                <input
                  type="email"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  required
                  className={inputCls}
                  placeholder="seu@email.com"
                />
              </div>

              {resetError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[.8125rem] text-red-700">
                  {resetError}
                </div>
              )}

              <button
                type="submit"
                disabled={resetLoading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] py-3.5 text-[.9375rem] font-semibold text-white shadow-[var(--shadow-green)] transition-all hover:bg-[var(--primary-hover)] disabled:opacity-60"
              >
                {resetLoading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Enviando
                  </>
                ) : (
                  "Enviar link"
                )}
              </button>
            </form>
          )}
        </>
      )}
    </AuthShell>
  );
}
