"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { FadeIn } from "@/app/components/ui/Motion";
// 03/12/2026: as respostas vêm da fonte única de fatos públicos. As anteriores
// prometiam app offline, integração com RFID e com TOTVS/SAP, plano Enterprise e
// "foco 100% bovino" — nada disso é o produto de hoje, e é isso que as IAs repetem.
import { FAQ_GERAL as FAQ } from "@/lib/site/conteudo";

export default function FAQSection() {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <section className="relative overflow-hidden bg-white">
      <div className="mx-auto max-w-[960px] px-6 py-24 lg:py-28">
        <div className="max-w-[720px]">
          <FadeIn>
            <h2 className="text-[clamp(1.8rem,3.5vw,2.6rem)] font-medium leading-[1.1] tracking-[-.02em] text-[var(--text-primary)]">
              Perguntas frequentes
            </h2>
          </FadeIn>
        </div>

        <div className="mt-14 space-y-3">
          {FAQ.map((item, i) => {
            const isOpen = open === i;
            return (
              <FadeIn key={item.q} delay={i * 0.04}>
                <div
                  className={`overflow-hidden rounded-2xl border transition-colors ${
                    isOpen
                      ? "border-[var(--primary)]/30 bg-[var(--primary)]/[.02]"
                      : "border-[var(--border)] bg-white hover:border-[var(--border-strong)]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setOpen(isOpen ? null : i)}
                    aria-expanded={isOpen}
                    aria-controls={`faq-panel-${i}`}
                    className="flex w-full items-start justify-between gap-4 px-6 py-5 text-left transition-colors"
                  >
                    <p className="text-[1rem] font-semibold leading-[1.45] text-[var(--text-primary)] md:text-[1.0625rem]">
                      {item.q}
                    </p>
                    <motion.span
                      animate={{ rotate: isOpen ? 180 : 0 }}
                      transition={{ duration: 0.25 }}
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${
                        isOpen
                          ? "bg-[var(--primary)] text-white"
                          : "bg-[var(--surface-soft)] text-[var(--text-muted)]"
                      }`}
                    >
                      <ChevronDown size={16} />
                    </motion.span>
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        id={`faq-panel-${i}`}
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.25, ease: [0.19, 1, 0.22, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="px-6 pb-5 pt-0">
                          <div className="h-px w-full bg-[var(--border)]" />
                          <p className="mt-4 text-[.9375rem] leading-[1.75] text-[var(--text-secondary)]">
                            {item.a}
                          </p>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </FadeIn>
            );
          })}
        </div>

        <FadeIn delay={0.3}>
          <div className="mt-12 flex flex-wrap items-center justify-center gap-3 rounded-xl bg-[var(--surface-soft)] px-6 py-5 text-center">
            <span className="text-[.875rem] text-[var(--text-secondary)]">
              Ficou com mais alguma dúvida?
            </span>
            <a
              href="mailto:contato@agraas.com.br"
              className="text-[.875rem] font-semibold text-[var(--primary)] underline-offset-2 hover:underline"
            >
              contato@agraas.com.br
            </a>
          </div>
        </FadeIn>
      </div>
    </section>
  );
}
