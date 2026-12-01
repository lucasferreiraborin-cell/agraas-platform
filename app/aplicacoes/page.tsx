"use client";

import { carregarAnimaisAtivosDoCliente } from "@/lib/animais-ativos";
import { supabase } from "@/lib/supabase";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ActionGuard } from "@/app/components/ui/ActionGuard";
import { KpiCard } from "@/app/components/ui/KpiCard";

type AnimalRow = {
  id: string;
  internal_code: string | null;
};

type ProductRow = {
  id: string;
  name: string;
  withdrawal_days: number | null;
  unit: string | null;
  supplier_id: string | null;
};

type BatchRow = {
  id: string;
  product_id: string;
  batch_number: string;
  expiration_date: string;
  quantity: number;
};

export default function AplicacoesPage() {
  const [animals, setAnimals] = useState<AnimalRow[]>([]);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [batches, setBatches] = useState<BatchRow[]>([]);

  const [animalId, setAnimalId] = useState("");
  const [productId, setProductId] = useState("");
  const [batchId, setBatchId] = useState("");
  const [productName, setProductName] = useState("");
  const [dose, setDose] = useState("");
  const [applicationDate, setApplicationDate] = useState(todayInputValue());

  const manualMode = products.length === 0;
  const selectedProduct = products.find(p => p.id === productId) ?? null;

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  // Resolve client_id do usuário autenticado para filtrar queries explicitamente.
  // Defensive coding: RLS já protege em produção, mas filtrar no client evita vazamento
  // caso uma migração futura remova RLS de animals/products/stock_batches por engano.
  const [clientId, setClientId] = useState<string | null>(null);

  useEffect(() => {
    async function loadBase() {
      setLoading(true);
      setLoadError("");

      // Resolve client_id via auth.uid() → clients.auth_user_id.
      // Sem client_id resolvido, as queries abaixo retornam vazio em vez de
      // potencialmente expor dados de outro tenant (defense in depth).
      const { data: { user } } = await supabase.auth.getUser();
      let resolvedClientId: string | null = null;
      if (user) {
        const { data: client } = await supabase
          .from("clients")
          .select("id")
          .eq("auth_user_id", user.id)
          .single();
        resolvedClientId = client?.id ?? null;
      }
      setClientId(resolvedClientId);

      if (!resolvedClientId) {
        setLoadError("Sessão inválida. Faça login novamente.");
        setAnimals([]);
        setProducts([]);
        setBatches([]);
        setLoading(false);
        return;
      }

      // filtro multi-tenant explícito + paginação (a API corta em 1.000 linhas)
      const { animais: animalsData, erro: animalsError } =
        await carregarAnimaisAtivosDoCliente<{ id: string; internal_code: string | null }>(
          supabase, resolvedClientId, "id, internal_code",
        );

      if (animalsError) {
        console.error("Erro ao buscar animais:", animalsError);
        setLoadError("Erro ao carregar animais. Recarregue a página.");
      }

      const { data: productsData, error: productsError } = await supabase
        .from("products")
        .select("id, name, withdrawal_days, unit, supplier_id")
        .eq("client_id", resolvedClientId) // filtro multi-tenant explícito
        .eq("active", true)
        .order("name", { ascending: true });

      if (productsError) {
        console.error("Erro ao buscar produtos:", productsError);
        setLoadError("Erro ao carregar produtos. Recarregue a página.");
      }

      const { data: batchesData, error: batchesError } = await supabase
        .from("stock_batches")
        .select("id, product_id, batch_number, expiration_date, quantity")
        .eq("client_id", resolvedClientId) // filtro multi-tenant explícito
        .gt("quantity", 0)
        .order("expiration_date", { ascending: true });

      if (batchesError) {
        console.error("Erro ao buscar lotes:", batchesError);
        setLoadError("Erro ao carregar lotes. Recarregue a página.");
      }

      setAnimals((animalsData ?? []) as AnimalRow[]);
      setProducts((productsData ?? []) as ProductRow[]);
      setBatches((batchesData ?? []) as BatchRow[]);
      setLoading(false);
    }

    loadBase();
  }, []);

  const filteredBatches = useMemo(() => {
    if (!productId) return [];

    return batches
      .filter((batch) => batch.product_id === productId && Number(batch.quantity) > 0)
      .sort((a, b) => {
        const aDate = new Date(a.expiration_date).getTime();
        const bDate = new Date(b.expiration_date).getTime();
        return aDate - bDate;
      });
  }, [batches, productId]);

  const selectedBatch = useMemo(() => {
    return filteredBatches.find((batch) => batch.id === batchId) ?? null;
  }, [filteredBatches, batchId]);

  useEffect(() => {
    if (!productId) {
      setBatchId("");
      return;
    }

    if (filteredBatches.length > 0) {
      setBatchId(filteredBatches[0].id);
    } else {
      setBatchId("");
    }
  }, [productId, filteredBatches]);

  async function refreshBatches() {
    if (!clientId) return; // sem client_id resolvido, não consulta
    const { data: batchesData, error: batchesError } = await supabase
      .from("stock_batches")
      .select("id, product_id, batch_number, expiration_date, quantity")
      .eq("client_id", clientId) // filtro multi-tenant explícito
      .gt("quantity", 0)
      .order("expiration_date", { ascending: true });

    if (batchesError) {
      console.error("Erro ao atualizar lotes:", batchesError);
      return;
    }

    setBatches((batchesData ?? []) as BatchRow[]);
  }

  async function registerApplication() {
    if (!animalId || !dose || !applicationDate) {
      alert("Preencha animal, dose e data.");
      return;
    }

    if (manualMode && !productName.trim()) {
      alert("Informe o nome do produto.");
      return;
    }

    // Produto sem lote com saldo (vacina comprada fora do estoque): registra
    // sem lote e sem baixar estoque. Com lote disponível, o lote é obrigatório.
    if (!manualMode && !productId) {
      alert("Selecione o produto.");
      return;
    }
    if (!manualMode && filteredBatches.length > 0 && !batchId) {
      alert("Selecione o lote.");
      return;
    }

    const numericDose = Number(dose);
    if (Number.isNaN(numericDose) || numericDose <= 0) {
      alert("Informe uma dose válida.");
      return;
    }

    if (!manualMode && selectedBatch && Number(selectedBatch.quantity) < numericDose) {
      alert("Quantidade insuficiente no lote selecionado.");
      return;
    }

    setSaving(true);

    const payload: Record<string, unknown> = {
      animal_id: animalId,
      dose: numericDose,
      application_date: applicationDate,
    };

    if (manualMode) {
      payload.product_name = productName.trim();
    } else {
      payload.product_id = productId;
      payload.product_name = selectedProduct?.name ?? productName.trim();
      payload.unit = selectedProduct?.unit ?? null;
      payload.supplier_id = selectedProduct?.supplier_id ?? null;
      if (batchId) payload.batch_id = batchId;

      // Auto-calculate withdrawal_date from product's withdrawal_days
      if (selectedProduct?.withdrawal_days && selectedProduct.withdrawal_days > 0) {
        const wd = new Date(applicationDate);
        wd.setDate(wd.getDate() + selectedProduct.withdrawal_days);
        payload.withdrawal_date = wd.toISOString().split("T")[0];
      }
    }

    const { error: applicationError } = await supabase
      .from("applications")
      .insert([payload]);

    if (applicationError) {
      console.error("Erro ao registrar aplicação:", JSON.stringify(applicationError));
      alert("Erro ao registrar aplicação.");
      setSaving(false);
      return;
    }

    alert(manualMode || !batchId ? "Aplicação registrada." : "Aplicação registrada com baixa automática no estoque.");

    setAnimalId("");
    setProductId("");
    setBatchId("");
    setProductName("");
    setDose("");
    setApplicationDate(todayInputValue());

    if (!manualMode) await refreshBatches();
    setSaving(false);
  }

  return (
    <main className="space-y-8">
      {loadError && (
        <div className="ag-form-error">{loadError}</div>
      )}
      <section className="ag-card-strong overflow-hidden">
        <div className="grid gap-0 xl:grid-cols-[1.05fr_0.95fr]">
          <div className="relative p-8 lg:p-10">
            <div className="pointer-events-none absolute right-0 top-0 h-48 w-48 rounded-full bg-[radial-gradient(circle,rgba(122,168,76,0.18)_0%,rgba(122,168,76,0)_70%)]" />

            <div className="ag-badge ag-badge-green">Aplicação sanitária</div>

            <h1 className="mt-5 text-4xl font-semibold tracking-[-0.06em] text-[var(--text-primary)] lg:text-6xl">
              Registro operacional de aplicações
            </h1>

            <p className="mt-5 max-w-3xl text-[1.02rem] leading-8 text-[var(--text-secondary)]">
              Registre aplicações sanitárias com seleção automática por FEFO,
              baixa de estoque e rastreabilidade por animal, produto e lote.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/aplicacoes/historico" className="ag-button-secondary">
                Ver histórico de aplicações
              </Link>

              <Link href="/estoque" className="ag-button-secondary">
                Ir para estoque
              </Link>
            </div>
          </div>

          <div className="ag-hero-panel">
            <div className="grid gap-4 sm:grid-cols-2">
              <KpiCard
                label="Animais disponíveis"
                value={animals.length}
                sub="ativos para aplicação"
              />
              <KpiCard
                label="Produtos"
                value={products.length}
                sub="itens sanitários cadastrados"
              />
              <KpiCard
                label="Lotes disponíveis"
                value={batches.length}
                sub="estoque com saldo positivo"
              />
              <KpiCard
                label="FEFO"
                value="ativo"
                sub="lote mais próximo do vencimento"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="ag-card p-8">
        <div className="ag-section-header">
          <div>
            <h2 className="ag-section-title">Nova aplicação</h2>
            <p className="ag-section-subtitle">
              Preencha os campos abaixo para registrar uma aplicação sanitária.
            </p>
          </div>

          <div className="ag-badge ag-badge-dark">
            Fluxo com baixa automática
          </div>
        </div>

        {loading && <p className="mt-8">Carregando...</p>}

        {!loading && (
          <div className="mt-8 grid gap-5">
            <label>
              <div className="mb-2 text-sm font-medium text-[var(--text-primary)]">
                Animal
              </div>
              <select
                value={animalId}
                onChange={(e) => setAnimalId(e.target.value)}
                className="w-full rounded-2xl border border-[var(--border)] bg-white px-4 py-3 text-[var(--text-primary)]"
              >
                <option value="">Selecione um animal</option>
                {animals.map((animal) => (
                  <option key={animal.id} value={animal.id}>
                    {animal.internal_code ?? animal.id}
                  </option>
                ))}
              </select>
            </label>

            {manualMode ? (
              <label>
                <div className="mb-2 text-sm font-medium text-[var(--text-primary)]">
                  Nome do produto
                </div>
                <input
                  type="text"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="Ex.: Ivermectina 1%, Vacina Aftosa"
                  className="w-full rounded-2xl border border-[var(--border)] bg-white px-4 py-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--primary)]"
                />
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Sem estoque cadastrado — informe o nome do produto manualmente.
                </p>
              </label>
            ) : (
              <>
                <label>
                  <div className="mb-2 text-sm font-medium text-[var(--text-primary)]">
                    Produto
                  </div>
                  <select
                    value={productId}
                    onChange={(e) => setProductId(e.target.value)}
                    className="w-full rounded-2xl border border-[var(--border)] bg-white px-4 py-3 text-[var(--text-primary)]"
                  >
                    <option value="">Selecione um produto</option>
                    {products.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  <div className="mb-2 text-sm font-medium text-[var(--text-primary)]">
                    Lote
                  </div>
                  <select
                    value={batchId}
                    onChange={(e) => setBatchId(e.target.value)}
                    disabled={!productId || filteredBatches.length === 0}
                    className="w-full rounded-2xl border border-[var(--border)] bg-white px-4 py-3 text-[var(--text-primary)] disabled:opacity-60"
                  >
                    <option value="">
                      {!productId
                        ? "Selecione um produto antes"
                        : filteredBatches.length === 0
                        ? "Sem lotes disponíveis para este produto"
                        : "Selecione um lote"}
                    </option>
                    {filteredBatches.map((batch) => (
                      <option key={batch.id} value={batch.id}>
                        {batch.batch_number} | saldo {batch.quantity} | validade{" "}
                        {batch.expiration_date}
                      </option>
                    ))}
                  </select>
                </label>

                {productId && filteredBatches.length > 0 && selectedBatch && (
                  <div className="rounded-2xl border border-[rgba(93,156,68,0.20)] bg-[var(--primary-soft)] px-4 py-4 text-sm leading-6 text-[var(--primary-hover)]">
                    <strong>Lote FEFO selecionado automaticamente:</strong>{" "}
                    {selectedBatch.batch_number} — validade{" "}
                    {selectedBatch.expiration_date} — saldo {selectedBatch.quantity}
                  </div>
                )}

                {productId && filteredBatches.length === 0 && (
                  <div className="rounded-2xl border border-[rgba(204,140,40,0.25)] bg-[rgba(204,140,40,0.08)] px-4 py-4 text-sm leading-6 text-[var(--text-primary)]">
                    Sem lote com saldo no estoque para este produto. A aplicação é registrada
                    sem lote e não baixa estoque — dê entrada na nota para controlar o saldo.
                  </div>
                )}
              </>
            )}

            <label>
              <div className="mb-2 text-sm font-medium text-[var(--text-primary)]">
                Dose
              </div>
              <input
                type="number"
                placeholder="Ex.: 10"
                value={dose}
                onChange={(e) => setDose(e.target.value)}
                className="w-full rounded-2xl border border-[var(--border)] bg-white px-4 py-3 text-[var(--text-primary)]"
              />
            </label>

            <label>
              <div className="mb-2 text-sm font-medium text-[var(--text-primary)]">
                Data da aplicação
              </div>
              <input
                type="date"
                value={applicationDate}
                onChange={(e) => setApplicationDate(e.target.value)}
                className="w-full rounded-2xl border border-[var(--border)] bg-white px-4 py-3 text-[var(--text-primary)]"
              />
            </label>

            <ActionGuard>
              <button
                onClick={registerApplication}
                disabled={saving}
                className="ag-button-primary mt-2 disabled:opacity-70"
              >
                {saving ? "Salvando..." : "Registrar aplicação"}
              </button>
            </ActionGuard>
          </div>
        )}
      </section>
    </main>
  );
}


function todayInputValue() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}