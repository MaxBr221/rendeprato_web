# FRONT-005: Tela/Drawer de Despensa ("O que já tenho em casa")

**Status:** resolved

## Problem Statement

Muitas pessoas que simulam a **Cesta Semanal** no RendePrato já possuem alimentos essenciais em casa — como arroz, feijão, ovos ou temperos — e acabam vendo itens repetidos na lista de compras do **Modo Mercado** ou gastando parte do orçamento simulado em produtos que não precisam comprar. O backend (`BACK-005`) já suporta descontar alimentos disponíveis em casa a custo **R$ 0,00** durante a otimização e sincronizar a **Despensa** por conta autenticada, mas o aplicativo web ainda não oferece interface nem integração para registrar e gerenciar esses itens.

## Solution

Disponibilizar a experiência completa de **Despensa** ("O que já tenho em casa") através de um bloco contextual na aba **Simular**, um atalho rápido no resumo da **Cesta Semanal** e um **Drawer responsivo** que preserva intactas as três abas móveis principais (`Simular`, `Mercado`, `Catálogo`). No Drawer, tanto o **Visitante** quanto o **Usuário** podem buscar alimentos do catálogo, marcar itens com um toque (iniciando com 1 unidade comprável em gramas), ajustar com precisão entre `1g` e `50.000g`, limpar itens e simular imediatamente enviando `pantryItems`, visualizando no resumo da semana tudo o que foi aproveitado a custo **R$ 0,00** sem misturar no checklist do **Modo Mercado**. Para **Usuário** autenticado, a **Despensa** sincroniza automaticamente com os endpoints `/api/v1/users/me/pantry` (`GET`, `PUT`, `DELETE`).

## User Stories

1. Como **Visitante** ou **Usuário** na aba **Simular**, quero visualizar um card claro da **Despensa** mostrando quantos alimentos já tenho em casa e um botão **"O que já tenho em casa"** para abrir o Drawer sem precisar sair da tela ou adicionar mais uma aba no rodapé móvel.
2. Como pessoa no supermercado ou após revisar a **Cesta Semanal**, quero acessar um atalho no resumo da semana para abrir o Drawer de **Despensa**, ajustar o que já tenho em casa e mandar recalcular imediatamente.
3. Como usuário dentro do Drawer de **Despensa**, quero buscar alimentos por nome ou filtrar por categoria nutricional para encontrar rapidamente arroz, proteínas, feijão ou itens da geladeira.
4. Como usuário marcando o que já tenho em casa no celular, quero adicionar um alimento em um único toque já com uma quantidade inicial prática equivalente a 1 unidade do catálogo (`unitGrams`, exibindo o rótulo e o peso em gramas), podendo ajustar rapidamente com botões de `-` / `+` por unidade ou digitando diretamente qualquer quantidade entre `1g` e `50.000g`.
5. Como usuário com **Restrição Alimentar** ativa na simulação (ex.: `Sem lactose`, `Sem glúten`, `Baixo sódio`), quero que a seleção para adicionar novos itens no Drawer exiba apenas alimentos compatíveis com minhas restrições e, caso eu já tenha um item salvo na **Despensa** bloqueado por um filtro recém-ligado, quero ver um aviso claro informando que ele ficará pausado nesta simulação (sem apagá-lo caso eu desligue o filtro depois).
6. Como usuário que informou valores inválidos na gramatura de um item (`< 1` ou `> 50.000g`), quero visualizar validação clara alinhada aos limites da API sem enviar requisição inválida.
7. Como usuário que deseja remover um item específico ou zerar tudo de uma vez, quero botões claros para remover um item da **Despensa** e **"Limpar despensa"** em um clique.
8. Como usuário que acabou de ajustar sua **Despensa**, quero tocar em **"Simular com esta despensa"** dentro do Drawer para recalcular a **Cesta Semanal** imediatamente enviando `pantryItems` explícito na simulação.
9. Como usuário vendo o resultado da **Cesta Semanal**, quero visualizar no resumo um bloco específico **"Aproveitado da sua Despensa (R$ 0,00)"** listando os itens usados da casa, suas gramas e o aporte nutricional economizado (proteína e calorias), enquanto o **Modo Mercado** lista apenas o que precisa realmente ser comprado nos corredores.
10. Como **Visitante** testando o aplicativo sem conta, quero que minha **Despensa** fique salva localmente no aparelho (sobrevivendo a recarregamentos) e que um aviso discreto no Drawer me convide a entrar ou criar conta caso queira sincronizar entre aparelhos, preservando os itens já marcados ao autenticar.
11. Como **Usuário** autenticado entrando no app ou fazendo login após montar uma **Despensa** local, quero que o sistema busque `GET /api/v1/users/me/pantry`: se a conta já possuir itens no servidor, hidratar a interface sem apagar minha **Cesta Semanal** em andamento; se a conta estiver vazia e houver itens locais no aparelho, enviar esses itens via `PUT /api/v1/users/me/pantry`.
12. Como **Usuário** autenticado adicionando, alterando, removendo um item ou limpando a **Despensa**, quero que as alterações reflitam na API (`/api/v1/users/me/pantry`, `DELETE /{foodId}`, `DELETE`) e que eventual falha de conexão exiba aviso transparente mantendo minhas alterações utilizáveis no aparelho.
13. Como usuário diante de falha de rede ao carregar o catálogo dentro do Drawer de **Despensa**, quero ver orientação amigável com opção de tentar conectar novamente sem perder os itens já salvos localmente.

## Implementation Decisions

