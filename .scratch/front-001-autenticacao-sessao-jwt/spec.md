# FRONT-001: Autenticação, Sessão JWT e Fluxo "Testar Antes de Logar"

**Status:** resolved

## Problem Statement

O RendePrato já permite simular uma **Cesta Semanal**, navegar no **Modo Mercado** e configurar um **Perfil Padrão** local, mas ainda não possui identidade de **Usuário**, telas de autenticação nem gerenciamento de **Sessão Autenticada** conectado ao módulo `auth` da API (`BACK-003`). Como resultado:

1. Quem cria conta ou retorna ao app em outro aparelho não consegue autenticar-se, manter a sessão ativa ao reabrir o PWA no supermercado nem sincronizar seu **Perfil Padrão** com `GET/PUT /api/v1/users/me`.
2. Não há fluxo guiado de **"Testar Antes de Logar"**: o **Visitante** precisa simular sua primeira **Cesta Semanal** sem barreiras e só ser convidado a entrar/criar conta quando tentar salvar sua semana, seus **Preços de Prateleira**, sincronizar seu **Perfil Padrão** ou iniciar uma nova simulação após já ter testado o planejador.
3. Requisições autenticadas concorrentes com Access Token expirado poderiam disparar múltiplas chamadas ao refresh rotacionado (`ADR-0002` do backend), causando detecção de reuso e revogação indesejada da **Sessão Autenticada**.

## Solution

Integrar o cliente HTTP e a interface do RendePrato aos endpoints de autenticação e perfil do backend (`BACK-003`), persistindo a **Sessão Autenticada** em `localStorage` com renovação automática em fila única (*single-flight*, conforme ADR-0001), oferecendo acesso discreto no cabeçalho fixo para Login, Cadastro, aviso transparente de Recuperação de Senha e Minha Conta (sem alterar a barra inferior de 3 abas no celular), guiando o **Visitante** no fluxo **"Testar Antes de Logar"** e sincronizando automaticamente o **Perfil Padrão** com `GET/PUT /api/v1/users/me`.

## User Stories

1. Como **Visitante** acessando o app pela primeira vez, quero preencher orçamento, objetivo, proteína e cada **Restrição Alimentar** e simular minha 1ª **Cesta Semanal** imediatamente sem tela de login bloqueando a entrada.
2. Como **Visitante** que já testou sua 1ª **Cesta Semanal**, quero ser convidado de forma clara e não punitiva a entrar ou criar conta quando clicar para **Salvar semana na conta**, **Salvar preços na conta** (quando personalizar **Preços de Prateleira**), ou ao disparar uma nova simulação após a 1ª cesta (podendo ainda optar por continuar simulando como **Visitante**).
3. Como **Visitante** abrindo a tela de entrada pelo cabeçalho ("Entrar") ou por um convite contextual, quero alternar facilmente entre **Entrar** e **Criar conta**, informando nome, e-mail e senha (mínimo de 8 caracteres) no cadastro.
4. Como **Visitante** na tela de login que esqueceu sua senha, quero clicar em **"Esqueci minha senha"** e receber uma orientação transparente informando que a redefinição automática por e-mail ainda será habilitada em atualização futura, sem promessas ou erros falsos.
5. Como **Usuário** que erra e-mail/senha ou tenta cadastrar um e-mail já existente, quero visualizar as mensagens amigáveis vindas do formato RFC 7807 `ProblemDetail` (`400`, `401`, `409`) diretamente no formulário sem perder os dados digitados.
6. Como **Usuário** que entrou ou criou conta a partir de um convite no meio de uma compra ou simulação, quero que minha **Cesta Semanal** atual e os **Preços de Prateleira** já preenchidos permaneçam preservados após autenticar, sem precisar refazer nada.
7. Como **Usuário** que fecha o navegador ou PWA em casa e reabre no corredor do supermercado, quero continuar com minha **Sessão Autenticada** ativa automaticamente.
8. Como **Usuário** cujo Access Token JWT expirou após 15 minutos, quero que o cliente renove a sessão automaticamente em fila única usando meu Refresh Token (rotacionando o par de tokens sem provocar erro de reuso em requisições simultâneas) e, caso o Refresh Token também tenha expirado/revogado, encerrar a sessão com aviso claro para entrar novamente.
9. Como **Usuário** autenticado clicando em meu nome no cabeçalho, quero abrir **Minha conta** para visualizar meu e-mail, editar meu nome de exibição via `PUT /api/v1/users/me`, ver minhas preferências sincronizadas e clicar em **Sair** (chamando `POST /api/v1/auth/logout` e limpando a sessão local).
10. Como **Usuário** autenticado salvando meu **Perfil Padrão** no formulário (ou fazendo login já possuindo um **Perfil Padrão** local enquanto a conta no servidor ainda não tem preferências definidas), quero sincronizar automaticamente essas preferências com `GET/PUT /api/v1/users/me`.
11. Como **Usuário** autenticado cujo perfil no servidor já possui **Perfil Padrão** definido, quero receber essas preferências ao entrar (sem sobrescrever uma **Cesta Semanal** ativa em andamento no **Modo Mercado**).
12. Como **Usuário** autenticado interagindo com os atalhos de **Salvar semana na conta** ou **Salvar preços na conta**, quero receber feedback honesto indicando que a sessão já está autenticada e que a compra atual segue salva no aparelho até a sincronização em nuvem do histórico/preços (`BACK-004`/`BACK-007`).

