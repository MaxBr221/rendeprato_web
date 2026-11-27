# 03: Manifesto PWA, Ícones Instaláveis e Service Worker de App Shell

**What to build:** Configurar o RendePrato como um Progressive Web App instalável em janela dedicada (`standalone`, retrato, `pt-BR`), disponibilizando o manifesto web completo, ícones oficiais nas dimensões exigidas por Android/Desktop e iOS (`192x192`, `512x512`, `maskable` e `apple-touch-icon`), metadados móveis com suporte a `viewport-fit=cover` e um Service Worker leve de App Shell que armazena apenas ativos estáticos da própria origem sem jamais interceptar rotas de API.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] O documento raiz referencia o manifesto web, ícones de aplicação (incluindo `apple-touch-icon`), metadados de modo web app móvel e `viewport-fit=cover` para áreas seguras.
- [x] O manifesto web define nome, nome curto, descrição em português, `display: standalone`, `orientation: portrait`, `start_url: /`, cores da marca e ícones válidos (`192x192`, `512x512` e `maskable`) presentes nos ativos públicos.
- [x] O Service Worker de App Shell é registrado de forma segura nos navegadores compatíveis e ignora explicitamente todas as requisições para `/api/` e quaisquer métodos diferentes de `GET`.
