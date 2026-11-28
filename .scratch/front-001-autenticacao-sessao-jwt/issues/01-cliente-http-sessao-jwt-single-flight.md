# 01: Cliente HTTP Autenticado, Sessão JWT Persistente e Refresh Single-Flight

**What to build:** Adicionar contratos TypeScript alinhados ao módulo `auth` (`BACK-003`), módulo de persistência reativa e segura da **Sessão Autenticada** em `localStorage`, endpoints públicos de autenticação (`/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`), endpoints autenticados de perfil (`/users/me` `GET`/`PUT`), injeção automática de `Authorization: Bearer` e renovação de token em fila única (*single-flight*, ADR-0001) preservando a sessão em falhas transitórias de rede e limpando-a quando o Refresh Token for rejeitado pelo servidor.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] A **Sessão Autenticada** (`accessToken`, `refreshToken`, `expiresAtMs`, `user`) é validada, persistida, recuperada e limpa de forma segura contra dados inválidos.
- [x] `rendePratoApi` expõe `register`, `login`, `refresh`, `logout` (`204 No Content`), `getMe` e `updateMe` com tratamento RFC 7807 `ProblemDetail` incluindo `401` (`auth`) e `409` (`conflict`).
- [x] Duas requisições autenticadas concorrentes que recebem `401` disparam apenas **uma** chamada `POST /api/v1/auth/refresh`, atualizam os tokens rotacionados e repetem ambas as chamadas com o novo `accessToken`.
- [x] Quando `POST /api/v1/auth/refresh` é rejeitado pelo servidor (`401`/`403`), a **Sessão Autenticada** é limpa localmente; falhas de rede durante o refresh preservam a sessão local e retornam erro `network`.
