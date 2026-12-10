# Decisões paradas na mesa do Lucas

> Lista viva. Enquanto uma decisão não vier, o **padrão assumido** vale e o trabalho
> segue — nada aqui bloqueia entrega. Repetir ao Lucas só quando fizer diferença
> para a próxima entrega, sem cobrar tom.
>
> Origem: passagem de bastão de 05/09/2026, seção 6.
> Última revisão: 2026-12-10 (D-15 decidida; pendências operacionais refeitas com o estado de hoje).

---

## Como usar

Cada linha tem **decisão**, **padrão assumido** e **o que muda quando ela vier**.
Ao decidir, mover para `## Decididas` com a data e propagar onde o padrão foi usado.

---

## Abertas

### D-01 · O que foi decidido em 03/09
D1–D6 do C1, as seis premissas do C2, e a ordem piloto → equity no C3.
**Padrão assumido:** tudo tratado como *proposto*, não ratificado.
**Muda quando vier:** o material externo pode citar como decisão da companhia.

### D-02 · Pró-labore
As três frentes assumem times diferentes, e nenhuma curva cobre cinco pró-labores
antes de 2028.
**Padrão assumido:** modelos mostram **com e sem** pró-labore, lado a lado.
**Muda quando vier:** o caixa mínimo do C3 sai de R$ 0,69 mi ou R$ 1,15 mi para um
número só, e o vale de caixa do C1 fecha.

### D-03 · Mandato de equity com a iBoi
Opção A: iBoi entra com ~30% já. Opção B: comercial primeiro, equity depois.
**Padrão assumido:** **B** para todo material externo. Cria e canal contador
**fora** de exclusividade.
**Muda quando vier:** define se o kit da iBoi leva LOI ou term sheet.
**17/11:** a possibilidade de entrar no ecossistema/incubadora da iBoi reabre o
tema. Padrão segue **B** até o Lucas dizer o contrário.

### D-04 · Premissas-padrão do livro-razão
ICP 201–1.000 cabeças, preços 699/499/1.500, churn 3%, grade de opex.
**Padrão assumido:** os valores propostos na consolidação de 05/09.
**Muda quando vier:** o livro-razão em `rules/` deixa de ser PREMISSA e vira base
fixa dos modelos.

### D-05 · Subir arquivos ao Drive
Árvore proposta na aba 4 da consolidação.
**Padrão assumido:** **não subido**. Tudo permanece local e no repositório.
**Muda quando vier:** os sócios passam a ler a mesma versão.

### D-06 · O que entra da revisão imparcial
**Padrão assumido:** "adotar agora" = apenas itens apoiados em **lei ou preço
público**. O resto segue como hipótese.
**Muda quando vier:** libera os itens de julgamento para o material externo.

### D-07 · Fazendas-tipo da auditoria
PF de 500 cabeças; PJ de 5 mil cabeças/ano.
**Padrão assumido:** mantidas como estão.
**Muda quando vier:** o número fundador é recalculado sobre outra base.

### D-08 · Ficha da FSJBE
PF ou PJ, IE, regime, receita 2025, empregados, vendas fora de GO, quem declara a DITR.
**Padrão assumido:** **PJ** (PREMISSA).
**Muda quando vier:** define FUNRURAL (1,63% × 2,23%), aplicabilidade do
Lei 12.058/2009 art. 32, e o limiar de IBS/CBS.
**Consequência se PJ se confirmar:** o teste de imposto **PF** fica sem fazenda —
será preciso uma PF entre as primeiras das 20 conversas.

### D-09 · "O que R$ 100 mil comprariam para o C1 em 90 dias?"
**Padrão assumido:** nada além do piloto. Hardware é barreira do C2/C3, não do C1.
**Muda quando vier:** redefine o ask do C2.

### D-10 · Regra de casa do banco *(acrescentada em 05/09)*
Ninguém altera o banco de produção por fora; toda mudança por migration versionada,
com **um único caminho de aplicação**.
**Padrão assumido:** tratada como vigente. O lint de migrations já está no CI e
nenhuma migration foi aplicada sem ordem.
**Muda quando vier:** vira regra escrita no `CLAUDE.md`, oponível a qualquer sessão.

### D-11 · Limpeza da base de animais da FSJBE *(17/11)*
A 1ª carga real gerou cópias idênticas (mesmo código, sexo, nascimento, raça);
nenhuma pesagem, venda, nota ou score aponta para elas.
**A:** apagar só as cópias (fica o 1º registro de cada código) e completar
categoria, peso e genealogia com o importador novo. **B:** apagar a carga
inteira de 17/11 e reimportar do zero.
**Padrão assumido:** nada é apagado sem ordem; ninguém sobe de novo pela tela
atual.
**Muda quando vier:** painel, rebanho e contas CPC 29 da FSJBE voltam ao real.
**Decidida (30/11, Lucas: "Apaga as cópias"):** A — apagar só as cópias, com
backup antes, por migration versionada. A trava (180) segue pedindo ordem própria.
**Aplicada em 01/12/2026** (migration 184): FSJBE 3.019 → 1.810 animais; 1.209 cópias
em `public._backup_d11_animais`.

### D-12 · Migration 171 — score sem `session_replication_role` *(17/11)*
**Padrão assumido:** escrita e testada **pelo caminho da API** (não pelo
console SQL), aplicada só com "aplica 171". Junta-se a 169/170 na fila.
**Evidência (30/11):** logs do Postgres de 17/11 — 4.907 erros 42501
`permission denied to set parameter "session_replication_role"`, vindos do
PostgREST (`authenticator`) no INSERT em `weights`. Ensaio desfeito em
produção: 171 + 179 rodam sem erro e são idempotentes.
**Aplicada em 01/12/2026** (ordem do Lucas em 30/11: "Pode testar e ativar").
**Muda quando vier:** pesagem, aplicação, movimentação, RFID e certificação
voltam a gravar pelo site e pelo app.

