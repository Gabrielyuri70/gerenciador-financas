# Finanças Pro — Relatório de análise (Rodada 1)

## Como aplicar
Substitua os arquivos do app pelos desta pasta. Seus dados (localStorage) são preservados; contas antigas
migram sozinhas para senha protegida no primeiro login. **Exporte um backup antes de testar.**

## O que foi encontrado e corrigido

### Perda de dados
1. **Modo Visitante apagava seus dados reais**: trocar o tema ou o "olho" gravava a estrutura vazia do visitante por cima do localStorage. Agora o visitante nunca grava.
2. **Salvar com erro fechava o modal e perdia o que você digitou** (lançamento, meta, produto). Agora só fecha se salvar.
3. **Lançamento fixo**: criava só o mês atual (meses em que o app ficou fechado ficavam sem), não dava para excluir (voltava ao abrir) e comparava descrição com `includes` ("Luz" casava com "Luzia"). Reescrito: preenche todos os meses faltantes, respeita exclusões, desmarcar "Fixo" no último lançamento cancela.
4. **Dívida excluída era apagada de vez** (agora vai para a Lixeira). Itens quitados/cartões na lixeira perdiam a descrição original ao restaurar.
5. **Pagamento parcial igual ao valor** deixava dívida com saldo R$ 0,00 para sempre → agora quita.
6. **Importar backup** aceitava qualquer JSON sem validar nem confirmar; notas não entravam no backup; "Zerar Tudo" era 1 clique e usava `localStorage.clear()`. Corrigido (validação, confirmação dupla, notas incluídas, nome do arquivo com data).

### Segurança
7. Senha e resposta secreta ficavam em **texto puro**; agora hash SHA-256 com salt. *(Proteção local do aparelho — o app não tem servidor.)*
8. **"Criar nova conta" sobrescrevia a conta existente** sem pedir nada (qualquer pessoa trocava a senha). Agora é bloqueado.
9. Alterar usuário/senha agora exige a senha atual; mínimo de 4 caracteres.
10. Textos digitados (descrição, nome, categoria) eram injetados no HTML sem escape: um `<` quebrava a tela e abria brecha de script. Escapado.

### Funcionalidades quebradas
11. **Controle de Revenda: a tela existia, mas nenhuma função estava implementada** (os botões não faziam nada). Implementado: cadastrar/editar/excluir, estoque, margem, totais, e botão "Vender 1" que lança a receita no extrato.
12. Interruptor "Repetir todos os meses" na compra do cartão não fazia nada → ocultado até ser implementado de verdade (veja Rodada 2).
13. **Datas em UTC**: após ~21h o app lançava no dia seguinte (e no último dia do mês, no mês seguinte). Corrigido para horário local.
14. Extrato e "Atividade recente" não ordenavam por data (lançamento retroativo aparecia no topo). Corrigido.
15. Dívida sem prazo ou sem WhatsApp podia travar a tela. Corrigido.
16. Filtro de dívidas: dois listeners disparavam juntos e a ordenação se perdia; botões rápidos não marcavam o ativo. Corrigido.
17. Notificações: não avisavam no fim do mês (vence dia 1–3), ignoravam dívidas vencidas, e o alerta de backup era por tamanho. Agora usa a data real do último backup.
18. Calculadora dava "Erro" com zero à esquerda (ex.: 05+3). Barra de limite do cartão com limite 0 dava `Infinity%`.
19. Removido `html2canvas` (carregado e nunca usado); Chart.js fixado em versão estável.

## Problemas conhecidos que ficaram para a Rodada 2 (maior impacto no saldo)
- **Compra parcelada no cartão só lança a 1ª parcela no extrato**; as demais nunca aparecem nos meses seguintes → saldo mensal otimista.
- **Fechamento da fatura é ignorado** (campo existe, mas não define em qual fatura a compra cai).
- **"Limite disponível" considera só o mês atual**, não o saldo total em aberto.
- Excluir cartão deixa os lançamentos dele órfãos no extrato.
- Pagar dívida não gera lançamento no extrato (hoje é opcional/manual).
- "Saldo Geral" mostra só o saldo do mês (não o acumulado).
- Editar um lançamento vindo de cartão/meta pelo extrato pode dessincronizar.
- Dados não são por usuário (uma conta por aparelho). Tudo em localStorage (~5 MB).
- Sem modo offline (CDNs do Bootstrap/Chart.js/FontAwesome) e ícone do PWA em JPG fora das medidas.

