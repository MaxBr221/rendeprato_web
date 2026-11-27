# FRONT-003: Filtros Clínicos Ampliados e Perfil Padrão

**Status:** resolved

## Problem Statement

Pessoas com objetivos de controle de sódio, controle de açúcar/índice glicêmico ou múltiplas restrições combinadas hoje encontram apenas sete restrições básicas em lista plana no formulário de simulação da **Cesta Semanal**. Além disso:

1. Ainda não existem filtros claros para **baixo sódio** (`alto_sodio`), **sem açúcar adicionado** (`acucar_adicionado`) e **controle glicêmico** (`alto_indice_glicemico`) alinhados ao contrato do backend (`BACK-002`), nem aviso educativo reforçando que esses filtros têm caráter apenas de planejamento alimentar e não substituem nutricionista.
2. As restrições combinadas selecionadas no planejador não filtram os alimentos exibidos na aba **Catálogo**.
3. Quando o usuário fecha uma compra ou limpa seus ajustes, precisa reconfigurar orçamento, objetivo, meta proteica e cada **Restrição Alimentar** manualmente porque ainda não existe um **Perfil Padrão** salvo com contrato preparado para futura sincronização na conta autenticada (`BACK-003` / `FRONT-001`).

## Solution

Evoluir o formulário de simulação, o catálogo e a camada de preferências do RendePrato para oferecer: (a) filtros separados entre **Restrições alimentares** e **Preferências nutricionais educativas** alinhados às tags do backend com aviso educativo explícito, (b) filtragem combinada sincronizada opcionalmente no **Catálogo** via `?excludedTags=` com fallback defensivo por `restrictionTags`, e (c) salvamento e restauração de um **Perfil Padrão** local por meio de uma porta desacoplada pronta para conectar a `GET/PUT /api/v1/users/me` quando o login JWT (`FRONT-001` / `BACK-003`) estiver disponível.

## User Stories

1. Como pessoa buscando reduzir sódio nas compras, quero selecionar claramente o filtro para evitar alimentos com alto teor de sódio (`alto_sodio`) no formulário da **Cesta Semanal**, para que conservas, pães salgados e itens ricos em sódio sejam excluídos da simulação.
2. Como pessoa buscando controle de açúcar e índice glicêmico, quero selecionar claramente os filtros contra açúcar adicionado (`acucar_adicionado`) e carboidratos de alto índice glicêmico (`alto_indice_glicemico`), para priorizar alimentos integrais e fibrosos sem precisar adivinhar rótulos.
3. Como usuário combinando múltiplas necessidades (por exemplo, sem lactose, baixo sódio e sem açúcar adicionado), quero visualizar separadamente as **Restrições alimentares** e as **Preferências nutricionais educativas**, acompanhando facilmente quantos filtros estão combinados e podendo limpar todos em 1 toque.
4. Como pessoa usando filtros nutricionais ligados a condições de saúde, quero ver uma nota educativa clara junto aos filtros explicando que eles apoiam apenas o planejamento econômico e alimentar e não substituem acompanhamento de nutricionista.
5. Como usuário que ativou restrições combinadas rigorosas (ex.: 4 ou mais filtros simultâneos), quero receber um alerta preventivo no formulário informando que a combinação reduz bastante as opções disponíveis do catálogo antes mesmo de simular.
6. Como usuário navegando na aba **Catálogo**, quero poder ativar/desativar a aplicação das minhas restrições ativas ("Aplicar meus filtros") na listagem de alimentos, consultando o backend via `?excludedTags=` e vendo os rótulos legíveis de todas as tags nos cartões, sem exibir itens incompatíveis mesmo antes de o backend atualizar o endpoint.
7. Como usuário que já definiu sua rotina semanal (orçamento, objetivo, meta proteica e restrições combinadas), quero salvar essas escolhas como meu **Perfil Padrão** em 1 clique e receber confirmação visual clara de que ele está salvo no aparelho e preparado para sincronizar no futuro login.
8. Como usuário retornando ao aplicativo sem uma **Cesta Semanal** ativa no mercado, quero que o formulário de simulação já abra pré-preenchido com o meu **Perfil Padrão** salvo.
9. Como usuário com uma **Cesta Semanal** em andamento no **Modo Mercado**, quero que minha cesta e checklist em andamento continuem preservados na abertura do app, sem serem apagados nem sobrescritos pelo **Perfil Padrão**, podendo clicar em "Restaurar perfil padrão" na aba **Simular** quando quiser voltar às minhas preferências base.
10. Como usuário que não quer mais manter preferências fixas salvas, quero poder remover/limpar meu **Perfil Padrão** salvo.

## Implementation Decisions

