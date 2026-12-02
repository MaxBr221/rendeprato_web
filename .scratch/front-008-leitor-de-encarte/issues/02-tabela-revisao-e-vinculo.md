# 02: Tabela de revisão editável e vínculo manual de Ofertas de Encarte

**What to build:** Após a resposta de extração de `POST /api/v1/flyer/extract`, renderiza dentro do Drawer **"Leitor de Encarte"** uma tabela responsiva para revisão de cada **Oferta de Encarte** lida pelo Gemini: nome extraído do encarte, unidade lida, selo de confiança (`Alta`, `Média`, `Baixa`, `Sem vínculo`), seleção de inclusão na simulação, edição de **Preço de Prateleira** promocional com validação estrita (`R$ 0,01` a `R$ 5.000,00`) e seletor do **Catálogo** para vincular manualmente itens `NONE` ou corrigir sugestões imprecisas, consolidando linhas duplicadas para o mesmo alimento pelo menor preço revisado. Verificado nos Seams 1 e 2.

**Blocked by:** 01: Captura, upload multipart e pré-validação no Drawer "Leitor de Encarte"

**Status:** resolved

- [ ] Tabela responsiva lista todas as linhas retornadas por `extractFlyerOffers`, exibindo produto lido no folheto, unidade extraída, preço sugerido editável, selo de confiança legível em português e alimento sugerido do catálogo.
- [ ] Linhas com alimento vinculado iniciam selecionadas por padrão; linhas `NONE` iniciam desmarcadas e são marcadas automaticamente quando o usuário vincula um alimento do catálogo (impedindo confirmar linha marcada sem alimento vinculado).
- [ ] Campo de preço por linha valida entrada monetária entre `R$ 0,01` e `R$ 5.000,00` antes de habilitar/aplicar as promoções.
- [ ] Catálogo ativo é carregado dentro do fluxo de revisão com tratamento de erro recuperável caso a listagem falhe offline.
- [ ] Múltiplas linhas marcadas vinculadas ao mesmo `foodId` consolidam automaticamente para o menor preço entre si (`Map`/`Record` e `promotionalFoodIds` sem duplicatas), validado em testes puros (Seam 2) e de integração no Drawer (Seam 1).
