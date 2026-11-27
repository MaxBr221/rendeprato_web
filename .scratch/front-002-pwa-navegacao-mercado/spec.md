# FRONT-002: PWA Mobile-First e Navegação para Uso no Mercado

**Status:** resolved

## Problem Statement

Quem planeja compras saudáveis no RendePrato normalmente monta sua **Cesta Semanal** em casa, mas precisa consultá-la em pé no corredor do supermercado segurando o celular com uma única mão enquanto empurra o carrinho com a outra. Hoje a aplicação apresenta quatro atritos críticos nesse momento:

1. O planejamento da **Cesta Semanal** e o **Modo Mercado** dividem a mesma tela longa, obrigando a pessoa a rolar todo o formulário de simulação antes de enxergar sua lista por **Setor do Mercado**.
2. Embora os itens marcados no carrinho fiquem salvos localmente, a **Cesta Semanal** simulada e os **Preços de Prateleira** ficam apenas em memória — se a pessoa fechar o navegador em casa e abrir o app ao chegar no mercado, a lista desaparece.
3. O aplicativo ainda não possui manifesto web instalável, ícones dedicados, suporte a áreas seguras (`safe-area`) nem convite guiado para instalação na tela inicial do celular (Android e iOS).
4. No **Modo Mercado**, a área de toque para marcar cada item é pequena e posicionada no canto esquerdo, sem atalhos rápidos para saltar entre corredores durante a compra.

## Solution

Transformar o RendePrato em um Progressive Web App (PWA) instalável em janela dedicada (`standalone`), com persistência local da **Cesta Semanal** ativa, convite discreto de instalação adaptado à plataforma (Android/Desktop e iOS) e uma navegação ergonômica dividida em três abas principais (`Simular`, `Mercado` e `Catálogo`), desenhada para operação rápida com o polegar de uma mão só no supermercado.

## User Stories

1. Como pessoa usuária no celular, quero instalar o RendePrato na tela inicial do meu aparelho para abri-lo em tela cheia no supermercado como um aplicativo nativo, sem barras de endereço ocupando espaço.
2. Como usuária em navegador compatível com instalação direta (Android/Chrome/Desktop), quero tocar em um botão "Instalar app" e acionar imediatamente o diálogo nativo de instalação sem precisar procurar menus escondidos do navegador.
3. Como usuária no iPhone/Safari, quero visualizar uma instrução curta e clara de como usar "Compartilhar → Adicionar à Tela de Início" quando desejar instalar o aplicativo.
4. Como usuária que não deseja instalar o app agora, quero fechar o convite de instalação e não ser incomodada novamente nas próximas aberturas.
5. Como usuária que já abriu o RendePrato instalado em modo `standalone`, quero que nenhum banner ou botão de instalação apareça na tela.
6. Como usuária que já montou uma **Cesta Semanal** em casa, quero que ao reabrir o aplicativo no supermercado minha **Cesta Semanal**, seus parâmetros e meus **Preços de Prateleira** continuem salvos e prontos para uso imediato.
7. Como usuária que reabre o app já tendo uma **Cesta Semanal** salva, quero cair diretamente na aba `Mercado` para começar a comprar na hora sem toques extras.
8. Como usuária abrindo o app pela primeira vez (sem **Cesta Semanal** salva), quero cair na aba `Simular` e, caso toque em `Mercado`, ver um estado vazio orientativo com botão direto para montar minha primeira cesta.
9. Como usuária no celular, quero uma barra inferior fixa com três abas claras (`Simular`, `Mercado` e `Catálogo`), botões altos de fácil alcance para o polegar e respeito à barra de gestos do sistema (`safe-area`), para alternar de visão com uma só mão.
10. Como usuária comprando no corredor, quero ver na aba `Mercado` da barra de navegação um contador de quantos itens ainda faltam colocar no carrinho.
11. Como usuária que personalizou **Preços de Prateleira**, quero continuar vendo na aba `Catálogo` o indicador de quantos preços personalizados estão ativos.
12. Como usuária na aba `Simular`, quero que, assim que eu concluir uma nova simulação de **Cesta Semanal**, o aplicativo limpe as marcações da compra anterior e me leve automaticamente para a aba `Mercado`.
13. Como usuária dentro do **Modo Mercado**, quero que ao ajustar um **Preço de Prateleira** e recalcular a **Cesta Semanal**, os alimentos que continuarem na lista permaneçam marcados no meu carrinho.
14. Como usuária na aba `Mercado`, quero visualizar um resumo compacto da minha **Cesta Semanal** (gasto estimado vs. orçamento, proteína diária, calorias e aviso educativo) com opção de iniciar uma nova simulação na aba `Simular` quando desejar.
15. Como usuária empurrando o carrinho com uma mão, quero tocar em qualquer ponto principal da linha de um alimento no **Modo Mercado** (com altura mínima confortável ao toque) para marcá-lo ou desmarcá-lo no carrinho, sem acionar por engano a edição de preço.
16. Como usuária circulando pelo supermercado, quero tocar em pílulas horizontais de **Setor do Mercado** (ex.: Açougue e Ovos, Hortifruti, Laticínios, Mercearia) para saltar diretamente até o setor em que estou e ver quantos itens faltam em cada corredor.
17. Como usuária no **Modo Mercado**, quero que a aba `Mercado` fique 100% livre de banners de instalação do aplicativo para maximizar a área visível da lista de compras.

