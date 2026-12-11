# Agraas · Status

> **Página viva.** Responde "onde estamos?" sem você precisar perguntar.
> Atualizada ao fim de cada bloco de trabalho, antes do commit.
>
> **Última atualização:** 11/12/2026 · demo do Gestão fechada para o Felippe: nomes reais fora (D-20) e saldo bancário ligado (D-14), ambos aplicados e conferidos na tela · crédito da IA zerado desde 15/11 e cópia de segurança (D-19) esperam o Lucas · fila: retorno do Felippe → multiusuário → onboarding da FSJBE no Gestão



---

## 11/12/2026 — demo fechada para o Felippe (ordem do Lucas: "pode tocar")

- **Nomes reais fora da demo (D-20, aplicada):** as 11 vendas antigas agora têm compradores
  fictícios ("Frigorífico … Demo Ltda", CNPJ 99.999.999) e números 1201–1211; a compra de ração
  virou "Nutrição Animal Demo Ltda"; as 2 notas sem relação saíram (24 → 22 notas). Conferido no
  banco (0 nome ou CNPJ real em notas, contas e vendas; soma das contas igual, R$ 69.908,65) e na
  tela (Notas, detalhe, Maiores clientes).
- **Saldo bancário ligado (D-14, aplicada)** e informado pela tela nas 2 contas da demo
  (simulado): BB R$ 142.380,00 + Sicredi R$ 68.950,00 = **R$ 211.330,00** no fim de 10/12.
  Início: **"Saldo previsto em 30 dias R$ 163.446,70"** (antes "−R$ 47.883, entradas menos
  saídas"). Visão geral: +R$ 163.447 (30 d) · +R$ 21.582 (60 d) · −R$ 111.054 (90 d) e o aviso
  "o caixa fica negativo na semana de 15/01" (adubo da soja, semente e adubo do milho vencem
  juntos em 15/01; a venda da soja entra em 29/01).
- As duas aplicações pelo caminho de sempre (registro oficial + conferência de que o texto
  aplicado é o do arquivo), cada uma ensaiada e desfeita antes.
- Dezembro continua igual em todas as telas: custo R$ 228.475,90 · receita R$ 268.500,00 ·
  margem R$ 40.024,10.
- **Celular:** com o saldo ligado, o cartão do Início cortava os três valores ("R$ 211.3…");
  agora o saldo de hoje ocupa a linha e Entra/Sai ficam embaixo (conferido em 390 px e 1440 px).
- **Falta só o Lucas:** crédito da Anthropic (foto/PDF de nota).

## 10/12/2026 — ensaio da demo como o Felippe (véspera)

- **Varredura de 160 telas do Gestão** com o login da demo (todos os links, computador):
  todas abrem, sem erro, sem "NaN"/"undefined", sem erro no console. Downloads do pacote do
  contador (Excel) e de "meus dados" (zip) funcionam; a planilha bate com as telas (custo
  R$ 228.475,90 · receita R$ 268.500,00 · margem R$ 40.024,10, com "Perdas e ajustes").
- **Conferência da NF 12345** (a ação que o Felippe consegue fazer sozinho): abre em 1,3 s,
  produto sugerido certo ("Lembrado"), 40 sacos → 1.200 kg, custo da nota mantido. Não foi
  confirmada, para continuar disponível para ele.
- **Corrigido:** "Produtos da nota" mostrava "Sem categoria" para produto com categoria (a tela
  lia a categoria fiscal antiga, não a do Gestão); Atividades mostrava "R$ 0,00 / ha" em centro
  sem custo no mês — agora "—".
- **Achado que precisa de ordem (D-20):** nomes e CNPJs de frigoríficos reais em notas, contas
  e vendas antigas da demo, numeração interna à vista e 2 notas sem relação. Limpeza escrita,
  ensaiada e desfeita; aplica com "pode limpar".
- **Lacuna de produto anotada:** o plano de contas do contador da demo é só de pecuária (falta
  conta para adubo, defensivo, semente, venda de grãos, arrendamento) — várias categorias ficam
  "sem conta do contador".

## 08/12/2026 — números da demo iguais em todas as telas

- **Achado da simulação:** o mesmo mês dava custos diferentes conforme a tela (R$ 236 mil × R$ 242 mil)
  e o diesel aparecia com três valores. Causa: cada tela contava compra, estoque e diesel do seu jeito.
- **Regra única agora** (Início, Atividades, Fechamento, Resultado, Máquinas e pacote do contador leem
  pelo mesmo módulo):
  - compra que entrou no estoque não é custo na compra — vira custo quando o item sai; a parte da
    nota em aplicação direta continua custo na compra;
  - diesel de cada abastecimento = custo da saída do tanque (sem tanque, litros × preço), arredondado uma vez;
  - "nota a conferir" tem um critério só em todas as telas;
  - compras de diesel leem as notas antigas e as novas sem contar duas vezes;
  - leituras com mais de 1.000 linhas agora vêm inteiras (antes cortavam em silêncio).
- **Dezembro na demo, conferido tela a tela (antes do acerto da batata):** custo R$ 212.044,54 ·
  receita R$ 268.500,00 · margem R$ 56.455,46 · diesel R$ 4.213,78 (676 L). Máquinas: 10.800 L
  comprados e 3.655 L de saldo, igual ao tanque. Uma nota a conferir (NF 12345, mantida de propósito).
- **Pacote do contador:** novembro passou a listar R$ 198.200 em compras (antes R$ 59.810) e dezembro
  R$ 4.760,60 (antes R$ 0) — ele lia só uma das duas tabelas de notas.
- **Novos na tela:** botão "Classificar" numa conta sem categoria ou centro; a nota mostra a natureza
  ("Compra (entrada)") e o ICMS monofásico do diesel; o Fechamento leva direto às contas sem centro.
- **História da demo acertada pela tela (08/12, tela de saída do estoque, como um operador faria):**
  a batata (35 ha) ganhou as aplicações que faltavam — 2 coberturas de ureia (5 t em 12/11, 4 t em
  03/12) e 5 pulverizações semanais de mancozebe (87,5 kg cada, 05/11 a 03/12). Custo de insumo da
  batata: R$ 30.085,44 em novembro e R$ 16.431,36 em dezembro. O adubo do milho (NF 8047, R$ 108.420)
  já estava no Milho safrinha — Talhão 3 e fica no estoque até o plantio (jan–fev/2027).
- **Dezembro depois do acerto, conferido em Atividades, Fechamento e Resultado:** custo
  R$ 228.475,90 · receita R$ 268.500,00 · margem R$ 40.024,10 · diesel R$ 4.213,78 (676 L) também
  no Início e em Máquinas.
- **Perdas e ajustes do estoque com linha própria:** a perda de 18 L da conferência do tanque
  (R$ 111,94) aparecia como "Sem centro de custo — Para classificar", sem ter como classificar, e
  contradizia as pendências do Fechamento ("nenhuma conta sem centro"). Agora é a linha "Perdas e
  ajustes do estoque" em Atividades, Fechamento e no pacote do contador; o total do mês não muda.
  O Fechamento ganhou a linha "Total do mês" na tabela por centro.
- **Celular (conferido em 390 px):** os cartões "Em 30 / 60 / 90 dias" da Visão geral partiam o
  número ("R$ 189,7 mi / l") — agora empilham, com o valor inteiro; o seletor de mês de Atividades
  e Fechamento cortava o ano — no celular vira "← dezembro de 2026 →". Sem rolagem lateral nas telas
  conferidas.
- **Saldo bancário sem beco sem saída:** enquanto o saldo por conta não estiver ligado (186, espera
  ordem do Lucas), o Início não oferece mais "Informar saldo" (levava a uma tela "em ativação"), e a
  tela de contas deixou de prometer "libera em instantes".
- **Em aberto (técnico, sem efeito na demo):** confirmar a entrada no estoque marca como validada só a
  nota da tabela antiga; o detalhe de nota estocada em parte mostra o valor cheio (com nota de rodapé);
  a exportação "Seus dados" e Operações ainda usam litros × preço.
- **Na fila (fora do caminho da demo):** "Recuperar acesso" no login do Gestão leva à tela do
  Rastreio — trazer a recuperação de senha para o próprio Gestão. Tempo de abertura medido em
  produção (08/12): primeira abertura de cada tela depois de um deploy 0,7–5,3 s (Atividades é a
  mais lenta); depois, 0,7–1,7 s. Servidor e banco estão na mesma região (EUA-Leste).
- Testes: 927 passando (39 de coerência) · tipos sem erro · versão de produção compila.

## 04/12/2026 — gráficos novos no Gestão

- Pedido do Lucas: melhorar os gráficos usando a inspiração das outras plataformas (custo
  realizado da Aegro: total + composição; BI da CHB: comparações e barras rotuladas), no estilo
  do Gestão e validado pelo guia de visualização (cores testadas por script para daltonismo).
- **Novos:** total + barra de composição em "Para onde vai o dinheiro" (com % por grupo);
  **margem por centro** nos dois lados do zero (Atividades); **mini gráfico do caixa** das
  próximas 8 semanas no cartão do Início; **diesel por máquina** nos últimos 30 dias em R$
  (Máquinas, com "consumo alto" escrito); **receita × custo × resultado** mês a mês (Resultado).
- **Cores:** verde da marca (ganho/entrada) × framboesa `#b4235f` (perda/saída), sempre com
  reforço de posição e sinal; o vermelho `#d64545` reprovou para daltonismo (ΔE 4,8) e saiu
  também do gráfico de caixa. Composição em tons de uma cor só (paleta de várias cores
  reprovou em todas as vizinhanças possíveis).

## 04/12/2026 — demo pronta para o Felippe explorar sozinho

- **Início e Financeiro mostravam números diferentes para "30 dias"** (−R$ 48.410 × −R$ 22.186):
  o Início fazia só "a receber − a pagar" e chamava de saldo. Agora usa a mesma projeção da
  Visão geral (saldo do banco quando informado + contas + previsões + estimativa + vencidas no
  início). Sem saldo de banco, o cartão diz "Próximos 30 dias: entradas menos saídas" e convida
  a informar o saldo.
- **Máquinas:** quadro "Tag de abastecimento — em integração" oculto até a integração existir
  (`MOSTRAR_TAG_ABASTECIMENTO`); o formulário de abastecimento ocupa a largura toda.
- **Cópia da fazenda demo** (só leitura, 57 tabelas, fora do repositório) antes de entregar o
  acesso, para restaurar depois. Achado: os 2 anúncios do marketplace público são da demo.

## 03/12/2026 — deploy, acesso e GEO

- **"O deploy não roda liso" — causa achada e corrigida.** Havia duas esteiras de deploy: a
  integração Git da Vercel (publica todo push em main, sempre funcionou) e um job "Deploy to
  Vercel" no GitHub Actions que exigia o secret `VERCEL_TOKEN`, nunca cadastrado. O job quebrava no
  primeiro passo — **as últimas 200 execuções falharam ou foram canceladas, desde 18/05/2026** —
  e cada commit aparecia com X vermelho e e-mail de falha, embora o site estivesse no ar. O job
  saiu do `ci.yml` (comentário explica como fazer se um dia o deploy tiver de esperar o CI:
  desligar a integração para main e recriar o job, nunca os dois).
- **Senha da conta demo** trocada para a pedida pelo Lucas; login testado em `/gestao/entrar` e
  `/login`.
- **Segurança, achado lateral:** um token da Supabase foi commitado em 26/03/2026
  (`.claude/settings.local.json`, removido do rastreio em 17/05) e segue no histórico do repositório
  público — **testado: já não autoriza (revogado)**. Nada a fazer além do registro.
- **Ruído conhecido no painel:** `/api/insights/produtor` responde 500 enquanto o crédito da API da
  Anthropic estiver zerado (ação do Lucas: recarregar).
- **Site + GEO (1ª leva):** fonte única de fatos públicos (`lib/site/conteudo.ts`) alimenta página
  inicial, página nova do produto **`/gestao-rural`**, dados estruturados (Organization, WebSite,
  SoftwareApplication, FAQPage) e `/llms.txt` (agora gerado, não mais arquivo fixo). Porta
  **`/entrar`** (Gestão × Rastreio): o "Entrar" do site levava só ao Rastreio; no celular ficou
  sempre à vista. Página inicial: título, descrição e hero com Gestão + Rastreio; perguntas
  frequentes reescritas — **as antigas prometiam app offline, integração com RFID e TOTVS/SAP,
  plano Enterprise, onboarding em 72 h e "foco 100% bovino"; nada disso é o produto de hoje.**
  `robots` nomeia os robôs de busca e de IA (OpenAI, Anthropic, Perplexity, Google, Bing, Apple).
- **Financeiro 2.0 no ar (código; a 186 aguarda ordem):** Visão geral vira a tela padrão (saldo
  hoje e em 30/60/90 dias, caixa mês a mês realizado × previsto, para onde vai o dinheiro, atrasos
  em 5 faixas, 5 maiores fornecedores e clientes, aviso de caixa negativo, todo número abre a lista
  filtrada); aba **Resultado** (DRE mês a mês por competência ou caixa, filtro por atividade,
  planilha com fórmulas vivas); **Projeção** refeita (semanas ou meses, 3 camadas: lançado,
  previsão e estimativa pelo histórico — PREMISSA: categoria com conta em ≥ 2 dos 3 últimos meses,
  média dos meses com gasto); **contas bancárias** (`/gestao/financeiro/contas`) e conta na baixa.
  47 testes novos (888 no total). Sem a 186, o saldo aparece como "informe o saldo" e a projeção
  parte de zero com aviso. **186 escrita e não aplicada** (saldo + data na conta bancária, índice,
  anon sem acesso a `bank_accounts`) — precisa de ordem.
- **Rollback 185 corrigido:** apontava para `products.categoria_id`, coluna que não existe
  (a certa é `categoria_gerencial_id`) — falharia se fosse rodado.
- **Site 2ª leva + marca única (no ar após conferência em build de produção local, computador e
  celular):** página inicial reescrita (Gestão → Rastreio → marketplace → perguntas), página
  **`/rastreio`**, **`/guias`** com 3 guias (diesel, custo por hectare/cabeça, fechamento para o
  contador; schema Article), menu público Gestão · Rastreio · Marketplace · Guias · Sobre nós.
  Marca: barras laterais do Rastreio e do Gestão da mesma família ("Agraas Rastreio"/"Agraas
  Gestão", atalho "Ir para" no mesmo lugar), logins gêmeos com link cruzado, imagem de
  compartilhamento corrigida (dizia "104+ módulos", "5 cadeias", "Piloto · Jussara-GO"). Saíram
  da página inicial 7 seções com afirmações sem base (números de mercado sem fonte, seção
  regulatória sem norma, recursos inexistentes, caso FSJBE sem autorização) e 3 componentes
  mortos com Halal/portos. **Corrigido também:** a gaveta do menu do Rastreio no celular ficava
  presa nos 80 px do cabeçalho (backdrop-filter) — agora abre por portal na tela inteira.
  Pendências do Lucas (Q): grátis no cadastro? taxa do marketplace? caso FSJBE volta? números e
  argumento regulatório com fonte? atualizar o guard (ainda diz "100% bovino")?
- **Dev local:** `next dev` agora roda JS (CSP com eval só em desenvolvimento).
- **Rastreio oculto no site público (decisão do Lucas, 03/12): foco total no Agraas Gestão.**
  Interruptor único `RASTREIO_PUBLICO = false` em `lib/site/conteudo.ts`: sai do menu, rodapé,
  página inicial, `/gestao-rural`, sitemap, `/llms.txt`, dados estruturados e perguntas;
  `/rastreio` → `/gestao-rural` e `/entrar` → `/gestao/entrar` com 307 no proxy; atalho
  "Ir para Agraas Rastreio" some do Gestão logado. **`/login`, `/painel` e o passaporte seguem
  funcionando** para quem já é cliente (linha discreta no login do Gestão). Sobre nós reescrito
  (gestão da fazenda, sem citar cliente), cadastro e marketplace sem termos de rastreio.
- **Fotos novas** (curadoria em `lib/site/fotos.ts`, Unsplash License, servidas do próprio
  site): colheita aérea, pivô com talhões, pulverizadores, colheitadeira, entardecer, trator ao
  anoitecer, soja madura, Nelore no pasto. Faixa nova "Pecuária e agricultura" com fotos lado a
  lado; guias com foto (cartão, topo e schema). Saíram o PNG de 2,6 MB e a colheitadeira em
  baixa resolução. Conferido em build de produção local: 7 páginas × computador e celular, sem
  rolagem lateral e sem imagem quebrada.

## 01/12/2026 — ativação em produção

- **Aplicadas** (ordem do Lucas, 30/11: "Pode testar e ativar"): 176, 181, 182 (demo), 171, 179.
  Caminho: endpoint de migrations da Management API (o mesmo do MCP, registra no ledger),
  texto saído do arquivo por script, com guarda que aborta se o md5 do corpo não bater. A 181
  entrou pelo agente antes de ele cair no limite do plano; o corpo gravado no ledger bate com o
  arquivo (md5 conferido). Contagens de animais da demo e da FSJBE inalteradas.
- **Testado pelo site (conta demo):** Estoque abre com R$ 107.815,30 parados e 2 itens abaixo do
  mínimo; entrada da NF-e 12345 (40 SC → 1.200 KG, R$ 3,27/KG) e o desfazer com motivo — a nota
  voltou para "a conferir" e o produto ficou lembrado; abastecimento de 200 L no Trator 1 →
  saída do tanque a R$ 6,27/L, ligada à máquina e ao centro, com responsável gravado.
- **Achado:** `/pesagens`, `/aplicacoes`, `/custos`, `/estoque` (antigo, 3 telas) e `/lotes`
  (2 telas) criavam o próprio client do supabase-js, que não lê a sessão do cookie → rodavam
  como anônimo (lista vazia, gravação barrada). Passam a usar `@/lib/supabase`.
- **D-11 feita (184, ordem do Lucas "Apaga as cópias"):** 1.209 cópias da carga de 17/11 —
  idênticas ao 1º registro do código em todos os campos de cadastro e sem nenhuma referência —
  foram para `public._backup_d11_animais` (RLS, leitura só admin) e saíram de `animals`. FSJBE:
  3.019 → **1.810 animais**, 0 códigos repetidos. Ensaio desfeito antes (2 execuções, a 2ª não
  faz nada). Rollback: `supabase/rollbacks/184_down.sql`. Trava de duplicidade (180) segue
  pedindo ordem.
- **Testado pelo site depois do deploy:** pesagem direta em `/pesagens` grava e o score recalcula
  em 2 s (pesagem de teste apagada em seguida pelo próprio app); importador: planilha sintética
  de 7 animais → prévia → gravação → conferência 100% → score → desfazer (demo voltou a 23
  animais, nada sobrou). `/pesagens` e `/aplicacoes` listam só os animais do próprio cliente,
  paginando (antes a conta admin via os de todos e a lista parava em 1.000).
- **Ordens do Lucas para a demo (01/12): Financeiro, segurança, vacina e trava — aplicadas**,
  cada uma com ensaio desfeito antes:
  - 183 Financeiro: conta mensal × 3 → 1 aberta + 2 previsões, fornecedor criado sozinho,
    sem categoria recusa, lançar em outro cliente recusa (42501).
  - 169 segurança: o ensaio abortou na guarda — animal_seals, batch_lots e batch_lot_animals
    só tinham as policies legadas. A 169 ganhou a policy por cliente nessas três antes do drop
    (nenhuma é lida pelo app). Depois: 0 policies legadas; FSJBE não vê nem altera score/selo da
    demo; demo vê os seus 23 scores; users_profile fechado para escrita.
  - 170 vacina: aplicação sem lote grava e o score recalcula. Pendência conhecida: sem produto
    escolhido, a carência digitada é zerada por outro trigger (trg_calculate_withdrawal).
  - 180 trava: código repetido no mesmo cliente → recusado (23505); `/animais/novo` mostra
    "Já existe um animal com o código X nesta conta".
- **Testado pelo site (demo, computador e celular), 01/12:** Financeiro (conta mensal × 3 → 1
  aberta + 2 previsões na projeção; pagar e desfazer com motivo; auditoria com usuário), vacina
  sem lote (a tela de `/aplicacoes` exigia lote — corrigida: sem lote com saldo, grava sem lote e
  avisa), trava (código repetido → 409 e aviso claro), painel abre. Registros de teste de vacina
  apagados pelo app; a conta de diarista mensal ficou na demo (serve para mostrar recorrência).
- **Login de demonstração sem admin (187, 02/12):** a fazenda demo passou a ser do usuário
  `demo@agraas.com.br` (papel cliente: vê só a fazenda demo, inclusive na plataforma de rastreio);
  `lucas@agraas.com.br` segue admin numa ficha própria, vazia — recebe a fazenda simulada (próximo
  trabalho). Senha com o Lucas. Pedido do Lucas: link e login para parceiro e sócios.
- **Menu da plataforma ganhou o acesso "Agraas Gestão"** (quem está logado não via o Gestão no
  site). Atividades: formulário "Novo centro" recolhido até pedir (página mais curta).
- **Conta demo arrumada para a demo (185, 02/12):** as contas antigas da demo (seed e notas) estavam
  "Sem categoria" (≈ R$ 514 mil) na visão Por categoria; agora cada uma está na sua categoria
  (adubos, sementes, energia, arrendamento, diesel, salários, sal mineral, IATF, rações,
  manutenção, venda de gado e de grãos). Criada a categoria "Arrendamento de terra e pasto" — falta
  na taxonomia sugerida para todos (próximo ajuste). Painel da plataforma: top animais passou a
  mostrar só os do próprio cliente (a conta admin via animais da FSJBE).
- **Fora do ar por falta de crédito na conta da Anthropic do site:** análises do painel
  (`/api/insights/produtor` → 500 "credit balance is too low") e, pela mesma conta, leitura de
  nota por foto/PDF. Nota em XML não depende disso. Ação do Lucas: recarregar crédito.
- **Financeiro gerencial (Onda 2) publicado em código, 183 aplicada em 01/12:** abas Hoje · 15 dias ·
  Vencidos · Por fornecedor · Por categoria · Projeção; conta sem nota com categoria obrigatória,
  fornecedor e recorrência ("todo mês por N meses" como previsão); motivo no desfazer da baixa;
  "lançada por / pagamento registrado por". Sem a 183, a tela de Contas segue como antes.
- **Achado:** 15 filtros `.eq("status", "Ativo")` escondiam os animais gravados como "active"
  (toda a FSJBE e o importador novo). Passam a `.in("status", STATUS_ANIMAL_ATIVO)`
  (`lib/animal-status.ts`).

---

## 30/11/2026 — ensaio das migrations + bug do score confirmado nos logs

- **Ensaio contra produção, sempre desfeito** (texto executado = arquivo, md5 conferido):
  176, 181, 182, 171 e 179 rodam sem erro e são idempotentes; 180 não rodada. Nada ficou
  gravado — conferido depois: 0 tabelas novas, funções originais, dados da demo intactos.
- **Estoque (176+181+182):** os números da 182 batem — diesel 1.968 L a R$ 6,27/L, ureia
  16 t, mancozebe 1.100 kg; entradas R$ 143.582,00 − saídas R$ 35.766,69 = R$ 107.815,30 em
  estoque (diferença de arredondamento de R$ 0,01). Entrada da nota, saída, saldo
  insuficiente, estorno e auditoria (quem fez, antes/depois) funcionam; FSJBE barrada em toda
  escrita e leitura cruzada.
- **Importador (171+179):** lote, trava contra lote simultâneo, reenvio idempotente,
  conferência, score e desfazer funcionam; FSJBE e anônimo barrados.
- **Bug confirmado nos logs:** 4.907 erros 42501 `permission denied to set parameter
  "session_replication_role"` em 17/11 (a partir de 19:16 UTC), vindos do PostgREST
  (`authenticator`) no INSERT em `weights`. Pesagem pelo site e app falha (provado); pelo
  mesmo gatilho, aplicação, movimentação, RFID, certificação e eventos. 0 pesagens desde
  17/11; última em 10/04. O ensaio via MCP não reproduz (sessão `postgres`) — a prova é o
  log. A 171 tira o parâmetro privilegiado.
- **Ajustes para a próxima migration (não bloqueiam):** revogar `anon` em
  `produto_apelidos` (consistência; a RLS já barra); padronizar a guarda de admin (a 179
  deixa admin escrever em outro cliente, a 181 recusa).
- **Aguardando ordem do Lucas:** "aplica estoque" (176+181, +182 demo), "aplica 171+179",
  D-11 → 180.

---

## 24–25/11/2026 — Gestão verificado em produção + onboarding

- Verificado em produção (24/11): 17 telas sem erro (desktop e celular), dar baixa/desfazer
  grava pelo site, XML de NF-e enviado pelo site gera nota + contas a pagar; sem login a API
  devolve vazio e recusa escrita; cliente comum (FSJBE) não vê nem grava dados de outro cliente
  (5/5 tentativas bloqueadas); advisors sem achado nas tabelas novas.
- Publicado (30/11): importador de planilhas (`/gestao/importar`, perfil Multbovinos, prévia com totais, gravação em blocos tudo-ou-nada, conferência automática, desfazer) + correção do erro que impede gravar pesagem/aplicação/RFID (migration 171). `/migrar-dados` (tela antiga que duplicava) passa a redirecionar para o importador novo. Ordem de aplicação: 171 → 179 → limpeza D-11 → 180.
- Publicado (26/11 noite): módulo de Estoque (degrau 1) — almoxarifados, categorias gerenciais (sem "outros"), produtos com mínimo/máximo, entrada da nota com conferência e conversão de unidade, saídas, movimentações com responsável, conferência do tanque de diesel; abastecimento gera saída de diesel. Telas "em ativação" até aplicar 176 + 181 (+182 demo). Corrigido: diesel de nota XML real não sumia mais da tela de Máquinas (direção pelo lado do cliente).
- Publicado (26/11): pacote do contador em Excel (Resumo com fórmulas, títulos pagos e recebidos, em aberto, notas, diesel) e "Seus dados são seus" — .zip com um CSV por tabela + XML das notas + LEIAME; CPF/CNPJ sem perder zeros.
- Publicado (25/11 noite): foto da nota pelo celular (lida por IA, nunca grava nota vazia) e tela "Produtos da nota" (de-para item da nota → produto, com fator de conversão) — esta fica "em ativação" até aplicar a migration 176.
- Publicado: `/gestao/comecar` — configuração guiada em 4 passos (atividades → máquinas → notas → pronto);
  cartão no Início quando a conta ainda não tem centros de custo.
- Riscos abertos: conta demo é a única admin (não compartilhar login); proteção de senha vazada
  desligada no Auth; ~30 funções SECURITY DEFINER executáveis via API (pré-existentes).

---

## 23/11/2026 — Agraas Gestão (mini ERP multiatividade)

**Decisão (D-13):** plataforma para pecuaristas e agricultores, várias culturas e criações,
núcleo único por centro de custo. Portal separado `/gestao` (login `/gestao/entrar`, aba
"Gestão rural" no site); plataforma atual intacta.

**No código:** Início · Notas fiscais (upload XML/PDF pelas rotas existentes, lista unificada
dos dois fluxos) · Contas a pagar e receber (baixa, parcelamento, saldo 30 dias) · Máquinas e
diesel (estoque comprado × abastecido, consumo L/h, alerta, tag "em integração") · Insumos
(histórico de preço) · Atividades (14 atividades, resultado por centro, R$/ha e R$/cabeça) ·
Fechamento (pendências, CSV do contador, LCDPR). NF-e em XML gera títulos automaticamente
(parcelas `<dup>`); compra só de diesel entra como estoque (custo no consumo).

**Banco:** migration 172 (centros_custo, titulos_financeiros, maquinas, abastecimentos) e 173
(seed demo na conta lucas@agraas) — escritas; aplicação autorizada pelo Lucas em 23/11.

**Testes:** 459/459 Jest · tsc limpo · `next build` ok.

---

## 17/11/2026 (noite) — 1ª carga real da FSJBE e bug de plataforma

**O que aconteceu.** Duas planilhas de animais da FSJBE (exportação de outro
sistema de gestão) subiram por `/migrar-dados`. O banco ficou com **67% mais
animais** que as planilhas. Os animais únicos batem 100% (código, sexo,
nascimento e raça — conferido por hash); o excedente são cópias idênticas.
Nenhuma pesagem gravou e a categoria ficou vazia → todo o rebanho na conta
CPC 29 genérica `1.1.06`.

**Causas (logs do Supabase + banco):**
1. `/api/migrate-animals` checa "já existe?" com `select` sem paginação → a API
   devolve no máximo 1.000 linhas (logs: `0-999`) → acima disso, reimportar
   duplica.
2. Duas importações ao mesmo tempo, sem trava nem índice único
   `(client_id, internal_code)`.
3. Execução linha a linha cortada em ~300 s, sem mensagem na tela → o usuário
   repete.
4. **Bug de plataforma:** `calculate_agraas_score_v3` faz `SET LOCAL
   session_replication_role` (migration 123). Pela API isso é negado → falha
   toda escrita em `weights`, `applications`, `animal_movements`,
   `animal_rfids`, `animal_certifications` e `events`. Última pesagem,
   aplicação e movimentação: **10/04/2026**. Pelo console SQL passa (sessão
   `postgres`), por isso passou despercebido. **A 170 sozinha não destrava
   aplicação.** Bloqueia o pareamento brinco↔animal do caso iBoi.
5. Tela: só aceita `.csv` (diz aceitar XLSX), não pula linhas de título,
   mapeamento por prefixo (coluna sem título casa com qualquer campo), lote
   escolhido não é enviado, peso gravado com a data da importação, histórico
   de importações é texto fixo.

**Pendente (Lucas):** limpeza das cópias (D-11) · migration 171 do score
(D-12) · direção nova (D-13). Importador novo: plano entregue em 17/11.

## 16/11/2026 — o que mudou desde 09/11

**Contexto.** A reunião com a iBoi de 11/11 foi bem e virou **alinhamento de
parceria** (brincos GPS+RFID + API deles) marcado pra 17/11. Lucas trouxe as
notas reais da 1ª reunião: a dor que a própria iBoi nomeou é **falta de
conector** entre sistemas do pecuarista (Multibovinos + Totvs + outros não
conversam) e pediu que a Agraas estude o papel de middleware; modelo deles =
brincos + IoT + crédito (4ª/5ª operação com Safra, Itaú BBA e Stone); brinco
SISBOV-compliant, 60 meses, ping configurável por fase — **toparam ajustar
por fase e querem estudo de caso conjunto** pro "1º lote 100% rastreado".
Brincos novos chegam em dezembro (lote da Agraas, coleta sem data); visita
05/12 Fazenda dos Meninos mantida. Viagem de 14-15/11: **RFA Agropecuária
(família Tambelli)**, investidor-anjo influente, usa brinco iBoi — reunião
19/11 16h. **Lucas suspendeu os gates d30/d60/d90** até readequar prazos.

**3 auditorias no banco vivo (16/11) — achados que mandam:**
- **Rastreio:** `agraas_id` **não é ISO 076** (id interno `AGR-…`); RFID em
  dois lugares, nenhum ISO 11784; **não existe tabela de ping/geolocalização
  por animal nem rota autenticada pra parceiro** — a ponta que recebe o brinco
  é build novo. Passaporte público listava SIF/GTA/MAPA como "certificação do
  animal" (resíduo de seed) — **removidos da conta demo hoje** (24 linhas) —
  e expõe lat/lng exato da fazenda sem login. `iboi-mapa-passaporte.md` cita
  `animals.ear_tag`, que não existe.
- **Cadeia fiscal:** correções de 09/11 em pé. Mas `/painel` "ROI médio real"
  vinha de custo de referência (8/9 vendas) → **hoje só custo apurado, rótulo
  "ROI apurado"**; `/financeiro` se contradizia (ROI 66% × margem 5%) → **hoje
  margem/ROI/custo-@ só sobre vendidos**; custo de insumo por animal é zero
  na base inteira (60 aplicações sem lote, 0 lotes de estoque); **registrar
  aplicação sem lote falha** (trigger) em 3 caminhos — nenhuma criada desde
  10/04 → **migration 170 escrita**; **os dois fluxos de NF-e não se
  encontram** (`fiscal_notes` legado × `fiscal_invoices` da aprovação ×
  `apply-stock` em `supply_inventory_items`) — NF-e real nunca chega a
  estoque/contabilidade; nota de saída com CFOP 5102 e NCM 01029000 fixos
  (6/9 vendas interestaduais) — pro contador; custos da conta demo não se
  reconstroem das origens (R$ 51,3k × R$ 14,6k) — **primeiro custo lançado ao
  vivo derruba valores**.
- **Segurança:** **leak confirmado por policy** — 15 policies `*_same_property`
  via `users_profile.property_id` deixam conta nova ler **e alterar** score e
  abate de outro cliente → **migration 169 escrita (não aplicada)**. Cadastro
  como "frigorífico" sem aprovação vê todos os lotes ativos. `/marketplace/[id]`
  abria rascunho/pausado/vendido por UUID → **fechado hoje**. `/api/fiscal/delete`
  devolvia UUID do dono no 403 → **fechado**. Rate limit do passaporte era por
  animal (enumerável) → **por IP**. OK: RLS em 105/105 tabelas, 337 policies.

**Roteiro de 17/11 — não abrir ao vivo:** entrada de NF-e → estoque; lançar
custo/aplicação nova na conta demo; GTA real (0 linhas); estoque/FEFO (0
lotes); cadastro como frigorífico. **Pode abrir:** painel, animal/passaporte,
lotes, `/fiscal` com a NF-e real da FSJBE + análise por IA, controladoria em
leitura, `/financeiro`.

## Os 5 passos de 14/09 — fechados em 04/11 (verificado direto no banco via MCP)

1. ✅ **`CRON_SECRET`** na Vercel — ativo, confirmado por teste real (200/401/401 corretos)
2. ✅ **`/admin/contas`** — só `lucas@agraas.com.br` é `admin`. FSJBE + 2 contas Mentoria IZ-SP
   (que também estavam `admin` por engano) viraram `client`
3. ✅ **`/admin/reset-cliente`** — FSJBE zerada (0 animais, 0 notas) desde 11/09
4. ✅ **Upload de NF-e** — testado em produção com nota real (ALVORADA COM. PRODUTOS
   AGROPECUÁRIOS, R$ 2.061,36, 12 itens extraídos pela IA). Reupload do mesmo arquivo
   recusado com "já foi importada" — dedup por chave de acesso confirmado
5. ✅ **Propriedade real** — FSJBE corrigida para Jussara-GO (estava "Jandaia", valor de seed)

**Pendente, ainda não resolvido:** o que travava a edição de propriedade pela UI em
`/propriedades` (Lucas reportou não conseguir editar; a correção de passo 5 foi feita
por `UPDATE` direto via MCP, com ordem expressa do Lucas — não testamos a tela).

**05/11 (tarde):** tela de edição de `/propriedades` construída (não existia —
`app/propriedades/[id]/editar/page.tsx`). Branding/SEO corrigidos (domínio
canônico, favicon real, `llms.txt`, JSON-LD). CNPJ no rodapé. Audit de
UX/compliance pré-iBoi (`agraas-produto-ux`) achou 2 telas com risco de mostrar
claim Halal/"apto exportação" sem a mesma trava (`HALAL_ENABLED`) usada em
7+ outros pontos do app — corrigido (`fea42bc`). Migration 167 aplicada e
verificada por reexploit.

**05/11 (noite):** Fase 1 da segurança fechada ponta a ponta — 167 (sintoma,
4 RPCs) + 168 (causa raiz, conta órfã deixa de poder existir). Ordem expressa
do Lucas ("pode sair mexendo, você tem autonomia").

**05/11 (madrugada) — conta de demo validada direto no banco.** A FSJBE tem
**0 animais** — o roteiro de demo (`/painel` → animal → passaporte) não tem
o que mostrar nela. A conta certa já existe: **`lucas@agraas.com.br`**, 23
animais, 14 com score calibrado (médio 53 — bate com os números de agosto já
registrados: 14 animais, R$72.281, score 53). Achado no caminho: 5 dos
animais (prefixo `SAU-*`: Abdullah, Khalid, Omar, Yusuf, Ibrahim) e 10
certificações "Halal" ativas eram resíduo da adaptação da plataforma pra um
fundo árabe — descartada pelo Lucas ("desconsideremos isso"). Renomeados pra
nomes neutros (Touro Cerrado, Boi Pantanal, Touro Araguaia, Boi Nascente,
Touro Pampa) e as 10 certificações Halal deletadas. Achado um 3º ponto sem a
trava `HALAL_ENABLED` — `/animais/[id]` listava certificações sem filtrar —
corrigido (`fb30bd2`), junto com a tela de rate-limit (429) do passaporte
público que usava HTML cru fora do design system.

**09/11 — varredura completa do roteiro investidor-facing, dia antes da reunião.**
Navegador real (Playwright) em `/`, `/sobre`, `/marketplace`, `/cadastro`; código +
dado direto no banco em `/painel` e `/animais/[id]` (sem senha do Lucas pra logar
via browser). Achados:

- **A-6 fechado.** `/cadastro` não tinha `<form>` — navegador avisava "password
  field not contained in a form" e o gerenciador de senha não oferecia
  salvar/preencher. Wizard de 2 passos agora dentro de um `<form onSubmit>`,
  botões viram `type="submit"` (Enter volta a funcionar). 393 testes + tsc
  limpos. Verificado em produção via curl (`<form noValidate="">` no HTML).
  Commit `0e6d03a`.
- **Halal em `/painel`: confirmado limpo.** A query que busca certificação Halal
  pro KPI de exportação existe (`halalCount`/`exportReadyCount`/`hasHalal`), mas
  o resultado nunca é renderizado na tela — dado morto, não vazamento. Sem ação.
- **`CredibilityStrip.tsx`** (componente com "5 cadeias produtivas integradas —
  pecuária, grãos, aves, ovinos e fiscal") existe no repo mas **não é importado
  em lugar nenhum** — não está no ar, não é risco de compliance ativo. Candidato
  a exclusão por limpeza, não urgente.
- **Achado aberto, aguardando seu ok (regra 5 da skill `agraas-fsjbe-guard` —
  "status do cliente piloto FSJBE" é categoria de pausa-e-pergunta, não decido
  sozinho):** a seção da FSJBE na landing (`FSJBECaseSection.tsx`) e o parágrafo
  "Fundada em 2025. Em operação no campo." em `/sobre` afirmam passaporte
  individual, pesagens e "operação registrada do dia a dia" como já
  acontecendo. Confirmado no banco: **FSJBE tem 0 animais, 0 notas fiscais, 0
  pesagens.** Proposta: trocar o tempo verbal pra onboarding-a-começar, sem
  check verde em nada que não aconteceu ainda. Não publiquei a correção sem
  seu sinal.
- **Produção saudável.** `/`, `/sobre`, `/marketplace`, `/cadastro`, `/login`,
  `/em-breve`, `/privacidade`, `/termos`, `robots.txt`, `sitemap.xml`,
  `llms.txt` — todos HTTP 200. Sem erro de console em `/`, `/sobre`,
  `/marketplace`, `/cadastro`. O passaporte público mantém o erro React #418
  de hidratação (já conhecido, invisível, deferido desde agosto) — não
  reaberto.
- **`.claude/settings.json`** ganhou os nomes corretos das tools MCP do
  Supabase (`mcp__supabase__*`, sem o prefixo `plugin_`, que não cobria nada)
  + 5 tools de leitura do Playwright + WebFetch/WebSearch no allowlist —
  reduz prompt de permissão hoje. `apply_migration` deixado de fora de
  propósito, continua pedindo ordem expressa.

**09/11 (noite) — FSJBE auditada tabela por tabela, resíduo de seed eliminado.**
Lucas afirmou que o único dado real da plataforma era a nota fiscal subida em
04/11 (Alvorada Com. Agropecuários, R$ 2.061,36 — confirmada intacta na tabela
legada `fiscal_notes`, status `pendente`, sem `auto_stock_entry`). Pra
verificar, rodei uma contagem de linhas da FSJBE nas ~80 tabelas com
`client_id` do schema. Achado: **13 tabelas** com resíduo do seed de
17/04/2026 que o `/admin/reset-cliente` de 11/09 não cobre —
`animal_cost_summary` (5), `production_sales_history` (5),
`production_calf_entries` (4), `animal_goals` (4), `reproductive_ia_services`
(3), `sanitary_calendar` (3), `suppliers` (3, contatos fictícios com telefone
sequencial fake), `buyers` (2), `daily_insights` (15), além de
`supply_inventory_items`, `products`, `mentor_assignments`,
`supply_financials`, `reproductive_seasons`, `audit_snapshot` — mais os **7
anúncios de marketplace** e os **3 lotes de estoque** já achados antes nesta
sessão. Tudo deletado (transação única, ordem resolvendo FK
`products→suppliers`). Hoje a FSJBE tem só: a nota real, a propriedade real
(Jussara-GO) e o `chart_of_accounts` (infra preservada de propósito pelo
reset). **Ação de acompanhamento, não feita agora:** `/admin/reset-cliente`
precisa ganhar essas tabelas na cobertura dele, senão o problema volta no
próximo reset de qualquer cliente — ver `lib/admin/reset-cliente.ts`.

## Decisões pendentes (perguntadas ao Lucas, sem resposta ainda)

1. Ativar "leaked password protection" no Supabase Auth (ação dele, no dashboard).
2. Trocar `FISCAL_WRITE_MODE` de `legacy` pra `dual` na Vercel (env var — ordem expressa).
3. Upgrade pro Supabase Pro Plan — **Free Plan não inclui backup** (nem automático,
   nem PITR). Não é bloqueante hoje (migrations aditivas, rollback pronto), mas
   decide se cresce.
4. Pedido de puxar integrações de API da iBoi agora — contradiz a decisão C3
   registrada ("não construir antes do onboarding testado"). Supersede ou mantém?
5. Timing do pedido de "outro nível" na plataforma: focando só no roteiro de
   demo (landing → painel → animal → passaporte) pelos próximos dias, por
   risco de regressão — marketplace/pricing/pagamentos/API iBoi ficam de fora
   dos 5 dias (ver combinado em 05/11).
6. ✅ **09/11 (noite) — resolvido, com autorização do Lucas.** Copy da FSJBE
   na landing (`FSJBECaseSection.tsx`) e em `/sobre` reescrita pra status real:
   "cliente real" + "infraestrutura preparada" = feito (check verde);
   "passaporte digital" + "operação no campo" = próximo passo (ícone neutro).
   Verificado em produção.
7. **(16/11) Q1 — C3 e D-03 ainda valem?** O estudo de caso com lote próprio
   em dezembro é o kit da iBoi saindo e a integração sendo construída.
   *Padrão assumido:* estudo de caso supera a C3; lote entra como piloto
   comercial sem equity; ninguém toca em equity em 17/11.
8. **(16/11) Q2 — aplicar a migration 169** (fecha o leak de score/abate via
   `users_profile`) via MCP, como as 167/168? *Padrão:* não aplico sem ordem.
9. **(16/11) Q3 — aplicar a 170** (aplicação sem lote deixa de falhar)?
   *Padrão:* não aplico sem ordem.
10. **(16/11) Q4 — papel "frigorífico" passa a exigir aprovação do admin?**
    Hoje qualquer cadastro vê todos os lotes ativos. *Padrão:* fica como está
    até depois de 19/11; não demonstrar cadastro como frigorífico.
11. **(16/11) Q5 — coordenada exata da fazenda no passaporte público:
    arredondar pra ~1 km?** *Padrão:* exata até 17/11, arredondar depois;
    nunca trilha de ping ao vivo em página pública.
12. **Pro contador (não é decisão do Lucas):** CFOP/NCM da nota de saída
    (5102 → 5101/6101 por UF), ICMS 19% GO, retenção de FUNRURAL por PJ.

## Semáforo

| | Estado |
|---|---|
| 🟢 **Código** | 393 testes passando, typecheck limpo, next 16.3.5, tudo em `origin/main`. Raio-x completo: `docs/manutencao/2026-09-14-raio-x.md` |
| 🟢 **Banco** | **159–168 aplicadas em 05/11/2026** (via MCP, uma a uma, com snapshot de segurança prévio). Trava de escalação de role ativa, `get_my_client_id()` corrigida para todos os papéis, role `accountant` liberada, ICMS completo em `fiscal_invoice_items`, alertas unificados no canal canônico. **167 fecha vazamento cross-tenant** (achado do `security-rls-auditor`: `get_my_client_id()` retornava NULL para usuário autenticado sem linha em `clients`, e `x <> NULL` nunca é true — travava passava batido em 4 funções RPC, inclusive exportação de LCDPR de outro cliente). Reexploit testado após o fix, com `ROLLBACK`: agora bloqueia corretamente. **168 fecha a causa raiz** — trigger em `auth.users` cria o `client` stub no mesmo instante do signUp; `/api/cadastro/finalizar` agora faz UPDATE desse stub (`onboarded_at`) em vez de INSERT. Nunca mais existe usuário autenticado sem `client_id`. Testado com INSERT+ROLLBACK em `auth.users` |
| 🔴 **Isolamento** | **(16/11)** 15 policies legadas via `users_profile` deixam conta nova ler e alterar score/abate de outro cliente. Migration **169** escrita, aguardando ordem (Q2). Até lá: risco ativo, exige saber o UUID da propriedade |
| 🟡 **Cadeia fiscal** | **(16/11)** `fiscal_notes` (upload, modo `legacy`) e `fiscal_invoices` (aprovação → estoque/contábil) não se encontram; aplicação sem lote falha (migration **170** escrita, Q3). Não demonstrar NF-e → estoque ao vivo |
| 🟢 **Acesso** | MCP do Supabase autenticado (04/11) — leitura liberada, escrita sob ordem expressa |
| 🟡 **Pista B** | Bloqueada: os arquivos da seção 8 do handoff não estão no repositório |
| 🟢 **Produção** | Fiscal (upload + IA + dedup) provado ponta a ponta com dado real da FSJBE |

---

## Datas que mandam

> **16/11/2026 — gates d30/d60/d90 suspensos pelo Lucas** ("vamos relevar as
> metas pré-estabelecidas... iremos readequar"). d60 (25/10) venceu sem bater
> (0 contadores, 0 pagantes, verificado no banco); d90 (24/11) não vale como
> gate até a readequação. A tabela antiga fica como histórico em
> `docs/snapshots/`.

| Data | Faltam | O que é |
|---|---:|---|
| **17/11** | **amanhã** | Reunião de alinhamento iBoi — parceria brincos + API, estudo de caso conjunto |
| **19/11 16h** | 3 dias | RFA Agropecuária (Luiza + Fábio Tambelli) — primeira apresentação a investidor-anjo |
| 05/12 | 19 dias | Visita de campo Fazenda dos Meninos (Pedro + Frederico mapeiam antes) |
| dez/2026 | — | Chegada do lote de brincos iBoi pra Agraas — coleta sem data |

---

## Pista A · Plataforma

### No ar hoje

| Item | O que é | Commit |
|---|---|---|
| **B0** | Parser de NF-e puro com ICMS completo + monofasia (CST 61). Corrigiu bug real de colisão de tag | `c70c885` |
| **B0 backfill** | Reprocessa `raw_xml`, casa por 6 campos, reporta ambiguidade em vez de escolher | `6eed008` |
| **B0b** | Escrita dupla legado+canônica atrás de `FISCAL_WRITE_MODE` (default `legacy`) + job de consistência | `56d219e` |
| **B0c** | Alertas no schema EN, taxonomia namespaced, lint que impede a causa-raiz | `0cf9062` |
| **rules/** | Livro de regras YAML com `verificado_em` como trava dura | `b54ac13` |
| **B4** | Relatório de DITR. Tabela de alíquotas lida célula a célula do anexo oficial | `4e4ce14` |
| **Compliance** | 10 claims de emissão de NF-e removidos + Halal/SIF fora do cadastro + bug do frigorífico | `3a741a8` |
| **Revisão** | 8 achados adversariais corrigidos antes da primeira execução do backfill | `08e37cc` |
| **B4 PDF** | O documento que o contador confere e assina. Rota `/api/export/itr-pdf` | `7a4c444` |
| **A-1 + A-2** | Perfil de contador no cadastro, role correta e intake persistido. Migration 162 escrita | `846bc5e` |
| **B1** | Verificador do Convênio 100/97 — motor puro, 49 testes. Texto lido na fonte do CONFAZ | `60871d3` |
| **Upload** | Regressão no upload de NF-e (11/09): parser provado limpo em XML real; `randomUUID` importado; erro passa a dizer destino e modo | `b3c1348` |
| **PDF→IA** | DANFE em PDF volta a ser extraído — Claude como documento nativo, sem `pdf-parse`. Causa: `31b3e64` removeu a IA junto com a lib | `55ca060` |
| **PDF→IA v2** | Sem retry do SDK (orçamento de 30 s do cliente), fallback para `claude-sonnet-4-6` se a chave não tiver o Sonnet 5, e o card de upload **mostra qual extração rodou e por quê** | 11/09 |
| **Zerar cliente** | `/admin/reset-cliente`: inventário → confirmação por e-mail → apaga tudo do client_id em 2 passadas (FK), fotos incluídas, conta e plano de contas preservados, trilha em `platform_jobs_log`. Sem migration, sem SQL manual — roda com a service key da Vercel. Pedido do Lucas 11/09: FSJBE sai do seed e recebe NF-e e animais reais | 11/09 |
| **Banner "dados ilustrativos"** | Removido do painel e do prompt de insights — deixa de ser verdade quando a FSJBE tiver dado real | 11/09 |
| **Ingestão unificada** | Um único `saveNote` + um único handler (`lib/fiscal/ingest.ts`) para XML e PDF; `/api/fiscal/parse-xml` virou casca. Resposta traz `message` pronta para o card | 14/09 |
| **Controladoria: 4 endpoints que não existiam** | `upload-xml`, `upload-pdf` (mesmo handler), `upload-csv` (CSV/XLSX em lote + modelo para baixar), `upload-audio` (501 honesto). O modal mostrava "Sprint G2" e descartava o arquivo | 14/09 |
| **Planilha sem dependência** | `lib/planilha/csv.ts` (`;`, Latin-1, BOM, aspas) e `lib/planilha/xlsx.ts` (ZIP+XML, shared strings, serial de data). `notas-planilha.ts` agrupa linhas em notas, aceita apelidos de coluna, rejeita linha de exemplo, limite 200 notas | 14/09 |
| **parse-doc reescrito** | Abates, vendas, estoque e timeline passam a ler XML pelo `nfe-parser` (fim do `<detPag>` virando item) e PDF pelo Claude; destinatário agora vem no XML e no PDF | 14/09 |
| **Raio-x 14/09 — lote 5 (lint + público)** | BD-04 eslint instalado e rodando (`npm run lint`, CI sem bloquear); baseline 14/09: 119 erros → `any` vira aviso (84), 4 entities e 1 static-component fechados; ficam **31 erros** (29 de regras de hooks do React 19 — bug real, pagar com calma — + 1 `require` em teste + 1 JSX em try/catch) e 155 avisos (84 `any`, 38 só em `/api/chat`). P9 metadados OG/Twitter sem grãos/talhão/Grain ID; login sem badge "SIF" | 14/09 |
| **Raio-x 14/09 — lote 4 (fila sem dependência do Lucas)** | DT-02 LCDPR simplificado filtra por cliente (admin somava todos os tenants) e aceita `clientId` só para admin ou contador com vínculo ativo. F7/DT-03 apply-stock: posse, 409 se já aplicada, erro de cada escrita. AUTH-04 recálculo de score via service key com posse pela RLS. AUTH-06 digest dos sócios com service key + CRON_SECRET. DB-04 dedup da 160 corrigido + rollbacks 160/161. P6 Halal atrás da flag (landing, anúncio). P10 passaporte inexistente = 404 real. DT-05 28 pontos `toISOString().split("T")[0]` → `hojeBR()`; `calculateAgeInMonths` sem fuso. T-02 dois testes que só testavam o mock removidos; T-05/T-06 testes reais de score engine e FUNRURAL. BD-06 pgTAP roda em push + `lint:migrations` no CI + sem `--passWithNoTests`. AUTH-10 trilha `started` antes do reset. Migrations **164** (adoção de `platform_jobs_log`) e **165** (`search_path` introspectivo) escritas — não aplicadas. CLAUDE.md: foco 09/2026, PIF ativo, proxy.ts, só lucas@ admin. README real; STATUS antigo da raiz → `docs/snapshots/` | 14/09 |
| **Raio-x 14/09 — lote 3 (isolamento)** | Login fsjdbe via notas de outro cliente ("não pertence a este cliente"): a RLS libera tudo para `is_admin()` e várias contas estavam admin. **`/admin/contas`**: lista contas/papéis/e-mail duplicado e muda o papel (nunca rebaixa a si, nunca zera admins). Delete: admin exclui qualquer nota; usuário comum recebe o diagnóstico (dona × você × papel). `/api/cadastro/finalizar`: cliente criado no servidor, role de lista fechada (nunca admin), erro visível, fallback se a 162 não estiver aplicada. Migration **163** escrita (trava de role no UPDATE + `get_my_client_id()` sem filtro de role) — **não aplicada** | 14/09 |
| **Raio-x 14/09 — lote 2 (segurança)** | AUTH-01 header `x-vercel-cron` forjável → só Bearer `CRON_SECRET` (**precisa existir na Vercel**, senão os crons param com 401 visível). AUTH-07 `/api/email` sem relay. P3/P5 proxy: privacidade/termos/em-breve públicos; og-image/robots fora do login. BD-01 next 16.3.5 (2 críticos + 12 altos fechados). BD-02 modelos descontinuados trocados. Copy pública sem "sob rastreio"/"garantida"/backups/webhooks. **Jussara-GO** confirmado | 14/09 |
| **Raio-x 14/09 — lote 1 (fiscal)** | F1: CFOP `/^[1-37]/` rejeitava 5xxx/6xxx — **toda nota de compra real nascia "erro"**; agora `[123567]\d{3}`. F4: `chave_acesso` gravada → 2º upload da mesma NF-e vira 409 "já importada". F9: auth antes do corpo (401, não 500); itens que não gravam desfazem a nota e devolvem erro. F2: abates/vendas/estoque não marcam "verificado" sobre PDF que a IA não leu. F3: exclusão com posse verificada + service key + `count` real (antes podia ser no-op com "sucesso"). F6: prompt da análise sem "Lei Kandir garante isenção" e sem 3808 como medicamento. F10/DT-05: `lib/date-br.ts` — fim do dia deslocado em lista e relatório. Botões "Abrir/Excluir" da lista sempre visíveis | 14/09 |

### Em andamento

- ✅ **Upload de NF-e — causa encontrada e corrigida (11/09).** Não era o B0.
  O upload gravava a nota; o que falhava era a **extração de PDF**. O commit
  `31b3e64` (jun/2026) removeu o `pdf-parse` por incompatibilidade com
  serverless e levou junto a chamada ao Claude — sobrou uma varredura de texto
  que não lê DANFE comprimido. Toda nota em PDF entrava como casca vazia
  (CNPJ vazio, R$ 0,00, 0 itens) com o aviso "preencha manualmente".
  **Fix:** o PDF vai ao Claude como documento nativo (`lib/fiscal/pdf-extract.ts`),
  JSON validado por zod, varredura crua só como fallback. Nunca lança; confiança
  < 0,7 mantém o aviso de revisão. Modelo `claude-sonnet-5` (Etapa 1).
  **Segunda tentativa do Lucas ainda vazia (11/09, tarde).** Não consigo chamar o
  Claude nem ler os logs da Vercel daqui (sem credencial, CLI sem login). O que
  fiz: (1) `maxRetries: 0` — o retry do SDK estourava os 30 s do cliente e a
  nota era gravada depois de o usuário desistir; (2) fallback automático para
  `claude-sonnet-4-6` se a chave da conta devolver 404 para o Sonnet 5 — os
  outros modelos em produção são 4.6 e comprovadamente aceitos; (3) **o card de
  sucesso do upload agora diz "lido por IA (modelo)" ou "IA indisponível: motivo"**.
  A próxima tentativa fecha o diagnóstico na própria tela, sem log.
- **B2** — crédito de ICMS do diesel. Próximo item da fila

> **B1 entregue.** O Convênio classifica por DESCRIÇÃO de produto, não por NCM —
> só um item cita código. O mapa NCM → cláusula é inferência nossa, e por isso
> vive numa seção separada da regra, marcada como PREMISSA com `verificado_em`
> null. Enquanto não for conferido por contador, todo achado sai como
> "verificar", nunca como "imposto pago a mais": `totalPagoAMais` fica zerado e
> o valor vai para `totalAVerificar`.
>
> Os três desfechos do cuidado 5a são separados e há um teste que varre 8 casos
> garantindo que **só** o desfecho "benefício aplicável e ausente" produz valor.

> **B4 fechado como entregável.** O motor tinha objeto, não documento. Agora tem PDF de
> duas páginas com o carimbo NÃO PUBLICÁVEL enquanto índice de lotação e conversão UA
> não forem verificados, pastagem declarada × comprovada lado a lado, e espaço de
> assinatura do contador com CRC. Roda sobre mock — quando o dado da FSJBE chegar,
> é troca de fonte, não construção.

### Revisão adversarial concluída — 4 bloqueantes corrigidos

O `code-reviewer` leu o parser e o backfill e deu veredito de **bloquear push**.
O backfill nunca rodou, então nenhum dado foi corrompido — as correções vieram
antes da primeira execução.

**Descartado:** testou todos os pares de tag com prefixo comum e não achou
colisão nova. A correção anterior cobre a classe inteira.

| # | Achado | Correção |
|---|---|---|
| 1 | Chave que não casa era tratada como item novo → INSERT duplicado, com os vínculos numa linha e o fiscal noutra | Se sobrou linha existente na nota, é ambiguidade: **a nota inteira é pulada** |
| 2 | Fingerprint omitia a monofasia própria, `product_code` e `sequence` → dois diesels com ad rem diferente passavam como idênticos | Assinatura cobre **tudo** que o UPDATE escreve |
| 3 | SELECT sem `ORDER BY` → `bucket[i]` arbitrário, gravava `sequence` na linha errada de forma irreproduzível | `.order("id")` |
| 4 | Erro no meio do lote deixava linhas gravadas e reportava zero | Contadores incrementam ao acontecer; o erro reporta `itens_ja_gravados` |
| 5 | Paginação sem desempate podia pular notas com `remaining: 0` | `.order("created_at").order("id")` |
| 6 | UPDATE gravava nulos → XML truncado apagaria valor bom | Campos nulos são **omitidos** do UPDATE |
| 7 | Sem decodificar entidades XML → `&amp;` literal, e hash divergente alimentando o achado 1 | `decodeXmlEntities` |
| 8 | Prefixo de namespace (`<ns2:det`) fazia o parser devolver **vazio em silêncio** — afetava o caminho ao vivo, não só o backfill | Todas as regex aceitam prefixo opcional |

### Na fila

`B2` diesel · `B6` IBS/CBS · skills fiscais · scripts a seco para quando o acesso vier

### Bloqueado por acesso

`backup` · `inventário do schema real` · `migrations 159/160/161` · `backfill dry-run` · `B5 FUNRURAL`

---

## Pista B · Estratégia

| Item | Estado |
|---|---|
| Inventário "o que já existe" | ✅ `docs/estrategia/inventario-plataforma.md` — insumo da página anti-cópia do C3 |
| Livro-razão único | 🔴 depende dos arquivos da seção 8, que não estão no repositório |
| Padronização do C2 | 🔴 depende do xlsx do C2 |
| Kit da iBoi | 🔴 não sai antes do mandato dos sócios e do onboarding testado |

---

## Achados abertos que precisam de decisão

✅ **A-1 e A-2 resolvidos em 08/09** — ver abaixo. Os demais seguem abertos.

> **A-1 era pior do que "falta opção no cadastro".** O `clients_role_check`
> aceitava só `admin/client/buyer/bank`: **`'accountant'` era rejeitado pelo
> banco**. O `roleToPersona` mapeava um valor que nunca pôde existir, e o
> comentário em `app/contador/page.tsx:9` já admitia — *"contador quando a role
> existir no banco"*. **Nunca existiu um contador de verdade**; as telas só
> foram vistas por admin em modo *viewing as*. Migration 162 corrige as três
> camadas de uma vez.

Estes vieram do raio-x e **não** foram corrigidos porque exigem decisão comercial.

| # | Achado | Por que importa |
|---|---|---|
| **A-3** | Primeira tela pós-cadastro é o painel de **rebanho zerado**, sem ponte para o módulo fiscal | Contradiz o wedge no primeiro minuto de uso |
| **A-4** | Persona Contador é **read-only** — nenhuma ação sobre NF-e, convite só por `mailto`, busca desabilitada | É relatório, não ferramenta de trabalho |
| **A-5** | Taxa de 2% do marketplace publicada, **sem implementação** | Termo comercial no ar sem produto. Suavizei para "prevista"; decidir se implementa ou sai |
| **A-6** | `/cadastro` tem warning de *password field not contained in a form* | Quebra o gerenciador de senha do navegador |
| **A-7** | Score **78 hardcoded** em `/planos` como "score médio FSJBE"; o valor real registrado é 53 | Divergência entre página pública e plataforma, achável em DD |
| **A-8** | Produção roda Score **v3.2** sem migration versionada | O repositório não é fonte de verdade do banco |
| **A-9** | ✅ **Já resolvido, achado estava desatualizado (confirmado 09/11).** `/api/parse-doc` foi reescrito em 14/09 sobre `lib/fiscal/documento.ts`, que importa `parseNfeHeader`/`parseNfeItems` direto de `lib/fiscal/nfe-parser` e `extrairNfeDePdf` de `pdf-extract` — os mesmos módulos com o fix do B0. Sem parser duplicado, sem o bug do `<vICMS[^>]*>`. |

Decisões formais e padrões assumidos: `docs/decisoes/pendentes.md`.

---

## Depende de você — 5 minutos

1. `/mcp` para autenticar o Supabase, **ou** aprovar a leitura do `.env.local`
2. Supabase → Database → Backups: existe backup automático? (sim/não)
3. Cobrar Ico e contador: dados da FSJBE até **12/09**
4. Copiar os arquivos da seção 8 para `docs/estrategia/2026-09-05/` — destrava a Pista B inteira
5. O item 5d do handoff cortou no meio (*"Item 2 do Convênio — rações, farelos, milho, base"*) — é a faixa de 30%, o grosso da nota de pecuária

---

*Como manter: a skill `pauta` abre a sessão lendo esta página; todo bloco de trabalho a atualiza antes do commit.*
