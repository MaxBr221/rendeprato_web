---
name: run
description: >-
  Executa um único item do backlog por ID (ex.: /run FRONT-001 ou /run BACK-001)
  garantindo o uso sequencial completo de todas as skills de engenharia instaladas
  (setup-matt-pocock-skills, grill-with-docs, grilling, domain-modeling, to-spec,
  to-tickets, implement/implement-spec, tdd e code-review). Use sempre que o
  usuário digitar "/run <ID>" ou pedir para rodar/executar um item do backlog.
---

# Run Backlog Item (`/run <ID>`)

Orquestra a execução de **exatamente um item do backlog por vez** (ex.: `/run FRONT-001`, `/run FRONT-002`, `/run BACK-001`), garantindo que **todas** as skills de engenharia instaladas neste repositório sejam lidas e aplicadas na ordem correta, sem pular etapas e sem executar o restante do backlog automaticamente.

> **Adaptação importante para o Antigravity:** sempre que qualquer skill referenciada disser *"Call the Skill tool with X"*, abra e leia o arquivo `.agents/skills/<X>/SKILL.md` correspondente com `read_file` (incluindo arquivos auxiliares referenciados por ele) e siga suas instruções integralmente.

---

## Regras Inegociáveis

1. **Um único item por invocação:** nunca execute mais de um `<ID>` do backlog na mesma chamada. Ao concluir o `<ID>` atual, pare e aguarde o próximo comando `/run <OUTRO-ID>`.
2. **Nenhuma skill pode ser pulada:** todas as etapas abaixo são obrigatórias para o `<ID>` selecionado.
3. **Respeite as pausas de alinhamento usando opções clicáveis (`ask_question`):** sempre que precisar fazer perguntas ao usuário (`setup-matt-pocock-skills`, rodadas de `grilling`, confirmação de *seams* do `to-spec`, aprovação de fatias do `to-tickets` ou escolha entre `implement` e `implement-spec`), utilize a ferramenta `ask_question` oferecendo alternativas claras de **Sim (Recomendado)** e **Não** (a UI já adiciona o campo aberto logo abaixo de cada pergunta caso o usuário queira escrever algo customizado, evitando que ele precise digitar manualmente).

---

## Passo a Passo Obrigatório

### Etapa 0 — Identificar o `<ID>` e verificar o Setup do Repositório

1. Leia [BACKLOG.md](../../BACKLOG.md) (e qualquer outro arquivo de backlog do workspace/repositório irmão, caso o usuário passe um ID como `BACK-xxx`).
   - Se o usuário não informou o `<ID>`, liste os itens `pendente` e pergunte qual único `<ID>` deseja iniciar.
   - Confirme o **ID**, **Título**, **Descrição / Entrega** e **Dependências** (`Depende da API` ou outros itens).
   - Se houver dependências externas (ex.: `BACK-003`), inspecione o código atual (`src/types/api.ts`, `src/lib/api-client.ts` e/ou repositório irmão `rendeprato-api`, se acessível) para saber o que já existe de fato antes de entrevistar o usuário.
2. Verifique se `docs/agents/issue-tracker.md` e `docs/agents/domain.md` já existem:
   - **Se NÃO existirem:** leia imediatamente [setup-matt-pocock-skills](../setup-matt-pocock-skills/SKILL.md) e execute o setup completo com o usuário antes de prosseguir (sugerindo `Local markdown` em `.scratch/` caso não haja GitHub Issues configurado).
   - **Se JÁ existirem:** leia `docs/agents/issue-tracker.md`, `docs/agents/domain.md`, `GLOSSARY.md` (se existir) e quaisquer ADRs relevantes em `docs/adr/`.
3. Atualize o status do `<ID>` em `BACKLOG.md` para `em-andamento`.

---

### Etapa 1 — Entrevista de Design + Modelagem de Domínio (`grill-with-docs` = `grilling` + `domain-modeling`)