## Ideias (ordem sugerida)
1. **Visão anual** (receita × despesa por mês, média, melhor/pior mês, ranking de categorias) — hoje não existe.
2. **Categorias personalizáveis** separadas por tipo (receita/despesa) e **orçamento por categoria** com barra de progresso.
3. **Previsão do mês**: fixos + parcelas futuras + dívidas a vencer = "quanto sobra".
4. Cartão: fatura por fechamento, parcelas futuras, "melhor dia de compra", limite real.
5. Exportar CSV/PDF do extrato; anexar comprovante (foto); busca por período e por valor.
6. Interface: toasts no lugar de `alert()`, agrupar extrato por dia, gráficos de barras/linha, estados vazios ilustrados, teclado numérico com máscara em todos os campos, tema escuro revisado (alguns cartões ficam brancos).
7. PWA completo (offline + ícones PNG) e backup automático em arquivo/nuvem.

## Rodada 2 (implementado)
- Faturas separadas das movimentações (Extrato → filtro), 1 linha "Fatura" por cartão no mês do vencimento, calculada por fechamento, parcelas futuras e compras fixas.
- Compra fixa no cartão (repete todo mês); limite disponível real; badge "Fixo" nos lançamentos fixos.
- Cores por banco (seleção ou detecção pelo nome). Dívidas parceladas (pagar próxima parcela). Exportação .ics para o calendário. Metas fora do extrato.

## Rodada 3
- Novo visual, menu lateral sempre visível (fixo no computador), Visão Anual.

## Rodada 4
- Categorias personalizadas, orçamento por categoria, contas fixas, saldo acumulado, quanto gastar por dia, dívidas no extrato (opcional), CSV, avisos na tela.

## Rodada 5
- Previsão de 6 meses, reserva de emergência, simulador de parcelas, uso offline (sw.js) e ícones PNG. Offline exige abrir por http(s) (ex.: hospedado), não por arquivo local.

## Rodada 6
- Comparar meses, ordem para quitar dívidas, PIN de bloqueio.

## Rodada 7
- Novo design estilo neobank, atalhos rápidos, saudação e sequência de dias.

## Rodada 8
- Design refeito com cores e tamanhos originais; compatível com modo escuro.

## Rodada 9
- Nova Início (hero com meses, ganhos/gastos, próximos lançamentos, últimas transações com ícones) e cartões redesenhados.

## Rodada 10
- Início idêntica à referência; cache corrigido (?v=10); opção de cor verde/roxa.

## Rodada 11
- tema.css remontado; topo antigo removido da Início; Meus Cartões só na tela Cartões.

## Rodada 12
- Topo antigo removido da Início (à prova de CSS), menu ⋮ do cartão corrigido, botão X em todas as janelas.

## Rodada 13
- Mesmo design da Início em todas as telas (topo colorido + folha clara); Extrato agrupado por dia.

## Rodada 14
- Emojis trocados por ícones; Dívidas compacta; menu padronizado; calculadora flutuante/acoplável.

## Rodada 15
- Menu inferior com botão Pix, abas de Dívidas coloridas, botão 'gastar por dia'.

## Rodada 16
- Formulários completos (lançamento, cartão, compra, dívida) e módulo Clientes.

## Rodada 17
- Faturas com contas fixas, cartão emprestado por pessoa, FAB, avisos de confirmação, menu reorganizado.

## v18 — Organização e correções

- **Um arquivo só**: `script.js`, `correcoes.js` e `rodada2…14.js` viraram `app.js` (sem funções repetidas/sobrescritas). `tema.css` foi incorporado ao `style.css`.
- **Botões do topo (calculadora, data, modo escuro)**: o círculo decorativo do card roxo cobria os botões. Corrigido; o calendário agora abre um seletor de mês próprio.
- **Saldo do mês negativo**: amarelo-âmbar (`.saldo-negativo`). "Gastos" continua vermelho.
- **Cartão**: sem limite de compras/parcelas; a compra pula para a fatura correta; nova aba "Todas as compras".
- **Compras fixas no cartão**: aparecem na fatura de cada mês e em Contas Fixas.
- **Contas fixas**: menu ⋮ com Editar e Excluir (contas e compras de cartão).
- `perfil2.jpg` não é usado pelo app; foi mantido sem alteração.

