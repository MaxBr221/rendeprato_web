# 02: Drawer "O que já tenho em casa", gestão local e desconto na simulação

**What to build:** Implementar o fluxo de **Despensa** local (`Visitante` e `Usuário`) com card de resumo e botão **"O que já tenho em casa"** na aba **Simular**, atalho de acesso no resumo da **Cesta Semanal**, Drawer acessível (`role="dialog"`) com busca e filtro por categoria respeitando cada **Restrição Alimentar**, adição rápida em 1 toque (iniciando em `unitGrams`), ajuste `- / +` ou valor direto entre `1g` e `50.000g`, aviso caso item salvo colida com restrição ativa, limpeza em lote (**"Limpar despensa"**), envio de `pantryItems` na simulação e bloco **"Aproveitado da sua Despensa (R$ 0,00)"** no resumo sem misturar no **Modo Mercado**.

**Blocked by:** 01: Contratos `BACK-005` e cliente HTTP autenticado da Despensa

**Status:** resolved

- [x] Card de **Despensa** na aba **Simular** exibe contagem de itens ativos e abre o Drawer **"O que já tenho em casa"**, mantendo estritamente as 3 abas móveis (`Simular`, `Mercado`, `Catálogo`).
- [x] Drawer permite buscar/filtrar alimentos elegíveis por categoria, exibe erro amigável caso `/api/v1/foods` falhe offline e oculta alimentos incompatíveis com **Restrição Alimentar** ao adicionar (alertando se houver item salvo pausado por filtro ativo).
- [x] Marcar um alimento adiciona com `unitGrams` padrão; usuário pode ajustar com `- / +`, digitar gramatura válida entre `1` e `50.000g` (com mensagem de erro para valores fora da faixa), remover item ou clicar em **"Limpar despensa"**.
- [x] Simular (pelo formulário ou por **"Simular com esta despensa"** no Drawer) envia `pantryItems` para `/api/v1/planner/simulate`; o resumo da semana exibe **"Aproveitado da sua Despensa (R$ 0,00)"** com gramas, proteína e calorias usadas, além de atalho para reabrir o Drawer.
- [x] Itens e sessão da **Despensa** sobrevivem ao recarregamento em `localStorage` mantendo compatibilidade retroativa com sessões antigas.
