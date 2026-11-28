# 03: Desfazer Troca Econômica, economia acumulada no resumo e limpeza no recálculo

**What to build:** Registrar histórico reversível de cada **Troca Econômica** aplicada na sessão da **Cesta Semanal**, oferecer botão **"Desfazer troca"** para restaurar exatamente os itens e totais anteriores (inclusive após mesclagem), exibir destaque discreto da economia acumulada no resumo da **Cesta Semanal** e limpar os registros de troca quando uma nova simulação ou recálculo no servidor for executado.

**Blocked by:** 02: Painel comparativo e Troca Econômica em 1 clique no Modo Mercado

**Status:** resolved

- [x] Cada **Troca Econômica** grava um snapshot reversível na sessão persistida da **Cesta Semanal**, mantendo compatibilidade com sessões antigas salvas sem o campo de histórico.
- [x] Itens envolvidos em uma troca exibem ação **"Desfazer troca"** que restaura exatamente o item original, a eventual linha mesclada anterior e os totais da **Cesta Semanal**.
- [x] Quando houver economia acumulada com trocas ativas, o resumo da **Cesta Semanal** destaca o valor total economizado em Reais nessa compra.
- [x] Executar recálculo no servidor por **Preços de Prateleira** ou iniciar nova simulação substitui a **Cesta Semanal** e limpa o histórico anterior de trocas sem deixar resíduos.
