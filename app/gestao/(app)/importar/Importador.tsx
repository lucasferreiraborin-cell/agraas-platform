"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { processarPlanilha } from "@/lib/importacao/processar";
import { executarImportacao, type Execucao, type Progresso } from "@/lib/importacao/orquestrador";
import { CONTA_DA_CATEGORIA } from "@/lib/importacao/animal";
import { ROTULO_TOTAL, explicarDiferenca } from "@/lib/importacao/blocos";
import { CAMPOS, CHAVES_TOTAIS, ROTULO_CAMPO } from "@/lib/importacao/tipos";
import type { Campo, Existente, Mapeamento, Ocorrencia, Origem, Previa, TotaisImportacao } from "@/lib/importacao/tipos";
import { dataBR, num } from "@/lib/gestao/format";
import { Cartao, Kpi, Selo, Tabela, btnPrimario, btnSecundario, campo, rotuloCampo, td, th } from "../ui";
import { conferirImportacao, desfazerImportacao, importarBloco, iniciarImportacao, recalcularScoresImportacao } from "./actions";

type Lido = {
  arquivo: string;
  formato: Origem;
  linhas: string[][];
  numeros: number[];
  existentes: Map<string, Existente>;
};
type Etapa = "escolher" | "previa" | "gravando" | "resultado";
type Score = { feitos: number; total: number; status: "rodando" | "ok" | "pendente" | "falhou" };

const LIMITE_MB = 8;
const ACEITOS = ".xlsx,.xls,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv";
const ROTULO_FORMATO: Record<Origem, string> = { xlsx: "Excel (.xlsx)", csv: "CSV", html: "Excel exportado da web", xml: "Excel XML 2003" };

