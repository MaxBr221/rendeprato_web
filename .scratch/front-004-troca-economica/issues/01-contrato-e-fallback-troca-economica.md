# 01: Contrato de Troca Econômica (`BACK-006`) e fallback determinístico sobre o catálogo

**What to build:** Disponibilizar na camada de tipos e cliente HTTP a consulta tipada de opções de **Troca Econômica** esperada de `BACK-006` (`POST /api/v1/planner/substitutions`), respondendo diretamente quando a API retornar `200 OK` e acionando automaticamente um cálculo determinístico equivalente sobre o catálogo ativo (`GET /api/v1/foods`) quando o servidor retornar `404`, `405` ou `501`, respeitando cada **Restrição Alimentar** e os **Preços de Prateleira** ativos na sessão.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Contrato de requisição/resposta para substituições econômicas inclui alimento atual (`foodId`, quantidade, preço unitário), objetivo (`goal`), `excludedTags`, `customPricesBrl` e lista de até 3 alternativas com quantidade sugerida em unidades compráveis, economia (`R$` e `%`) e variação antes/depois (proteína e calorias).
- [x] Chamadas com resposta `200 OK` do endpoint dedicado `BACK-006` retornam as alternativas ordenadas diretamente para a interface.
- [x] Respostas `404`, `405` ou `501` acionam fallback automático via `GET /api/v1/foods?excludedTags=...` (com filtragem defensiva no cliente para tags restritas), priorizando **Preços de Prateleira** quando informados e dimensionando unidades inteiras equivalentes na mesma categoria nutricional.
- [x] Apenas alternativas estritamente mais baratas que o custo total atual do item são incluídas, ordenadas pela maior economia em Reais (com desempate por melhor preservação proteica e `proteinPerReal`).
- [x] Falhas de rede ou erros inesperados de servidor continuam sendo propagados para exibição amigável na interface sem retornar lista falsa vazia.
