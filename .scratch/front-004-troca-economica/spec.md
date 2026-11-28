# FRONT-004: Troca Econômica em 1 Clique na Lista

**Status:** resolved

## Problem Statement

Ao revisar a **Cesta Semanal** no **Modo Mercado**, a pessoa frequentemente encontra um alimento acima do orçamento esperado na gôndola ou deseja reduzir ainda mais o gasto semanal sem abrir mão do equilíbrio alimentar. Hoje, para testar um alimento mais barato, ela precisa navegar até o Catálogo, tentar estimar sozinha quantas unidades substituem o item atual e recalcular toda a cesta — sem enxergar quanto economizaria em Reais nem como a proteína e as calorias diárias seriam afetadas antes e depois da troca.

## Solution

Adicionar o botão **"Trocar por opção mais barata"** em cada item da **Cesta Semanal** no **Modo Mercado**, permitindo abrir uma comparação compacta com até três alternativas equivalentes da mesma categoria, já ordenadas pela maior economia em Reais, exibindo variação nutricional antes/depois (proteína e calorias) e confirmação em um clique com recálculo imediato da **Cesta Semanal**, opção de desfazer e destaque da economia acumulada.

Enquanto o endpoint dedicado do backend (`BACK-006`) ainda não estiver disponível na API, a camada HTTP utiliza um contrato tipado para `BACK-006` com fallback automático e determinístico sobre o catálogo ativo de alimentos (`GET /api/v1/foods`), respeitando cada **Restrição Alimentar** e os **Preços de Prateleira** cadastrados na sessão.

## User Stories

1. Como pessoa planejando compras no **Modo Mercado**, quero clicar em **"Trocar por opção mais barata"** em qualquer item da **Cesta Semanal** para descobrir rapidamente se existe uma alternativa equivalente mais econômica.
2. Como usuário comparando opções de **Troca Econômica**, quero visualizar para cada alternativa sugerida o nome, a quantidade equivalente em unidades compráveis (`unitLabel`), o preço total estimado, a economia absoluta em Reais e em percentual, para decidir com clareza se a troca compensa.
3. Como usuário atento à nutrição, quero enxergar a variação nutricional antes e depois da **Troca Econômica** (diferença em gramas de proteína e em calorias totais do item/semana, além de um alerta discreto caso a troca reduza proteína relevante), para não comprometer meu objetivo ao buscar economia.
4. Como usuário com **Restrição Alimentar** ativa na simulação (ex.: `lactose`, `gluten`, `carne`, `alto_sodio`, `acucar_adicionado`), quero que apenas alimentos compatíveis com essas restrições apareçam como opções de **Troca Econômica**.
5. Como usuário que já informou **Preços de Prateleira** personalizados no **Modo Mercado** ou no Catálogo, quero que o cálculo de economia considere esses preços reais na avaliação tanto do item atual quanto dos candidatos.
6. Como usuário escolhendo uma opção na lista comparativa, quero confirmar a **Troca Econômica** em um clique para atualizar imediatamente a **Cesta Semanal** (totais gastos, saldo no orçamento, aporte diário de proteína e calorias, além dos subtotais por **Setor do Mercado**).
7. Como usuário cujo alimento escolhido na troca já existe em outra linha da **Cesta Semanal**, quero que a quantidade seja somada à linha existente em vez de duplicar o produto na lista de compras.
8. Como usuário comprando no corredor do supermercado, quero que o item recém-trocado fique desmarcado no checklist e que toda a **Cesta Semanal** atualizada (incluindo o histórico para desfazer) sobreviva ao recarregamento da página.
9. Como usuário que mudou de ideia após testar uma substituição, quero clicar em **"Desfazer troca"** para restaurar exatamente o item e os totais anteriores da **Cesta Semanal**.
10. Como usuário que fez uma ou mais trocas econômicas, quero visualizar um destaque discreto no resumo da **Cesta Semanal** informando quanto já economizei com as trocas nesta compra.
11. Como usuário visualizando um item que já representa o menor custo equivalente possível dentro das suas restrições, quero ver uma mensagem clara informando que o item já é a opção mais econômica disponível no momento.
12. Como usuário sem conexão momentânea ou diante de falha inesperada ao consultar alternativas, quero ver um aviso amigável com possibilidade de tentar novamente sem perder minha **Cesta Semanal** atual.

## Implementation Decisions

- **Contrato tipado de `BACK-006` e fallback determinístico no catálogo**:
  - Definir contrato de requisição e resposta para substituições econômicas (`POST /api/v1/planner/substitutions`), carregando o alimento de origem (`foodId`, quantidade, preço unitário ativo), objetivo (`goal`), lista de `excludedTags` e mapa de `customPricesBrl` da sessão, retornando até três candidatos ordenados por maior economia positiva (`savingsBrl`, `savingsPct`, quantidade sugerida, totais antes/depois e deltas de proteína e calorias).
  - Na camada cliente HTTP, chamar o endpoint `BACK-006` quando disponível (`200 OK`); caso o servidor responda `404`, `405` ou `501` (endpoint ainda não implementado), acionar automaticamente o motor local determinístico usando o catálogo vivo (`GET /api/v1/foods?excludedTags=...`). Erros de rede ou falhas `5xx` continuam sendo propagados normalmente para o componente de feedback de erro.