## v19
- **Histórico de Fatura**: busca por compra/pessoa e filtro Todas/Pendentes/Pagas. Cada compra mostra Paga (verde) ou Pendente (vermelho). O card da fatura fica **verde** quando paga e **vermelho** quando pendente; botão "Marcar fatura como paga" (e desfazer). Na lista de cartões aparece o selo Paga/Pendente.
- **Cartão emprestado**: cada pessoa em um bloco próprio, com faixa colorida, inicial, total e status.
- **Compras fixas** entram na fatura (Minhas compras) e somam no saldo do mês via linha "Fatura".
- **Extrato**: bloco "Últimas transações" no topo; o filtro padrão agora mostra também as faturas (mesmo total do Início).
- **Parcelas**: cada compra mostra "Última parcela: mês/ano" (mês de vencimento) e "Depois desta, restam N"; "Falta pagar" não conta a parcela do mês se a fatura já está paga.
- **Dívidas fixas**: opção "repete todo mês em datas fixas" (ex.: 15, 20, 25, 30). Cada data vira um botão do mês; tocar marca como pago/recebido (e lança no extrato). Entra em Próximos lançamentos, Previsão, Lembretes e Calendário (.ics).

## v20
- **Cartão**: removida a borda vermelha/verde (o status continua no selo Paga/Pendente).
- **Cartão (bug)**: o valor da fatura na lista de cartões somava também as compras de terceiros (cartão emprestado), divergindo da tela do cartão e do Extrato. Agora mostra só a sua parte, com a linha "+ R$ X de terceiros" quando houver.
- **Extrato**: "Últimas transações" mostra só as faturas dos cartões; "Todas as movimentações" mostra só entradas e saídas (sem faturas). Filtro simplificado.
- **Extrato (ajuste)**: "Todas as movimentações" não mostra mais nada de cartão (faturas, compras no crédito ou ligadas a cartão). Título agora "Últimas transações (Cartões)".
- **Histórico de fatura**: cada compra mostra só descrição, valor e parcelas (+ nome da pessoa se emprestado). Tocar na compra abre os detalhes completos.

## Rodada 10 — versão 39 (30/11/2026)
- **Cobrança semanal:** adicionada a modalidade semanal, com dia fixo da semana, quantidade de cobranças, valor por semana, agenda, pagamentos parciais/integrais, antecipação, lembretes e exportação para calendário.
- **Central de comprovantes em Dívidas:** nova opção ao lado de Contas, Fixas, Clientes e Extrato. Permite selecionar dívidas em aberto ou quitadas e personalizar título, estabelecimento, cor, mensagem, rodapé e campos exibidos; exporta imagem e abre a opção de impressão para salvar em PDF.
- **Revisão do Extrato geral:** identificada a alteração introduzida na versão 38: a linha virtual da fatura passou a somar o saldo ainda não pago de cada parcela. Isso fazia o valor histórico do gasto mudar depois de um pagamento. O Extrato voltou a somar o valor integral das parcelas da fatura; o saldo restante continua sendo calculado e exibido na área de Faturas.
- **Cache/PWA:** versão de cache atualizada para v39 para evitar que o aparelho mantenha o JavaScript anterior.

### Validações desta rodada
- Sintaxe do JavaScript validada com `node --check`.
- Teste de agenda semanal validado com seis cobranças consecutivas no dia selecionado.
- Comparação direta com o ZIP-base confirmou que o cálculo do Extrato alterado na versão 38 estava em `movsEfetivos()`; a soma integral foi restaurada sem reverter as melhorias de saldo da tela de Faturas.
- Recomenda-se testar no aparelho com uma cópia dos dados e exportar backup antes de substituir a versão em uso.

## Rodada 10 (revisão de bugs)
- Gravação protegida: se o armazenamento do aparelho estiver cheio ou bloqueado, o app avisa na tela (antes falhava em silêncio). A importação de backup também avisa em vez de dizer "arquivo inválido".
- Removido código morto (campos `filtro-ordenar-divida`, `status-compra` e `home-lista-cartoes` que não existem no HTML).
- Service Worker: só guarda respostas válidas (sem 404/500/206) e ignora erros de cache; versão do cache v41.
- PWA: ícones separados para "any" e "maskable" (novo `img/icon-maskable-512.png`); removido `perfil2.jpg` (não usado).
- Atualização: após substituir os arquivos, abra o app com internet uma vez para o cache v41 ser instalado.

