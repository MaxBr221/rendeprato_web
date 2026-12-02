# 01: Captura, upload multipart e pré-validação no Drawer "Leitor de Encarte"

**What to build:** Fluxo completo do ponto de entrada e captura/upload de foto no Drawer **"Leitor de Encarte"** acessível a partir do simulador (preservando estritamente as 3 abas `Simular`, `Mercado` e `Catálogo`). Para **Visitante**, exibe convite contextual para entrar ou criar conta e reabre o leitor ao concluir autenticação. Para **Usuário** com **Sessão Autenticada**, oferece **"Tirar foto do encarte"** (`capture="environment"`) e **"Escolher imagem da galeria"**, executa pré-validação no aparelho (`JPEG/PNG/WebP` até 5 MB) com preview local e revogação segura da URL de objeto, envia `POST /api/v1/flyer/extract` em `FormData` com a parte `"file"` sem cabeçalho JSON forçado, trata refresh single-flight `401`, valida a resposta JSON na fronteira HTTP (`502` se malformada) e apresenta estado vazio (`items: []`) ou alertas recuperáveis (`413`, `422`, `503`, rede com retentativa) sem fechar o fluxo. Verificado nos Seams 1 e 2.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [ ] Botão **"Ler encarte de ofertas"** no simulador abre o Drawer **"Leitor de Encarte"** preservando apenas 3 abas (`Simular`, `Mercado`, `Catálogo`) no mobile e desktop.
- [ ] **Visitante** vê explicação do recurso e convite para entrar/criar conta ao abrir o leitor; após autenticar, retorna pronto para enviar o encarte sem perder os parâmetros da simulação.
- [ ] Opções **"Tirar foto do encarte"** (câmera traseira) e **"Escolher imagem da galeria"** validam MIME (`JPEG/PNG/WebP`) e tamanho (`<= 5 MB`) antes da chamada HTTP, exibindo erro claro e preview local (revogando `ObjectURL` ao trocar ou desmontar).
- [ ] Cliente HTTP envia `FormData` com parte `"file"` e token Bearer para `POST /api/v1/flyer/extract` sem sobrescrever `Content-Type: application/json`, suporta refresh single-flight em `401` e rejeita JSON inválido com `ApiError` HTTP `502`.
- [ ] Estado vazio (`items: []`) orienta fotografar/escolher outro encarte, e erros `413`/`422`/`503`/rede exibem alerta claro mantendo opção de trocar foto ou tentar novamente em falhas transitórias.
- [ ] Cobertura TDD nos Seams 1 e 2 passa integralmente (`api-client.test.ts`, helper de validação pura e `App.test.tsx`).