## Implementation Decisions

- **Contratos e Cliente HTTP Autenticado (`BACK-003` + ADR-0001)**:
  - Adicionar tipos de domínio e resposta alinhados aos DTOs Java do `BACK-003`: credenciais de login/cadastro, resposta de tokens (`tokenType`, `accessToken`, `refreshToken`, `expiresInSeconds`, `user`), perfil completo (`UserProfileResponse`) e atualização (`UpdateUserProfileRequest`).
  - Persistir a **Sessão Autenticada** de forma tolerante a falhas no `localStorage`, permitindo leitura, gravação e limpeza segura.
  - Disponibilizar operações de autenticação (`register`, `login`, `refresh`, `logout`) e perfil (`getMe`, `updateMe`).
  - Todas as requisições que exigem autorização injetam `Authorization: Bearer <accessToken>`; ao receber `401`, acionam uma fila única (*single-flight*) compartilhada para `POST /api/v1/auth/refresh` (impedindo chamadas concorrentes com o mesmo Refresh Token rotacionado), atualizam a sessão com o novo par de tokens e repetem a requisição original uma única vez. Se o refresh falhar (`401`/`403`), limpam a sessão local e notificam o estado de expiração.
- **Superfície de Autenticação e Minha Conta (preservando as 3 abas no rodapé)**:
  - O cabeçalho superior fixo passa a exibir um botão discreto **Entrar** para **Visitante** ou um chip com o primeiro nome do **Usuário** para abrir a modal **Entrar / Criar conta** ou **Minha conta** (deixando a barra inferior móvel intacta com as 3 abas `Simular`, `Mercado`, `Catálogo`).
  - A modal oferece abas **Entrar** e **Criar conta**, validação local prévia alinhada às regras do backend (e-mail válido, senha de 8 a 72 caracteres no cadastro), link **"Esqueci minha senha"** abrindo painel informativo transparente (sem endpoint inexistente), exibição de erros `ProblemDetail` (`400`/`401`/`409`) e, quando autenticado, o painel **Minha conta** com edição de nome (`PUT /api/v1/users/me`) e botão **Sair** (`POST /api/v1/auth/logout`).