## Rodada 11 (nova interface)
- **Saldo:** o número grande da Início agora é o **Saldo geral** (tudo o que você tem: soma de todos os meses até o mês escolhido). Abaixo aparece o **Saldo do mês** (recebido − gasto naquele mês) e, no mês atual, o saldo "Até hoje" quando há lançamentos futuros. Os cartões agora dizem "Recebido no mês" e "Gasto no mês".
- **Botão "+":** abre um menu (Despesa, Receita, Compra no cartão, Dívida, Conta fixa, Meta). Em "Compra no cartão" escolhe-se o cartão se houver mais de um.
- **Deslizar:** arraste um lançamento para a esquerda (Início e Extrato) para Editar ou Excluir.
- **Desfazer:** ao excluir lançamento, cartão, dívida ou produto aparece "Desfazer" por 7 segundos (o item continua na Lixeira). Restaurar um lançamento fixo também tira a marca de "ignorar este mês".
- **Widgets da Início:** botão "Personalizar tela" no fim da Início para mostrar, esconder e reordenar os blocos. Novos blocos: Gastos por categoria e Metas.
- **Correções:** barra inferior tinha uma coluna vazia (o "+" ficava fora do centro); meta com objetivo 0 mostrava "NaN%".
- Cache do app: v42.

## Rodada 12 (saldo geral informado + Dívidas redesenhada)
- **Saldo geral:** agora você informa o valor (lápis ao lado do olho, na Início). Ele fica fixo até você alterar; dá para marcar "Estou no negativo" e voltar ao cálculo automático. Sem valor informado, continua o cálculo pelos lançamentos.
- **Saldo do mês:** mostra o que entrou (entradas) no mês escolhido e muda sozinho. Os cartões Recebido/Gasto continuam.
- **Dívidas:** barra de modos em 5 colunas (sem rolagem), resumo das Fixas num cartão só com barra de progresso, filtros compactos (Todas, A pagar, A receber, Abertas, Feitas), cartões novos (nome + subtítulo, status curto em uma linha, mini barras por data, check no avatar quando concluída). O botão "+" flutuante duplicado saiu da tela de Dívidas; "Novo cliente" ficou visível na aba Clientes.
- Cache do app: v43.

## Rodada 13 (modo escuro, saldo e categorias)
- **Modo escuro:** sem roxo. Fundo preto, cartões cinza-escuro, texto branco; amarelo como destaque (botões ativos, "+", abas, filtros), vermelho para saídas e verde para entradas. O topo da Início e dos demais menus ficou preto.
- **Saldo geral:** o texto de baixo ("Informado em dd/mm") ficou curto e o botão **Detalhes** agora fica no rodapé do cartão, ao lado do texto, sem sobrepor.
- **Gastos por categoria:** gráfico em anel com o total no centro, alternância Gastos/Receitas, comparação com o mês anterior (▲/▼), categoria de maior peso, lista com ícone, valor, % e barra por categoria, "Outras" agrupando o resto, e toque na categoria abre o Extrato filtrado por ela.
- Cache do app: v44.

## Rodada 14 (avisos, recibos e ajustes)
- **Dívidas:** o botão "+" flutuante voltou (cria dívida; na aba Clientes cria cliente). O "+" central continua igual.
- **Cartões (carteira):** removidos os botões "Abrir fatura" e "Editar" de baixo; use os três pontinhos do cartão e toque nele para abrir.
- **Avisos de mês anterior:** em Cartões, aparece "Fatura de <mês> do cartão X ainda em aberto" (com botão "Ver fatura" que leva ao mês certo). Em Dívidas, "Dívidas de <mês> ainda em aberto" com valores a pagar/receber e os nomes. Só aparecem para meses já encerrados. O X dispensa um aviso (útil para históricos antigos). Compras emprestadas e cartões de débito não entram.
- **Recibos:** agora independentes. "Gerar recibo" abre um formulário livre (tipo recebi/paguei, título, nome, CPF/CNPJ, telefone, endereço, valor com extenso, referente a, forma de pagamento, data, cidade, nº, observações, emitente, assinatura, cor e rodapé). Dá para escolher uma dívida ou cliente para preencher tudo automaticamente e editar qualquer campo. Saída em PDF ou imagem. O comprovante completo com histórico continua disponível pelo link no fim do formulário.
- Cache do app: v45.

