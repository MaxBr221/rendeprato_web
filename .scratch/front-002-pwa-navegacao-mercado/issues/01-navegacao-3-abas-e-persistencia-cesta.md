# 01: Navegação em 3 Abas e Persistência Local da Cesta Semanal

**What to build:** Separar a navegação móvel (barra inferior fixa com altura mínima ergonômica e respeito à área segura do aparelho) e desktop em três destinos independentes (`Simular`, `Mercado` e `Catálogo`), persistir localmente a **Cesta Semanal** ativa (resultado, parâmetros da simulação e **Preços de Prateleira**), abrir diretamente na aba `Mercado` quando já houver uma **Cesta Semanal** salva (ou em `Simular` com estado vazio orientativo na aba `Mercado` quando não houver), exibir na aba `Mercado` o contador de itens restantes no carrinho e diferenciar uma nova simulação na aba `Simular` (que limpa os itens marcados e navega para `Mercado`) de um recálculo de **Preços de Prateleira** (que preserva os itens marcados presentes na cesta).

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] A barra inferior móvel e a navegação superior expõem as três abas `Simular`, `Mercado` e `Catálogo`, indicando claramente a aba ativa (`aria-current="page"`), exibindo na aba `Mercado` os itens restantes no carrinho e na aba `Catálogo` a contagem de **Preços de Prateleira** personalizados.
- [x] Ao concluir uma nova simulação na aba `Simular`, os itens marcados da compra anterior são limpos, a **Cesta Semanal** e seus parâmetros são persistidos localmente e a visualização muda automaticamente para a aba `Mercado`.
- [x] Ao reabrir a aplicação já existindo uma **Cesta Semanal** persistida localmente, o app hidrata a cesta e abre diretamente na aba `Mercado` (mostrando o resumo da semana, o aviso educativo, atalho para nova simulação e a lista do **Modo Mercado**).
- [x] Ao abrir a aba `Mercado` sem nenhuma **Cesta Semanal** ativa, exibe-se um estado vazio amigável com ação de 1 toque para ir à aba `Simular`.
- [x] Ao recalcular a **Cesta Semanal** a partir de **Preços de Prateleira** (no **Modo Mercado** ou vindo do `Catálogo`), os itens já marcados que continuam na lista permanecem marcados no carrinho.
