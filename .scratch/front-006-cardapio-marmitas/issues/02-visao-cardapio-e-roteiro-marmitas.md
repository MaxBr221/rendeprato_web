# 02: Visão "Cardápio & Marmitas" integrada à Cesta Semanal

**What to build:** Expor na tela da **Cesta Semanal** (aba `Mercado`) o alternador segmentado **"Lista de Compras" | "Cardápio & Marmitas"** e atalho no resumo da semana mantendo exatamente as três abas móveis (`Simular`, `Mercado`, `Catálogo`), permitindo alternar entre **"Dia a dia (Seg–Dom)"** e **"Roteiro de Marmitas"**, exibindo refeições, passos práticos, tags de vínculo (**Cesta** vs **Despensa • R$ 0,00**), nota educativa, carregamento e erro recuperável offline com *"Tentar conectar novamente"*.

**Blocked by:** 01: Contrato `BACK-008` e gerador determinístico do Cardápio Semanal & Roteiro de Marmitas

**Status:** resolved

- [x] Cabeçalho e barra inferior móvel permanecem estritamente com as 3 abas (`Simular`, `Mercado`, `Catálogo`).
- [x] Quando existe **Cesta Semanal** ativa, o topo de `Mercado` e o resumo da semana permitem alternar para a visão **"Cardápio & Marmitas"** e voltar para **"Lista de Compras"**.
- [x] Visão exibe alternância entre **"Dia a dia (Seg–Dom)"** (com os 7 dias e refeições do dia) e **"Roteiro de Marmitas"** (lotes de preparo em bloco, rendimento de porções, tempo aproximado e passos curtos), vinculando ingredientes à compra ou **Despensa**.
- [x] Falha offline ou `5xx` na geração exibe `ApiErrorAlert` com botão *"Tentar conectar novamente"* sem apagar a **Cesta Semanal** ativa, e exibe nota educativa transparente.