function letra(i: number): string {
  let s = "";
  let n = i + 1;
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

/** Agrupa avisos iguais ("sexo não reconhecido: …") com as linhas onde ocorrem. */
function agrupar(ocorrencias: Ocorrencia[], nivel: Ocorrencia["nivel"]) {
  const grupos = new Map<string, { motivo: string; linhas: number[] }>();
  for (const o of ocorrencias) {
    if (o.nivel !== nivel) continue;
    const chave = o.motivo.replace(/"[^"]*"/g, "“…”").replace(/\((já na|igual à) linha \d+\)/g, "").replace(/\(\d[\d.,-]*\)/g, "").replace(/\s{2,}/g, " ").trim();
    const g = grupos.get(chave) ?? { motivo: chave, linhas: [] };
    g.linhas.push(o.linha);
    grupos.set(chave, g);
  }
  return [...grupos.values()].sort((a, b) => b.linhas.length - a.linhas.length);
}

function listaLinhas(linhas: number[]): string {
  const unicas = [...new Set(linhas)];
  const primeiras = unicas.slice(0, 8).map(n => num(n)).join(", ");
  return unicas.length > 8 ? `${primeiras} e mais ${num(unicas.length - 8)}` : primeiras;
}

function valorTotal(chave: keyof TotaisImportacao, t: TotaisImportacao): string {
  if (chave === "por_categoria") return `${Object.keys(t.por_categoria).length} categorias`;
  if (chave === "soma_peso_kg") return `${num(t.soma_peso_kg, 2)} kg`;
  return num(t[chave] as number);
}

export default function Importador({ propriedades, hoje }: { propriedades: Array<{ id: string; nome: string }>; hoje: string }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const tituloPreviaRef = useRef<HTMLHeadingElement>(null);
  const [etapa, setEtapa] = useState<Etapa>("escolher");
  const [lendo, setLendo] = useState(false);
  const [arrastando, setArrastando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [lido, setLido] = useState<Lido | null>(null);
  const [mapeamento, setMapeamento] = useState<Mapeamento | null>(null);
  const [indiceCabecalho, setIndiceCabecalho] = useState<number | null>(null);
  const [verColunas, setVerColunas] = useState(false);
  const [dataPesagem, setDataPesagem] = useState("");
  const [importarPesos, setImportarPesos] = useState(true);
  const [propriedade, setPropriedade] = useState(propriedades.length === 1 ? propriedades[0].id : "");
  const [progresso, setProgresso] = useState<Progresso | null>(null);
  const [execucao, setExecucao] = useState<Execucao | null>(null);
  const [score, setScore] = useState<Score | null>(null);

  const previa: Previa | null = useMemo(() => {
    if (!lido) return null;
    return processarPlanilha(lido.linhas, {
      origem: lido.formato,
      hoje,
      existentes: lido.existentes,
      numeros: lido.numeros,
      mapeamento: mapeamento ?? undefined,
      indiceCabecalho: indiceCabecalho ?? undefined,
      dataPesagem: dataPesagem || null,
      importarPesos,
    });
  }, [lido, mapeamento, indiceCabecalho, dataPesagem, importarPesos, hoje]);

  useEffect(() => {
    if (etapa === "previa") tituloPreviaRef.current?.focus();
  }, [etapa, lido]);

  useEffect(() => {
    if (etapa !== "gravando") return;
    const segurar = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", segurar);
    return () => window.removeEventListener("beforeunload", segurar);
  }, [etapa]);

  async function enviarArquivo(f: File) {
    if (lendo) return;
    setErro(null);
    if (f.size > LIMITE_MB * 1024 * 1024) { setErro(`Arquivo acima de ${LIMITE_MB} MB. Exporte só a lista de animais.`); return; }
    setLendo(true);
    try {
      const form = new FormData();
      form.append("arquivo", f);
      const res = await fetch("/gestao/importar/ler", { method: "POST", body: form });
      const corpo = (await res.json().catch(() => null)) as
        | { erro?: string; arquivo: string; formato: Origem; linhas: string[][]; numeros: number[]; existentes: Array<[string, Existente]> }
        | null;
      if (!res.ok || !corpo || corpo.erro) {
        setErro(corpo?.erro ?? (res.status === 401 || !corpo ? "Sessão expirada. Entre de novo para importar." : "Não foi possível ler o arquivo."));
        return;
      }
      setLido({ arquivo: corpo.arquivo, formato: corpo.formato, linhas: corpo.linhas, numeros: corpo.numeros, existentes: new Map(corpo.existentes) });
      setMapeamento(null);
      setIndiceCabecalho(null);
      setDataPesagem("");
      setImportarPesos(true);
      setExecucao(null);
      setScore(null);
      setEtapa("previa");
    } catch {
      setErro("Falha de conexão ao enviar o arquivo. Tente de novo.");
    } finally {
      setLendo(false);
    }
  }

  function mudarCampo(c: Campo, valor: string) {
    if (!previa) return;
    const novo: Mapeamento = { ...previa.mapeamento };
    if (valor === "") delete novo[c];
    else {
      const idx = Number(valor);
      for (const k of Object.keys(novo) as Campo[]) if (novo[k] === idx) delete novo[k];
      novo[c] = idx;
    }
    setMapeamento(novo);
  }

  async function rodarScore(batchId: string) {
    setScore({ feitos: 0, total: 0, status: "rodando" });
    for (let volta = 0; volta < 200; volta++) {
      const r = await recalcularScoresImportacao(batchId).catch(() => null);
      if (!r || !r.ok) { setScore(s => ({ feitos: s?.feitos ?? 0, total: s?.total ?? 0, status: "falhou" })); return; }
      const d = r.dados;
      if (d.score_status === "pendente") { setScore({ feitos: 0, total: d.total, status: "pendente" }); return; }
      setScore(s => ({ feitos: (s?.feitos ?? 0) + d.processados, total: d.total, status: d.fim ? "ok" : "rodando" }));
      if (d.fim) { router.refresh(); return; }
    }
  }

  async function confirmar() {
    if (!previa || !lido) return;
    setEtapa("gravando");
    setProgresso({ fase: "iniciando", linhasGravadas: 0, linhasTotal: previa.linhas.length, blocosGravados: 0 });
    const r = await executarImportacao(
      {
        arquivo: lido.arquivo,
        formato: lido.formato,
        perfil: mapeamento || !previa.reconhecido ? "assistido" : "multbovinos",
        propertyId: propriedade || null,
        totais: previa.totais,
        linhas: previa.linhas,
      },
      {
        iniciar: p => iniciarImportacao(p),
        enviarBloco: p => importarBloco(p),
        conferir: id => conferirImportacao(id),
        desfazer: (id, motivo) => desfazerImportacao(id, motivo),
      },
      { aoProgredir: setProgresso },
    );
    setExecucao(r);
    setEtapa("resultado");
    router.refresh();
    if (r.estado === "concluida") void rodarScore(r.batchId);
  }

  function recomecar() {
    setEtapa("escolher");
    setLido(null);
    setExecucao(null);
    setScore(null);
    setErro(null);
  }

  // ── Etapa 1: escolher arquivo ──────────────────────────────────────────────
  if (etapa === "escolher" || !previa || !lido) {
    return (
      <Cartao>
        <div
          onDragOver={e => { e.preventDefault(); setArrastando(true); }}
          onDragLeave={() => setArrastando(false)}
          onDrop={e => { e.preventDefault(); setArrastando(false); const f = e.dataTransfer.files[0]; if (f) void enviarArquivo(f); }}
          className={`rounded-2xl border-2 border-dashed px-5 py-9 text-center transition ${
            arrastando ? "border-[var(--primary)] bg-[var(--primary-soft)]" : "border-[var(--border-strong)] bg-[var(--surface-soft)]"
          }`}
        >
          <p className="text-[.98rem] font-semibold text-[var(--text-primary)]">
            {lendo ? "Lendo a planilha…" : "Solte aqui a planilha de animais"}
          </p>
          <p className="mx-auto mt-1 max-w-lg text-[.83rem] text-[var(--text-muted)]">
            Exportação do sistema de rebanho (Multbovinos e similares) ou planilha própria. Títulos no topo,
            cabeçalho repetido e linha de total são reconhecidos. Nada é gravado antes da sua confirmação.
          </p>
          <div className="mt-4 flex justify-center">
            <button type="button" className={btnPrimario} disabled={lendo} onClick={() => inputRef.current?.click()}>
              {lendo ? "Lendo…" : "Escolher arquivo"}
            </button>
          </div>
          <label htmlFor="gestao-importar-arquivo" className="sr-only">Planilha de animais (.xlsx, .xls ou .csv)</label>
          <input
            id="gestao-importar-arquivo"
            ref={inputRef}
            type="file"
            accept={ACEITOS}
            className="sr-only"
            onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void enviarArquivo(f); }}
          />
          <p className="mt-3 text-[.75rem] text-[var(--text-muted)]">.xlsx, .xls ou .csv · até {LIMITE_MB} MB · até 10.000 linhas</p>
        </div>
        <div aria-live="polite">
          {erro && <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[.85rem] text-red-800">{erro}</p>}
        </div>
      </Cartao>
    );
  }

  const t = previa.totais;
  const r = previa.resumo;
  const bloqueios = agrupar(previa.ocorrencias, "bloqueio");
  const avisos = agrupar(previa.ocorrencias, "aviso");
  const largura = Math.max(previa.cabecalho.length, ...lido.linhas.slice(previa.indiceCabecalho, previa.indiceCabecalho + 20).map(l => l.length));
  const colunas = Array.from({ length: largura }, (_, i) => ({ i, rotulo: previa.cabecalho[i] || "(sem título)" }));
  const semCodigo = previa.mapeamento.codigo == null;
  const precisaData = previa.pedeDataPesagem && importarPesos && !dataPesagem;
  const precisaPropriedade = propriedades.length > 1 && !propriedade;
  const dataInvalida = !!dataPesagem && dataPesagem > hoje;
  const podeImportar = t.linhas_validas > 0 && !semCodigo && !precisaData && !precisaPropriedade && !dataInvalida;
  const categorias = Object.entries(t.por_categoria).sort((a, b) => b[1] - a[1]);

  // ── Etapa 3/4: gravando e resultado ────────────────────────────────────────
  if (etapa === "gravando" && progresso) {
    const pct = progresso.linhasTotal ? Math.round((progresso.linhasGravadas / progresso.linhasTotal) * 100) : 0;
    const texto = progresso.fase === "iniciando" ? "Abrindo a importação…"
      : progresso.fase === "gravando" ? `Gravando: ${num(progresso.linhasGravadas)} de ${num(progresso.linhasTotal)} animais`
      : progresso.fase === "conferindo" ? "Conferindo o que ficou gravado com a prévia…"
      : "Algo falhou — desfazendo o que esta importação gravou…";
    return (
      <Cartao titulo={`Importando ${lido.arquivo}`}>
        <div aria-live="polite" className="space-y-3">
          <p className="text-[.92rem] font-medium text-[var(--text-primary)]">{texto}</p>
          <div
            role="progressbar"
            aria-label="Progresso da importação"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progresso.fase === "conferindo" ? 100 : pct}
            className="h-3 w-full overflow-hidden rounded-full bg-[var(--surface-soft)]"
          >
            <div className="h-full rounded-full bg-[var(--primary)] transition-all" style={{ width: `${progresso.fase === "conferindo" ? 100 : pct}%` }} />
          </div>
          <p className="text-[.8rem] text-[var(--text-muted)]">
            Em blocos de 200 animais, cada um gravado inteiro ou não gravado. Não feche esta aba até terminar.
          </p>
        </div>
      </Cartao>
    );
  }

  if (etapa === "resultado" && execucao) {
    return (
      <Resultado
        execucao={execucao}
        previa={previa}
        score={score}
        aoTentarDeNovo={() => { setExecucao(null); setEtapa("previa"); }}
        aoRecomecar={recomecar}
      />
    );
  }

  // ── Etapa 2: prévia ────────────────────────────────────────────────────────
  return (
    <div className="space-y-5">
      <Cartao>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h2 ref={tituloPreviaRef} tabIndex={-1} className="truncate text-[1.05rem] font-semibold text-[var(--text-primary)] outline-none" title={lido.arquivo}>
              Prévia · {lido.arquivo}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[.8rem] text-[var(--text-muted)]">
              <span>{ROTULO_FORMATO[lido.formato]}</span>
              <span aria-hidden>·</span>
              <span>títulos na linha {num(previa.linhaCabecalho)}</span>
              {previa.reconhecido && !mapeamento
                ? <Selo tom="verde">Colunas reconhecidas</Selo>
                : <Selo tom="alerta">Confira as colunas</Selo>}
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <button type="button" className={btnSecundario} onClick={() => setVerColunas(v => !v)} aria-expanded={verColunas || semCodigo} aria-controls="gestao-importar-colunas">
              {verColunas || semCodigo ? "Fechar colunas" : "Conferir colunas"}
            </button>
            <button type="button" className={btnSecundario} onClick={recomecar}>Trocar arquivo</button>
          </div>
        </div>

        {(verColunas || semCodigo || !previa.reconhecido) && (
          <div id="gestao-importar-colunas" className="mt-5 space-y-4 border-t border-[var(--border)] pt-5">
            <div className="max-w-md">
              <label htmlFor="gestao-importar-cabecalho" className={rotuloCampo}>Linha dos títulos das colunas</label>
              <select
                id="gestao-importar-cabecalho"
                className={campo}
                value={previa.indiceCabecalho}
                onChange={e => { setIndiceCabecalho(Number(e.target.value)); setMapeamento(null); }}
              >
                {lido.linhas.slice(0, 15).map((l, i) => (
                  <option key={i} value={i}>
                    Linha {lido.numeros[i] ?? i + 1}: {l.filter(Boolean).slice(0, 4).join(" · ").slice(0, 70) || "(vazia)"}
                  </option>
                ))}
              </select>
            </div>
            {semCodigo && (
              <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[.83rem] text-amber-900">
                Indique a coluna do brinco/código do animal — sem ela não dá para importar.
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {CAMPOS.map(c => {
                const id = `gestao-importar-campo-${c}`;
                return (
                  <div key={c}>
                    <label htmlFor={id} className={rotuloCampo}>
                      {ROTULO_CAMPO[c]}{c === "codigo" ? " (obrigatório)" : ""}
                    </label>
                    <select id={id} className={campo} value={previa.mapeamento[c] ?? ""} onChange={e => mudarCampo(c, e.target.value)}>
                      <option value="">— não importar —</option>
                      {colunas.map(col => <option key={col.i} value={col.i}>{letra(col.i)} · {col.rotulo}</option>)}
                    </select>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Cartao>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi rotulo="Animais a gravar" valor={num(t.linhas_validas)} detalhe={`${num(r.linhas_lidas)} linhas lidas`} tom="verde" />
        <Kpi rotulo="Novos" valor={num(t.novos)} />
        <Kpi rotulo="Já cadastrados" valor={num(t.existentes)} detalhe="serão atualizados" />
        <Kpi rotulo="Machos · fêmeas" valor={`${num(t.machos)} · ${num(t.femeas)}`} detalhe={t.sem_sexo ? `${num(t.sem_sexo)} sem sexo na planilha` : undefined} />
        <Kpi rotulo="Pesagens" valor={num(t.pesagens)} detalhe={t.pesagens ? `${num(t.soma_peso_kg)} kg somados` : undefined} />
        <Kpi rotulo="Não entram" valor={num(r.bloqueadas)} detalhe={r.ignoradas ? `${num(r.ignoradas)} linhas de título/total ignoradas` : undefined} tom={r.bloqueadas ? "perigo" : "neutro"} />
      </div>

      {(previa.pedeDataPesagem || dataPesagem) && (
        <Cartao titulo="Data das pesagens">
          <p className="text-[.85rem] text-[var(--text-secondary)]">
            {r.pesos_sem_data > 0 || previa.pedeDataPesagem
              ? "A planilha tem peso sem a data da pesagem. Informe em que dia esses animais foram pesados — o peso não é gravado com a data de hoje por padrão."
              : "Data usada para os pesos sem data na planilha."}
          </p>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="w-full sm:max-w-[220px]">
              <label htmlFor="gestao-importar-data-peso" className={rotuloCampo}>Pesados em</label>
              <input
                id="gestao-importar-data-peso"
                type="date"
                max={hoje}
                className={campo}
                value={dataPesagem}
                disabled={!importarPesos}
                onChange={e => setDataPesagem(e.target.value)}
              />
            </div>
            <label className="flex items-center gap-2 text-[.85rem] text-[var(--text-secondary)]">
              <input type="checkbox" checked={!importarPesos} onChange={e => setImportarPesos(!e.target.checked)} className="h-4 w-4 accent-[var(--primary)]" />
              Não importar os pesos desta planilha
            </label>
          </div>
          {dataInvalida && <p className="mt-2 text-[.8rem] text-[var(--danger)]">A data das pesagens não pode estar no futuro.</p>}
        </Cartao>
      )}

      {r.duplicados_na_base > 0 && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[.85rem] text-amber-900">
          {num(r.duplicados_na_base)} {r.duplicados_na_base === 1 ? "código desta planilha já aparece" : "códigos desta planilha já aparecem"} repetidos
          no cadastro. A importação atualiza o cadastro mais antigo de cada um e não mexe nas cópias.
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Cartao titulo="Por categoria">
          {categorias.length === 0 ? (
            <p className="text-[.85rem] text-[var(--text-muted)]">Nenhuma categoria informada ou deduzida.</p>
          ) : (
            <Tabela>
              <thead>
                <tr><th className={th}>Categoria</th><th className={`${th} text-right`}>Animais</th><th className={th}>Conta (CPC 29)</th></tr>
              </thead>
              <tbody>
                {categorias.map(([cat, n]) => (
                  <tr key={cat}>
                    <td className={td}>{cat}</td>
                    <td className={`${td} text-right tabular-nums`}>{num(n)}</td>
                    <td className={td}>{CONTA_DA_CATEGORIA[cat] ?? <span className="text-[#8a6208]">1.1.06 · genérica</span>}</td>
                  </tr>
                ))}
              </tbody>
            </Tabela>
          )}
          {r.categorias_derivadas > 0 && (
            <p className="mt-3 text-[.78rem] text-[var(--text-muted)]">
              {num(r.categorias_derivadas)} categorias deduzidas de sexo, idade, partos e situação — estão nos avisos.
            </p>
          )}
        </Cartao>

        <Cartao titulo="O que precisa de atenção">
          {bloqueios.length === 0 && avisos.length === 0 && (
            <p className="text-[.85rem] text-[var(--text-secondary)]">Nenhum aviso. Todas as linhas entram como estão.</p>
          )}
          {bloqueios.length > 0 && (
            <div className="mb-4">
              <p className="text-[.78rem] font-semibold uppercase tracking-[0.08em] text-[var(--danger)]">Não entram</p>
              <ul className="mt-2 space-y-2">
                {bloqueios.map(g => (
                  <li key={g.motivo} className="rounded-xl bg-red-50 px-3 py-2 text-[.82rem] text-red-900">
                    <span className="font-semibold">{g.motivo}</span> — {g.linhas.length === 1 ? "linha" : "linhas"} {listaLinhas(g.linhas)}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {avisos.length > 0 && (
            <div>
              <p className="text-[.78rem] font-semibold uppercase tracking-[0.08em] text-[#8a6208]">Entram com aviso</p>
              <ul className="mt-2 space-y-2">
                {avisos.slice(0, 12).map(g => (
                  <li key={g.motivo} className="rounded-xl bg-amber-50 px-3 py-2 text-[.82rem] text-amber-900">
                    <span className="font-semibold">{g.motivo}</span> — {num(g.linhas.length)} {g.linhas.length === 1 ? "linha" : "linhas"} ({listaLinhas(g.linhas)})
                  </li>
                ))}
              </ul>
              {avisos.length > 12 && <p className="mt-2 text-[.78rem] text-[var(--text-muted)]">e mais {num(avisos.length - 12)} tipos de aviso.</p>}
            </div>
          )}
        </Cartao>
      </div>

      <Cartao titulo="Primeiros animais, como vão ser gravados">
        <Tabela>
          <thead>
            <tr>
              <th className={th}>Linha</th><th className={th}>Brinco</th><th className={th}>Sexo</th><th className={th}>Nascimento</th>
              <th className={th}>Categoria</th><th className={`${th} text-right`}>Peso</th><th className={th}>Mãe</th><th className={th}>Situação</th>
            </tr>
          </thead>
          <tbody>
            {previa.linhas.slice(0, 8).map(l => (
              <tr key={l.chave}>
                <td className={`${td} tabular-nums text-[var(--text-muted)]`}>{l.linha}</td>
                <td className={`${td} font-medium`}>{l.codigo}{l.existente && <span className="ml-1.5"><Selo>já cadastrado</Selo></span>}</td>
                <td className={td}>{l.sexo === "Male" ? "Macho" : l.sexo === "Female" ? "Fêmea" : "—"}</td>
                <td className={td}>{dataBR(l.nascimento)}</td>
                <td className={td}>{l.categoria ?? "—"}{l.categoria_derivada && <span className="ml-1 text-[.72rem] text-[var(--text-muted)]">(deduzida)</span>}</td>
                <td className={`${td} text-right tabular-nums`}>{l.peso != null ? `${num(l.peso)} kg` : "—"}</td>
                <td className={td}>{l.mae_codigo ?? "—"}{l.mae_inferida && <span className="ml-1 text-[.72rem] text-[var(--text-muted)]">(pelo código)</span>}</td>
                <td className={td}>{l.extras.situacao ?? (l.status === "active" ? "Ativo" : l.status ?? "—")}</td>
              </tr>
            ))}
          </tbody>
        </Tabela>
      </Cartao>

      <Cartao>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="w-full sm:max-w-sm">
            {propriedades.length > 1 ? (
              <>
                <label htmlFor="gestao-importar-propriedade" className={rotuloCampo}>Propriedade dos animais novos</label>
                <select id="gestao-importar-propriedade" className={campo} value={propriedade} onChange={e => setPropriedade(e.target.value)}>
                  <option value="">Escolha a propriedade</option>
                  {propriedades.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
                </select>
              </>
            ) : (
              <p className="text-[.83rem] text-[var(--text-secondary)]">
                {propriedades.length === 1 ? <>Animais novos entram em <strong>{propriedades[0].nome}</strong>.</> : "Animais novos entram sem propriedade definida."}
              </p>
            )}
            <p className="mt-2 text-[.78rem] text-[var(--text-muted)]">
              Grava em blocos e confere no fim: se o que ficou gravado não bater com esta prévia, nada fica gravado.
            </p>
          </div>
          <div className="flex flex-col items-stretch gap-2 sm:items-end">
            <button type="button" className={btnPrimario} disabled={!podeImportar} onClick={() => void confirmar()}>
              Importar {num(t.linhas_validas)} {t.linhas_validas === 1 ? "animal" : "animais"}
            </button>
            {!podeImportar && (
              <p className="text-[.78rem] text-[var(--text-muted)]">
                {semCodigo ? "Indique a coluna do brinco." : precisaData ? "Informe a data das pesagens ou marque para não importar os pesos."
                  : precisaPropriedade ? "Escolha a propriedade." : dataInvalida ? "Corrija a data das pesagens." : "Nenhum animal válido na planilha."}
              </p>
            )}
          </div>
        </div>
      </Cartao>
    </div>
  );
}

function Resultado({ execucao, previa, score, aoTentarDeNovo, aoRecomecar }: {
  execucao: Execucao; previa: Previa; score: Score | null; aoTentarDeNovo: () => void; aoRecomecar: () => void;
}) {
  if (execucao.estado === "concluida") {
    const c = execucao.conferencia;
    const a = execucao.acumulado;
    return (
      <div className="space-y-5" aria-live="polite">
        <Cartao>
          <div className="flex flex-col gap-1">
            <p className="text-[.78rem] font-semibold uppercase tracking-[0.1em] text-[var(--primary)]">Conferido</p>
            <h2 className="text-[1.25rem] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">Bateu 100% com a prévia</h2>
            <p className="text-[.88rem] text-[var(--text-secondary)]">
              {num(a.criados)} {a.criados === 1 ? "animal novo" : "animais novos"} · {num(a.atualizados)} atualizados · {num(a.iguais)} sem mudança
              {a.pesagens_criadas + a.pesagens_atualizadas > 0 ? ` · ${num(a.pesagens_criadas + a.pesagens_atualizadas)} pesagens gravadas` : ""}.
            </p>
          </div>
          <div className="mt-4">
            <Tabela>
              <thead>
                <tr><th className={th}>Total de controle</th><th className={`${th} text-right`}>Prévia</th><th className={`${th} text-right`}>Gravado no banco</th></tr>
              </thead>
              <tbody>
                {CHAVES_TOTAIS.map(k => (
                  <tr key={k}>
                    <td className={td}>{ROTULO_TOTAL[k]}</td>
                    <td className={`${td} text-right tabular-nums`}>{valorTotal(k, c.previa)}</td>
                    <td className={`${td} text-right tabular-nums`}>{valorTotal(k, c.gravado)}</td>
                  </tr>
                ))}
              </tbody>
            </Tabela>
          </div>
          <p className="mt-3 text-[.8rem] text-[var(--text-muted)]">
            {score?.status === "rodando" && `Atualizando o score dos animais: ${num(score.feitos)} de ${num(score.total)}…`}
            {score?.status === "ok" && "Score dos animais atualizado."}
            {score?.status === "pendente" && "Score dos animais: pendente — será calculado quando a atualização do banco for aplicada. A importação está completa."}
            {score?.status === "falhou" && "Não foi possível atualizar o score agora. A importação está completa."}
          </p>
        </Cartao>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnPrimario} onClick={aoRecomecar}>Importar outro arquivo</button>
          {/* Sai do /gestao: navegação completa — o layout raiz escolhe o shell pelo caminho, no servidor (igual ao GestaoNav). */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/animais" className={btnSecundario}>Ver o rebanho</a>
        </div>
      </div>
    );
  }

  const titulo = execucao.estado === "recusada" ? "A importação não começou"
    : execucao.estado === "desfeita" ? "Nada ficou gravado"
    : "A importação parou no meio";
  const diferencas = execucao.estado === "desfeita" ? execucao.conferencia?.diferencas ?? [] : [];
  return (
    <div className="space-y-5" aria-live="assertive">
      <Cartao>
        <p className="text-[.78rem] font-semibold uppercase tracking-[0.1em] text-[var(--danger)]">
          {execucao.estado === "desfeita" ? "Desfeita automaticamente" : execucao.estado === "recusada" ? "Recusada" : "Pendente"}
        </p>
        <h2 className="mt-1 text-[1.2rem] font-semibold text-[var(--text-primary)]">{titulo}</h2>
        <p className="mt-2 text-[.88rem] text-[var(--text-secondary)]">{execucao.motivo}</p>
        {diferencas.length > 0 && (
          <ul className="mt-3 list-disc space-y-1 pl-5 text-[.83rem] text-[var(--text-secondary)]">
            {diferencas.map(d => <li key={d.campo}>{explicarDiferenca(d)}</li>)}
          </ul>
        )}
        {execucao.estado === "desfeita" && (
          <p className="mt-3 text-[.8rem] text-[var(--text-muted)]">
            O banco voltou ao que era antes deste arquivo. A prévia continua aqui — confira e tente de novo.
          </p>
        )}
        {execucao.estado === "pendente" && (
          <p className="mt-3 text-[.8rem] text-[var(--text-muted)]">Use “Desfazer” no histórico abaixo antes de importar de novo.</p>
        )}
      </Cartao>
      <div className="flex flex-wrap gap-2">
        {execucao.estado !== "pendente" && previa.linhas.length > 0 && (
          <button type="button" className={btnPrimario} onClick={aoTentarDeNovo}>Voltar para a prévia</button>
        )}
        <button type="button" className={btnSecundario} onClick={aoRecomecar}>Escolher outro arquivo</button>
      </div>
    </div>
  );
}
