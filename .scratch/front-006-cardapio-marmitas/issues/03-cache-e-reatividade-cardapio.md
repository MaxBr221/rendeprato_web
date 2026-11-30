# 03: Cache persistente por assinatura da cesta e reatividade após trocas

**What to build:** Vincular o **Cardápio Semanal** gerado em cache no `localStorage` a uma assinatura determinística da **Cesta Semanal** + **Despensa** + restrições (mantendo compatibilidade com sessões salvas sem cardápio), evitando refetches redundantes ao recarregar o app e regenerando automaticamente sempre que houver **Troca Econômica**, **"Desfazer troca"**, ajuste na **Despensa** ou novo recálculo de preços.

**Blocked by:** 02: Visão "Cardápio & Marmitas" integrada à Cesta Semanal

**Status:** resolved

- [x] Assinatura determinística reflete `goal`, `excludedTags`, `shoppingList` (`foodId` + `quantity`) e `pantryItemsUsed` (`foodId` + `availableGrams`).
- [x] Recarregar o app com a mesma **Cesta Semanal** restaura o **Cardápio Semanal** salvo no `localStorage` sem repetir chamada à API (inclusive offline).
- [x] Sessões antigas no `localStorage` sem cardápio em cache carregam sem erro.
- [x] Aplicar ou desfazer uma **Troca Econômica**, recalcular por **Preços de Prateleira** ou simular com **Despensa** altera a assinatura e atualiza o **Cardápio Semanal** e o **Roteiro de Marmitas** com os novos ingredientes.
