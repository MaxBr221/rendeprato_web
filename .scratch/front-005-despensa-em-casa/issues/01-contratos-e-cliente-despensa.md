# 01: Contratos `BACK-005` e cliente HTTP autenticado da Despensa

**What to build:** Disponibilizar na camada de tipos e cliente HTTP central os contratos de **Despensa** já expostos pelo backend (`BACK-005`): envio opcional de `pantryItems` e leitura de `pantryItemsUsed` em `POST /api/v1/planner/simulate`, além das operações autenticadas `listMyPantry` (`GET /api/v1/users/me/pantry`), `upsertMyPantry` (`PUT /api/v1/users/me/pantry`), `deleteMyPantryItem` (`DELETE /api/v1/users/me/pantry/{foodId}`) e `resetMyPantry` (`DELETE /api/v1/users/me/pantry`).

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Contratos de requisição/resposta incluem `PantryItemRequest`, `PantryItemUsedResponse`, `UserPantryItemResponse`, `UpsertUserPantryRequest` e campos opcionais `pantryItems` / `pantryItemsUsed` no simulador de **Cesta Semanal**.
- [x] `simulatePlan` serializa `pantryItems` quando informados (inclusive `[]`) e retorna `pantryItemsUsed` preservando compatibilidade com respostas sem esse campo.
- [x] `listMyPantry`, `upsertMyPantry`, `deleteMyPantryItem` e `resetMyPantry` usam envio autenticado (`Authorization: Bearer`), renovação automática *single-flight* em `401` e tratamento correto de `204 No Content`.
