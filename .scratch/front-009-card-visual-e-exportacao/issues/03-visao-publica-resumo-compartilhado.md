# 03: Tela pública de Resumo Compartilhado (`/?share=<token>` e `/compartilhado/<token>`)

**What to build:** Reconhece `/?share=<shareToken>` (ou `/compartilhado/<shareToken>`) na inicialização do aplicativo e busca o snapshot público (`GET /api/v1/shared/{shareToken}`) sem exigir **Sessão Autenticada** e sem exibir dados pessoais do autor, renderizando a visão pública somente leitura de **Resumo Compartilhado** com **Card Visual** interativo e botão de download em PNG, indicadores de gasto/proteína/calorias, lista de compras organizada por **Setor do Mercado** (sem controles de edição/marcação), **Despensa** usada, **Cardápio Semanal** (quando presente) e aviso educativo, tratando links revogados/inexistentes (`404`) e erros de conexão com tentativa de recarga, além de oferecer o retorno para o simulador limpando o parâmetro de compartilhamento sem apagar eventual cesta ou sessão local. Verificado nos Seams 1 e 2.

**Blocked by:** 02: Integração BACK-011 — Link público revogável, WhatsApp oficial, PDF Blob e atalho no Histórico

**Status:** resolved

- [x] Cliente HTTP consulta `GET /api/v1/shared/{shareToken}` sem exigir autenticação e valida o payload do **Resumo Compartilhado**, preservando `404` semântico e rejeitando payload inválido com `502`.
- [x] Inicialização do app lê `/?share=<token>` e `/compartilhado/<token>` de forma pura, exibindo tela pública dedicada sem exibir botões de conta privada como ação principal e sem expor dados pessoais.
- [x] Tela pública apresenta o **Card Visual** compartilhável com opção de download PNG `1080×1920`, lista agrupada por **Setor do Mercado** em modo somente leitura, itens da **Despensa** usados, **Cardápio Semanal** quando disponível e aviso educativo CFN.
- [x] Links revogados ou inválidos (`404`) mostram aviso claro com ação de ir ao simulador; falhas de rede oferecem recarregamento recuperável (*Tentar novamente*).
- [x] Ação **"Montar minha própria cesta no RendePrato"** limpa o marcador `?share=` da URL via History API e leva à aba `Simular` preservando intactas a **Cesta Semanal** e a **Sessão Autenticada** preexistentes no navegador.
- [x] Cobertura TDD completa nos Seams 1 e 2 (parser/limpeza de URL, contrato HTTP público e renderização/erros/navegação no `<App />`), seguida de `typecheck`, suíte integral Vitest, build e Code Review (Standards + Spec).
