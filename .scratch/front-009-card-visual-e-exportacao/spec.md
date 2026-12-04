# FRONT-009: Card Visual Compartilhável & Exportação WhatsApp/PDF

**Status:** resolved

## Problem Statement

Depois de simular sua **Cesta Semanal** ou concluir uma compra no **Modo Mercado**, o **Usuário** (e o **Visitante** em teste) quer mostrar o resultado econômico e nutricional para outras pessoas em Stories, Reels, TikTok ou WhatsApp, enviar a lista de compras organizada por **Setor do Mercado** para alguém da família comprar no corredor ou salvar/imprimir um documento completo com lista e **Cardápio Semanal**. Hoje, o único caminho é tirar múltiplos prints recortados da tela ou copiar nomes de alimentos manualmente, além de não existir uma página pública limpa para compartilhar um **Plano Semanal** sem expor dados pessoais da **Sessão Autenticada**.

## Solution

Integrar o frontend aos recursos de compartilhamento e exportação (`BACK-011`) preservando estritamente a navegação em 3 abas (`Simular`, `Mercado`, `Catálogo`):

1. **Drawer dedicado "Compartilhar & Exportar"**, acessível pelo resumo da **Cesta Semanal** e diretamente em cada semana salva no painel de **Histórico & Meus Preços**.
2. **Experiência imediata para qualquer cesta ativa** (inclusive **Visitante** ou cesta local não salva): pré-visualização fiel do **Card Visual** (`9:16`) com a manchete econômico-proteica, download nativo em imagem PNG (`1080×1920`) e cópia rápida formatada por **Setor do Mercado** para WhatsApp.
3. **Recursos persistidos do Plano Semanal (`BACK-011`)**: salvamento em 1 clique da cesta atual (ou convite de login com retomada automática do Drawer para **Visitante**) liberando geração sob demanda, cópia e revogação do link público, exportação oficial de texto para WhatsApp (incluindo roteiro culinário) e download autenticado do PDF do servidor.
4. **Visão pública de Resumo Compartilhado (`/?share=<token>` e `/compartilhado/<token>`)**: página pública somente leitura exibindo o **Card Visual** compartilhável, métricas da semana, lista por **Setor do Mercado**, itens da **Despensa**, **Cardápio Semanal** (quando houver) e aviso educativo, sem exigir autenticação e sem expor dados pessoais.

## User Stories

