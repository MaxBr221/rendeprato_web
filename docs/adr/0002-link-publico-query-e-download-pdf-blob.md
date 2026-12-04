# Link público por query (`?share=`) e download de PDF autenticado via Blob

O **Resumo Compartilhado** (`GET /api/v1/shared/{shareToken}`) e a exportação em PDF (`GET /api/v1/plans/{planId}/export/pdf`) pertencem ao mesmo frontend PWA estático sem roteador dedicado (`react-router`), cujo Service Worker mantém em cache apenas a raiz `'/'` e cujo fluxo de **Sessão Autenticada** envia JWT apenas via header `Authorization: Bearer` (ADR-0001). Decidimos publicar links compartilháveis usando parâmetro de consulta na raiz (`/?share=<shareToken>`, aceitando também `/compartilhado/<shareToken>` na inicialização) e baixar o PDF protegido via cliente HTTP autenticado em memória (`Blob` + `ObjectURL`) em vez de links diretos `<a>`.

## Considered Options

- **Usar rotas de caminho (`/shared/<token>`) exclusivamente:** exige configuração de rewrite SPA em todo servidor estático ou hospedagem de objetos e quebra o fallback atual do Service Worker baseado em `'/'`.
- **Passar JWT em query string ou cookie para `<a download>` no PDF:** evitaria `Blob`, mas violaria o ADR-0001 (sem tokens em URL nem cookies entre origens) e impediria o refresh *single-flight* automático caso o Access Token expirasse antes do clique.

## Consequences

- Links compartilhados com `/?share=<shareToken>` abrem com segurança sobre a casca estática do PWA em qualquer servidor ou offline parcial sem alterar `manifest.webmanifest`.
- A geração e o download do PDF passam obrigatoriamente pelo cliente HTTP (`rendePratoApi`), compartilhando a renovação *single-flight* de JWT e exigindo revogação do `ObjectURL` após disparar o download no navegador.
