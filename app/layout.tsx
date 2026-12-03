import "./globals.css";
import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import LogoutButton from "./components/LogoutButton";
import SidebarNav from "./components/SidebarNav";
import BuyerSidebarNav from "./components/BuyerSidebarNav";
import MobileDrawer from "./components/MobileDrawer";
import { ToastContainer } from "./components/Toast";
import AgroAssistant from "./components/AgroAssistant";
import QuickActions from "./components/QuickActions";
import { MentorViewBadge } from "./components/MentorViewBadge";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getCurrentRole } from "@/lib/auth/getCurrentRole";
import { RoleProvider } from "@/app/components/RoleContext";
import { DESCRICAO_EMPRESA, SITE_URL, organizacaoJsonLd } from "@/lib/site/conteudo";

// Domínio canônico (SITE_URL, em lib/site/conteudo). agraas-platform.vercel.app
// (default da Vercel) fazia o Google mostrar "Vercel" como identidade do site —
// metadataBase e openGraph.url apontavam pra lá em vez do domínio real.

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  alternates: {
    canonical: SITE_URL,
  },
  title: {
    default: "Agraas — O agro do Brasil, auditável em tempo real.",
    template: "%s · Agraas",
  },
  // 03/12/2026: posicionamento de hoje (D-13, 23/11) — gestão da fazenda para
  // pecuária e agricultura (Agraas Gestão) + rastreio individual (Agraas Rastreio).
  description: DESCRICAO_EMPRESA,
  applicationName: "Agraas",
  authors: [{ name: "Agraas Tecnologia" }],
  keywords: [
    "gestão rural",
    "ERP para fazenda",
    "sistema de gestão agropecuária",
    "controle de diesel na fazenda",
    "custo por hectare",
    "custo por cabeça",
    "nota fiscal do produtor rural",
    "rastreabilidade bovina",
    "passaporte digital do animal",
  ],
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: SITE_URL,
    siteName: "Agraas",
    title: "Agraas — gestão da fazenda e rastreio do rebanho, na mesma conta.",
    description: DESCRICAO_EMPRESA,
  },
  twitter: {
    card: "summary_large_image",
    title: "Agraas — gestão da fazenda e rastreio do rebanho, na mesma conta.",
    description: DESCRICAO_EMPRESA,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#2E8B3E" },
    { media: "(prefers-color-scheme: dark)", color: "#0f3517" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Portal Agraas Gestão (/gestao) tem shell próprio em app/gestao/layout.tsx.
  // O caminho vem do proxy (x-agraas-path); aqui só entregamos o documento.
  const currentPath = (await headers()).get("x-agraas-path") ?? "";
  if (currentPath === "/gestao" || currentPath.startsWith("/gestao/")) {
    return (
      <html lang="pt-BR" className={`${GeistSans.variable} ${GeistMono.variable}`}>
        <body className="min-h-screen bg-[var(--bg)] text-[var(--text-primary)]">
          {children}
          <ToastContainer />
        </body>
      </html>
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  // Resolve role info (admin/client/buyer/mentor_externo/viewer) — usado pelo
  // RoleProvider abaixo. Faz queries próprias (user + RPC + clients lookup).
  const roleInfo = await getCurrentRole();
  const isBuyer = roleInfo.role === "buyer";

  const environmentLabel =
    process.env.NODE_ENV === "production" ? "v1.0 · Score Engine Embrapa" : "Ambiente local";

  const environmentTooltip =
    process.env.NODE_ENV === "production"
      ? "Score Agraas v3 ancorado em Embrapa Documento Técnico 237 (Costa et al., 2018) — Plataforma +Precoce. Primeiro piloto em tombamento real."
      : "Ambiente local de desenvolvimento.";

  const phaseLabel =
    process.env.NODE_ENV === "production"
      ? "Fase 1 entregue"
      : "Fase 1 em consolidação final";

  const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
    ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host
    : null;

  // Login e páginas de auth: layout sem sidebar/header
  if (!user) {
    return (
      <html lang="pt-BR" className={`${GeistSans.variable} ${GeistMono.variable}`}>
        <head>
          <link rel="preconnect" href="https://images.unsplash.com" crossOrigin="" />
          <link rel="dns-prefetch" href="https://images.unsplash.com" />
          {supabaseHost && (
            <>
              <link rel="preconnect" href={`https://${supabaseHost}`} crossOrigin="" />
              <link rel="dns-prefetch" href={`https://${supabaseHost}`} />
            </>
          )}
          {/* Organization schema — ajuda Google e motores de resposta de IA
              (ChatGPT, Perplexity, Gemini) a citar os fatos certos sobre a
              empresa em vez de inferir. Só nas páginas públicas. */}
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(organizacaoJsonLd()) }}
          />
        </head>
        <body className="min-h-screen bg-[var(--bg)] text-[var(--text-primary)]">
          {children}
        </body>
      </html>
    );
  }

  return (
    <html lang="pt-BR">
      <head>
        {supabaseHost && (
          <>
            <link rel="preconnect" href={`https://${supabaseHost}`} crossOrigin="" />
            <link rel="dns-prefetch" href={`https://${supabaseHost}`} />
          </>
        )}
      </head>
      <body>
       <RoleProvider value={roleInfo}>
        <div className="min-h-screen bg-[var(--bg)] text-[var(--text-primary)]">
          <div className="flex min-h-screen">
            <aside className="hidden w-[320px] shrink-0 border-r border-white/10 bg-[linear-gradient(180deg,var(--sidebar)_0%,var(--sidebar-2)_100%)] text-white lg:flex lg:flex-col">
              <div className="border-b border-white/10 px-7 py-8">
                <div className="flex items-center justify-center">
                  <div className="text-center">
                    <p className="text-[11px] uppercase tracking-[0.32em] text-white/50">
                      Plataforma
                    </p>
                    <h1 className="mt-3 text-[3rem] font-semibold leading-none tracking-[-0.07em] text-white">
                      Agraas
                    </h1>
                    <p className="mt-3 text-xs tracking-wide text-white/55">
                      Plataforma do agro
                    </p>
                  </div>
                </div>
              </div>

              {isBuyer ? <BuyerSidebarNav /> : <SidebarNav />}
            </aside>

            <div className="flex min-w-0 flex-1 flex-col">
              <header className="sticky top-0 z-20 border-b border-black/5 bg-[rgba(244,247,242,0.82)] backdrop-blur-2xl">
                <div className="mx-auto flex h-20 max-w-[1600px] items-center justify-between px-6 lg:px-10">
                  <div className="flex items-center gap-3">
                    <MobileDrawer />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--primary)]">
                        Plataforma Agraas
                      </p>
                      <h2 className="mt-1 truncate text-base font-semibold tracking-[-0.03em] text-[var(--text-primary)]">
                        {isBuyer
                          ? "Digital infrastructure for the Brazilian food supply chain"
                          : "Infraestrutura digital da pecuária bovina"}
                      </h2>
                    </div>
                  </div>

                  <div className="hidden items-center gap-3 md:flex">
                    <MentorViewBadge />
                    {user && (
                      <div className="rounded-full border border-[var(--border)] bg-white px-4 py-2 text-sm text-[var(--text-secondary)] shadow-[var(--shadow-soft)]">
                        {user.email}
                      </div>
                    )}
                    <LogoutButton />
                  </div>
                </div>
              </header>

              <main className="flex-1">
                <div className="mx-auto max-w-[1600px] px-6 py-8 lg:px-10">
                  {children}
                </div>
              </main>
              <ToastContainer />
              <QuickActions />
              <AgroAssistant />
            </div>
          </div>
        </div>
       </RoleProvider>
      </body>
    </html>
  );
}