## Rodada 15 (parcelas antigas e + no Extrato)
- **Compras antigas no cartão:** ao cadastrar uma compra com data passada (por exemplo 10x iniciada em julho), as parcelas de meses cuja fatura já foi paga entram como **pagas** automaticamente (sem criar lançamento no extrato e sem mudar o saldo). A parcela do mês atual e as futuras continuam em aberto. Vale para compras parceladas e assinaturas (fixas); compras emprestadas não são baixadas sozinhas. Ao editar uma compra, a baixa só é refeita se data, parcelas, fixa ou mês inicial mudarem.
- **Dados que já existiam:** nos avisos de fatura em aberto há agora "Já paguei" (uma fatura) e "Marcar todas como pagas". É reversível pela própria fatura ("fatura voltou para pendente").
- **Dívidas:** o aviso só conta meses a partir de quando a dívida entrou no app.
- **Limite usado do cartão:** passou a contar a fatura aberta que ainda vai ser paga neste mês (antes ela ficava de fora quando o vencimento é no mês seguinte ao fechamento).
- **Extrato:** botão "+" flutuante para lançar uma entrada ou saída.
- Cache do app: v46.

## Rodada 16 (observações, compra compartilhada, 1ª parcela e pagar cartão)
- **Observações da compra:** agora aparecem no card ao tocar na compra (bloco amarelo "Observações") e há um ícone de nota no card fechado. O campo virou caixa de texto maior (até 500 caracteres) e "Mais detalhes" abre sozinho ao editar uma compra que tem observação, local ou mês manual.
- **Compra compartilhada:** nova opção ao lançar compra. Informe o nome de cada pessoa e quanto ela paga; a sua parte é o resto (ex.: R$ 300 = você R$ 200 + Mãe R$ 100). Tudo passa no mesmo cartão: a fatura soma o total, mas "minha parte" e o extrato usam só o seu valor, e a parte das outras pessoas aparece em "Cartão emprestado" com o nome delas (pagamento individual). O card mostra "Compra compartilhada · total ... · Você ... · Mãe ...". Ao editar, as partes continuam juntas (os pagamentos de cada pessoa são mantidos); excluir remove a compra inteira. Desmarcar a opção volta a compra a ser só sua.
- **"1ª parcela aparece em":** corrigido. O mês escolhido ficava preso quando a data/valor mudavam e a compra caía em fatura antiga, sendo marcada como paga. Agora a escolha só é mantida quando vem de uma compra salva. Ao editar data, parcelas ou mês, a baixa automática antiga é refeita em vez de acumular. Nas compras com baixa automática aparece "N parcelas de meses anteriores entraram como pagas — Desfazer".
- **Pagar cartão (valor livre):** no menu (⋮) do cartão e na tela da fatura ("Pagar outro valor"). Informe o valor e a data; o app distribui nas faturas mais antigas primeiro (depois antecipa parcelas futuras), mostra a prévia de onde cada parte vai e permite desfazer os últimos pagamentos. Atalhos: "Até a fatura atual", "Só a atual" e "Tudo". Só a sua parte; o que é de outras pessoas fica separado. Não cria lançamento no extrato.
- Cache do app: v47.

## Rodada 17 (Contas fixas organizadas)
- **Nova tela Contas Fixas** (mês a mês, com ‹ › para trocar de mês): resumo do mês (despesas fixas, pagas, pendentes, barra de progresso e quantas estão atrasadas) e filtros em chips.
- **Separação:** "Movimentações" (Pix, boleto, débito e outras formas, com sub-grupos por forma de pagamento), uma seção para **cada cartão** (Nubank, Mercado Pago, Inter…) com as contas debitadas na fatura, e "Receitas fixas".
- **Marcar como paga:** o círculo à esquerda de cada conta marca/desmarca como paga (ou recebida, nas receitas). Nas contas de movimentação, a marca vale só para aquele mês; no mês seguinte a conta volta como pendente. Nas contas do cartão usa o mesmo controle da fatura (marcar na fatura ou aqui dá no mesmo). Contas vencidas e não pagas aparecem como "Atrasada desde dd/mm".
- **Lançamento (movimentações):** ao marcar "Repetir todo mês" aparece o campo **Conta paga**. No Extrato, lançamentos fixos mostram a etiqueta "A pagar"/"Paga" (ou "A receber"/"Recebida") que pode ser tocada para alternar.
- As **dívidas fixas** (recorrentes com pessoas) continuam em Dívidas › Fixas.
- Cache do app: v48.

