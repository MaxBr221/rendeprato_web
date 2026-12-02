# FRONT-008: Leitor de Encarte de Supermercado (Câmera / Upload)

**Status:** resolved

## Problem Statement

Ao ver promoções no folheto semanal do supermercado ou receber o encarte no celular, o **Usuário** precisa digitar e ajustar manualmente os preços alimento por alimento para descobrir se vale a pena aproveitar aquelas ofertas na sua **Cesta Semanal**. Como esse processo é lento no celular e as ofertas semanais podem diferir dos seus **Preços de Prateleira** habituais, o usuário acaba ignorando encartes promocionais ou contaminando seus preços fixos do bairro na conta.

## Solution

Integrar o frontend ao leitor multimodal de encartes (`POST /api/v1/flyer/extract`, `BACK-009`) e à priorização promocional na simulação (`promotionalFoodIds` em `POST /api/v1/planner/simulate`) por meio de um Drawer dedicado **"Leitor de Encarte"** acessível a partir da tela de simulação — mantendo estritamente as 3 abas principais (`Simular`, `Mercado`, `Catálogo`). O **Usuário** fotografa pela câmera traseira ou envia imagem da galeria (JPEG/PNG/WebP até 5 MB), revisa em tabela editável cada **Oferta de Encarte** lida pelo Gemini (corrigindo preço, vínculo com alimento do catálogo e inclusão/exclusão) e simula imediatamente a **Cesta Semanal** priorizando essas promoções, mantendo-as separadas dos **Preços de Prateleira** sincronizados na conta salvo quando optar explicitamente por gravá-las também em Meus Preços do Bairro.

## User Stories

1. Como **Visitante** explorando a simulação, quero tocar no atalho de **Leitor de Encarte** para conhecer o recurso e receber um convite claro para entrar ou criar minha conta gratuita antes de enviar a foto ao servidor, retomando o fluxo sem perder meu rascunho atual.
2. Como **Usuário** com **Sessão Autenticada**, quero abrir o Drawer **Leitor de Encarte** no celular sem adicionar uma quarta aba de navegação, preservando a ergonomia móvel com uma mão nas 3 abas (`Simular`, `Mercado`, `Catálogo`).
3. Como **Usuário** no corredor do mercado ou com o folheto na mão, quero escolher entre **"Tirar foto do encarte"** (acessando diretamente a câmera traseira) e **"Escolher imagem da galeria"** (selecionando print ou foto salva).
4. Como **Usuário** enviando uma foto muito grande ou em formato incompatível (acima de 5 MB ou fora de JPEG/PNG/WebP), quero receber validação instantânea ainda no aparelho com orientação objetiva antes de esperar um upload que falharia.
5. Como **Usuário**, quero ver uma pré-visualização da imagem selecionada e acompanhamento claro enquanto a leitura multimodal do Gemini analisa o encarte.
6. Como **Usuário**, quando a imagem estiver ilegível ou sem ofertas identificadas (`items: []`), quero ver uma explicação amigável dentro do Drawer para escolher ou fotografar outro encarte imediatamente sem perder minha **Cesta Semanal** atual.
7. Como **Usuário**, quando ocorrer falha de tamanho/formato (`413`/`422`), indisponibilidade do Gemini (`503`) ou falta de conexão, quero ver alertas recuperáveis com opção de trocar a foto ou tentar novamente em falhas transitórias sem perder o estado da sessão.
8. Como **Usuário**, após a extração, quero revisar cada **Oferta de Encarte** em tabela responsiva exibindo nome extraído no folheto, preço sugerido, unidade do encarte, nível de confiança (`Alta`, `Média`, `Baixa`, `Sem vínculo`) e alimento sugerido do catálogo.
9. Como **Usuário**, quando um item extraído vier sem vínculo (`NONE`) ou com correspondência imprecisa, quero poder vincular manualmente ou trocar o alimento correspondente no catálogo diretamente na linha de revisão.
10. Como **Usuário**, quero poder editar o preço unitário sugerido de qualquer **Oferta de Encarte** (`R$ 0,01` a `R$ 5.000,00`) e marcar ou desmarcar individualmente quais ofertas entrarão na simulação.
11. Como **Usuário** diante de um encarte com mais de uma marca/corte vinculados ao mesmo alimento do catálogo, quero que a aplicação consolide automaticamente pelo menor preço entre as linhas selecionadas para aquele alimento.
12. Como **Usuário**, ao clicar em **"Simular com estas promoções"**, quero que o app simule a **Cesta Semanal** enviando os `promotionalFoodIds` e preços da **Oferta de Encarte**, sem sobrescrever automaticamente meus **Preços de Prateleira** habituais salvos na conta.
13. Como **Usuário** que realmente encontrou um novo preço permanente do bairro, quero poder marcar opcionalmente a caixa *"Salvar também nos Meus Preços do Bairro"* antes de confirmar para atualizar e sincronizar esses itens com minha conta (`BACK-004`).
14. Como **Usuário** visualizando a **Cesta Semanal** resultante no **Modo Mercado**, quero identificar facilmente com selo **"Oferta do encarte"** os itens contemplados pela leitura do folheto e saber em um resumo quantas promoções estão ativas, podendo limpá-las a qualquer momento.

## Implementation Decisions

