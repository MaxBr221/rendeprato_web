# 01: Card Visual 9:16 HTML/PNG e cópia rápida WhatsApp na Cesta Semanal

**What to build:** Abre o Drawer dedicado **"Compartilhar & Exportar"** a partir de um novo botão no resumo da **Cesta Semanal** (mantendo estritamente as 3 abas principais), exibindo o **Card Visual** pronto para Stories/Reels/TikTok com a manchete econômico-proteica (`"Minha semana com Xg proteína/dia gastando R$ Y"`), orçamento utilizado, calorias diárias, destaques de **Despensa**/**Troca Econômica** e aviso educativo, permitindo download direto em PNG `1080×1920` via Canvas 2D nativo (ou envio por Web Share API quando disponível) e cópia rápida de lista formatada por **Setor do Mercado** para WhatsApp (incluindo feedback visual e fallback selecionável caso a área de transferência falhe), funcionando inclusive para **Visitante** e cestas ainda não salvas. Verificado nos Seams 1 e 2.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Botão **"Compartilhar / Exportar"** visível no resumo da **Cesta Semanal** abre o Drawer dedicado preservando exatamente as 3 abas principais (`Simular`, `Mercado`, `Catálogo`), fechando via botão dedicado ou tecla `Escape`.
- [x] Prévia acessível do **Card Visual** (`9:16`) renderiza manchete, objetivo, gasto/orçamento, proteína diária, calorias diárias, economias/**Despensa** quando presentes e aviso educativo de não substituição de nutricionista.
- [x] Gerador Canvas 2D puro exporta PNG `1080×1920` via `Blob` com limpeza de `ObjectURL`, utilizando compartilhamento nativo de arquivo quando suportado e recaindo no download `.png` caso contrário ou se cancelado pelo navegador.
- [x] Ação **"Copiar resumo para WhatsApp"** formata e copia a lista agrupada por **Setor do Mercado** (mais **Despensa** e aviso educativo) com feedback `"Copiado!"` e fallback com campo de texto selecionável se a API de área de transferência falhar.
- [x] Cobertura de testes TDD para geração/formatação pura no Seam 2 e abertura, download PNG e cópia local (inclusive como **Visitante**) no Seam 1.