## Rodada 18 (gráfico de cartões, totais e Início)
- **Cartão emprestado:** quando há 2 ou mais compras, o título da seção mostra o **total emprestado** (igual ao total de "Minhas compras"), e cada pessoa com 2 ou mais compras mostra o seu "Total".
- **Cartões › Gráfico:** novo botão ao lado de Lista e Carteira. Gráfico de barras empilhadas com o valor das faturas dos meses **passados (tom mais claro) e futuros**, separando **Minhas compras**, **Compartilhadas** e **Emprestadas**. Filtro por cartão (Todos ou um específico), duas faixas de período ("Próximos meses": 3 antes e 6 depois; "Visão ampla": 6 antes e 12 depois), totais por tipo e tabela com os valores mês a mês. Tocar numa barra ou linha abre o mês. Cartões de débito não entram; contas fixas somam em todos os meses.
- **Início › Gastos por categoria:** a lista mostra 4 categorias; as demais aparecem rolando a própria lista (com aviso "Role para ver mais N categorias"). Todas as categorias aparecem na lista; o anel agrupa as menores em cinza.
- **Início › Contas fixas:** nova prévia do mês (pagas/atrasadas/pendente) com 4 contas visíveis e rolagem para o resto; dá para marcar como paga ali mesmo. Pendentes e atrasadas vêm primeiro. Aparece em "Personalizar tela" (mostrar/ocultar/ordenar).
- Cache do app: v49.

## Rodada 19 (filtro do extrato, etiqueta, últimas transações e avisos)
- **Extrato:** ao abrir uma categoria (ou usar a busca/filtro de entradas e saídas), aparece uma barra "Filtrando por …" com o botão **Mostrar todas as movimentações**, que limpa a busca, o campo de texto e o filtro de tipo.
- **Etiqueta das contas fixas:** agora é uma pílula com ícone: amarela "A pagar", vermelha "Atrasada" (despesa vencida e não paga) e verde "Paga"; nas receitas, "A receber" / "Recebida". Continua tocável para alternar.
- **Últimas transações (Cartões)** saiu do Extrato e foi para **Cartões › Gráfico** (no fim da tela). No Extrato, no lugar, ficou a **prévia de contas fixas** (igual à da Início: 4 visíveis, o resto rola, dá para marcar como paga).
- **Avisos de pendência de meses anteriores:** novo botão **Ocultar**. Ele recolhe os avisos numa barra fina ("⚠️ 2 faturas de meses anteriores em aberto — Mostrar"); a barra mostra de novo os avisos ao tocar, e eles voltam sozinhos se surgir uma pendência nova. O X continua dispensando um aviso específico.
- Cache do app: v50.

## Rodada 20 (imagem do resumo do cartão emprestado)
- **Data/rodapé:** "Gerado em dd/mm/aaaa • Finanças Pro" não encosta mais no quadro do total; o rodapé tem área própria (49 px de folga na prova de layout).
- **Qualidade:** a imagem é desenhada em **2x** (2160 px de largura, bem mais nítida ao dar zoom ou enviar no WhatsApp), com sombras suaves, cantos arredondados, círculos decorativos no cabeçalho, etiqueta **PENDENTE/PAGO** no topo, chips de parcela (1/2), situação de cada compra (Pago / Parcial / Pendente) e cabeçalho "Compras desta fatura · N itens".
- **Quando há pagamento:** o quadro mostra "Já pago … • Valor da fatura …". Fatura quitada mostra "FATURA QUITADA" com o valor da fatura (antes aparecia R$ 0,00) e as compras pagas mostram o valor, não zero.
- Descrições longas são cortadas com "…" sem invadir o valor; faturas enormes (150+ itens) respeitam o limite de tamanho de imagem do celular e resumem o excedente em "+ N compras".
- Cache do app: v51.

## Rodada 21 (pagamento parcial mostra o que falta)
- **Cartão › compras:** com pagamento parcial, o valor do topo do card passa a mostrar **o que falta da parcela** (ex.: R$ 2,06) com o valor original menor e riscado ao lado ("de R$ 60,30"). Quando a parcela é quitada, volta a mostrar o valor cheio com o selo "Paga". Dentro do card há também "Falta na compra toda".
- **Totais:** "Minhas compras", "Todas as compras", **"Cartão emprestado"** e o **total de cada pessoa** passam a mostrar o que falta pagar (ex.: R$ 77,52 de R$ 135,76).
- **Dívidas › Fixas:** o valor do topo mostra o que falta do mês quando há pagamento parcial (ex.: R$ 400,00 de R$ 800,00).
- Já mostravam o que falta e continuam assim: fatura no topo da tela do cartão, lista/carteira de cartões, imagem de resumo, cobranças e "Pagar cartão".
- Cache do app: v52.

