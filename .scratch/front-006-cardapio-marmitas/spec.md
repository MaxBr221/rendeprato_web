# FRONT-006: Visualização de Cardápio Semanal & Roteiro de Marmitas

**Status:** resolved

## Problem Statement

Depois de simular a **Cesta Semanal**, marcar o que já possui na **Despensa** e ajustar escolhas econômicas no **Modo Mercado**, a pessoa frequentemente volta para casa com os ingredientes comprados mas ainda precisa decidir como combiná-los ao longo da semana sem desperdício, monotonia ou improviso diário. Sem um roteiro prático de refeições e marmitas ligado diretamente à cesta comprada, o usuário precisa planejar tudo manualmente do zero.

## Solution

Adicionar a visão integrada **Cardápio & Marmitas** dentro da **Cesta Semanal** por meio de um alternador segmentado claro (`Lista de Compras` | `Cardápio & Marmitas`) no topo da compra — mantendo intactas as três abas móveis principais (`Simular`, `Mercado`, `Catálogo`) — e um atalho direto no resumo da semana. Nessa visão, a pessoa alterna facilmente entre a organização **"Dia a dia (Seg–Dom)"** e o **"Roteiro de Marmitas"** (preparo em lotes com rendimento, passos curtos e vínculo explícito aos alimentos da **Cesta Semanal** e **Despensa**), mantendo sincronização automática após **Troca Econômica** ou recálculo e persistência local no navegador/PWA.

Enquanto o endpoint dedicado `BACK-008` ainda não estiver disponível na API, o cliente HTTP adota um contrato tipado para `POST /api/v1/planner/meal-plan` com fallback automático e determinístico que gera o **Cardápio Semanal** e os lotes de marmitas diretamente a partir dos alimentos reais da sessão e respeitando toda **Restrição Alimentar** ativa.

## User Stories

1. Como **Visitante** ou **Usuário** com uma **Cesta Semanal** ativa, quero alternar facilmente entre `"Lista de Compras"` e `"Cardápio & Marmitas"` (ou clicar no atalho do resumo da semana) sem que a barra móvel inferior perca a ergonomia das três abas principais.
2. Como pessoa organizando a rotina da semana, quero visualizar minhas refeições organizadas **dia a dia (Segunda a Domingo)** divididas em momentos práticos (Café/Lanche matinal, Almoço e Jantar) para saber o que comer em cada dia.
3. Como pessoa que prefere cozinhar de uma vez para economizar tempo e gás, quero alternar com um toque para **"Roteiro de Marmitas"** para ver lotes de preparo em bloco (ex.: preparo base de proteína, carboidrato e legumes), quantidade estimada de porções/marmitas, dicas simples de conservação e passos curtos de preparo.
4. Como usuário conferindo o que vai para a panela, quero enxergar exatamente quais ingredientes de cada refeição ou marmita vêm dos itens comprados na **Cesta Semanal** e quais vêm da minha **Despensa** (sinalizados como já disponíveis em casa a R$ 0,00), sem inventar alimentos externos à compra.
5. Como usuário com **Restrição Alimentar** ativa (`Sem lactose`, `Sem glúten`, `Sem carne`, `Baixo sódio`, `Sem açúcar adicionado`, etc.), quero que nenhuma refeição, receita ou dica prática de preparo sugira ingredientes ou complementos incompatíveis com minhas restrições.
6. Como usuário que acaba de aplicar uma **Troca Econômica** (ou clicou em **"Desfazer troca"**) ou alterou a **Despensa** e recalculou a semana, quero que o **Cardápio Semanal** e o **Roteiro de Marmitas** reflitam automaticamente os ingredientes atualizados sem precisar recriar nada manualmente.
7. Como usuário reabrindo o PWA offline no mercado ou na cozinha, quero que meu último **Cardápio Semanal** gerado para a **Cesta Semanal** atual continue salvo no aparelho (`localStorage`), evitando chamadas repetidas à API enquanto a cesta não mudar.
8. Como usuário diante de falha de rede ou erro `5xx` na geração inicial do plano (quando ainda não há cardápio em cache para a cesta atual), quero visualizar mensagem amigável com botão para tentar conectar novamente sem perder minha **Cesta Semanal**.
9. Como usuário consciente do propósito educativo do app, quero ver uma nota discreta reforçando que o **Cardápio Semanal** é uma sugestão prática e educativa baseada na sua cesta de compras (e não substitui prescrição clínica individualizada).

## Implementation Decisions

- **Contrato `BACK-008` e Fallback Determinístico (`POST /api/v1/planner/meal-plan`)**:
  - Definir contrato tipado de entrada (`goal`, `excludedTags`, `shoppingList`, `pantryItemsUsed`, `targetDailyProteinGrams`, `weeklyBudgetBrl`) e saída (`source`, `educationalNote`, lista de 7 dias `days` com refeições `meals`, lista de lotes `prepBatches` com rendimento e passos curtos, e lista de `ingredients` vinculados indicando nome, quantidade usada e origem `CESTA` ou `DESPENSA`).
  - No cliente HTTP central, chamar `POST /api/v1/planner/meal-plan` retornando diretamente em `200 OK`; quando a API responder `404`, `405` ou `501` (endpoint ainda não entregue no backend), acionar automaticamente o gerador determinístico local sobre os alimentos reais de `shoppingList` + `pantryItemsUsed`. Erros reais de rede ou respostas `5xx` propagam normalmente para feedback recuperável.