- **Regras de equivalência do motor local (fallback)**:
  - Filtrar alimentos ativos na mesma categoria nutricional do item original, excluindo o próprio `foodId` e respeitando todas as tags de **Restrição Alimentar** ativas (aplicando também filtragem defensiva no cliente).
  - Determinar o preço unitário efetivo de cada candidato priorizando o **Preço de Prateleira** salvo na sessão e, na ausência dele, o preço padrão do catálogo.
  - Calcular a quantidade inteira comprável (`>= 1` unidade de `unitLabel`) para equiparar o nutriente principal do grupo (gramas totais de proteína nas categorias `PROTEINA` e `LEGUMINOSA`; quilocalorias totais nas demais categorias), aceitando candidatos cujo custo total da quantidade equivalente seja estritamente menor que o custo atual do item na **Cesta Semanal**.
  - Ordenar pela maior economia em Reais (com desempate por menor redução/maior ganho proteico e melhor `proteinPerReal`) e limitar a exibição a até 3 opções.
- **Experiência no Modo Mercado (uma mão) e estado persistido da Cesta Semanal**:
  - Inserir o controle secundário **"Trocar por opção mais barata"** isolado do botão principal de checkbox da linha (junto aos controles de **Preço de Prateleira**), mantendo a área tátil principal de marcação livre de toques acidentais.
  - Ao abrir a comparação de um item, exibir um painel inline compacto dentro daquele card (fechando painel de outro item aberto para manter foco no celular), mostrando estado de carregamento, erro recuperável, mensagem de "já é a opção mais econômica" ou os cards comparativos com economia (`R$` e `%`), variação antes/depois (proteína e calorias) e botão **"Trocar por esta"**.
  - Ao confirmar uma **Troca Econômica**, aplicar a mutação na **Cesta Semanal** ativa: substituir ou mesclar na linha de destino caso o substituto já exista na lista, atualizar `estimatedTotalBrl`, `remainingBudgetBrl`, `estimatedDailyProteinGrams` e `estimatedDailyCalories` (considerando semana de 7 dias para cálculo diário), garantir que o `foodId` resultante não permaneça marcado como já pego no carrinho e registrar o snapshot de reversão na sessão persistida.
  - Quando houver trocas registradas, exibir o botão **"Desfazer troca"** nos itens envolvidos (ou badge discreto quando resultante de mesclagem) e exibir no resumo da cesta (`BasketSummary`) a economia acumulada total.
  - Recalcular a cesta no servidor (botão de recálculo por novos preços ou nova simulação) gera uma nova **Cesta Semanal** do backend e limpa os snapshots anteriores de **Troca Econômica**.

## Testing Decisions

- **Princípio**: testar exclusivamente comportamentos observáveis nos limites públicos da aplicação e do cliente HTTP, sem acoplar à estrutura interna de hooks ou funções auxiliares privadas.
- **Seam 1 — Aplicação completa (`<App />` com `fetch` e `localStorage` simulados)**:
  - Exercitar abertura de **"Trocar por opção mais barata"** no **Modo Mercado**, listagem ordenada das opções equivalentes com economia em Reais/percentual e variação nutricional antes/depois, filtragem por **Restrição Alimentar**, consideração de **Preços de Prateleira** no candidato, aplicação em 1 clique com recálculo dos totais e resumo de economia acumulada, mesclagem sem duplicidade quando o substituto já está na cesta, preservação após recarregar a página, **"Desfazer troca"**, estado para item já mais barato, falha amigável offline com botão de nova tentativa e limpeza das trocas ao recalcular no servidor.
- **Seam 2 — Fronteira HTTP `rendePratoApi` (`fetch` simulado)**:
  - Garantir envio correto da requisição ao contrato esperado `BACK-006` e retorno direto em `200 OK`, bem como acionamento automático do fallback sobre `GET /api/v1/foods` em resposta `404`/`501` e propagação de falha de rede quando desconectado.

## Out of Scope

- Implementação do endpoint `BACK-006` no repositório servidor Java (`rendeprato-api`).
- Persistência das trocas econômicas ou histórico de compras em nuvem (`BACK-007` / `FRONT-007`).
- Trocas entre categorias nutricionais diferentes (ex.: trocar fruta por carne) ou porção fracionada menor que 1 unidade comprável.
- Integração com leitura de encarte (`FRONT-008`) ou cardápio/marmitas (`FRONT-006`).

## Further Notes

- A introdução do termo canônico **Troca Econômica** no `GLOSSARY.md` guia toda a nomenclatura de interface e testes, evitando sinônimos como "cupom de desconto" ou "remoção de item".
