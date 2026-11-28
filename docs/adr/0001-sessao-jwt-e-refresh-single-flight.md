# Sessão JWT no localStorage com Refresh Single-Flight

A API (`rendeprato-api`, ADR-0002) adota Access Tokens JWT curtos (15 min) e Refresh Tokens opacos rotacionados enviados no corpo JSON via `Authorization: Bearer`, rejeitando cookies `HttpOnly` entre origens separadas. No frontend PWA, decidimos persistir a **Sessão Autenticada** no `localStorage` para que o **Usuário** não perca o login ao fechar e reabrir o app no supermercado, encapsulando todas as renovações de token (`POST /api/v1/auth/refresh`) em uma fila única (*single-flight*) compartilhada no cliente HTTP.

## Considered Options

- **Armazenar tokens apenas em memória ou `sessionStorage`:** reduziria o risco de persistência em dispositivo compartilhado, mas derrubaria a **Sessão Autenticada** sempre que o PWA fosse fechado entre o planejamento em casa e a compra no corredor do mercado.
- **Disparar `refresh` independente por requisição que receber `401`:** seria mais simples, mas duas chamadas simultâneas com token expirado enviariam o mesmo Refresh Token rotacionado duas vezes, acionando a detecção de reuso do backend e revogando toda a sessão do **Usuário**.

## Consequences

- Todas as requisições autenticadas devem passar pelo cliente HTTP central (`requestJson` / `requestAuthorizedJson`) para compartilhar a mesma promise em voo durante um refresh e limpar a sessão localmente se a renovação falhar com `401`.
- Como o token reside no `localStorage`, nenhum segredo sensível extra deve ser armazenado lá e o logout deve sempre chamar `/api/v1/auth/logout` antes de limpar o estado local.
