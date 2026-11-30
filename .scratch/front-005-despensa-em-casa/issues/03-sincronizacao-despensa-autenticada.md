# 03: Sincronização da Despensa com `/api/v1/users/me/pantry` e fluxo Visitante -> Conta

**What to build:** Conectar o ciclo de **Sessão Autenticada** à **Despensa**, hidratando os itens salvos no servidor via `GET /api/v1/users/me/pantry` no login/abertura (ou enviando a **Despensa** local do **Visitante** em lote via `PUT /api/v1/users/me/pantry` se a conta ainda estiver vazia no servidor), sincronizando adições, edições de gramas, remoções unitárias (`DELETE /{foodId}`) e limpeza total (`DELETE /api/v1/users/me/pantry`) com tratamento transparente em caso de falha offline, além de convite discreto no Drawer para **Visitante** entrar e sincronizar.

**Blocked by:** 02: Drawer "O que já tenho em casa", gestão local e desconto na simulação

**Status:** resolved

- [x] Ao entrar ou iniciar com **Sessão Autenticada**, consulta `GET /api/v1/users/me/pantry`; se servidor tiver itens, hidrata a **Despensa** local preservando qualquer **Cesta Semanal** ativa no **Modo Mercado**.
- [x] Se a conta autenticada retornar despensa vazia no servidor e o **Visitante** já tiver marcado itens localmente, sobe esses itens automaticamente via `PUT /api/v1/users/me/pantry`.
- [x] Alterações autenticadas no Drawer disparam sincronização remota correspondente (`PUT /api/v1/users/me/pantry`, `DELETE /{foodId}` ou `DELETE /api/v1/users/me/pantry`) sem travar o uso local em caso de erro transitório (exibindo feedback honesto se falhar).
- [x] No Drawer para **Visitante**, exibe aviso discreto de que a **Despensa** está salva neste aparelho com atalho contextual para entrar ou criar conta (`AuthModal`).
