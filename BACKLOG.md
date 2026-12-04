# Backlog Frontend — RendePrato Web (`rendeprato-web`)

Este documento centraliza o backlog evolutivo do frontend do **RendePrato**.
Para executar qualquer item seguindo todo o pipeline de engenharia (`setup-matt-pocock-skills` → `grill-with-docs` [`grilling` + `domain-modeling`] → `to-spec` → `to-tickets` → `implement`/`implement-spec` com `tdd` + `code-review`), use no chat:

```text
/run FRONT-001
```

*(Apenas o item informado é executado por vez.)*

---

## Fase 1 — Experiência Core MVP (V1)

| ID | Status | Título | Descrição / Entrega | Depende da API |
| :--- | :--- | :--- | :--- | :--- |
| `FRONT-001` | `concluido` | Autenticação, Sessão JWT e Fluxo "Testar Antes de Logar" | Telas de login/cadastro/recuperação de senha e gerenciamento de token; visitante simula 1 cesta sem login e só é convidado a entrar na hora de salvar semana ou preços. | `BACK-003` |
| `FRONT-002` | `concluido` | PWA Mobile-First e Navegação para Uso no Mercado | Configurar `manifest.webmanifest`, ícones, instalação como app no celular e barra inferior ergonômica para uso rápido com uma mão no supermercado. | — |
| `FRONT-003` | `concluido` | Filtros Clínicos Ampliados e Perfil Padrão | Atualizar `SimulatorForm` com filtros claros para baixo sódio/açúcar, restrições combinadas e salvamento das preferências no perfil autenticado. | `BACK-002`, `BACK-003` |
| `FRONT-004` | `concluido` | Troca Econômica em 1 Clique na Lista | Botão "Trocar por opção mais barata" em cada item da cesta, exibindo opções equivalentes, economia em R$ e variação nutricional antes/depois da troca. | `BACK-006` |
| `FRONT-005` | `concluido` | Tela/Drawer de Despensa ("O que já tenho em casa") | Interface simples para marcar alimentos que já estão em casa e descontar da simulação antes de gerar a lista de compras. | `BACK-005` |
| `FRONT-006` | `concluido` | Visualização de Cardápio Semanal & Roteiro de Marmitas | Nova aba/visão exibindo as refeições organizadas por dia ou lote de preparo (marmitas), receitas práticas e ingredientes vinculados à cesta comprada. | `BACK-008` |
| `FRONT-007` | `concluido` | Histórico de Cestas e Meus Preços Regionais | Página para consultar semanas anteriores, duplicar compra da semana e gerenciar os preços salvos do bairro sincronizados com a API. | `BACK-004`, `BACK-007` |

---

## Fase 2 — Diferencial Viral & Offline (V1.1)

| ID | Status | Título | Descrição / Entrega | Depende da API |
| :--- | :--- | :--- | :--- | :--- |
| `FRONT-008` | `concluido` | Leitor de Encarte de Supermercado (Câmera / Upload) | Fluxo mobile para fotografar/enviar foto do encarte, revisar em tabela os produtos/preços lidos pelo Gemini, corrigir algum valor se quiser e simular com as promoções. | `BACK-009` |
| `FRONT-009` | `concluido` | Card Visual Compartilhável & Exportação WhatsApp/PDF | Gerador de card visual pronto para Stories/Reels/TikTok ("Minha semana com Xg proteína/dia por R$ Y"), botão de copiar lista formatada para WhatsApp e download PDF. | `BACK-011` |
| `FRONT-010` | `pendente` | Modo Mercado Offline-First + Sincronização | Persistir checklist e alterações de preço offline (para corredores de mercado sem sinal) e sincronizar automaticamente com o plano salvo ao reconectar. | `BACK-007` |
| `FRONT-011` | `pendente` | Modo Família / Múltiplas Pessoas (condicional ao escopo) | Seletor opcional de pessoas/perfis na mesma casa durante a simulação da cesta. | `BACK-010` |

---

## Fase 3 — Monetização, Compliance & B2B (V2)

| ID | Status | Título | Descrição / Entrega | Depende da API |
| :--- | :--- | :--- | :--- | :--- |
| `FRONT-012` | `pendente` | Compliance CFN, Termos de Uso e Privacidade (LGPD) | Páginas legais, consentimento explícito no cadastro e destaque educativo permanente de que o app apoia planejamento econômico/alimentar (não substitui nutricionista). | `BACK-017` |
| `FRONT-013` | `pendente` | Paywall, Página de Planos e Checkout PIX/Cartão | Tela comparativa (Gratuito vs. Pro), fluxo de pagamento com QR Code PIX/cartão e painel para gerenciar ou cancelar assinatura. | `BACK-014`, `BACK-015` |
| `FRONT-014` | `pendente` | Painel Profissional B2B (Nutricionistas / Personais) | Área exclusiva para profissionais gerenciarem pacientes, montarem listas econômicas por cliente e configurarem logo/nome no material compartilhado. | `BACK-016` |
| `FRONT-015` | `pendente` | Testes E2E (Playwright) e Telemetria de Funil | Cobertura E2E dos fluxos críticos (simular → trocar item → modo mercado → login → salvar → checkout) e eventos de conversão. | `FRONT-001..FRONT-013` |
