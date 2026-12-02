# 02: Salvar semana na conta, vínculo ativo, checklist sincronizado e concluir/reabrir

**What to build:** Conectar o botão **"Salvar semana na conta"** à criação real de um **Plano Semanal** (`POST /api/v1/plans`) com título automático amigável, vincular o `planId` e seus `planItemId`s na sessão ativa (retrocompatível com sessões antigas no `localStorage`), sincronizar marcações do carrinho no **Modo Mercado** (`PATCH /api/v1/plans/{planId}/items/{itemId}`), permitir **"Concluir compra"** e **"Reabrir semana"** (`PATCH /status`) com bloqueio claro de edições enquanto concluído e desvincular com segurança ao aplicar **Troca Econômica**, recalcular ou simular nova semana.

**Blocked by:** 01: Contratos BACK-004/007 e sincronização de Meus Preços do Bairro

**Status:** resolved

- [x] Ao clicar em **"Salvar semana na conta"** autenticado, grava a **Cesta Semanal** em `POST /api/v1/plans` com título padrão automático (sem diálogo obrigatório), exibe selo **"Salva no histórico"** e trata erros offline/`5xx` mantendo o botão disponível para nova tentativa.
- [x] **Visitante** clicando em salvar continua sendo convidado a entrar/criar conta preservando integralmente a cesta para salvar após autenticar.
- [x] Com um **Plano Semanal** ativo vinculado, marcar/desmarcar itens no **Modo Mercado** envia `PATCH` para o item correspondente e o resumo permite alternar **"Concluir compra"** / **"Reabrir semana"** (travando marcação de itens com aviso claro enquanto `Concluída`).
- [x] Aplicar **Troca Econômica**, **"Desfazer troca"**, recalcular preços/**Despensa** ou iniciar nova simulação desvincula o plano salvo anterior sem apagar o histórico remoto, liberando **"Salvar semana na conta"** novamente.