## Rodada 22 (abertura do app e mascote sem fundo)
- **Mascote em PNG transparente:** recortado do desenho original (sem o fundo roxo e sem o anel de luz), em `img/mascote.png` (768 px). O interior da boca e o vão da alça foram tratados; as bordas foram suavizadas para não deixar contorno escuro.
- **Ícones refeitos:** `icon-192.png` e `icon-512.png` agora são o mascote transparente (a abertura que o Android desenha sozinha usa o roxo do app como fundo, então o mascote aparece sem caixa). `icon-maskable-512.png` (atalho na tela do celular) usa o roxo do app como fundo com o mascote na zona segura, e `apple-touch-icon.png` (iPhone, que não aceita transparência) usa o mesmo roxo.
- **Nova tela de abertura dentro do app:** fundo roxo (mesma cor da abertura do Android, sem "piscar"), brilho suave, mascote entrando e flutuando, "Finanças Pro", "Suas contas em dia" e três pontinhos de carregamento. Some com fade quando o app carrega (mínimo de ~0,9 s; limite de 3,5 s). Respeita "reduzir movimento" do aparelho.
- Observação: o Android só atualiza a abertura e o ícone do atalho depois de reinstalar o app (remover e adicionar de novo à tela inicial).
- Cache do app: v53.

## Rodada 23 (barra inferior flutuante em vidro)
- **Barra flutuante "Liquid Glass":** a barra de baixo agora flutua com margem nas laterais e embaixo, cantos bem arredondados (pílula), fundo translúcido com desfoque do conteúdo que passa por trás, borda e reflexo de vidro e sombra suave.
- **Aba ativa:** destacada por uma "bolha" de vidro mais clara, com ícone e nome na cor do app (amarelo no modo escuro).
- **Botão "+":** continua no centro, levemente elevado, com um anel de vidro; amarelo no modo escuro.
- **Modo escuro:** vidro escuro com borda clara sutil.
- Em telas grandes a barra fica centralizada na área de conteúdo (largura máxima 520 px). Em navegadores sem suporte a desfoque, cai para um fundo quase opaco.
- O espaço no fim das telas e a posição do botão "+" flutuante e do aviso "Desfazer" foram ajustados para nada ficar escondido atrás da barra.
- Cache do app: v54.

## Rodada 24 (gestos de deslizar)
- **Trocar de tela deslizando:** em qualquer ponto da tela, arrastar o dedo para a esquerda vai para a próxima aba da barra de baixo (Início → Extrato → Cartões → Dívidas) e para a direita volta (a tela entra com uma animação curta e o celular dá uma leve vibração). Nas pontas, não faz nada.
- **Trocar de mês deslizando:** arrastar para o lado no topo roxo (faixa de meses), no card de saldo da Início e na barra de mês de Contas Fixas. Para a esquerda avança o mês e para a direita volta. Tocar nos meses continua funcionando.
- **O gesto não dispara quando:** o arrasto é vertical, curto (menos de 55 px) ou lento (mais de 0,9 s); começa a menos de 24 px da borda da tela (gesto de voltar do sistema); está sobre uma lista que já rola de lado (atalhos rápidos, chips, tabela e gráfico dos cartões), sobre campos de texto, sobre uma linha do extrato (deslizar para Editar/Excluir); ou há um menu, janela ou tela de login aberta.
- Uma dica aparece uma única vez: "deslize para o lado para trocar de tela e, no topo, para trocar de mês".
- Cache do app: v55.

## Rodada 25 (animações, notificações e botão Pagar)
- **Trocar de tela com o dedo:** agora a tela **acompanha o dedo** enquanto você arrasta (esmaecendo um pouco), e ao soltar ela sai deslizando e a próxima entra do lado oposto com uma curva suave. Se o arrasto for curto, ela volta sozinha. Nas pontas (Início/Dívidas) ela só "estica" um pouco. Um arrasto rápido também vale, mesmo curto.
- **Barra inferior:** a "bolha" de vidro desliza (com leve elasticidade) até a aba nova e **acompanha o dedo** durante o arrasto.
- **Notificações:** nova folha que sobe de baixo, com resumo no topo ("2 urgentes · 1 para hoje"), filtros Todas/Não lidas, grupos (Urgente, Próximos dias, Resumo e dicas), cartões coloridos com ícone, etiqueta (VENCIDA, HOJE, AMANHÃ, 130%…) e ponto vermelho nas não lidas. Tocar na notificação marca como lida e leva para a tela do assunto (Dívidas, Cartões, Orçamento, Gráficos ou Exportar backup). Botões de lida/não lida e excluir (com animação), "Marcar todas como lidas" e "Limpar". Estado vazio com o mascote. O sino balança e o ponto pulsa quando há avisos.
- **Contas fixas:** o círculo sem explicação foi trocado por um botão com texto: **Pagar** (ou **Receber**), que vira **Paga** (verde) ao tocar; vermelho quando atrasada. Aparece uma dica "Entendi" na primeira vez, o botão faz uma animação ao marcar, a linha pisca em verde e surge o aviso **"Marcada como paga: Internet — Desfazer"**. O ícone à esquerda mostra a situação (relógio, exclamação, check). Funciona igual na prévia da Início e no Extrato.
- Respeita "reduzir movimento" do aparelho. Cache do app: v56.

