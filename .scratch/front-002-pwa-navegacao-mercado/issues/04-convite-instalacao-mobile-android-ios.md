# 04: Convite Dispensável de Instalação no Celular Android e iOS

**What to build:** Apresentar um convite discreto e dispensável para instalar o RendePrato na tela inicial do celular: na aba `Simular` (e como atalho sutil no cabeçalho, nunca dentro da aba `Mercado`), acionar em 1 toque o diálogo nativo de instalação quando o navegador emitir `beforeinstallprompt`, exibir instruções claras de 2 passos no Safari/iOS ("Compartilhar → Adicionar à Tela de Início"), salvar localmente a dispensa quando o usuário fechar o aviso e ocultar qualquer convite quando o aplicativo já estiver rodando instalado em modo `standalone`.

**Blocked by:** 01: Navegação em 3 Abas e Persistência Local da Cesta Semanal, 03: Manifesto PWA, Ícones Instaláveis e Service Worker de App Shell

**Status:** resolved

- [x] Quando o navegador dispara `beforeinstallprompt`, a aba `Simular` exibe o convite de instalação e, ao clicar em "Instalar app", o prompt nativo é acionado em 1 toque.
- [x] Em dispositivos iOS/Safari fora do modo `standalone`, o convite permite visualizar os 2 passos para adicionar à tela de início.
- [x] Se o usuário fechar/dispensar o convite, a preferência é persistida localmente e o convite não volta a aparecer ao recarregar.
- [x] Quando a aplicação já roda em modo `standalone` — ou quando o usuário está na aba `Mercado` — nenhum banner de instalação é exibido na área de compras.
