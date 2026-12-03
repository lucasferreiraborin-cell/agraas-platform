"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import {
  NATUREZAS, NATUREZA_ROTULO, normalizarNome, resumoDoLancamento, sugestaoDoMapa, type ModoLancamento, type Natureza,
} from "@/lib/gestao/financeiro-visoes";
import { criarLancamento, type EstadoNovo } from "../actions";
import { OpcoesCentro, type CentroOpcao } from "../SelectCentro";
import { btnPrimario, btnSecundario, campo, rotuloCampo } from "../../ui";

export type CategoriaOpcao = { id: string; nome: string; grupo: string; tipo: string; natureza: Natureza };
export type FornecedorOpcao = { id: string; nome: string; doc: string | null };
/** Presente só com a migration 183 aplicada (categoria obrigatória, fornecedor, previsão). */
export type DadosGerencial = {
  categorias: CategoriaOpcao[];
  fornecedores: FornecedorOpcao[];
  sugestoes: { pagar: Record<string, string>; receber: Record<string, string> };
};

const servePara = (tipo: string, c: CategoriaOpcao) =>
  tipo === "receber" ? c.tipo === "receita" || c.tipo === "financeiro" : c.tipo !== "receita";

const numeroBR = (s: string) => Number(s.replace(/\s|R\$/g, "").replace(/\./g, "").replace(",", "."));

export function NovoForm({ centros, tipoInicial, hoje, gerencial = null }: {
  centros: CentroOpcao[]; tipoInicial: "pagar" | "receber"; hoje: string; gerencial?: DadosGerencial | null;
}) {
  return gerencial
    ? <FormGerencial centros={centros} tipoInicial={tipoInicial} hoje={hoje} dados={gerencial} />
    : <FormSimples centros={centros} tipoInicial={tipoInicial} hoje={hoje} />;
}

function Erro({ estado }: { estado: EstadoNovo }) {
  return estado.erro ? (
    <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[.85rem] text-red-700">
      {estado.erro}
    </p>
  ) : null;
}