## Rodada 26 (animação mais suave e visualização da fatura)
- **Animação de trocar de tela:** refeita para ficar fluida. Causas do travamento corrigidas: a animação antiga das telas ("entrar") brigava com o arrasto; a troca refazia o Extrato e as Dívidas inteiros no meio do movimento; a barra recalculava medidas a cada toque; e o desfoque da barra pesava. Agora: o arrasto só usa transform (leve, uma atualização por quadro); a tela atual sai deslizando enquanto a próxima é preparada em segundo plano; depois a nova entra com uma curva suave; a bolha da barra se move só com transform; as outras abas são "aquecidas" em momento ocioso, para a primeira troca não engasgar; em aparelhos mais simples o desfoque da barra é desligado só durante o arrasto. Em teste com o processador 4x mais lento, o pior quadro caiu de ~133–250 ms para ~33–67 ms.
- **Fatura do cartão: "Ver compras por":** novo seletor com **Data** (mais recentes/antigas primeiro), **Valor** (mais caras/baratas primeiro), **Categoria** e **Nome** (A→Z / Z→A). Tocar de novo no mesmo botão inverte a direção; a escolha fica salva. Vale para "Fatura do mês", "Contas fixas", "Todas as compras" e para as compras de cada pessoa em "Cartão emprestado".
- **Visão por Categoria:** mostra o resumo "Por categoria" (barra colorida + total e % de cada categoria da fatura inteira) e agrupa a lista por categoria, com ícone, número de compras, % e **total de cada categoria** (com o que falta, se houver pagamento parcial). Cada grupo pode ser recolhido tocando nele.
- Cache do app: v58.

## Rodada 27 (etiqueta das contas fixas no Extrato)
- A etiqueta "A pagar" / "Paga" deixou de ficar espremida ao lado do texto: agora é uma **pílula compacta em linha própria**, embaixo do nome e da categoria, com ícone (relógio, alerta, check), cor suave por situação (amarela A pagar, vermelha Atrasada, verde Paga) e animação ao marcar. A área de toque tem 44 px.
- Cada conta fixa ganhou uma **faixa colorida na lateral** do cartão (amarela, vermelha ou verde) para ver a situação de relance; o nome fica mais discreto quando está paga.
- Receita fixa pendente aparece como "A receber" (não mais "atrasada"). Vale também na tela Contas Fixas e na prévia da Início.
- Cache do app: v59.

## Rodada 28 (Início mais limpa)
- **Saíram da Início** os dois blocos que já existem no Extrato: **Contas fixas** e **Últimas transações** (histórico de movimentações). O Extrato continua exatamente como estava, com a prévia de contas fixas e a lista de todas as movimentações.
- "Personalizar tela" deixou de listar esses dois blocos; configurações antigas que os mencionavam são ignoradas sem erro.
- A Início agora tem: saldo, recebido/gasto, gastos por categoria, atalhos, "quanto posso gastar por dia", próximos lançamentos e metas (opcional).
- Cache do app: v60.


## v61 — Resumo financeiro e modo de visualização (23/12/2026)

- **Resumo financeiro na tela Início:** oito cards clicáveis para gastos e recebimentos do mês selecionado, valores a receber, realizado em pagamentos/recebimentos de dívidas no mês, falta pagar, contas fixas do mês, saldo em aberto de cartões e compras emprestadas ainda não quitadas.
- Os cards levam diretamente à área relacionada (Extrato, Dívidas, Contas Fixas ou Cartões).
- **Modo de uso:** seletor entre Automático, Celular e Computador na própria tela inicial. A preferência fica salva na configuração local. Automático adapta o layout ao tamanho da janela; os modos manuais mantêm a apresentação escolhida.
- Atualização do cache PWA para v61.
- Os cálculos do resumo são derivados dos registros já existentes; nenhuma estrutura de lançamentos foi removida ou migrada.