## Implementation Decisions

- **Navegação Principal em 3 Destinos**:
  - A navegação inferior móvel e a navegação superior em telas maiores passam a expor três visões distintas: `Simular` (formulário de planejamento da **Cesta Semanal**), `Mercado` (resumo da semana + **Modo Mercado**) e `Catálogo` (ranking de proteína por Real e catálogo de alimentos).
  - Na barra inferior móvel, cada botão possui altura mínima ergonômica de pelo menos `48px`, rótulo curto legível, estado ativo inequívoco (`aria-current="page"` ou estado equivalente) e espaçamento inferior compatível com `env(safe-area-inset-bottom)`.
  - O badge da aba `Mercado` exibe a quantidade de itens restantes (não marcados) quando há uma **Cesta Semanal** ativa (ou um indicador de conclusão quando todos os itens foram marcados).
- **Persistência Local da Sessão de Compra**:
  - O módulo de armazenamento local passa a persistir com tolerância a falhas (JSON inválido, modo privado ou quota cheia):
    1. A **Cesta Semanal** ativa (última resposta simulada, parâmetros utilizados na simulação e mapa de **Preços de Prateleira** tanto atuais quanto da última simulação).
    2. Os identificadores de itens marcados no carrinho.
    3. A preferência de dispensa do convite de instalação do PWA.
  - Na inicialização da aplicação: se existir uma **Cesta Semanal** persistida válida, o estado inicial hidrata essa cesta e seleciona a aba `Mercado` como aba ativa inicial; caso contrário, seleciona a aba `Simular`.
- **Regras de Transição entre Simulação e Recálculo**:
  - Disparar uma **nova simulação** a partir do formulário da aba `Simular` zera os itens marcados no carrinho no momento em que a nova **Cesta Semanal** é recebida e navega automaticamente para a aba `Mercado`.
  - Disparar um **recálculo de preços** no **Modo Mercado** (ou a partir do `Catálogo` sobre uma cesta em andamento) preserva os itens marcados cujos alimentos continuem presentes na **Cesta Semanal** recalculada.
- **Ergonomia de Uma Mão no Modo Mercado**:
  - A aba `Mercado` apresenta o resumo da **Cesta Semanal** (permitindo recolher/expandir detalhes secundários ou acionar um atalho "Nova simulação" que navega para `Simular`) seguido do **Modo Mercado**; quando não há **Cesta Semanal**, exibe um estado vazio amigável com botão para abrir `Simular`.
  - Dentro do **Modo Mercado**, uma barra horizontal rolável exibe pílulas por **Setor do Mercado** com o total restante em cada setor, rolando suavemente até o bloco correspondente ao toque.
  - Cada item da lista oferece área principal de toque ampla (`>= 44px` de altura) para alternar marcação no carrinho com uma só mão, mantendo os controles de ajuste/restauração de **Preço de Prateleira** isolados para evitar cliques acidentais.