### D-14 · Saldo das contas bancárias (186) *(03/12)*
Escrita, testes verdes, **não aplicada** (conferido em 10/12: colunas ausentes). **Padrão:**
aguardar "pode ativar o saldo"; com a ordem, ensaio desfeito + aplicação + teste pelo site +
saldos simulados nas 2 contas da demo. **Muda:** a projeção do Financeiro passa a partir do
saldo real (hoje parte de zero, com aviso na tela); o Início da demo deixa de abrir com
"entradas menos saídas" negativo. Desde 08/12 o Início não oferece "Informar saldo" enquanto
isso (o link levava à tela "em ativação").

### D-16 · Site — o que volta *(03/12)*
Saíram por falta de base: "Começar gratuitamente", "taxa prevista de 2%" do
marketplace, caso da FSJBE, números de mercado e a seção regulatória.
**Padrão:** ficam fora; voltam com a resposta do Lucas (e fonte, quando for número/norma).

### D-17 · Guard de comunicação desatualizado *(03/12)*
`.claude/skills/agraas-fsjbe-guard` ainda diz "100% pecuária bovina". **Padrão:** segue
valendo o CLAUDE.md (D-13); o guard só é reescrito com o ok do Lucas.

### D-20 · Nomes reais na conta demo (188) *(10/12) — antes do Felippe abrir*
O ensaio da demo achou, herdado do Rastreio: 11 notas de venda de gado com frigoríficos
reais como comprador e numeração interna ("VENDA-BACKFILL-…"), as contas a receber
ligadas com os mesmos nomes, vendas do Rastreio com o CNPJ verdadeiro desses compradores,
e 2 notas sem relação com a fazenda (uma com XML de terceiro). A 188 troca tudo por
fictício ("Frigorífico … Demo Ltda", CNPJ 99.999.999), renumera (1201–1211) e tira as 2
notas — só na conta demo, por id, sem nome real no repositório. **Ensaio desfeito em
10/12: rodou 2x sem erro, 0 nome real restante, soma das contas igual (R$ 69.908,65).**
**Padrão:** aguardar "pode limpar". **Muda:** a lista de notas e os recebimentos da demo
deixam de mostrar empresa real e código interno; os números das telas não mudam.

### D-19 · Banco SEM cópia de segurança automática *(04/12) — crítico*
Conferido pela Management API em 04/12: **0 cópias de segurança** e recuperação ponto a ponto
desligada (projeto no plano gratuito). Um erro grave ou exclusão acidental não tem volta —
inclusive os 1.810 animais reais da FSJBE. **Bloqueia** o onboarding financeiro de cliente
real. **Proposta:** plano Pro da Supabase (cópia diária, 7 dias de retenção; preço público,
conferir na página de planos). Paliativo feito: cópia manual da fazenda demo (só leitura).
**Padrão sem resposta:** não colocar dado financeiro real antes disso.

### D-18 · Custo de IA *(03/12)*
Modelo em planilha (Desktop\Agraas). ~R$ 18 por fazenda/mês na fazenda média
(PREMISSA de volume); hoje ~R$ 31/mês (só o cartão diário do painel, 9 clientes).
**Proposta (decisão do Lucas, custo × qualidade):** cartão do painel no Haiku 5.5 +
lote + só em dias com acesso (−99% nesse item). **Padrão:** nada muda sem ok.


---

## Pendências operacionais que só o Lucas resolve

Entregar como lista de 5 minutos quando ele tiver janela. Refeita em 10/12/2026 com o
estado conferido no banco (a lista de setembro ficou no histórico do git).

1. **Crédito da Anthropic** — zerado desde 15/11 (FATO: a tarefa diária de análise falhou em
   08, 09 e 10/12 com "credit balance too low"). Parados: leitura de nota por PDF/foto com IA
   (PDF cai na leitura simples; foto pede XML ou PDF), cartão do painel, "Analisar com IA".
   Passo: console.anthropic.com → Billing → crédito + recarga automática.
2. **Plano Pro da Supabase** (D-19) — cópia de segurança diária. Bloqueia financeiro real.
3. **Mandar a demo ao Felippe** — rascunho entregue em 08/12. Ninguém entrou na demo depois da
   conferência de 08/12 (FATO: último login 08/12, 12h09 de Brasília).
4. **FSJBE no Gestão** — quantas pessoas operam (define o multiusuário) e a planilha de
   implantação preenchida (`Desktop\Agraas`). Gestão da FSJBE segue vazio (0 centros, 0 contas,
   0 máquinas em 10/12).
5. **Regra de casa** (D-10) e ficha da FSJBE (D-08) — seguem abertas, sem urgência nova.

---

## Decididas

### D-13 · Direção nova — **decidida em 23/11/2026**
Lucas: a Agraas é plataforma para **pecuaristas e agricultores**, várias culturas e
criações — o mini ERP pedido pela iBoi. Revoga o "foco 100% pecuária bovina" de
17/05 e a pausa de agricultura/ovinos/caprinos/aves **como direção**; as rotas
antigas seguem pausadas até serem religadas ao núcleo único (centro de custo por
atividade, migration 172). Validação de campo começa por bovino + grãos.
"Foco atual" do `CLAUDE.md` reescrito (seção de 23/11/2026).

### D-15 · Fazenda simulada — **decidida em 04/12/2026**
Lucas: "simulação real na conta demo". Vai na `demo@agraas.com.br` (Fazenda Boa Vista,
sem admin), lançada pela tela como um operador faria; números vivos em `docs/STATUS.md`.
O padrão anterior (conta nova `simulacao@`) não foi usado.
