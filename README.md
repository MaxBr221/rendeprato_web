# RendePrato Web (`rendeprato-web`)

Frontend oficial do **RendePrato** — **O Anti-Contador de Calorias**: um planejador de compras saudáveis e otimização nutricional pelo orçamento real em Reais (`R$`), pensado mobile-first para uso rápido no corredor do supermercado e na cozinha.

---

## Stack

- **React 19 + TypeScript + Vite**
- **Tailwind CSS v4** (`@tailwindcss/vite`)
- **TanStack Query** (`@tanstack/react-query`)
- **Lucide Icons** (`lucide-react`)
- **Vitest + React Testing Library** para testes automatizados

---

## Funcionalidades Implementadas

1. **Simulador da Cesta da Semana (`POST /api/v1/planner/simulate`)**
   - Entrada sem login: orçamento semanal (`R$ 30,00` a `R$ 5.000,00`), objetivo (`HIPERTROFIA`, `EMAGRECIMENTO`, `ECONOMIA_SAUDAVEL`), meta diária opcional de proteína (`30g` a `350g`, exibindo os padrões `130g`, `100g` e `80g`) e filtros de restrição (`lactose`, `gluten`, `carne`, `ovo`, `peixe`, `amendoim`, `leite`).
2. **Resumo da Cesta + Aviso Educativo**
   - Cards com gasto estimado vs. orçamento, saldo restante, proteína diária estimada vs. meta e calorias diárias, além da exibição das notas de cálculo e do aviso regulatório educativo.
3. **Modo Mercado (Setores + Checklist + Ajuste de Preço na Hora)**
   - Agrupamento por setor (`Açougue e Ovos`, `Hortifruti`, `Mercearia`, `Laticínios`).
   - Checklist interativo com persistência local via `localStorage` (`rendeprato:market-checked-items:v1`).
   - Edição rápida do preço de prateleira por item (`customPricesBrl`) com recálculo direto da cesta otimizada na API.
4. **Catálogo & Ranking de Proteína por Real**
   - Ranking de custo-benefício (`GET /api/v1/foods/best-protein-value`) e catálogo filtrável por categoria (`GET /api/v1/foods` e `?category=...`), com macros por 100g, tags de restrição, `proteinPerReal` e personalização de preços para a próxima simulação.
5. **Tratamento de Erros (RFC 7807 `ProblemDetail` + Offline)**
   - Exibição amigável de validações `400` (`errors[]`), regras de negócio `422` (`detail`) e empty state orientativo caso o backend ainda não esteja em execução.

---

## Alinhamento de Contrato com o Backend (`rendeprato-api`)

Os tipos TypeScript em [`src/types/api.ts`](src/types/api.ts) e o cliente HTTP em [`src/lib/api-client.ts`](src/lib/api-client.ts) seguem os DTOs Java e o schema OpenAPI exposto pelo backend em:

- **Swagger UI:** `http://localhost:8080/swagger-ui.html`
- **OpenAPI JSON:** `http://localhost:8080/v3/api-docs`

---

## Como Rodar Localmente Conectado ao `rendeprato-api`

### 1. Suba o backend (`rendeprato-api`)

No diretório irmão `rendeprato-api`:

```bash
cp .env.example .env
docker compose up -d
mvn spring-boot:run
```

O backend sobe por padrão em `http://localhost:8080` com CORS habilitado para `http://localhost:5173`.

### 2. Configure e suba o frontend (`rendeprato-web`)

```bash
cp .env.example .env
npm install
npm run dev
```

Acesse `http://localhost:5173` no navegador (ou pelo celular na mesma rede local apontando `VITE_API_BASE_URL` para o IP da máquina).

### Variáveis de Ambiente

Veja [`.env.example`](.env.example):

```env
VITE_API_BASE_URL=http://localhost:8080
```

---

## Scripts Disponíveis

```bash
npm run dev        # Servidor de desenvolvimento Vite (http://localhost:5173)
npm run typecheck  # Verificação de tipos TypeScript (tsc --noEmit)
npm run test       # Executa a suíte de testes unitários e de UI (Vitest)
npm run build      # Verifica tipos e gera build de produção em dist/
npm run preview    # Pré-visualiza o build de produção localmente
```

---

## Estrutura do Projeto

```text
src/
  components/
    ApiFeedback.tsx       # Alertas RFC 7807 ProblemDetail, offline state e skeletons
    BasketSummary.tsx     # Resumo da cesta, metas nutricionais e aviso educativo
    CatalogSection.tsx    # Ranking proteína/R$ e catálogo filtrável por categoria
    MarketModeList.tsx    # Lista agrupada por setor, checklist localStorage e preços
    SimulatorForm.tsx     # Formulário de orçamento, objetivo, proteína e restrições
  lib/
    api-client.ts         # Cliente fetch tipado com base em VITE_API_BASE_URL
    api-hooks.ts          # Hooks TanStack Query (/foods, /best-protein-value, /simulate)
    format.ts             # Formatadores pt-BR, parser BRL e metadados de domínio
    storage.ts            # Persistência segura do carrinho no localStorage
  types/
    api.ts                # Interfaces e enums alinhados ao OpenAPI/Java DTOs
  App.tsx                 # Orquestração das visões Simulador/Mercado e Catálogo
  main.tsx                # Bootstrap React + QueryClientProvider
```