1. Como **Usuário** ou **Visitante** visualizando o resumo da minha **Cesta Semanal**, quero tocar em **"Compartilhar / Exportar"** sem sair das 3 abas principais para abrir as opções de compartilhamento em um Drawer ergonômico no celular.
2. Como **Visitante** testando o app sem conta, quero visualizar imediatamente o **Card Visual** com o resumo da minha semana (*"Minha semana com Xg proteína/dia gastando R$ Y"*), baixar a imagem pronta para Stories/Reels/TikTok e copiar um resumo organizado por **Setor do Mercado** para WhatsApp.
3. Como **Visitante** tocando em gerar link público ou baixar PDF oficial, quero receber um convite claro para entrar ou criar minha conta gratuita sem perder minha **Cesta Semanal** atual e retomar o Drawer **Compartilhar & Exportar** automaticamente após o login.
4. Como **Usuário** com uma **Cesta Semanal** ainda não salva no histórico (ou recém-alterada por **Troca Econômica** / ajuste local), quero ver um botão em 1 clique para salvar a semana e liberar o link público e o download de PDF no mesmo Drawer.
5. Como **Usuário** com um **Plano Semanal** salvo na conta, quero baixar um **Card Visual** em PNG (`1080×1920`, proporção `9:16`) com marca RendePrato, manchete proteica/financeira, meta de proteína, calorias diárias, destaques de economia/**Despensa** e aviso educativo, ou enviá-lo diretamente via compartilhamento nativo do celular quando suportado.
6. Como **Usuário**, quero escolher explicitamente **"Gerar link público"** para criar ou recuperar o `shareToken` idempotente daquela semana na API apenas quando desejar publicar o resumo, evitando criação involuntária de links públicos.
7. Como **Usuário** com link público ativo, quero copiar a URL `/?share=<shareToken>`, acioná-la pelo compartilhamento nativo do aparelho quando disponível e revogá-la com confirmação inline quando não quiser mais deixá-la pública.
8. Como **Usuário**, quero copiar o texto oficial formatado para WhatsApp (`GET .../export/whatsapp`), recebendo confirmação visual `"Copiado!"` (ou fallback selecionável caso a API de área de transferência esteja bloqueada) e atalho opcional para abrir direto no WhatsApp (`wa.me`).
9. Como **Usuário**, quero baixar o PDF completo do **Plano Semanal** (`rendeprato-plano-{planId}.pdf`) em um toque, com requisição autenticada protegida por renovação *single-flight* do token e feedback claro de carregamento ou erro recuperável.
10. Como **Usuário** consultando semanas passadas no painel **Histórico & Meus Preços**, quero tocar em **"Compartilhar / Exportar"** diretamente em qualquer semana salva para baixar seu **Card Visual**, copiar o WhatsApp, gerar/revogar link ou baixar o PDF sem sobrescrever minha **Cesta Semanal** ativa no **Modo Mercado**.
11. Como destinatário abrindo um link público `/?share=<shareToken>` (ou `/compartilhado/<shareToken>`), quero visualizar o **Resumo Compartilhado** completo sem precisar fazer login, conferindo o **Card Visual**, a lista por **Setor do Mercado** em modo leitura, a **Despensa** utilizada, o **Cardápio Semanal** (quando disponível) e o aviso educativo, sem nenhum dado pessoal do autor.
12. Como destinatário abrindo um link inválido ou revogado (`404`), quero ver uma mensagem clara informando que o resumo não está mais disponível e um botão para montar minha própria **Cesta Semanal** no simulador (preservando minha eventual sessão local ao limpar o parâmetro de compartilhamento).
13. Como destinatário sofrendo falha de conexão ao abrir um link compartilhado, quero ver um alerta recuperável com opção **"Tentar novamente"** ou voltar para o simulador principal.

## Implementation Decisions

- **Preservação das 3 abas e pontos de entrada**: manter exatamente `Simular`, `Mercado` e `Catálogo`. O acesso ao compartilhamento ocorre via Drawer dedicado acionado pelo resumo da cesta no **Modo Mercado** e pelos cards de semanas salvas no Drawer de histórico.
- **Formato do link público e rota estática PWA (ADR-0002)**: links compartilháveis são construídos na origem atual como `/?share=<shareToken>`, mantendo compatibilidade imediata com a casca estática do Service Worker (`'/'`) sem exigir reescrita de rota no servidor de arquivos; a inicialização também aceita `/compartilhado/<shareToken>` caso o ambiente suporte rotas de caminho. Ao voltar ao simulador a partir de um resumo público, limpar apenas o marcador da URL via History API sem apagar cesta local ou **Sessão Autenticada** existente.
- **Download de PDF autenticado via `Blob` (ADR-0001 e ADR-0002)**: como `GET /api/v1/plans/{planId}/export/pdf` exige `Authorization: Bearer`, o cliente HTTP usa `fetch` autorizado compartilhando a mesma fila *single-flight* de refresh de JWT para obter um `Blob` `application/pdf`, valida resposta não vazia e assinatura/content-type, e dispara download via `ObjectURL` temporário com revogação imediata após o clique.
- **Contratos tipados e normalização defensiva para `BACK-011`**: ampliar cliente e tipos para `createPlanShare`, `revokePlanShare`, `getSharedPlan`, `exportPlanWhatsApp` e `exportPlanPdf`, rejeitando respostas JSON ou binárias malformadas com `ApiError` HTTP `502` e preservando `404` semântico em `getSharedPlan` (token inexistente ou revogado).
- **Renderização do Card Visual e exportação PNG `1080×1920` via Canvas 2D nativo**: exibir prévia HTML acessível dentro do Drawer (e no **Resumo Compartilhado**) e gerar o arquivo PNG vertical `1080×1920` via módulo puro sobre Canvas 2D do navegador (sem adicionar bibliotecas externas pesadas nem acoplamento a estilos Tailwind CSS v4 `oklch`). Utilizar `navigator.share({ files })` apenas quando `navigator.canShare` suportar arquivos, recorrendo automaticamente a download direto em PNG caso contrário ou se o usuário cancelar/não houver suporte.
- **Cesta local vs. Plano Semanal persistido**: o Drawer opera sobre um alvo explícito (`cesta ativa` ou `semana salva do histórico`). Para **Cesta Semanal** ativa ainda não salva, **Card Visual** (HTML/PNG) e formatador local para WhatsApp funcionam imediatamente offline/Visitante; geração/revogação de link público, WhatsApp oficial com roteiro do servidor e PDF requerem **Sessão Autenticada** + `planId` salvo, oferecendo salvamento em 1 clique no próprio Drawer (ou login com retomada automática). Tokens públicos gerados são memorizados na sessão por `planId` até revogação explícita, nunca criados automaticamente ao abrir o Drawer.
- **Acesso pelo Histórico sem contaminar o Modo Mercado ativo**: abrir o compartilhamento a partir de uma semana do histórico carrega o detalhe correspondente (`GET /api/v1/plans/{planId}`) em escopo próprio de inspeção/compartilhamento, preservando intactos a cesta e os checkboxes atuais do **Modo Mercado**.
- **Vocabulário e conformidade educativa**: usar estritamente os termos do `GLOSSARY.md` (**Resumo Compartilhado**, **Card Visual**, **Cesta Semanal**, **Plano Semanal**, **Modo Mercado**, **Setor do Mercado**, **Despensa**, **Cardápio Semanal**) e incluir o aviso educativo de planejamento alimentar não substitutivo de nutricionista no Card Visual, no texto WhatsApp e no Resumo Compartilhado.

## Testing Decisions

- **Seam 1 — Integração completa de UI (`App` com `fetch` stubado e mocks leves de Canvas/Clipboard/Blob/Share)**: validar abertura do Drawer em `BasketSummary` e `HistoryPricesDrawer` mantendo 3 abas; download PNG e cópia rápida de WhatsApp para Visitante/cesta não salva; login + retomada e salvamento em 1 clique; geração sob clique, cópia, revogação confirmada, exportação WhatsApp (incluindo fallback quando clipboard falha) e download `Blob` de PDF com erros recuperáveis; e visualização pública `/?share=<token>` / `/compartilhado/<token>` (dados completos sem PII, `404` revogado, retry de rede e retorno seguro ao simulador).
- **Seam 2 — Contrato HTTP (`rendePratoApi`) & lógica pura de compartilhamento/exportação**: validar headers JWT, refresh *single-flight* no `401` inclusive para `Blob` PDF, rejeição `502` de respostas malformadas, `404` em `getSharedPlan`, extração/limpeza de `shareToken` na URL, formatação determinística do texto local de WhatsApp por **Setor do Mercado** e geração determinística do Card Visual Canvas `1080×1920`.
- Todas as verificações devem observar comportamento visível, requisições HTTP e contratos públicos sem depender de estado interno de hooks ou classes utilitárias privadas.

## Out of Scope

- Alterações no backend `rendeprato-api` (os endpoints `BACK-011` já estão concluídos).
- Adição de quarta aba na navegação principal ou uso de biblioteca de roteamento SPA externa.
- Compartilhamento para múltiplos moradores (`FRONT-011`) e fila offline automática de alterações (`FRONT-010`).
- Geração de PDF no cliente quando offline ou renderização server-side de imagens OG.

## Further Notes

- Garantir acessibilidade no Drawer (`role="dialog"`, foco/fechamento via `Escape`) e alvos tocáveis mínimos para uso móvel com uma mão.
- Sempre revogar `ObjectURL` temporários após concluir o disparo de download de imagem PNG ou documento PDF.
