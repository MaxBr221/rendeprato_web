# 02: Modal de Login, Cadastro, Recuperação de Senha e Minha Conta no Cabeçalho

**What to build:** Adicionar no cabeçalho fixo o botão discreto **Entrar** (para **Visitante**) ou o atalho com o nome do **Usuário** autenticado (mantendo a barra inferior móvel ergonômica de 3 abas), abrindo uma modal acessível com abas **Entrar** e **Criar conta**, validação prévia (e-mail válido, senha de 8 a 72 caracteres), link **"Esqueci minha senha"** com aviso transparente de disponibilidade futura por e-mail, exibição clara de erros `400`/`401`/`409` em `ProblemDetail` e painel **Minha conta** permitindo editar o nome via `PUT /api/v1/users/me` e encerrar a sessão via `POST /api/v1/auth/logout`.

**Blocked by:** 01: Cliente HTTP Autenticado, Sessão JWT Persistente e Refresh Single-Flight

**Status:** resolved

- [x] O cabeçalho exibe **Entrar** para **Visitante** ou o nome do **Usuário** quando autenticado, preservando exatamente as 3 abas no rodapé móvel (`Simular`, `Mercado`, `Catálogo`).
- [x] O **Visitante** consegue se cadastrar (`POST /api/v1/auth/register`), entrar (`POST /api/v1/auth/login`), visualizar erros de conflito/credenciais (`409`/`401`) sem perder o formulário e acessar o aviso transparente de **"Esqueci minha senha"**.
- [x] O **Usuário** autenticado consegue abrir **Minha conta**, atualizar o próprio nome (`PUT /api/v1/users/me`) e clicar em **Sair** (`POST /api/v1/auth/logout`), retornando ao estado de **Visitante**.
