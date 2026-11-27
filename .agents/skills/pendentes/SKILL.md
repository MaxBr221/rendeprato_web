---
name: pendentes
description: >-
  Exibe o painel de status do backlog do projeto (BACKLOG.md e progresso em .scratch/),
  mostrando claramente todos os itens concluídos, em andamento e pendentes por fase.
  Use sempre que o usuário digitar "/pendentes" ou pedir para ver o que já foi feito
  e o que falta no backlog.
---

# Status do Backlog (`/pendentes`)

Skill **somente leitura** para inspecionar e apresentar de forma clara o panorama completo do backlog do projeto: o que já está **concluído**, o que está **em andamento** e o que continua **pendente**.

---

## Regras

1. **Somente leitura:** nunca inicie implementação, entrevista ou alteração de arquivos ao rodar `/pendentes`.
2. **Fonte da verdade:** leia sempre [BACKLOG.md](../../BACKLOG.md) atualizado do disco (e outros arquivos de backlog caso existam no workspace) antes de responder.
3. **Detalhe de itens em andamento:** se houver algum item com status `em-andamento` (ou pastas em `.scratch/`), verifique rapidamente `.scratch/<slug>/issues/` (se existir) para informar também quantos tickets daquela feature já estão `resolved` vs abertos.

---

## Passo a Passo

1. Leia [BACKLOG.md](../../BACKLOG.md) e verifique se o diretório `.scratch/` existe para cruzar o progresso de tickets locais.
2. Contabilize os totais gerais e por fase (`concluido`, `em-andamento`, `pendente`).
3. Apresente a resposta em Markdown limpo e direto seguindo esta estrutura:

### Estrutura de Saída

1. **Resumo Geral**
   - Total de itens: `X/Y concluídos (Z%)` | `N em andamento` | `M pendentes`
   - Progresso resumido por fase (Fase 1, Fase 2, Fase 3).

2. **🔄 Em Andamento** *(omitir seção se houver 0, informando em 1 linha no resumo)*
   - Liste `ID`, `Título`, `Fase` e, se houver tickets em `.scratch/`, o progresso dos tickets (`A/B resolvidos`).

3. **✅ Concluídos**
   - Se nenhum item estiver concluído ainda, informe claramente: *"Nenhum item concluído até o momento."*
   - Caso contrário, exiba tabela com `ID`, `Fase`, `Título` e link para a spec em `.scratch/` (se existir).

4. **⏳ Pendentes (agrupados por Fase)**
   - Tabela por fase contendo `ID`, `Título` e `Depende da API` (destacando itens sem bloqueio externo `—` ou prontos para iniciar).

5. **Próximo comando sugerido**
   - Sugira em 1 linha o comando `/run <ID>` mais indicado para o próximo passo (ou retomada do item `em-andamento`).