- **Motor Determinístico do Cardápio & Marmitas (Fallback)**:
  - Consolidar um inventário único dos ingredientes disponíveis (combinando os comprados na **Cesta Semanal** e os descontados da **Despensa**, mantendo a origem de cada item).
  - Classificar ingredientes por função alimentar (`PROTEINA`, `LEGUMINOSA`, `CARBOIDRATO`, `VEGETAL`, `FRUTA`, `GORDURA_BOA`) e distribuir entre refeições dos 7 dias (`Segunda` a `Domingo`) com rotação para variar combinações ao longo da semana sem inventar produtos ausentes na compra.
  - Gerar blocos práticos no **Roteiro de Marmitas** (ex.: Lote 1 — base proteica principal, Lote 2 — carboidrato/leguminosa de acompanhamento, Lote 3 — vegetais/frutas para porcionamento rápido), informando número de marmitas/porções, tempo aproximado e passos curtos livres de ingredientes proibidos pelas `excludedTags` ativas (ex.: nunca citar manteiga, leite ou queijo se houver `lactose`/`leite`; nunca citar shoyu com glúten/farinha de trigo se houver `gluten`; nunca citar temperos salgados se `alto_sodio`; nunca citar açúcar/mel se `acucar_adicionado`).
  - Sempre incluir nota educativa transparente compatível com o posicionamento do projeto.
- **Experiência Visual e Navegação Integrada**:
  - Preservar estritamente os 3 botões de navegação principais (`Simular`, `Mercado`, `Catálogo`) tanto no cabeçalho desktop quanto na barra móvel inferior.
  - Dentro da aba `Mercado` quando existir uma **Cesta Semanal** ativa, expor no topo um alternador segmentado claro entre **"Lista de Compras"** e **"Cardápio & Marmitas"**, acompanhado por um botão de atalho no resumo da **Cesta Semanal**.
  - Na visão **Cardápio & Marmitas**, oferecer um alternador secundário entre **"Dia a dia (Seg–Dom)"** e **"Roteiro de Marmitas"**, exibindo cada dia com filtro rápido/expansão e cada lote com ingredientes etiquetados por origem (**Cesta** vs **Despensa • R$ 0,00**), estado de carregamento, estado de erro recuperável e nota educativa.
- **Reatividade e Persistência em Cache Local**:
  - Calcular uma assinatura determinística da **Cesta Semanal** atual (combinando objetivo, `excludedTags`, itens da compra com `foodId`/quantidade e itens da **Despensa** usados).
  - Armazenar em `localStorage` o último **Cardápio Semanal** junto à sua assinatura (mantendo retrocompatibilidade caso sessões antigas salvas não possuam cardápio em cache). Enquanto a assinatura coincidir, a interface reutiliza o cardápio salvo instantaneamente mesmo offline; se a assinatura mudar após **Troca Econômica**, **"Desfazer troca"**, ajuste da **Despensa** ou nova simulação, a visão invalida o cache e consulta/regenera com os novos ingredientes.

## Testing Decisions

- **Princípio**: testar exclusivamente comportamentos observáveis nos limites públicos da aplicação e da camada HTTP, evitando acoplar testes a hooks internos ou estruturas privadas.
- **Seam 1 — Aplicação completa (`<App />` com `fetch` e `localStorage` simulados)**:
  - Cobrir alternância entre `"Lista de Compras"` e `"Cardápio & Marmitas"` preservando 3 abas no rodapé móvel, alternância entre `"Dia a dia (Seg–Dom)"` e `"Roteiro de Marmitas"`, exibição de refeições e receitas vinculadas aos alimentos reais da **Cesta Semanal** e **Despensa**, ausência de sugestões proibidas sob **Restrição Alimentar**, atualização automática do cardápio após **Troca Econômica** (e **"Desfazer troca"**) ou simulação com **Despensa**, persistência após recarregar a página em `localStorage` sem requisições redundantes, e exibição de `<ApiErrorAlert>` com botão *"Tentar conectar novamente"* quando a consulta falha offline.
- **Seam 2 — Fronteira HTTP `rendePratoApi` (`fetch` simulado)**:
  - Cobrir envio do payload para `POST /api/v1/planner/meal-plan` e retorno direto em `200 OK`, acionamento automático do gerador determinístico sobre os itens reais da cesta e despensa em resposta `404`/`405`/`501` respeitando **Restrições Alimentares**, e propagação de erro de rede/`5xx`.

## Out of Scope

- Implementação do endpoint `BACK-008` / integração Gemini no backend Java (`rendeprato-api`).
- Exportação de cardápio para WhatsApp/PDF ou card para redes sociais (`FRONT-009` / `BACK-011`).
- Ajuste para múltiplas pessoas / modo família (`FRONT-011` / `BACK-010`).
- Edição manual linha a linha de receitas customizadas pelo usuário.

## Further Notes

- Utiliza o termo canônico **Cardápio Semanal** recém-adicionado ao `GLOSSARY.md` em conjunto com **Cesta Semanal**, **Modo Mercado**, **Despensa**, **Troca Econômica** e **Restrição Alimentar**.
