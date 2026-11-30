/** Utilidades de texto do motor de importação. Puro. */

const INVISIVEIS = /[​-‍⁠﻿]/g;

/** Remove acentos (NFD + marcas combinantes). */
export function semAcento(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Trim; NBSP e espaços repetidos viram um espaço; some com caracteres invisíveis. */
export function limparTexto(v: string | null | undefined): string {
  if (v == null) return "";
  return String(v).replace(INVISIVEIS, "").replace(/[\s ]+/g, " ").trim();
}

/** Palavras que não distinguem rótulo de coluna ("Data DE nascimento" = "Data nascimento"). */
const VAZIAS = new Set(["de", "do", "da", "dos", "das", "o", "a", "e", "em", "kg"]);

/**
 * Rótulo de coluna/categoria → forma comparável: minúsculo, sem acento, sem
 * pontuação, sem palavras vazias. "Nº Brinco" → "no brinco"; "Peso (kg)" → "peso";
 * "Dt. Nasc." → "dt nasc". Rótulo vazio continua vazio (e não casa com nada).
 */
export function normalizarRotulo(s: string | null | undefined): string {
  const base = semAcento(limparTexto(s).toLowerCase())
    .replace(/[º°]/g, "o")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (!base) return "";
  return base.split(" ").filter(t => t && !VAZIAS.has(t)).join(" ");
}

const MINUSCULAS = new Set(["de", "da", "do", "das", "dos", "e", "x"]);

/** "NELORE MOCHO" → "Nelore Mocho"; preposições ficam minúsculas. */
export function tituloCaso(s: string): string {
  const palavras = limparTexto(s).toLowerCase().split(" ");
  return palavras
    .map((p, i) => (i > 0 && MINUSCULAS.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(" ");
}

/** Corta texto longo sem quebrar no meio de um par substituto. */
export function cortar(s: string, max: number): string {
  if (s.length <= max) return s;
  return Array.from(s).slice(0, max).join("");
}
