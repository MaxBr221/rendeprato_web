# 01: Contratos BACK-004/007 e sincronização de Meus Preços do Bairro

**What to build:** Definir contratos tipados e cliente HTTP autenticado para os endpoints de preços regionais (`/api/v1/users/me/food-prices`) e planos semanais (`/api/v1/plans`), cobrir toda essa fronteira HTTP em testes e entregar a sincronização completa dos **Preços de Prateleira** do **Visitante** e do **Usuário** autenticado no login (prioridade da nuvem ou upload dos preços locais se a nuvem estiver vazia), edições/remoções e erro recuperável offline/`5xx`.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Contratos tipados de requisição/resposta e métodos HTTP de `BACK-004` (`/api/v1/users/me/food-prices`) e `BACK-007` (`/api/v1/plans`) implementados e validados com `fetch` simulado para sucesso, `ProblemDetail`, `401` e erro de rede.
- [x] Ao entrar em uma **Sessão Autenticada**, preços remotos são hidratados mantendo prioridade da nuvem em conflito; se a nuvem estiver vazia e houver preços locais do **Visitante**, faz upload em lote via `PUT` preservando a **Cesta Semanal** ativa.
- [x] Alterações nos **Preços de Prateleira** no **Modo Mercado** ou catálogo sincronizam com a API quando autenticado, o botão **"Salvar preços na conta"** confirma/reforça a sincronização em nuvem e falhas exibem feedback claro e recuperável.
- [x] Ao sair da conta (`logout`), preços pessoais da conta são limpos da sessão sem afetar fluxos já existentes.