- **Contratos HTTP e Tipos (`BACK-005`)**:
  - Estender o contrato de simulação (`PlanSimulationRequest` e `PlanSimulationResponse`) com a lista opcional `pantryItems` (`{ foodId, availableGrams }`) no envio e `pantryItemsUsed` (`{ foodId, name, category, availableGrams, totalProteinGrams, totalCalories }`) no retorno, mantendo compatibilidade retroativa com sessões salvas anteriormente sem `pantryItemsUsed`.
  - Definir os tipos alinhados aos DTOs de `UserPantryController`: item salvo na **Despensa** (`foodId`, `foodName`, `category`, `unitLabel`, `unitGrams`, `availableGrams`, `updatedAt`) e requisição em lote (`items` com 1 a 200 itens, `availableGrams` inteiro entre `1` e `50.000`).
  - Expor no cliente HTTP central as rotas autenticadas `listMyPantry` (`GET /api/v1/users/me/pantry`), `upsertMyPantry` (`PUT /api/v1/users/me/pantry`), `deleteMyPantryItem` (`DELETE /api/v1/users/me/pantry/{foodId}`) e `resetMyPantry` (`DELETE /api/v1/users/me/pantry`), utilizando envio autenticado com renovação automática *single-flight*.
- **Persistência Local e Ciclo na Sessão de Planejamento**:
  - Persistir a **Despensa** em `localStorage` no modelo de preferências/sessão local, permitindo restauração imediata ao reabrir o PWA para **Visitante** e **Usuário**.
  - Nas simulações (`POST /api/v1/planner/simulate`), incluir explicitamente `pantryItems` mapeando os itens ativos da **Despensa** (ou `[]` quando vazia), garantindo comportamento determinístico entre o que está exibido no Drawer e o cálculo do otimizador na API mesmo quando há alterações locais pendentes ou itens desmarcados.
  - Sincronização com `/api/v1/users/me/pantry`: ao detectar transição para **Sessão Autenticada** (`userId`), consultar `GET /api/v1/users/me/pantry`; se retornar itens, hidratar a lista local (substituindo estado vazio ou mantendo sincronia com a conta); se retornar vazio e houver itens locais no aparelho, sincronizar via `PUT /api/v1/users/me/pantry`. Mutações subsequentes de usuário autenticado disparam upsert em lote, remoção unitária ou reset remoto em segundo plano, registrando aviso amigável na interface caso haja falha de sincronização.
- **Experiência do Drawer e Integração Visual**:
  - Preservar estritamente as três abas de navegação (`Simular`, `Mercado`, `Catálogo`) no cabeçalho e na barra inferior móvel.
  - O Drawer **"O que já tenho em casa"** utiliza papel acessível `dialog` com overlay, cabeçalho fixo com contagem de itens, ação **"Limpar despensa"**, faixa discreta de status local/sincronização (com atalho para abrir o modal de entrada caso **Visitante**), lista de itens atualmente selecionados (destacando itens pausados por **Restrição Alimentar** ativa), busca/filtro por categoria sobre o catálogo elegível para adicionar novos alimentos em 1 toque e botão de ação primária para simular/atualizar a **Cesta Semanal** com a **Despensa**.
  - No resumo da **Cesta Semanal**, quando `pantryItemsUsed` não estiver vazio, exibir cartão dedicado **"Aproveitado da sua Despensa (R$ 0,00)"** listando nomes, gramatura utilizada e contribuição de proteína e calorias, além de botão discreto para editar a **Despensa**; no bloco de **Despensa** dentro do formulário de simulação, exibir contagem de itens selecionados e atalho para abrir o Drawer.

## Testing Decisions

- **Princípio**: validar comportamento observável nos limites públicos da aplicação e da camada HTTP, sem acoplar a detalhes internos de estado ou subcomponentes privados.
- **Seam 1 — Aplicação completa (`<App />` com `fetch` e `localStorage` simulados)**:
  - Cobrir abertura do Drawer **"O que já tenho em casa"** a partir do formulário e do resumo da semana, busca e filtro por categoria, marcação em 1 toque com quantidade padrão (`unitGrams`), ajuste via botões `- / +` e campo direto em gramas (incluindo validação de `1..50.000`), tratamento de itens em conflito com **Restrição Alimentar**, envio de `pantryItems` em `POST /api/v1/planner/simulate`, renderização de `pantryItemsUsed` em `BasketSummary` sem duplicar no **Modo Mercado**, persistência local do **Visitante**, limpeza em lote e fluxo completo de sincronização autenticado (`GET`, `PUT`, `DELETE /{foodId}`, `DELETE`) com tratamento amigável de falha de rede.
- **Seam 2 — Fronteira HTTP `rendePratoApi` (`fetch` simulado)**:
  - Cobrir rotas autenticadas `listMyPantry`, `upsertMyPantry`, `deleteMyPantryItem`, `resetMyPantry` (incluindo envio de `Authorization: Bearer`, renovação em `401` e resposta `204`) e serialização de `pantryItems` / `pantryItemsUsed` em `simulatePlan`.

## Out of Scope

- Leitura automática de despensa por foto ou código de barras (`FRONT-008` / módulos futuros).
- Baixa automática de itens da despensa após finalizar compras no **Modo Mercado** (pertence ao ciclo de histórico/execução pós-compra).
- Alteração manual de gramatura de compra dentro dos corredores de compras além dos **Preços de Prateleira** e **Troca Econômica** existentes.

## Further Notes

- As definições e alertas educativos de **Restrição Alimentar** e planejamento alimentar continuam seguindo o vocabulário canônico do `GLOSSARY.md` (incluindo o novo termo **Despensa**).