- **Manifesto PWA, Ícones e Service Worker de App Shell**:
  - A aplicação passa a servir um manifesto web (`pt-BR`, `display: standalone`, `orientation: portrait`, `start_url: /`, `theme_color: #047857`, `background_color: #fafaf9`) referenciado no documento HTML raiz, acompanhado de `viewport-fit=cover` e metadados de instalação móvel/iOS (`apple-touch-icon` e capacidade de web app móvel).
  - São fornecidos ícones vetoriais e PNG nas dimensões `192x192`, `512x512` (incluindo variante `maskable`) e ícone de toque para iOS.
  - Um Service Worker leve nativo de App Shell é registrado após o carregamento da página em navegadores compatíveis: ele faz cache apenas de ativos estáticos da própria origem (casca HTML/JS/CSS/ícones/manifesto) e ignora explicitamente qualquer requisição cujo caminho contenha `/api/` ou métodos diferentes de `GET`.
- **Convite de Instalação do App**:
  - Um módulo/hook de instalação detecta: (a) se o app já roda em modo `standalone` (`display-mode: standalone` ou propriedade equivalente no iOS), (b) se o navegador emitiu `beforeinstallprompt`, ou (c) se o dispositivo é iOS/Safari elegível para instalação manual.
  - Quando elegível e não dispensado pelo usuário, um card compacto aparece apenas na aba `Simular` (com botão discreto complementar no cabeçalho), nunca dentro da aba `Mercado`. No Android/Desktop dispara `prompt()` em 1 toque; no iOS exibe as instruções de 2 passos ("Compartilhar" → "Adicionar à Tela de Início").

## Testing Decisions

- **O que define um bom teste**: os testes devem validar apenas comportamentos observáveis pelo usuário e contratos públicos de fronteira, sem acoplar a nomes de estados internos ou estrutura privada de componentes.
- **Seam 1 — Integração de UI na Aplicação Completa**:
  - Segue o padrão já existente na suíte de integração da aplicação: renderiza a árvore completa com cliente de dados e interage via papéis acessíveis (`navigation`, `button`, `checkbox`, `region`), simulando `fetch`, `localStorage`, `matchMedia` e o evento `beforeinstallprompt`.
  - Cobrirá: navegação entre as 3 abas (`Simular`, `Mercado`, `Catálogo`), hidratação na aba `Mercado` quando há **Cesta Semanal** salva, empty state de `Mercado` quando vazia, limpeza de marcados em nova simulação vs. preservação em recálculo de **Preço de Prateleira**, marcação ergonômica de itens, navegação rápida por **Setor do Mercado** e exibição/dispensa/acionamento do convite de instalação (Android, iOS e ocultação em `standalone`, além de ausência na aba `Mercado`).
- **Seam 2 — Fronteira de Manifesto e Registro do Service Worker**:
  - Valida o JSON do manifesto web (campos obrigatórios de instalabilidade e existência real dos arquivos de ícones declarados), o helper público de registro do Service Worker perante `navigator.serviceWorker` e a regra de bypass para rotas `/api/` e métodos não-`GET`.

## Out of Scope

- Sincronização offline-first de alterações de lista e preços com o backend ao reconectar (`FRONT-010`).
- Autenticação JWT e salvamento de cestas na conta remota (`FRONT-001` e `FRONT-007`).
- Troca econômica de item em 1 clique (`FRONT-004`), despensa doméstica (`FRONT-005`) e cardápio semanal de marmitas (`FRONT-006`).
- Notificações push ou sincronização em segundo plano (`Background Sync API`).

## Further Notes

- Os avisos educativos existentes na **Cesta Semanal** (de que o planejamento não substitui acompanhamento de nutricionista) devem continuar integralmente visíveis na visão da cesta dentro da aba `Mercado`.
