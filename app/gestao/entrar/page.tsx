"use client";

import { Suspense, useState } from "react";
import { createBrowserClient } from "@supabase/ssr";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Loader2 } from "lucide-react";
import AuthShell from "@/app/components/ui/AuthShell";
import {
  AuthCabecalho, AuthRodape, authBotao, authErro, authInput, authLabel, authLink,
} from "@/app/components/ui/AuthPieces";

function Formulario() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  const params = useSearchParams();
  const semConta = params.get("erro") === "sem-conta";

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const supabase = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    );
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setError("E-mail ou senha incorretos.");
      setLoading(false);
      return;
    }
    router.push("/gestao");
    router.refresh();
  }

  const inputCls = authInput;

  return (
    <>
      <AuthCabecalho
        produto="gestao"
        titulo="Entrar no Agraas Gestão"
        descricao="Notas, contas, diesel e fechamento do mês — pecuária e lavoura no mesmo lugar."
      />

      {semConta && (
        <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[.8125rem] text-amber-800">
          Seu acesso ainda não está ligado a uma fazenda. Fale com a equipe Agraas.
        </div>
      )}

      <form onSubmit={entrar} className="mt-8 space-y-4">
        <div>
          <label htmlFor="g-email" className={authLabel}>E-mail</label>
          <input id="g-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required
            className={inputCls} placeholder="seu@email.com" autoComplete="email" />
        </div>
        <div>
          <label htmlFor="g-senha" className={authLabel}>Senha</label>
          <input id="g-senha" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required
            className={inputCls} placeholder="••••••••" autoComplete="current-password" />
        </div>
        {error && (
          <div role="alert" className={authErro}>{error}</div>
        )}
        <button type="submit" disabled={loading} className={authBotao}>
          {loading ? (<><Loader2 size={16} className="animate-spin" /> Entrando</>) : (<>Entrar <ArrowRight size={15} /></>)}
        </button>
      </form>

      <AuthRodape
        produto="gestao"
        recuperar={<>Esqueceu a senha? <a href="/login" className={authLink}>Recuperar acesso</a></>}
      />
    </>
  );
}

export default function GestaoEntrarPage() {
  return (
    <AuthShell
      produto="Gestão"
      sidebarSubtitle="Mini ERP da fazenda"
      sidebarMessage="A nota entra. Conta a pagar, estoque e custo por atividade saem prontos — e o mês chega organizado ao contador."
      sidebarBadges={["NF-e", "Contas a pagar", "Diesel", "Custo por atividade"]}
    >
      <Suspense fallback={null}>
        <Formulario />
      </Suspense>
    </AuthShell>
  );
}