- **Fluxo "Testar Antes de Logar"**:
  - Registrar no estado local quando o **Visitante** já concluiu ao menos uma simulação de **Cesta Semanal**.
  - A primeira simulação é sempre imediata e livre de login.
  - Enquanto for **Visitante**:
    - No resumo da **Cesta Semanal** e nos banners de **Preços de Prateleira** (no **Modo Mercado** e no **Catálogo**), exibir atalho contextual **Salvar semana na conta** / **Salvar preços na conta** que abre a modal de login/cadastro com mensagem contextualizada ao motivo do convite.
    - Ao disparar uma **2ª simulação** na aba **Simular** sem **Sessão Autenticada**, exibir um convite contextual amigável (com opção de **Criar conta / Entrar** para salvar futuras semanas e preferências, ou **Continuar testando sem conta** para prosseguir com a nova simulação sem bloqueio definitivo).
    - Ao clicar em **Salvar como perfil padrão**, salva localmente como já existe e oferece atalho sutil para **Entrar e sincronizar** na conta.
- **Sincronização do Perfil Padrão com `/api/v1/users/me`**:
  - Estender a integração de **Perfil Padrão** para operar em conjunto com a **Sessão Autenticada**:
    - Ao iniciar já autenticado ou logo após login/cadastro, buscar `GET /api/v1/users/me`. Se o servidor retornar preferências padrão configuradas (`defaultWeeklyBudgetBrl`, `defaultGoal`, etc.), hidratar o **Perfil Padrão** local (sem apagar uma **Cesta Semanal** ativa no **Modo Mercado**). Se o servidor ainda não possuir preferências definidas e houver um **Perfil Padrão** local salvo, enviar automaticamente via `PUT /api/v1/users/me` para sincronizar a conta recém-criada.
    - Quando o **Usuário** autenticado clica em **Salvar como perfil padrão** no formulário, além de atualizar localmente, envia `PUT /api/v1/users/me` preservando o nome atual da conta e exibindo confirmação de sincronização com a conta.

## Testing Decisions

- **O que define um bom teste**: validar comportamento observável nos limites públicos da aplicação e da camada HTTP/sessão sem acoplar a hooks privados ou estrutura interna de componentes.
- **Seam 1 — Integração de UI na Aplicação Completa**:
  - Renderizar a aplicação completa simulando `fetch` e `localStorage`, cobrindo: 1ª simulação livre como **Visitante**, convites contextuais ao salvar semana/preços ou disparar 2ª simulação (incluindo continuar como visitante), cadastro e login com erros `401`/`409` em `ProblemDetail`, aviso informativo de recuperação de senha, preservação da **Cesta Semanal** ativa após autenticar, sincronização automática do **Perfil Padrão** com `GET/PUT /api/v1/users/me`, edição do nome em **Minha conta** e **Sair** via `/api/v1/auth/logout`.
- **Seam 2 — Fronteira HTTP Autenticada & Sessão JWT (`rendePratoApi` + `AuthSessionStorage`)**:
  - Validar `register`, `login`, `refresh`, `logout`, `getMe`, `updateMe`, persistência e recuperação tolerante a JSON inválido da **Sessão Autenticada**, injeção de `Authorization: Bearer`, renovação automática *single-flight* sob duas chamadas concorrentes com `401` (assegurando apenas 1 chamada a `/api/v1/auth/refresh`) e limpeza da sessão quando o refresh falha.

## Out of Scope

- Endpoints de salvamento remoto de históricos de cestas (`BACK-007` / `FRONT-007`) e tabela remota de preços regionais (`BACK-004` / `FRONT-007`).
- Envio real de e-mail / token de redefinição de senha via SMTP (fora de escopo do `BACK-003`).
- Consentimento explícito de termos LGPD no cadastro (`FRONT-012` / `BACK-017`).
- Paywall/assinaturas (`FRONT-013`) e painel B2B (`FRONT-014`).

## Further Notes

- As rotas públicas da API (`POST /api/v1/planner/simulate`, `GET /api/v1/foods`, `GET /api/v1/foods/best-protein-value`) continuam sem necessidade de cabeçalho `Authorization` quando em modo **Visitante** (e não devem falhar caso o usuário esteja deslogado).
