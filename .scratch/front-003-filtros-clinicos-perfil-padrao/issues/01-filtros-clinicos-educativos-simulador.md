# 01: Filtros Clínicos Educativos e Restrições Combinadas no Simulador

**What to build:** Atualizar o formulário de simulação para separar visualmente as **Restrições alimentares** (`lactose`, `gluten`, `carne`, `ovo`, `peixe`, `amendoim`, `leite`) das **Preferências nutricionais educativas** (`alto_sodio`, `acucar_adicionado`, `alto_indice_glicemico`), com nota educativa explícita de que os filtros não substituem orientação de nutricionista, contador/limpeza de filtros combinados, aviso preventivo ao combinar 4 ou mais filtros e envio de todas as tags selecionadas em `excludedTags` ao simular a **Cesta Semanal**.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] O formulário exibe separadamente os grupos "Restrições alimentares" e "Preferências nutricionais educativas" com botões claros para `Baixo sódio` (`alto_sodio`), `Sem açúcar adicionado` (`acucar_adicionado`) e `Controle glicêmico` (`alto_indice_glicemico`).
- [x] Uma nota educativa permanente informa que os filtros apoiam planejamento alimentar/econômico e não substituem nutricionista.
- [x] Ao combinar 4 ou mais filtros, é exibido um aviso preventivo não bloqueante sobre redução do catálogo elegível, mantendo o atalho de limpar todos os filtros ativos.
- [x] Ao simular a **Cesta Semanal**, todas as tags combinadas dos dois grupos são enviadas em `excludedTags` no payload da API.
