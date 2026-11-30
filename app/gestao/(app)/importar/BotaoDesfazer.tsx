"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { num } from "@/lib/gestao/format";
import { btnSecundario } from "../ui";
import { desfazerImportacao } from "./actions";

/** Desfazer com confirmação em linha (sem diálogo do navegador). */
export default function BotaoDesfazer({ batchId, arquivo }: { batchId: string; arquivo: string }) {
  const router = useRouter();
  const [confirmando, setConfirmando] = useState(false);
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<{ ok: boolean; texto: string } | null>(null);

  function desfazer() {
    iniciar(async () => {
      const r = await desfazerImportacao(batchId, "desfeita pelo histórico");
      if (r.ok) {
        const d = r.dados;
        const partes = [
          d.animais_removidos ? `${num(d.animais_removidos)} animais removidos` : "",
          d.animais_restaurados ? `${num(d.animais_restaurados)} restaurados` : "",
          d.pesagens_removidas ? `${num(d.pesagens_removidas)} pesagens removidas` : "",
          d.campos_mantidos ? `${num(d.campos_mantidos)} campos editados depois foram mantidos` : "",
        ].filter(Boolean);
        setMensagem({ ok: true, texto: d.ja_desfeita ? "Já estava desfeita." : `Desfeita${partes.length ? `: ${partes.join(", ")}` : ""}.` });
        router.refresh();
      } else {
        setMensagem({ ok: false, texto: r.erro });
      }
      setConfirmando(false);
    });
  }

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      {!confirmando ? (
        <button type="button" className={btnSecundario} onClick={() => { setMensagem(null); setConfirmando(true); }} disabled={pendente}>
          Desfazer
        </button>
      ) : (
        <div role="group" aria-label={`Confirmar desfazer ${arquivo}`} className="flex flex-wrap items-center gap-2">
          <span className="text-[.8rem] text-[var(--text-secondary)]">Tirar do sistema tudo o que este arquivo gravou?</span>
          <button
            type="button"
            onClick={desfazer}
            disabled={pendente}
            className="inline-flex items-center justify-center rounded-full bg-[var(--danger)] px-4 py-2 text-[.8rem] font-semibold text-white transition hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--danger)]"
          >
            {pendente ? "Desfazendo…" : "Sim, desfazer"}
          </button>
          <button type="button" className={btnSecundario} onClick={() => setConfirmando(false)} disabled={pendente}>
            Cancelar
          </button>
        </div>
      )}
      {mensagem && (
        <p aria-live="polite" className={`max-w-xs text-[.78rem] ${mensagem.ok ? "text-[var(--primary-hover)]" : "text-[var(--danger)]"}`}>
          {mensagem.texto}
        </p>
      )}
    </div>
  );
}