1. Leia **obrigatoriamente** os três arquivos abaixo antes de formular perguntas:
   - [grill-with-docs/SKILL.md](../grill-with-docs/SKILL.md)
   - [grilling/SKILL.md](../grilling/SKILL.md) (entrevista em árvore de decisões por rodadas de fronteira com `❓ Q1 ... ➡️ recomendação`)
   - [domain-modeling/SKILL.md](../domain-modeling/SKILL.md) (bem como `GLOSSARY-FORMAT.md` e `ADR-FORMAT.md` na mesma pasta quando for gravar termos ou ADRs)
2. Conduza as rodadas de perguntas focadas **exclusivamente** no escopo do `<ID>`:
   - Descubra fatos do código por conta própria antes de perguntar; deixe para o usuário apenas **decisões** (incluindo como lidar com endpoints `BACK-xxx` caso ainda não estejam prontos — ex.: contrato tipado + MSW/mock vs. integração real).
   - Atualize `GLOSSARY.md` imediatamente sempre que um termo de domínio cristalizar e ofereça ADRs em `docs/adr/` apenas quando os 3 critérios de `domain-modeling` forem atendidos.
3. **Pare e aguarde** as respostas do usuário a cada rodada até que toda a fronteira de decisões esteja resolvida e confirmada.

---

### Etapa 2 — Especificação e Fronteiras de Teste (`to-spec`)

1. Com o entendimento confirmado na Etapa 1, leia **obrigatoriamente** [to-spec/SKILL.md](../to-spec/SKILL.md).
2. Proponha os *seams* (fronteiras públicas de teste no nível mais alto possível) para o `<ID>` e **confirme com o usuário** antes de publicar a Spec.
3. Escreva e publique a Spec completa (seguindo o `<spec-template>` e usando o vocabulário do `GLOSSARY.md`) no tracker configurado (ex.: `.scratch/<id-minusculo>-<slug>/spec.md`).

---

### Etapa 3 — Quebra em Tickets Verticais (`to-tickets`)

1. Leia **obrigatoriamente** [to-tickets/SKILL.md](../to-tickets/SKILL.md).
2. Quebre a Spec do `<ID>` em tickets verticais (*tracer bullets*), cada um entregando um comportamento verificável de ponta a ponta e declarando seus bloqueios (`Blocked by`).
3. Apresente a lista numerada ao usuário (`Quiz the user`) e **aguarde aprovação** da granularidade e das dependências.
4. Publique um arquivo/issue por ticket no tracker configurado (ex.: `.scratch/<id-minusculo>-<slug>/issues/01-<slug>.md`, `02-<slug>.md`...).

---

### Etapa 4 — Implementação com TDD + Code Review (`implement` / `implement-spec` + `tdd` + `code-review`)

1. Pergunte ao usuário (caso ele ainda não tenha especificado) se prefere executar os tickets deste `<ID>`:
   - **Opção A (recomendada para controle fino):** ticket a ticket usando [implement/SKILL.md](../implement/SKILL.md), ou
   - **Opção B (executar todos os tickets desta Spec):** usando [implement-spec/SKILL.md](../implement-spec/SKILL.md).
2. Em **ambos** os modos, leia e aplique rigorosamente:
   - [tdd/SKILL.md](../tdd/SKILL.md) (e consulte [tdd/tests.md](../tdd/tests.md) e [tdd/mocking.md](../tdd/mocking.md)): ciclo estrito **Red → Green**, uma fatia vertical por vez, testando apenas nos *seams* pré-acordados sem acoplar à implementação.
   - Validação contínua: rode `npm run typecheck` e os testes específicos durante o ciclo, e a suíte completa (`npm run test` e `npm run build`) ao final.
   - [code-review/SKILL.md](../code-review/SKILL.md): ao concluir a implementação, rode a revisão paralela nos dois eixos (**Standards** e **Spec**) e corrija eventuais apontamentos antes de encerrar.

---

### Etapa 5 — Encerramento do `<ID>`

1. Marque os tickets da Spec como resolvidos conforme `docs/agents/issue-tracker.md`.
2. Atualize o status do `<ID>` em [BACKLOG.md](../../BACKLOG.md) para `concluido`.
3. Apresente um resumo objetivo do que foi entregue e **pare**, aguardando o próximo comando `/run <PROXIMO-ID>` do usuário.
