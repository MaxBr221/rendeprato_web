# 03: Simulação com `promotionalFoodIds`, camada isolada de Ofertas de Encarte e opt-in para Meus Preços do Bairro

**What to build:** Completa o fluxo de ponta a ponta permitindo clicar em **"Simular com estas promoções"** na tabela revisada para disparar `POST /api/v1/planner/simulate` com `promotionalFoodIds` e preços efetivos das **Ofertas de Encarte** em uma camada dedicada da sessão (preservando os **Preços de Prateleira** habituais salvos em `BACK-004`, exceto quando o usuário marcar explicitamente *"Salvar também nos Meus Preços do Bairro"*), exibindo o selo **"Oferta do encarte"** nos itens contemplados no **Modo Mercado**, resumo de promoções ativas no formulário/Mercado com botão para limpar promoções e limpeza completa no logout. Verificado nos Seams 1 e 2.

**Blocked by:** 02: Tabela de revisão editável e vínculo manual de Ofertas de Encarte

**Status:** resolved

- [x] `PlanSimulationRequest` inclui `promotionalFoodIds?: number[]` e envia os IDs revisados na simulação acionada pelo **Leitor de Encarte** e em recálculos subsequentes enquanto houver **Ofertas de Encarte** ativas.
- [x] **Ofertas de Encarte** residem em camada separada da sessão (com persistência local segura na cesta ativa), tendo precedência temporária no cálculo sem apagar nem sobrescrever `customPricesBrl` / `BACK-004` por padrão.
- [x] Checkbox opcional *"Salvar também nos Meus Preços do Bairro"* (desmarcado por padrão) quando marcado antes de confirmar atualiza `customPricesBrl` e sincroniza esses alimentos via `PUT /api/v1/users/me/food-prices`.
- [x] Itens da **Cesta Semanal** cujo `foodId` está nas **Ofertas de Encarte** exibem o selo **"Oferta do encarte"** no **Modo Mercado**, e um banner/atalho no simulador e Mercado permite ver a quantidade de promoções ativas e limpar as ofertas do encarte restaurando os **Preços de Prateleira** anteriores.
- [x] Recálculo no **Modo Mercado** sem erro e troca/saída de conta limpam ou desvinculam conforme regras de **Plano Semanal** (`activePlan = null` ao simular com novas promoções) e zeram `flyerOffers` no logout.
- [x] Cobertura completa nos Seams 1 e 2, seguida de `typecheck`, suíte integral Vitest, build e Code Review (Standards + Spec).
