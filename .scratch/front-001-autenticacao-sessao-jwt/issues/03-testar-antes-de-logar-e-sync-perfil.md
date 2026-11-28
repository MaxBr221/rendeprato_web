# 03: Fluxo "Testar Antes de Logar" e Sincronização do Perfil Padrão via `/users/me`

**What to build:** Implementar o fluxo **"Testar Antes de Logar"** para que o **Visitante** simule sua 1ª **Cesta Semanal** sem login e receba convites contextuais para entrar/criar conta ao tentar **Salvar semana na conta**, **Salvar preços na conta** (quando houver **Preços de Prateleira** personalizados), sincronizar o **Perfil Padrão** ou iniciar uma 2ª simulação após já ter testado o planejador (com opção de continuar testando como visitante). Ao autenticar, preservar a **Cesta Semanal** atual e conectar a porta `UserPreferencesPort` a `GET/PUT /api/v1/users/me` (sincronizando preferências locais quando a conta ainda não tiver defaults, ou hidratando do servidor sem apagar a compra ativa no **Modo Mercado**).

**Blocked by:** 02: Modal de Login, Cadastro, Recuperação de Senha e Minha Conta no Cabeçalho

**Status:** resolved

- [x] **Visitante** simula a 1ª **Cesta Semanal** livremente sem tela de login bloqueando o uso inicial.
- [x] Ao tentar **Salvar semana na conta**, **Salvar preços na conta** ou iniciar uma 2ª simulação como **Visitante**, o convite contextual abre a tela de entrada (permitindo no aviso da 2ª simulação escolher continuar testando sem conta).
- [x] Entrar ou criar conta a partir de qualquer convite preserva integralmente a **Cesta Semanal** ativa e os **Preços de Prateleira** já preenchidos.
- [x] Ao autenticar ou abrir já autenticado, o **Perfil Padrão** sincroniza com `GET/PUT /api/v1/users/me` (enviando preferências locais quando o perfil remoto estiver vazio ou carregando do servidor quando preenchido, sem sobrescrever cesta ativa no **Modo Mercado**), e salvar **Perfil Padrão** logado persiste via `PUT /api/v1/users/me`.