- **Navegação e Controle de Acesso**: O leitor reside em um Drawer modal dedicado (**Leitor de Encarte**) aberto a partir do formulário de simulação, mantendo 3 abas na barra inferior e no cabeçalho. Para **Visitante**, o Drawer apresenta o fluxo de entrada/cadastro contextual e reabre automaticamente o leitor ao concluir autenticação; em caso de sessão expirada durante upload (`401`), o cliente HTTP executa refresh single-flight ou aciona o fluxo padrão de reautenticação.
- **Cliente HTTP Multipart e Contratos Tipados**: Adicionar contrato tipado alinhado ao OpenAPI para `FlyerExtractionResponse`, `FlyerExtractedItemResponse`, `FlyerMatchConfidence` (`HIGH` | `MEDIUM` | `LOW` | `NONE`) e estender `PlanSimulationRequest` com `promotionalFoodIds?: number[]`. Implementar operação autenticada de upload multipart (`FormData` com parte `"file"`) omitindo cabeçalho `Content-Type: application/json` para preservar o boundary do navegador e aplicando normalizador estrito na fronteira HTTP (rejeitando payload malformado com HTTP 502).
- **Pré-validação no Cliente e Erros Recuperáveis**: Antes de chamar a API, validar tipo MIME (`image/jpeg`, `image/jpg` normalizado para `image/jpeg`, `image/png`, `image/webp`) e tamanho (`1 byte` a `5 MB`), gerando preview via URL de objeto devidamente revogada na desmontagem ou substituição. Manter o Drawer aberto em erro (`413`, `422`, `503`, offline) ou resposta vazia, permitindo selecionar outra foto ou reenviar a mesma foto no caso de erro transitório.
- **Estado de Revisão em Tabela**: Ao receber a resposta da extração, popular linhas editáveis onde linhas com vínculo sugerido iniciam selecionadas e linhas sem vínculo (`NONE`) iniciam desmarcadas; selecionar um alimento em linha `NONE` marca a linha automaticamente. Cada linha valida preço entre `0,01` e `5.000,00` antes de permitir aplicar. Múltiplas linhas marcadas para o mesmo `foodId` consolidam para o menor valor entre si.
- **Separação entre Oferta de Encarte e Preço de Prateleira**: Armazenar `flyerOffers` na sessão ativa da cesta (mapa `foodId -> preço promocional`, metadado opcional para exibição e remoção) separadamente de `customPricesBrl` (sincronizado com `BACK-004`). Ao simular ou recalcular a cesta (no formulário ou no **Modo Mercado**), compor o mapa efetivo de preços dando precedência aos preços das ofertas de encarte ativas sobre `customPricesBrl` padrão e enviar `promotionalFoodIds` na requisição de simulação. Quando o usuário marcar explicitamente *"Salvar também nos Meus Preços do Bairro"*, atualizar os **Preços de Prateleira** locais e disparar sincronização em lote na conta para os alimentos selecionados. Ao limpar as ofertas de encarte ou encerrar a sessão, `flyerOffers` é esvaziado sem apagar os **Preços de Prateleira** da conta.

## Testing Decisions

- Os testes devem validar exclusivamente comportamento observável nas fronteiras públicas do aplicativo sem acoplar a estado interno de componentes, hooks ou classes CSS de layout.
- **Seam 1 (Fluxo completo em DOM via componente raiz `<App />` com `fetch` interceptado)**: Verificar ponto de entrada mantendo 3 abas, convite para **Visitante** e retomada pós-login, pré-validação client-side (> 5 MB e formato inválido), upload multipart + estados vazio e de erro (`413`/`422`/`503`/offline com retentativa), revisão na tabela (vínculo manual de item `NONE`, correção de preço e validação de limites, desempate de itens duplicados pelo menor preço), simulação enviando `promotionalFoodIds` sem sobrescrever `BACK-004` por padrão, selo **"Oferta do encarte"** no **Modo Mercado**, limpeza das ofertas de encarte restaurando preços anteriores, opção explícita de salvar também em **Meus Preços do Bairro** e limpeza no logout. Segue exatamente a arte prévia de `App.test.tsx`.
- **Seam 2 (Contrato multipart + helpers puros)**: Verificar envio `FormData` com parte `"file"` sem `Content-Type: application/json`, refresh `401` single-flight, mapeamento de `ProblemDetail` (`413`/`422`/`503`) e rejeição `502` na borda de `api-client.ts`, além da validação pura de arquivo e consolidação de linhas de revisão. Segue a arte prévia de `api-client.test.ts` e testes unitários em `src/lib/`.

## Out of Scope

- Captura de vídeo contínuo, recorte manual de imagem (*cropper*) no navegador ou múltiplas fotos em lote no mesmo envio.
- Criação de novos alimentos fora do catálogo oficial (`FoodItem`) ou edição nutricional.
- Persistência no histórico do servidor (`BACK-007`) de metadados visuais sobre quais itens vieram originalmente de um encarte (planos salvos continuam gravando os `unitPriceBrl` resultantes).
- Compartilhamento visual / WhatsApp / PDF das promoções (escopo de `FRONT-009`).

## Further Notes

- Dependência `BACK-009` (`POST /api/v1/flyer/extract`) e suporte a `promotionalFoodIds` em `POST /api/v1/planner/simulate` já estão disponíveis na API `rendeprato-api`.
- Termo de domínio **Oferta de Encarte** documentado no glossário raiz para preservar distinção clara com **Preço de Prateleira**.
