# 02: Integração BACK-011 — Link público revogável, WhatsApp oficial, PDF Blob e atalho no Histórico

**What to build:** Integra os endpoints autenticados do `BACK-011` para um **Plano Semanal** salvo na conta: salvamento em 1 clique da **Cesta Semanal** atual no próprio Drawer para **Usuário** (ou convite de login/cadastro com retomada automática do Drawer sem perda de dados para **Visitante**), geração sob clique e cópia de link público (`/?share=<shareToken>`), revogação com confirmação inline, exportação oficial formatada para WhatsApp (com atalho `wa.me`), download autenticado de PDF via `Blob` com renovação *single-flight* do token e tratamento de erros recuperáveis (`401`/`404`/rede/malformado), além do botão direto **"Compartilhar / Exportar"** em cada semana listada no painel de **Histórico & Meus Preços** carregando os detalhes do plano sem substituir a **Cesta Semanal** ativa no **Modo Mercado**. Verificado nos Seams 1 e 2.

**Blocked by:** 01: Card Visual 9:16 HTML/PNG e cópia rápida WhatsApp na Cesta Semanal

**Status:** resolved

- [x] Cliente HTTP expõe contratos tipados e validados para criação/revogação de link público, exportação WhatsApp e download binário `Blob` de PDF compartilhando o mecanismo central *single-flight* de refresh JWT e rejeitando respostas inválidas com erro `502`.
- [x] No Drawer aberto para **Cesta Semanal** não salva (ou após edição/troca local), exibe convite de login para **Visitante** (com retomada automática) ou botão em 1 clique **"Salvar semana e liberar link/PDF"** para **Usuário**.
- [x] Para **Plano Semanal** salvo, geração explícita por clique (`POST /share`), cópia/compartilhamento do link `/?share=<shareToken>` com cache em sessão por plano, e revogação com confirmação inline (`DELETE /share`) sem criar tokens ao abrir o Drawer.
- [x] Exportação oficial de WhatsApp (`GET .../export/whatsapp` + atalho `wa.me`) e download de `rendeprato-plano-{planId}.pdf` via `Blob` + `ObjectURL` funcionam com estados de carregamento e alertas recuperáveis com retry.
- [x] Cards de semanas no painel de **Histórico & Meus Preços** oferecem **"Compartilhar / Exportar"**, carregando o detalhe do plano escolhido no Drawer sem sobrescrever a lista nem o checklist ativos no **Modo Mercado**.
- [x] Cobertura completa nos Seams 1 e 2 (contratos HTTP/Blob e fluxos completos no `<App />`).