- **Vocabulário de Restrição Alimentar alinhado ao `BACK-002`**:
  - Manter as 7 restrições clássicas (`lactose`, `gluten`, `carne`, `ovo`, `peixe`, `amendoim`, `leite`) no grupo **Restrições alimentares**.
  - Adicionar as 3 tags nutricionais educativas (`alto_sodio`, `acucar_adicionado`, `alto_indice_glicemico`) no grupo **Preferências nutricionais educativas**, exibindo rótulos amigáveis ao consumidor (como *Baixo sódio*, *Sem açúcar adicionado* e *Controle glicêmico*) tanto nos botões de filtro quanto nos rótulos de tags dos cartões do catálogo.
  - Exibir junto ao segundo grupo a nota educativa permanente de que os filtros apoiam planejamento econômico/alimentar e não substituem acompanhamento de nutricionista.
  - Exibir resumo claro da contagem de filtros ativos, botão de limpeza rápida e aviso preventivo não bloqueante quando houver combinação ampla (4 ou mais filtros selecionados).
- **Integração com o Catálogo (`?excludedTags=` + resiliência)**:
  - Estender a operação de listagem do cliente HTTP e seu hook de consulta para aceitar `excludedTags` opcionais, serializando `excludedTags` como parâmetro de query combinável com `category` quando presentes (e incluindo as tags na chave de cache da query).
  - Na aba **Catálogo**, exibir um controle claro para aplicar os filtros combinados selecionados no planejador (ativo automaticamente quando houver ao menos 1 **Restrição Alimentar** selecionada, podendo ser alternado livremente pelo usuário na própria aba).
  - Aplicar filtragem complementar em memória comparando `restrictionTags` do item recebido com os `excludedTags` ativos, garantindo consistência imediata caso o servidor conectado ainda não tenha publicado o suporte a `?excludedTags=` do `BACK-002`.
- **Porta Desacoplada de Perfil Padrão (`UserPreferencesPort`)**:
  - Definir uma interface/porta explícita para carregar e salvar o **Perfil Padrão** (orçamento semanal, objetivo, meta proteica opcional e lista de cada **Restrição Alimentar**), acompanhada de adaptador local resiliente a falhas de `localStorage` ou JSON inválido.
  - Quando a aplicação inicia **sem** uma **Cesta Semanal** salva, os campos iniciais do formulário hidratam a partir do **Perfil Padrão** persistido (caso exista). Quando há **Cesta Semanal** ativa, a cesta e a abertura direta no **Modo Mercado** são preservadas.
  - O formulário expõe ações para **Salvar como perfil padrão**, **Restaurar perfil padrão** (visível quando há um perfil salvo cujos valores diferem do formulário atual) e **Remover perfil padrão**, informando de modo transparente que o salvamento atual ocorre no aparelho e ficará pronto para sincronização com a conta autenticada (`FRONT-001` / `BACK-003`).

## Testing Decisions

- **O que define um bom teste**: verificar apenas comportamento observável pelo usuário (seleção de filtros, avisos educativos, payloads e queries enviados à API, filtragem exibida no catálogo e restauração do **Perfil Padrão** entre sessões) através das fronteiras públicas, sem acoplar a detalhes internos de estado.
- **Seam 1 — Integração de UI na Aplicação Completa**:
  - Renderizar a aplicação completa com provedor de dados e simular `fetch` e `localStorage`, cobrindo: seleção combinada nos dois grupos (`lactose` + `alto_sodio` + `acucar_adicionado` + `alto_indice_glicemico`), exibição da nota educativa e alerta de combinação ampla, envio de `excludedTags` na simulação, filtragem combinada na aba **Catálogo** (incluindo fallback local caso a API retorne item incompatível), salvamento/restauração/remoção do **Perfil Padrão** e preservação de **Cesta Semanal** ativa no **Modo Mercado**.
- **Seam 2 — Fronteira HTTP e Adaptador de Perfil Padrão**:
  - Validar no cliente HTTP que `listFoods` serializa corretamente `category` e `excludedTags` combinados (ou omite quando vazios), mantendo tratamento RFC 7807 `ProblemDetail`.
  - Validar que a porta/adaptador local de **Perfil Padrão** valida estritamente o esquema salvo, ignora entradas inválidas e persiste/remove corretamente.

## Out of Scope

- Telas de login, cadastro, recuperação de senha, sessão JWT e chamadas HTTP reais para `GET/PUT /api/v1/users/me` (`FRONT-001` / `BACK-003`).
- Alterações no repositório backend (`rendeprato-api`).
- Prescrição clínica individualizada ou cálculo de carga glicêmica por refeição.

## Further Notes

- As tags `alto_sodio`, `acucar_adicionado` e `alto_indice_glicemico` seguem exatamente a especificação de `BACK-002` no repositório `rendeprato-api` para integração imediata assim que a migration `V5` e o filtro em `GET /api/v1/foods` estiverem ativos no backend.
