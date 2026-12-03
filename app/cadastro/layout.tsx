import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Criar conta",
  description:
    "Cadastre-se na Agraas em 2 minutos. A gestão da fazenda num só lugar: nota fiscal, estoque, diesel, contas e resultado por atividade.",
};

export default function CadastroLayout({ children }: { children: React.ReactNode }) {
  return children;
}