function EscolhaTipo({ tipo, onChange }: { tipo: string; onChange: (t: "pagar" | "receber") => void }) {
  return (
    <fieldset>
      <legend className={rotuloCampo}>Tipo</legend>
      <div className="grid grid-cols-2 gap-2">
        {([["pagar", "A pagar"], ["receber", "A receber"]] as const).map(([cod, nome]) => (
          <label
            key={cod}
            className={`flex cursor-pointer items-center justify-center rounded-xl border px-4 py-2.5 text-[.88rem] font-semibold transition focus-within:ring-2 focus-within:ring-[var(--primary)]/30 ${
              tipo === cod
                ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary-hover)]"
                : "border-[var(--border)] bg-white text-[var(--text-secondary)]"
            }`}
          >
            <input
              type="radio" name="tipo" value={cod} checked={tipo === cod}
              onChange={() => onChange(cod)} className="sr-only"
            />
            {nome}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/* ───────────────── Antes da 183: o formulário que já estava no ar ───────────────── */

function FormSimples({ centros, tipoInicial, hoje }: { centros: CentroOpcao[]; tipoInicial: "pagar" | "receber"; hoje: string }) {
  const [estado, acao, pendente] = useActionState<EstadoNovo, FormData>(criarLancamento, {});
  const v = estado.valores;

  const [tipo, setTipo] = useState<string>(v?.tipo ?? tipoInicial);
  const [descricao, setDescricao] = useState(v?.descricao ?? "");
  const [contraparte, setContraparte] = useState(v?.contraparte ?? "");
  const [valor, setValor] = useState(v?.valor ?? "");
  const [vencimento, setVencimento] = useState(v?.vencimento ?? hoje);
  const [parcelas, setParcelas] = useState(v?.parcelas ?? "1");
  const [centro, setCentro] = useState(v?.centro ?? "");
  const [notas, setNotas] = useState(v?.notas ?? "");

  const n = Number(parcelas);
  const total = Number(valor.replace(/\./g, "").replace(",", "."));
  const dica = Number.isInteger(n) && n > 1 && Number.isFinite(total) && total > 0
    ? `${n} parcelas mensais de ${(total / n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}, uma por mês a partir do vencimento.`
    : "Com mais de uma parcela, o valor total é dividido e os vencimentos seguem de mês em mês.";

  return (
    <form action={acao} className="space-y-5" noValidate={false}>
      <Erro estado={estado} />
      <EscolhaTipo tipo={tipo} onChange={setTipo} />

      <div>
        <label htmlFor="descricao" className={rotuloCampo}>Descrição</label>
        <input
          id="descricao" name="descricao" required maxLength={160} className={campo}
          placeholder="Ex.: Ração, arrendamento, venda de bezerros"
          value={descricao} onChange={(e) => setDescricao(e.target.value)}
        />
      </div>

      <div>
        <label htmlFor="contraparte" className={rotuloCampo}>
          {tipo === "pagar" ? "Fornecedor" : "Cliente"} <span className="font-normal text-[var(--text-muted)]">(opcional)</span>
        </label>
        <input
          id="contraparte" name="contraparte" maxLength={120} className={campo}
          value={contraparte} onChange={(e) => setContraparte(e.target.value)}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="valor" className={rotuloCampo}>Valor total (R$)</label>
          <input
            id="valor" name="valor" required inputMode="decimal" autoComplete="off"
            placeholder="0,00" className={campo}
            value={valor} onChange={(e) => setValor(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="vencimento" className={rotuloCampo}>Primeiro vencimento</label>
          <input
            id="vencimento" name="vencimento" type="date" required className={campo}
            value={vencimento} onChange={(e) => setVencimento(e.target.value)}
          />
        </div>
      </div>

      <div>
        <label htmlFor="parcelas" className={rotuloCampo}>Parcelas</label>
        <input
          id="parcelas" name="parcelas" type="number" min={1} max={60} step={1} inputMode="numeric"
          aria-describedby="parcelas-dica" className={`${campo} sm:max-w-[10rem]`}
          value={parcelas} onChange={(e) => setParcelas(e.target.value)}
        />
        <p id="parcelas-dica" className="mt-1.5 text-[.78rem] text-[var(--text-muted)]">{dica}</p>
      </div>

      <div>
        <label htmlFor="centro" className={rotuloCampo}>
          Centro de custo <span className="font-normal text-[var(--text-muted)]">(opcional)</span>
        </label>
        <select
          id="centro" name="centro" className={campo}
          value={centro} onChange={(e) => setCentro(e.target.value)}
        >
          <option value="">Sem centro de custo</option>
          <OpcoesCentro centros={centros} />
        </select>
      </div>

      <div>
        <label htmlFor="notas" className={rotuloCampo}>
          Observação <span className="font-normal text-[var(--text-muted)]">(opcional)</span>
        </label>
        <textarea
          id="notas" name="notas" rows={3} maxLength={500} className={campo}
          value={notas} onChange={(e) => setNotas(e.target.value)}
        />
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Link href={`/gestao/financeiro?tipo=${tipo}&visao=todas`} className={btnSecundario}>Cancelar</Link>
        <button type="submit" disabled={pendente} className={btnPrimario}>
          <span className="text-[.85rem]">{pendente ? "Salvando…" : n > 1 ? `Lançar ${n} parcelas` : "Salvar lançamento"}</span>
        </button>
      </div>
    </form>
  );
}

/* ───────────────── Com a 183: categoria, fornecedor, previsão ───────────────── */

function FormGerencial({ centros, tipoInicial, hoje, dados }: {
  centros: CentroOpcao[]; tipoInicial: "pagar" | "receber"; hoje: string; dados: DadosGerencial;
}) {
  const [estado, acao, pendente] = useActionState<EstadoNovo, FormData>(criarLancamento, {});
  const v = estado.valores;

  const [tipo, setTipo] = useState<"pagar" | "receber">(v?.tipo === "receber" ? "receber" : v?.tipo === "pagar" ? "pagar" : tipoInicial);
  const [descricao, setDescricao] = useState(v?.descricao ?? "");
  const [contraparte, setContraparte] = useState(v?.contraparte ?? "");
  const [doc, setDoc] = useState(v?.contraparte_doc ?? "");
  const [valor, setValor] = useState(v?.valor ?? "");
  const [vencimento, setVencimento] = useState(v?.vencimento ?? hoje);
  const [modo, setModo] = useState<ModoLancamento>(v?.modo === "parcelado" || v?.modo === "recorrente" ? v.modo : "unico");
  const [parcelas, setParcelas] = useState(v?.parcelas || "2");
  const [meses, setMeses] = useState(v?.meses || "12");
  const [previsto, setPrevisto] = useState(v?.previsto === "1");
  const [categoria, setCategoria] = useState(v?.categoria ?? "");
  const [sugerida, setSugerida] = useState(v?.categoria_sugerida === "1");
  const [natureza, setNatureza] = useState<string>(v?.natureza ?? "");
  const [naturezaManual, setNaturezaManual] = useState(false);
  const [centro, setCentro] = useState(v?.centro ?? "");
  const [notas, setNotas] = useState(v?.notas ?? "");

  const cats = useMemo(() => dados.categorias.filter((c) => servePara(tipo, c)), [dados.categorias, tipo]);
  const grupos = useMemo(() => {
    const m = new Map<string, CategoriaOpcao[]>();
    for (const c of cats) { if (!m.has(c.grupo)) m.set(c.grupo, []); m.get(c.grupo)!.push(c); }
    return [...m.entries()];
  }, [cats]);
  const porNome = useMemo(() => new Map(dados.fornecedores.map((f) => [normalizarNome(f.nome), f])), [dados.fornecedores]);

  const escolhido = tipo === "pagar" ? porNome.get(normalizarNome(contraparte)) ?? null : null;
  const novoFornecedor = tipo === "pagar" && !escolhido && contraparte.trim().length >= 2;
  const catAtual = cats.find((c) => c.id === categoria) ?? null;
  const naturezaEfetiva = natureza || catAtual?.natureza || "custo";

  function escolherCategoria(id: string, porSugestao: boolean) {
    setCategoria(id);
    setSugerida(porSugestao);
    const c = dados.categorias.find((x) => x.id === id);
    if (c && !naturezaManual) setNatureza(c.natureza);
  }

  function aoDigitarContraparte(nome: string) {
    setContraparte(nome);
    // Sugere a categoria do último lançamento deste fornecedor/cliente — só se
    // o campo está vazio ou ainda com uma sugestão anterior (escolha manual fica).
    if (categoria && !sugerida) return;
    const f = tipo === "pagar" ? porNome.get(normalizarNome(nome)) : undefined;
    const sug = sugestaoDoMapa(dados.sugestoes[tipo], { fornecedorId: f?.id, doc: f?.doc ?? doc, nome });
    if (sug && cats.some((c) => c.id === sug)) escolherCategoria(sug, true);
    else if (sugerida) { setCategoria(""); setSugerida(false); }
  }

  function trocarTipo(t: "pagar" | "receber") {
    setTipo(t);
    const c = dados.categorias.find((x) => x.id === categoria);
    if (c && !servePara(t, c)) { setCategoria(""); setSugerida(false); }
  }

  const n = Number(modo === "recorrente" ? meses : modo === "parcelado" ? parcelas : 1);
  const resumo = resumoDoLancamento({ modo, n, valor: numeroBR(valor), previsto });
  const rotuloBotao = pendente ? "Salvando…"
    : modo === "recorrente" ? `Lançar ${Number.isInteger(n) && n > 1 ? n : ""} meses`.replace("  ", " ")
    : modo === "parcelado" ? `Lançar ${Number.isInteger(n) && n > 1 ? n : ""} parcelas`.replace("  ", " ")
    : previsto ? "Lançar previsão" : "Salvar conta";
  const ehPagar = tipo === "pagar";

  return (
    <form action={acao} className="space-y-5">
      <input type="hidden" name="gerencial" value="1" />
      <input type="hidden" name="fornecedor_id" value={escolhido?.id ?? ""} />
      <input type="hidden" name="categoria_sugerida" value={sugerida ? "1" : ""} />
      <Erro estado={estado} />
      <EscolhaTipo tipo={tipo} onChange={trocarTipo} />

      <div>
        <label htmlFor="contraparte" className={rotuloCampo}>
          {ehPagar ? "Fornecedor ou prestador" : "Cliente"} <span className="font-normal text-[var(--text-muted)]">(opcional)</span>
        </label>
        <input
          id="contraparte" name="contraparte" maxLength={120} className={campo} autoComplete="off"
          list={ehPagar ? "fornecedores-cadastrados" : undefined}
          placeholder={ehPagar ? "Escolha da lista ou digite um novo" : "Ex.: frigorífico, arrendatário"}
          aria-describedby="contraparte-dica"
          value={contraparte} onChange={(e) => aoDigitarContraparte(e.target.value)}
        />
        {ehPagar && (
          <datalist id="fornecedores-cadastrados">
            {dados.fornecedores.map((f) => <option key={f.id} value={f.nome}>{f.doc ?? ""}</option>)}
          </datalist>
        )}
        <p id="contraparte-dica" className="mt-1.5 text-[.78rem] text-[var(--text-muted)]">
          {escolhido
            ? `Fornecedor cadastrado${escolhido.doc ? ` · ${escolhido.doc}` : ""}.`
            : novoFornecedor
              ? "Fornecedor novo: será cadastrado ao salvar."
              : ehPagar ? `${dados.fornecedores.length} fornecedores cadastrados. Quem vem das notas já está na lista.` : "Quem vai pagar você."}
        </p>
      </div>

      {(novoFornecedor || (!ehPagar && contraparte.trim().length >= 2)) && (
        <div>
          <label htmlFor="contraparte_doc" className={rotuloCampo}>
            CPF ou CNPJ <span className="font-normal text-[var(--text-muted)]">(opcional)</span>
          </label>
          <input
            id="contraparte_doc" name="contraparte_doc" maxLength={20} inputMode="text" autoComplete="off"
            className={`${campo} sm:max-w-[16rem]`} value={doc} onChange={(e) => setDoc(e.target.value)}
          />
        </div>
      )}

      <div>
        <label htmlFor="descricao" className={rotuloCampo}>Descrição</label>
        <input
          id="descricao" name="descricao" required minLength={2} maxLength={160} className={campo}
          placeholder={ehPagar ? "Ex.: Salário de novembro, conserto do trator" : "Ex.: Venda de bezerros, arrendamento"}
          value={descricao} onChange={(e) => setDescricao(e.target.value)}
        />
      </div>

      <div>
        <label htmlFor="categoria" className={rotuloCampo}>Categoria</label>
        {cats.length === 0 ? (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[.85rem] text-amber-900">
            Nenhuma categoria {ehPagar ? "de despesa" : "de receita"} ativa.{" "}
            <Link href="/gestao/estoque/categorias" className="font-semibold underline underline-offset-2">Cadastrar categorias</Link>
          </p>
        ) : (
          <select
            id="categoria" name="categoria" required className={campo} aria-describedby="categoria-dica"
            value={categoria} onChange={(e) => escolherCategoria(e.target.value, false)}
          >
            <option value="">Escolha a categoria</option>
            {grupos.map(([grupo, lista]) => (
              <optgroup key={grupo} label={grupo}>
                {lista.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </optgroup>
            ))}
          </select>
        )}
        <p id="categoria-dica" className="mt-1.5 text-[.78rem] text-[var(--text-muted)]">
          {sugerida && categoria
            ? "Sugerida pelo último lançamento deste fornecedor. Confira antes de salvar."
            : "Diz para onde vai o dinheiro. Não existe “Outros”: se faltar uma, crie em Estoque → Categorias."}
        </p>
      </div>

      {ehPagar && (
        <div>
          <label htmlFor="natureza" className={rotuloCampo}>Como entra no resultado</label>
          <select
            id="natureza" name="natureza" className={campo} aria-describedby="natureza-dica"
            value={naturezaEfetiva} onChange={(e) => { setNatureza(e.target.value); setNaturezaManual(true); }}
          >
            {NATUREZAS.map((n) => <option key={n} value={n}>{NATUREZA_ROTULO[n]}</option>)}
          </select>
          <p id="natureza-dica" className="mt-1.5 text-[.78rem] text-[var(--text-muted)]">
            {naturezaEfetiva === "estoque"
              ? "Diesel entra como estoque: o custo vai para o resultado no abastecimento, para não contar duas vezes."
              : naturezaEfetiva === "custo"
                ? "Sugerido pela categoria. Investimentos e despesas financeiras ficam fora do custo do mês."
                : "Sugerido pela categoria: fica fora do custo do mês nas atividades e no fechamento."}
          </p>
        </div>
      )}

      <fieldset>
        <legend className={rotuloCampo}>Como se paga</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {([["unico", "Uma vez"], ["parcelado", "Parcelado"], ["recorrente", "Todo mês"]] as const).map(([cod, nome]) => (
            <label
              key={cod}
              className={`flex cursor-pointer items-center justify-center rounded-xl border px-4 py-2.5 text-[.88rem] font-semibold transition focus-within:ring-2 focus-within:ring-[var(--primary)]/30 ${
                modo === cod
                  ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary-hover)]"
                  : "border-[var(--border)] bg-white text-[var(--text-secondary)]"
              }`}
            >
              <input type="radio" name="modo" value={cod} checked={modo === cod} onChange={() => setModo(cod)} className="sr-only" />
              {nome}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="valor" className={rotuloCampo}>
            {modo === "recorrente" ? "Valor por mês (R$)" : modo === "parcelado" ? "Valor total (R$)" : "Valor (R$)"}
          </label>
          <input
            id="valor" name="valor" required inputMode="decimal" autoComplete="off"
            placeholder="0,00" className={campo}
            value={valor} onChange={(e) => setValor(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="vencimento" className={rotuloCampo}>{modo === "unico" ? "Vencimento" : "Primeiro vencimento"}</label>
          <input
            id="vencimento" name="vencimento" type="date" required className={campo}
            value={vencimento} onChange={(e) => setVencimento(e.target.value)}
          />
        </div>
      </div>

      {modo === "parcelado" && (
        <div>
          <label htmlFor="parcelas" className={rotuloCampo}>Número de parcelas</label>
          <input
            id="parcelas" name="parcelas" type="number" min={2} max={60} step={1} inputMode="numeric" required
            className={`${campo} sm:max-w-[10rem]`} value={parcelas} onChange={(e) => setParcelas(e.target.value)}
          />
        </div>
      )}
      {modo === "recorrente" && (
        <div>
          <label htmlFor="meses" className={rotuloCampo}>Repetir por quantos meses</label>
          <input
            id="meses" name="meses" type="number" min={2} max={60} step={1} inputMode="numeric" required
            className={`${campo} sm:max-w-[10rem]`} value={meses} onChange={(e) => setMeses(e.target.value)}
          />
        </div>
      )}

      <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)] px-4 py-3">
        <input
          type="checkbox" name="previsto" value="1" checked={previsto} onChange={(e) => setPrevisto(e.target.checked)}
          className="mt-0.5 size-4 shrink-0 accent-[var(--primary)]"
        />
        <span className="text-[.86rem] text-[var(--text-primary)]">
          Ainda é uma previsão
          <span className="block text-[.78rem] text-[var(--text-muted)]">
            A conta não chegou e o valor pode mudar. Entra destacada na projeção de caixa e fora das contas a {ehPagar ? "pagar" : "receber"} até você oficializar.
          </span>
        </span>
      </label>

      <p role="status" className="rounded-xl bg-[var(--primary-soft)] px-4 py-3 text-[.84rem] text-[var(--primary-hover)]">{resumo}</p>

      <div>
        <label htmlFor="centro" className={rotuloCampo}>
          Centro de custo <span className="font-normal text-[var(--text-muted)]">(opcional)</span>
        </label>
        <select id="centro" name="centro" className={campo} value={centro} onChange={(e) => setCentro(e.target.value)}>
          <option value="">Sem centro de custo</option>
          <OpcoesCentro centros={centros} />
        </select>
      </div>

      <div>
        <label htmlFor="notas" className={rotuloCampo}>
          Observação <span className="font-normal text-[var(--text-muted)]">(opcional)</span>
        </label>
        <textarea
          id="notas" name="notas" rows={3} maxLength={500} className={campo}
          value={notas} onChange={(e) => setNotas(e.target.value)}
        />
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Link href={`/gestao/financeiro?tipo=${tipo}&visao=todas`} className={btnSecundario}>Cancelar</Link>
        <button type="submit" disabled={pendente || cats.length === 0} className={btnPrimario}>
          <span className="text-[.85rem]">{rotuloBotao}</span>
        </button>
      </div>
    </form>
  );
}
