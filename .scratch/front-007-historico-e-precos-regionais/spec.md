# FRONT-007: Histórico de Cestas e Meus Preços Regionais

**Status:** resolved

## Problem Statement

Depois de montar uma **Cesta Semanal**, informar seus **Preços de Prateleira** do bairro no mercado ou concluir as compras da semana, o **Usuário** autenticado ainda vê avisos provisórios dizendo que sua semana e seus preços estão salvos apenas no aparelho local. Sem sincronização real com a conta nem um painel para consultar semanas anteriores, ele perde os preços regionais ao trocar de dispositivo e precisa reconstruir ou simular do zero compras semanais que gostaria de repetir.

## Solution

Integrar completamente o frontend aos endpoints autenticados `BACK-004` (`/api/v1/users/me/food-prices`) e `BACK-007` (`/api/v1/plans`), entregando:

1. **Sincronização de Meus Preços do Bairro**: ao entrar em uma **Sessão Autenticada**, os **Preços de Prateleira** salvos na conta são hidratados no aplicativo (priorizando a nuvem sobre valores locais conflitantes, ou enviando os valores do **Visitante** em lote se a nuvem ainda estiver vazia). Edições, remoções individuais ou limpeza total feitas no **Modo Mercado**, no catálogo ou no painel dedicado sincronizam com a API com tratamento recuperável de falhas offline/`5xx`.
2. **Salvamento e Ciclo de Vida de `Plano Semanal`**: ao clicar em **"Salvar semana na conta"**, o **Usuário** grava a **Cesta Semanal** atual via API com título padrão automático (ex.: `"Cesta Hipertrofia — DD/MM"`), mantendo o identificador do **Plano Semanal** ativo vinculado à sessão para sincronizar itens marcados no carrinho (`checked`), marcar compra como **Concluída** ou **Reaberta** (travando edições enquanto concluída) e desvincular com segurança caso aplique **Troca Econômica**, recalcule preços/**Despensa** ou gere nova simulação.
3. **Painel Unificado "Histórico & Meus Preços"**: acessível pelo cabeçalho, pelo resumo da **Cesta Semanal** e pelo atalho de preços salvos — preservando estritamente as 3 abas principais (`Simular`, `Mercado`, `Catálogo`) na navegação desktop e na barra móvel inferior — permitindo alternar entre:
   - **Minhas Semanas**: lista de semanas anteriores com status (`Ativa` ou `Concluída`), gasto estimado e progresso do carrinho; consulta detalhada de itens; **"Abrir no Modo Mercado"**; **"Duplicar compra da semana"** (criando nova semana ativa com checkboxes zerados no servidor e levando diretamente para a aba `Mercado`, pedindo confirmação caso exista uma cesta local não salva na conta); e exclusão de semanas do histórico.
   - **Meus Preços do Bairro**: lista gerenciável dos alimentos com **Preço de Prateleira** personalizado (preço de referência vs. preço do bairro, edição, remoção unitária e limpeza total) com convite transparente para **Visitante** entrar e sincronizar.

## User Stories

1. Como **Visitante** que ajustou alguns **Preços de Prateleira** e depois cria conta ou faz login, quero que meus preços locais sejam enviados para minha conta automaticamente se eu ainda não tiver preços salvos na nuvem, sem perder nenhum dado.
2. Como **Usuário** fazendo login em um novo aparelho, quero que meus **Preços de Prateleira** salvos na nuvem carreguem automaticamente sem sobrescrever minha conta com valores vazios e mantendo prioridade para os dados salvos na nuvem em caso de conflito.
3. Como **Usuário** ajustando valores no supermercado ou no catálogo, quero que meus preços regionais sejam sincronizados com a API (inclusive clicando em **"Salvar preços na conta"**) com retorno claro de erro caso eu esteja sem conexão no corredor.
4. Como **Usuário** visualizando o resumo da semana após simular, quero clicar uma única vez em **"Salvar semana na conta"** para gravar um **Plano Semanal** na nuvem com título amigável automático, vendo o selo **"Salva no histórico"** e um atalho rápido para abrir o histórico.
5. Como **Visitante** clicando em **"Salvar semana na conta"**, quero continuar sendo convidado a entrar ou criar conta e, após concluir a autenticação, manter minha **Cesta Semanal** pronta para salvar ou consultar.
6. Como **Usuário** comprando com um **Plano Semanal** vinculado no **Modo Mercado**, quero que marcar ou desmarcar itens no carrinho sincronize em segundo plano com a API e que eu possa clicar em **"Concluir compra"** ou **"Reabrir semana"** no resumo.
7. Como **Usuário** consultando um **Plano Semanal** já marcado como concluído, quero ver um aviso claro bloqueando alterações acidentais no carrinho até eu clicar em **"Reabrir semana"** ou duplicar a compra.
8. Como **Usuário** que decidiu aplicar uma **Troca Econômica**, recalcular preços/**Despensa** ou simular outra semana enquanto tinha um **Plano Semanal** vinculado, quero que a nova composição se desvincule automaticamente do plano anterior sem corromper o histórico salvo, permitindo salvar a nova versão como outra semana.
9. Como **Usuário** acessando **"Histórico & Meus Preços"**, quero ver minhas semanas anteriores ordenadas das mais recentes às mais antigas com orçamento, gasto estimado, status e progresso de itens comprados, podendo abrir detalhes, reabrir no **Modo Mercado**, duplicar a compra para a semana atual (com confirmação se eu estiver com uma cesta local não salva) ou excluir semanas antigas.
10. Como **Usuário** ou **Visitante** abrindo a aba **"Meus Preços do Bairro"** dentro do painel, quero visualizar lado a lado meu preço do bairro versus o preço de referência de cada alimento, corrigir valores, remover um item específico ou limpar tudo de forma segura.
11. Como **Usuário** no celular dentro do supermercado, quero que a barra inferior continue com estritamente 3 abas principais (`Simular`, `Mercado`, `Catálogo`) para navegação com uma mão sem excesso de abas.

## Implementation Decisions

- **Contratos HTTP (`BACK-004` e `BACK-007`) e Deserialização Tipada**:
  - `BACK-004` (`/api/v1/users/me/food-prices`): endpoints autenticados `GET`, `PUT` (`{ items: [{ foodId, priceBrl }] }`), `DELETE /{foodId}` e `DELETE` em lote, retornando `{ foodId, foodName, unitLabel, defaultPriceBrl, customPriceBrl, updatedAt }[]`.
  - `BACK-007` (`/api/v1/plans`): endpoints autenticados `POST /api/v1/plans`, `GET /api/v1/plans`, `GET /api/v1/plans/{planId}`, `PATCH /api/v1/plans/{planId}/items/{itemId}`, `PATCH /api/v1/plans/{planId}/status` (`ACTIVE` | `COMPLETED`), `POST /api/v1/plans/{planId}/duplicate` e `DELETE /api/v1/plans/{planId}`.
  - Mapeamento bidirecional limpo entre `WeeklyPlanDetailResponse` (`items`, `pantryItemsUsed`, `excludedTags`, `checked`) e `PlanSimulationResponse` + metadados de vínculo (`activePlanId`, `activePlanTitle`, `activePlanStatus`, `planItemIdsByFoodId`) armazenados na sessão persistida no `localStorage` com retrocompatibilidade para sessões antigas sem vínculo de plano.
- **Sincronização Resiliente FIFO de `Meus Preços do Bairro`**:
  - Seguir o padrão já consolidado para **Despensa**: fila sequencial (FIFO) controlada por identidade de **Usuário**, protegida contra condições de corrida durante login e edições concorrentes, limpando preços pessoais da sessão no logout explícito mantendo proteção contra re-renders repetidos.
  - Em `SavePricesControl`, substituir o aviso provisório por feedback real de sincronização em nuvem (sincronizando manualmente sob demanda ou confirmando status em nuvem e exibindo erro recuperável se offline/`5xx`).
- **Vínculo de `Plano Semanal` Ativo e Proteção contra Regressões**:
  - Consultas de histórico (`GET /api/v1/plans`) são carregadas sob demanda ao abrir o painel de histórico (não disparando chamadas extras silenciosas imediatamente após cada login quando o painel está fechado).
  - Ao abrir ou duplicar um **Plano Semanal** quando existir uma **Cesta Semanal** local com composição não salva (`activePlanId === null`), solicitar confirmação rápida antes de substituir a compra ativa.
  - Ao alterar itens estruturais da cesta (**Troca Econômica**, **"Desfazer troca"**, recalcular ou nova simulação), limpar o vínculo de `activePlanId` / `planItemIdsByFoodId` e restaurar a disponibilidade do botão **"Salvar semana na conta"**.
- **UX Integrada sem Quebrar o Fluxo de 3 Abas**:
  - Expor um Drawer/painel unificado **"Histórico & Meus Preços"** com seletor segmentado interno (`Minhas Semanas` | `Meus Preços do Bairro`) acionável por botão discreto no cabeçalho (para **Usuário** autenticado, ou atalho contextual dentro de `Minha conta`, além de links diretos em **"Salva no histórico — Ver histórico"** no resumo da semana e **"Gerenciar meus preços"** nos controles de preço).
  - Barra desktop e barra móvel inferior mantêm estritamente 3 abas (`Simular`, `Mercado`, `Catálogo`).

## Testing Decisions

- **Princípio**: validar comportamento observável externamente nos limites públicos da aplicação e da camada HTTP, evitando acoplamento a implementação interna de hooks ou chaves privadas de armazenamento.
- **Seam 1 — Aplicação completa (`<App />` com `fetch` e `localStorage` simulados)**:
  - Cobrir todo o fluxo observável: hidratação/upload/upsert/remoção/erro recuperável de `Meus Preços do Bairro` (`BACK-004`) como Visitante e Usuário autenticado; salvamento em 1 clique de **Cesta Semanal** em `POST /api/v1/plans`; vínculo ativo de `Plano Semanal` com sync de checkboxes via `PATCH`, alternância **Concluir compra** / **Reabrir semana** com trava enquanto concluído, e desvínculo seguro após **Troca Econômica** / recálculo; painel **"Histórico & Meus Preços"** listando semanas, inspecionando detalhes, abrindo no **Modo Mercado**, duplicando com checklist zerado e confirmação de sobrescrita, e excluindo semana; manutenção estrita de 3 abas móveis e ausência de regressão nos fluxos anteriores.
- **Seam 2 — Fronteira HTTP `rendePratoApi` (`fetch` simulado)**:
  - Cobrir contratos de envio/resposta, status HTTP e propagação de erros `ProblemDetail`/rede para todos os métodos de `/api/v1/users/me/food-prices` (`listMyFoodPrices`, `upsertMyFoodPrices`, `deleteMyFoodPrice`, `resetMyFoodPrices`) e `/api/v1/plans` (`createPlan`, `listPlans`, `getPlan`, `updatePlanMarketItem`, `updatePlanStatus`, `duplicatePlan`, `deletePlan`).

## Out of Scope

- Leitor de encarte com câmera/Gemini (`FRONT-008`).
- Exportação visual/WhatsApp/PDF (`FRONT-009`).
- Fila de sincronização offline automática para edições em túneis/corredores sem sinal com reconciliação tardia (`FRONT-010`).
- Edição avançada de preços por rede de supermercado ou geolocalização por CEP.

## Further Notes

- Utiliza a terminologia canônica de `GLOSSARY.md`, incluindo o novo termo **Plano Semanal** junto a **Cesta Semanal**, **Modo Mercado**, **Preço de Prateleira**, **Visitante**, **Usuário**, **Sessão Autenticada**, **Troca Econômica** e **Despensa**.
