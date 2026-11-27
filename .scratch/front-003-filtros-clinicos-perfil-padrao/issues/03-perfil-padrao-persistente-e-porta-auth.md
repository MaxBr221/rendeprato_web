# 03: Perfil Padrão Persistente e Porta Pronta para Autenticação

**What to build:** Introduzir uma porta desacoplada para carregamento e salvamento do **Perfil Padrão** do usuário (orçamento semanal, objetivo, meta proteica e cada **Restrição Alimentar** combinada) com adaptador local tolerante a falhas pronto para conectar a `GET/PUT /api/v1/users/me` quando a autenticação JWT (`FRONT-001` / `BACK-003`) for implementada. Pré-preencher o formulário a partir do **Perfil Padrão** quando o app abrir sem uma **Cesta Semanal** ativa (preservando cestas em andamento no **Modo Mercado**) e oferecer ações no formulário para salvar, restaurar e remover o **Perfil Padrão**.

**Blocked by:** 01: Filtros Clínicos Educativos e Restrições Combinadas no Simulador

**Status:** resolved

- [x] A porta de preferências (`UserPreferencesPort`) permite carregar, salvar e remover o **Perfil Padrão** localmente com validação segura contra dados corrompidos.
- [x] O formulário oferece botão para **Salvar como perfil padrão** (exibindo feedback claro de salvamento no aparelho pronto para sincronização futura no login), **Restaurar perfil padrão** quando o formulário divergir do perfil salvo e opção para **Remover perfil padrão**.
- [x] Ao abrir o app sem **Cesta Semanal** ativa, orçamento, objetivo, meta proteica e restrições iniciam preenchidos pelo **Perfil Padrão** salvo; ao abrir já havendo **Cesta Semanal** no mercado, a cesta salva e a abertura na aba **Mercado** permanecem intactas.
