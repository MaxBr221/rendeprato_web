# RendePrato

Planejador de compras saudáveis que monta e otimiza refeições e alimentos da semana a partir do orçamento real em Reais da pessoa, guiando a compra presencial no supermercado.

## Language

**Cesta Semanal**:
Conjunto planejado de alimentos, quantidades, gasto estimado e aporte nutricional diário (proteína e calorias) calculado para cobrir uma semana dentro do orçamento definido.
_Avoid_: Carrinho salvo, pedido, pacote

**Modo Mercado**:
Experiência focada na execução presencial da compra da **Cesta Semanal** no supermercado, agrupada por **Setor do Mercado**, permitindo marcar itens colocados no carrinho e ajustar **Preços de Prateleira** com uma mão.
_Avoid_: Lista simples, tela de checkout

**Setor do Mercado**:
Corredor ou seção física do supermercado (como Açougue e Ovos, Hortifruti, Laticínios ou Mercearia) usado para agrupar os itens da **Cesta Semanal** na ordem de circulação da compra.
_Avoid_: Categoria nutricional, departamento

**Preço de Prateleira**:
Valor unitário real observado pelo usuário na gôndola do supermercado para um alimento, usado para substituir o preço de referência, recalcular a **Cesta Semanal** na hora e sincronizar seus preços do bairro na conta quando autenticado.
_Avoid_: Preço override, valor manual

**Restrição Alimentar**:
Filtro informado pelo usuário que exclui alimentos marcados com a tag correspondente na simulação da **Cesta Semanal** e no catálogo, abrangendo restrições clássicas (`lactose`, `gluten`, `carne`, `ovo`, `peixe`, `amendoim`, `leite`) e filtros nutricionais educativos (`alto_sodio`, `acucar_adicionado`, `alto_indice_glicemico`) sem caráter de prescrição médica.
_Avoid_: Prescrição médica, diagnóstico clínico

**Perfil Padrão**:
Conjunto salvo de preferências iniciais de planejamento do **Usuário** (orçamento semanal, objetivo, meta proteica e cada **Restrição Alimentar** combinada) usado para preencher novas simulações automaticamente.
_Avoid_: Config de sistema, conta fixa

**Visitante**:
Pessoa usando o RendePrato sem **Sessão Autenticada**, apta a testar a primeira **Cesta Semanal** e o catálogo antes de criar conta ou entrar.
_Avoid_: Usuário anônimo, convidado guest

**Usuário**:
Pessoa identificada por conta própria (nome, e-mail e papel) que mantém uma **Sessão Autenticada** e sincroniza seu **Perfil Padrão** e futuros recursos salvos com a API.
_Avoid_: Cliente logado, dono de conta

**Sessão Autenticada**:
Estado ativo do **Usuário** sustentado por Access Token JWT de curta duração e Refresh Token opaco rotacionado em fila única, persistido localmente para sobreviver à reabertura do aplicativo no supermercado.
_Avoid_: Cookie de sessão, token solto

**Troca Econômica**:
Substituição em um clique de um alimento da **Cesta Semanal** por uma alternativa nutricional equivalente mais barata da mesma categoria, respeitando cada **Restrição Alimentar** e os **Preços de Prateleira** ativos e informando economia em Reais e variação nutricional antes/depois no **Modo Mercado**.
_Avoid_: Remoção de item, cupom de desconto, edição livre de carrinho

**Despensa**:
Conjunto de alimentos em casa informados em gramas pelo **Visitante** ou **Usuário**, descontados a custo zero na simulação da **Cesta Semanal** antes de gerar a lista do **Modo Mercado** e sincronizáveis com a conta pelo **Usuário**.
_Avoid_: Estoque comercial, reserva doméstica, itens extras

**Cardápio Semanal**:
Organização prática das refeições da semana por dia ou em lotes de marmitas e receitas curtas montadas exclusivamente a partir dos alimentos comprados na **Cesta Semanal** e aproveitados da **Despensa**, respeitando cada **Restrição Alimentar** ativa como sugestão educativa de planejamento.
_Avoid_: Dieta prescrita, plano clínico, tabela fixa

**Plano Semanal**:
Registro persistido na conta do **Usuário** de uma **Cesta Semanal** com título, status (`Ativa` ou `Concluída`), itens individuais sincronizáveis no **Modo Mercado** e histórico consultável ou duplicável para novas semanas.
_Avoid_: Rascunho de compra, pedido fechado

**Oferta de Encarte**:
Produto e preço promocional temporário extraídos de um folheto de supermercado e revisados pelo **Usuário**, aplicados para priorizar e precificar aquele alimento na **Cesta Semanal** sem sobrescrever automaticamente os **Preços de Prateleira** salvos na conta.
_Avoid_: Cupom de desconto, preço fixo de prateleira, tabela definitiva

**Resumo Compartilhado**:
Visão pública somente leitura de um **Plano Semanal**, publicada por link com token revogável para exibir resumo nutricional, lista por **Setor do Mercado**, **Despensa** e **Cardápio Semanal** sem dados pessoais do **Usuário**.
_Avoid_: Link de perfil, cesta pública editável, relatório médico

**Card Visual**:
Cartão gráfico vertical (`9:16`) com o resumo econômico e proteico da **Cesta Semanal** ou do **Plano Semanal** e aviso educativo, preparado para publicação em redes sociais.
_Avoid_: Captura de tela, banner publicitário, ficha nutricional
