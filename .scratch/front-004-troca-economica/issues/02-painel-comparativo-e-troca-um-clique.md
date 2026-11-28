# 02: Painel comparativo e Troca Econômica em 1 clique no Modo Mercado

**What to build:** Permitir que, dentro de cada item da **Cesta Semanal** no **Modo Mercado**, a pessoa acione o botão **"Trocar por opção mais barata"** (isolado do toque de marcação no carrinho), visualize até três alternativas equivalentes com economia em `R$`/`%` e variação nutricional antes/depois (proteína e calorias), confirme a **Troca Econômica** em um clique atualizando a **Cesta Semanal** ativa (incluindo mesclagem quando o substituto já existir na lista) e persista o estado resultante no aparelho.

**Blocked by:** 01: Contrato de Troca Econômica (`BACK-006`) e fallback determinístico sobre o catálogo

**Status:** resolved

- [x] Cada item no **Modo Mercado** exibe o botão secundário **"Trocar por opção mais barata"** ao lado do controle de **Preço de Prateleira**, sem interferir no checkbox de uma mão da linha.
- [x] Abrir a comparação fecha eventual painel de outro item e exibe carregamento, erro amigável com tentativa de recarga quando offline, mensagem informativa se o item já for a opção mais econômica ou até três cards comparativos com quantidade sugerida, economia em Reais/percentual e variação de proteína e calorias (incluindo alerta discreto caso haja redução relevante de proteína).
- [x] As opções exibidas respeitam as tags de **Restrição Alimentar** e consideram os **Preços de Prateleira** ativos na sessão.
- [x] Clicar para confirmar uma alternativa aplica a **Troca Econômica** em um clique na **Cesta Semanal** ativa: substitui o item (ou mescla quantidades e totais caso o substituto já conste em outra linha), recalcula `estimatedTotalBrl`, `remainingBudgetBrl`, `estimatedDailyProteinGrams`, `estimatedDailyCalories` e subtotais por **Setor do Mercado**.
- [x] O alimento resultante da troca fica desmarcado no checklist do carrinho e a **Cesta Semanal** atualizada sobrevive ao recarregamento da página via `localStorage`.
