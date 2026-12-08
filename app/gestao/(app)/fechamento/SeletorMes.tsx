import Link from "next/link";
import { mesVizinho } from "@/lib/gestao/resultado";
import { mesPorExtenso } from "@/lib/gestao/format";
import { btnSecundario, campo } from "../ui";

// Botão redondo de 44 px (alvo de toque), no mesmo estilo do btnSecundario, sem o padding lateral dele.
const seta =
  "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-white text-[.85rem] font-semibold text-[var(--text-primary)] transition hover:bg-[var(--surface-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]";

/**
 * Seletor de mês sem JavaScript: setas + campo de mês enviado por GET.
 * Celular (08/12/2026): o campo de mês cortava o ano entre as setas e o "Ver";
 * lá fica "← dezembro de 2026 →" (setas mudam o mês). Do sm para cima, o campo.
 */
export default function SeletorMes({ caminho, mes, id }: { caminho: string; mes: string; id: string }) {
  const atual = mes.slice(0, 7);
  const ant = mesVizinho(mes, -1);
  const prox = mesVizinho(mes, 1);
  return (
    <div className="mb-6 flex items-center gap-2">
      <Link href={`${caminho}?mes=${ant}`} className={seta} aria-label={`Mês anterior (${ant})`}>
        <span aria-hidden>←</span>
      </Link>
      <p className="min-w-0 flex-1 truncate text-center text-[.95rem] font-semibold text-[var(--text-primary)] sm:sr-only">
        {mesPorExtenso(mes)}
      </p>
      <form method="get" action={caminho} className="hidden min-w-0 items-center gap-2 sm:flex">
        <label htmlFor={id} className="sr-only">Mês de referência</label>
        <input id={id} name="mes" type="month" defaultValue={atual} required
          pattern="\d{4}-\d{2}" className={`${campo} min-w-0 sm:w-auto`} />
        <button type="submit" className={btnSecundario}>Ver</button>
      </form>
      <Link href={`${caminho}?mes=${prox}`} className={seta} aria-label={`Próximo mês (${prox})`}>
        <span aria-hidden>→</span>
      </Link>
    </div>
  );
}
