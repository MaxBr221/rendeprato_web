# 03: Drawer unificado "Histórico & Meus Preços" (Minhas Semanas e Preços do Bairro)

**What to build:** Construir o painel/Drawer unificado **"Histórico & Meus Preços"** acessível do cabeçalho (`Minha conta` / atalho) e dos atalhos em `BasketSummary` e `SavePricesControl`, preservando estritamente as 3 abas móveis principais (`Simular`, `Mercado`, `Catálogo`), alternando entre **Minhas Semanas** (listar histórico sob demanda, inspecionar detalhes, **Abrir no Modo Mercado**, **Duplicar compra da semana** com checklist zerado e confirmação caso exista cesta local não salva, e excluir plano) e **Meus Preços do Bairro** (listar/editar/remover item individual/limpar todos os preços personalizados, com convite claro para **Visitante** entrar e sincronizar).

**Blocked by:** 02: Salvar semana na conta, vínculo ativo, checklist sincronizado e concluir/reabrir

**Status:** resolved

- [x] Painel unificado exibe abas internas **Minhas Semanas** e **Meus Preços do Bairro**, preservando estritamente 3 botões na navegação desktop e barra móvel inferior (`Simular`, `Mercado`, `Catálogo`).
- [x] Em **Minhas Semanas**, lista planos anteriores (`GET /api/v1/plans`), abre prévia detalhada (`GET /api/v1/plans/{planId}`), suporta **"Abrir no Modo Mercado"**, **"Duplicar compra da semana"** (criando nova semana ativa com checkboxes zerados via `duplicate`, ativando na aba `Mercado` após confirmar caso haja cesta local não salva) e excluir plano (`DELETE /api/v1/plans/{planId}`).
- [x] Em **Meus Preços do Bairro**, exibe nome, unidade, preço de referência vs. preço do bairro de cada alimento personalizado, permite editar valor, excluir item único (`DELETE /{foodId}`) ou limpar todos (`DELETE`), e convida **Visitante** a entrar para sincronizar na conta.
- [x] Estados de carregamento, vazio, offline/`5xx` recuperável e ações rápidas funcionam com acessibilidade e botões ergonômicos para uso em tela móvel.
