# 02: Catálogo Filtrável por Restrições Combinadas (`?excludedTags=` + Fallback)

**What to build:** Estender o cliente HTTP e os hooks de consulta do catálogo para enviar `?excludedTags=` combinável com `?category=` em `GET /api/v1/foods`, adicionar na aba **Catálogo** um toggle "Aplicar meus filtros" ligado às restrições selecionadas pelo usuário (com filtragem complementar local por `restrictionTags` para manter consistência imediata mesmo antes da atualização do backend `BACK-002`) e exibir rótulos legíveis para as tags clínicas nos cartões de alimentos.

**Blocked by:** 01: Filtros Clínicos Educativos e Restrições Combinadas no Simulador

**Status:** resolved

- [x] `listFoods` serializa `?excludedTags=` junto com `?category=` quando tags são informadas e omite o parâmetro quando vazias.
- [x] Quando há restrições selecionadas, a aba **Catálogo** aplica os filtros por padrão (com toggle "Aplicar meus filtros" para ligar/desligar rapidamente) e consulta o endpoint com `?excludedTags=`.
- [x] Mesmo que a resposta da API ainda traga alimentos contendo uma tag excluída, o catálogo oculta esses itens em memória e exibe os rótulos legíveis das tags educativas (`Alto sódio`, `Açúcar adicionado`, `Alto índice glicêmico`) nos cartões visíveis.
