# 01: Contrato `BACK-008` e gerador determinístico do Cardápio Semanal & Roteiro de Marmitas

**What to build:** Disponibilizar os contratos tipados de `BACK-008` (`WeeklyMealPlanRequest` e `WeeklyMealPlanResponse`) e `rendePratoApi.generateWeeklyMealPlan` na camada HTTP central (`POST /api/v1/planner/meal-plan`), retornando diretamente quando a API responder `200 OK` e acionando um gerador determinístico sobre os alimentos reais da **Cesta Semanal** e **Despensa** em respostas `404`/`405`/`501`, garantindo respeito absoluto a cada **Restrição Alimentar** ativa e propagando erros de rede/`5xx`.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Contratos cobrem `WeeklyMealPlanRequest`, `WeeklyMealPlanResponse`, `MealDayPlan`, `MealSlot`, `PrepBatchPlan`, `MealIngredientRef` (com origem `'CESTA' | 'DESPENSA'`), além de nota educativa.
- [x] `rendePratoApi.generateWeeklyMealPlan` retorna resposta da API diretamente quando `POST /api/v1/planner/meal-plan` retorna `200 OK`.
- [x] Respostas `404`, `405` ou `501` acionam fallback determinístico produzindo 7 dias (`Segunda` a `Domingo`) com refeições distribuídas e blocos práticos de marmita com rendimento e passos curtos usando apenas alimentos presentes em `shoppingList` + `pantryItemsUsed`.
- [x] O fallback determinístico nunca inclui ingredientes nem sugestões de tempero/preparo incompatíveis com `excludedTags` ativas (como lactose/leite, glúten, carne, ovo, peixe, alto sódio ou açúcar adicionado).
- [x] Falhas de rede ou HTTP `5xx` são propagadas como `ApiError` sem retornar plano vazio ou falso.
