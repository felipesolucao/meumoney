# Negociações do CRM

Acesse **CRM → Negociações** (`/crm/negociacoes`). Cadastre empresa, CNPJ,
data da negociação, débito original, total acordado, quantidade de parcelas
originais em aberto e modalidade à vista ou parcelada. Gere o cronograma mensal
e ajuste individualmente seus valores e vencimentos antes de salvar. Se o cronograma
estiver vazio, ele será gerado automaticamente ao salvar, usando a quantidade
e o primeiro vencimento informados. À vista gera uma parcela; parcelada exige
pelo menos duas. Cronogramas existentes são preservados ao salvar.

Em **Editar / pagamentos**, informe o total acumulado recebido em cada parcela
e a data do último pagamento. **Quitar hoje** preenche esses campos; a alteração
só é persistida ao salvar. Para corrigir um pagamento, edite os mesmos campos.
O cronograma com pagamentos não pode ser regenerado, mas permite correções
individuais. Não há lançamento automático no módulo financeiro.

- **Em aberto**: pendência ainda sem confirmação de pagamento prevista.
- **Aguardando pagamento**: pendência com vencimento combinado obrigatório.
- **Em atraso**: saldo não pago após o vencimento, no fuso America/Sao_Paulo.
- **Pago**: valor integral recebido. Pagamentos parciais reduzem o saldo.

O status geral prioriza atraso caso alguma parcela esteja vencida. A quitação
exige todas as parcelas pagas. O status é recalculado ao abrir a página e a cada
minuto enquanto ela estiver aberta.

O filtro **Mês dos recebíveis** abre no mês atual e seleciona somente parcelas
com vencimento nesse mês, inclusive de acordos criados antes dele. Empresa/CNPJ,
modalidade e status refinam esse recorte. Totais e status consideram apenas as
parcelas do mês. Total pago corresponde aos recebimentos acumulados dessas
parcelas, independentemente da data em que foram pagos. Empresas são
contadas por CNPJ. O indicador de parcelas conta apenas as parcelas do mês;
a tabela preserva a numeração original de cada parcela no acordo.
Cada cadastro deve representar um débito distinto para evitar dupla contagem.

Valores são armazenados em centavos inteiros. Na divisão do total, centavos
residuais vão para as primeiras parcelas. Vencimentos mensais preservam o dia
original, limitando-o ao último dia do mês quando necessário.

## Banco e publicação

Aplicar a migração `20261001150000_add_negociacoes_crm` no banco de destino:

```sh
npx prisma migrate deploy
npm run build
```

A migração cria apenas a tabela `negociacoes_crm`, seu índice e vínculo com o
usuário. Não remove nem modifica registros das tabelas existentes. O comando
`npm start` do projeto também executa as migrações antes de iniciar o servidor;
plataformas que não usam esse comando precisam executar a migração na publicação.

Todas as APIs exigem sessão e filtram pelo usuário autenticado. Edição e exclusão
usam versão otimista: se outra aba alterou o registro, atualizar a lista e reabrir
a edição antes de salvar. Nenhum dado das imagens de referência foi importado.

## Verificações

```sh
node --test tests/negociacoes.test.mjs
npx tsc --noEmit
```

Os testes cobrem divisão em centavos, fim do mês/ano bissexto, atrasos,
pagamentos parciais, validação, indicadores, autenticação e controle de versão.

## Empresas e funil

No campo **Empresa**, digite pelo menos dois caracteres do nome ou CNPJ e
selecione um resultado (mouse ou setas + Enter). A busca ignora acentos no nome
e a máscara do CNPJ. A seleção vincula o acordo ao cadastro e preenche nome,
CNPJ, débito e parcelas originais em aberto. Todos esses valores continuam
editáveis para acrescentar encargos, ajustar parcelas ou conceder descontos.
O total negociado é sugerido quando ainda não existe cronograma; cronogramas
e pagamentos existentes são preservados. Esses ajustes não sobrescrevem os
valores importados no cadastro da empresa.

Ao salvar, o acordo e a etapa do funil são atualizados na mesma transação:

- Acordos com saldo, inclusive parciais e atrasados: **Aguardando pagamento**.
- Todos os acordos vinculados à empresa quitados: **Negociado**.
- Correção de pagamento que reabre saldo: **Aguardando pagamento** novamente.
- Remover o último vínculo ou excluir o último acordo: volta para
  **Em negociação**, se estava em uma das etapas geridas pela integração.

A movimentação fica registrada no histórico de atendimentos. Com vários
acordos para a mesma empresa, quitar apenas um não conclui o funil.
Ao trocar a empresa vinculada, os dois cadastros têm sua etapa recalculada.
Negociações antigas e cadastros manuais continuam sem vínculo até selecionar
uma empresa na busca; não há associação automática por nomes parecidos ou
CNPJs duplicados. Excluir uma empresa preserva o acordo, removendo seu vínculo.

A migração `20261002160000_vincula_negociacoes_funil` adiciona a referência
opcional à empresa e seu índice, sem alterar os acordos existentes. Aplique-a
com `prisma migrate deploy` (incluído em `npm start`) antes de servir a versão.

Validação adicional: `node --test tests/negociacoes-funil.test.mjs` cobre busca,
preenchimento editável, movimentações, múltiplos acordos, remoção de vínculos,
controle de versão, isolamento de usuários e rollback em falha.

## Relatório Excel

Clique em **Exportar Excel** para baixar um arquivo `.xlsx` com as negociações
visíveis após os filtros por empresa/CNPJ, mês de vencimento, tipo e status.
A exportação usa os dados já salvos; alterações abertas no formulário precisam
ser salvas antes. O botão fica indisponível enquanto carrega ou sem resultados.

A aba **Negociações** segue o modelo de 13 colunas: Ordem, Situação, Empresa,
CNPJ, Parcelas em atraso, Data negociação, Débito, Negociação, Status,
Data pgto, Valor pago, Valor a receber e Obs. Há uma linha por parcela, numerada `1/3`, `2/3`
etc. Status e cores são da parcela: verde para pago, azul para aguardando,
vermelho para atrasada e branco para em aberto. O valor a receber é o saldo de cada parcela (valor original menos pagamentos,
com mínimo zero), incluindo atrasadas e aguardando pagamento. O valor pago é o efetivamente
recebido; a data é a do último pagamento registrado. Datas e moedas são células
nativas do Excel; CNPJ e numeração da parcela são texto. Cabeçalho congelado,
filtros e impressão horizontal estão configurados.

Situação identifica negociações anteriores ou dentro do mês de referência
(mês de vencimento selecionado no filtro). O filtro mensal usa o vencimento
das parcelas, não a data de criação da negociação. “Parcelas em atraso”
corresponde às parcelas originais em aberto informadas no acordo.

A aba **Resumo dos acordos** registra os filtros, valor das parcelas do mês, total pago dessas parcelas,
saldo e próximo vencimento dentro do mês, por acordo. Inclui **TIPO DE NEGOCIAÇÃO**
(À VISTA ou PARCELADA) e **SITUAÇÃO** (NEGOC. ANTERIOR ou NEGOC. DENTRO DO MÊS).
Para negociações à vista feitas no mês de referência, a situação é **À VISTA**.
No histórico completo, a referência é o mês da emissão. Os totais contam cada acordo uma vez:
o débito original se repete nas linhas de parcelas da primeira aba e não deve
ser somado ali. O arquivo não altera dados no CRM.

Testes do relatório: `node --test tests/negociacoes-excel.test.mjs`.


## Consulta mensal de recebíveis

O mês nunca fica sem seleção: limpar o campo ou clicar em **Limpar filtros**
retorna ao mês atual no fuso de São Paulo. Parcelas anteriores, futuras ou sem
vencimento não entram nos indicadores, na lista ou no Excel do mês escolhido.
A numeração original é preservada (por exemplo, `2/6`). A edição abre o acordo
completo para preservar seus pagamentos e parcelas de outros meses; a consulta
mensal não modifica o cadastro. O status filtrado é o das parcelas do mês.

Validação: `node --test tests/negociacoes-periodo.test.mjs tests/negociacoes-excel.test.mjs`.

## Resumo diário de negociações

O **Mês de referência** também controla o resumo por **data da negociação**.
Ele mostra empresas atendidas (CNPJs únicos), valor integral negociado, pagamentos
já registrados e saldo a receber dos acordos feitos naquele mês, incluindo
parcelas futuras. Empresa, tipo e status refinam o resumo; aqui o status considera
o acordo completo. A tabela mostra os dias com negociações em ordem cronológica.
Uma empresa em vários dias conta em cada dia, mas apenas uma vez no total mensal.
A seção **Recebíveis do mês** mantém seu recorte por pagamento/vencimento das
parcelas; por isso seus totais podem ser diferentes do resumo de negociações.

O resumo exibe valores e percentuais de recebido (verde), a receber (amarelo)
e em atraso (vermelho), nos cartões, por dia e no total mensal. Os percentuais
usam o valor negociado do respectivo período; sem valor negociado, mostram 0%.
Atraso inclui apenas o saldo não pago das parcelas vencidas antes de hoje
(no fuso de São Paulo), e já está incluído no saldo a receber. Acréscimos
recebidos podem fazer recebido + a receber superar 100% do negociado.

Trocar de aba ou janela e voltar à tela de negociações não dispara busca nem
substitui a tabela por “Carregando”. Os dados são buscados ao abrir a página,
no botão “Atualizar” e após alterações. Os timers de boleto continuam ativos.
Navegar para outra rota e reabrir negociações faz uma nova carga; a troca de
versão do service worker também mantém seu recarregamento próprio.

### Lembrete de envio do boleto

Na nova negociação, selecione “Iniciar timer de 10 minutos ao salvar” ou “Iniciar timer de 15 minutos ao salvar”. O padrão é não iniciar. O prazo absoluto é salvo com o acordo, preservando a contagem após recarregar a página. Negociações existentes não recebem timer automaticamente.

A coluna “Envio do boleto” mostra a contagem somente quando ativada. Ao vencer, um alerta identifica a empresa mesmo fora dos filtros atuais. Nos detalhes da negociação, marque “Boleto enviado” e salve para cancelar o lembrete; desmarcar não reinicia a contagem.

“Ativar notificações do navegador” solicita a permissão do navegador. É necessário manter a página de negociações aberta; abas suspensas ou o computador em repouso podem atrasar o aviso até a retomada. Sem permissão ou suporte, o alerta visual continua disponível. Não há notificação push com o aplicativo fechado. O navegador registra os avisos emitidos para não repeti-los ao recarregar.

A implantação requer a migration `20261013120000_negociacoes_boleto_timer` antes de executar a versão nova.


## Histórico completo de negociações e contratos

A consulta agora abre em **Todo o histórico**, incluindo contratos quitados,
negociações antigas e parcelas sem datas. Os indicadores somam o valor total,
o recebido acumulado e o saldo dos registros filtrados. A tabela identifica as
datas e os valores acumulados recebidos por parcela. Não representa um extrato
de cada pagamento parcial: o cadastro mantém a data do último pagamento.

Escolha **Mês específico** para consultar o recorte mensal existente, por data
do pagamento (quando houver valor pago e data) ou vencimento. O resumo diário
por data de negociação só aparece nessa modalidade e não deve ser confundido
com recebimentos de contratos antigos no mês. Limpar filtros retorna ao histórico
completo. O Excel acompanha a seleção e identifica quando abrange todo o histórico.

Esta alteração não modifica registros nem exige migração. A presença dos contratos
reais relatados pelo usuário precisa ser conferida no ambiente de produção.


### Modalidade e acordos no Excel

O Excel inclui modalidade (À vista/Parcelada), vencimento, ID e situação do
acordo completo em cada linha da aba Negociações. A situação geral considera
todas as parcelas na data de emissão: Pago, Em atraso, Em dia ou Sem vencimento
definido. Uma parcela fora do mês também pode deixar o acordo em atraso.

Em Mês específico, a aba **Negociadas no mês** lista uma linha por acordo
firmado naquele mês, inclusive quando a primeira parcela vence em outro mês.
Os filtros de empresa e modalidade são respeitados; o filtro de status nessa
aba considera o acordo completo. A aba detalhada mantém o filtro de status das
parcelas do período. No histórico, a nova aba chama-se **Acordos completos**.
Ela mostra valores integrais, modalidade, quantidade de parcelas e números das
parcelas atualmente em atraso. Os totais do resumo continuam limitados ao recorte
de recebíveis e podem diferir dos acordos firmados no mês.

A aba Negociações mantém a numeração original (por exemplo, 3/12), data do
último pagamento e valor acumulado recebido. No recorte mensal, uma parcela
com valor e data de pagamento entra no mês desse pagamento; sem pagamento,
entra no mês do vencimento. O cadastro não mantém um extrato de cada pagamento
parcial, portanto o Excel não distribui o acumulado entre meses anteriores.


### Recebimentos por data de pagamento

No CRM, Mês específico abre em **Recebimentos pela data do pagamento**:
seleciona somente parcelas com valor recebido positivo e pagamento no mês,
inclusive parciais, contratos antigos e pagamentos antecipados ou atrasados.
O Excel usa exatamente esse recorte. A alternativa **Recebíveis** preserva
pagamentos e pendências do comportamento anterior. Busca ignora acentos e
procura também nome do funil, documento sem máscara e código do contrato.

**Parcelas → Recebidas** passa a usar `pagoEm`, incluindo o último dia inteiro
do mês e pagamentos parciais. Antes, usava vencimento e somente quitações.
Os grupos e cartões agora mostram a data do recebimento. Para comparar no CRM,
selecione origem **Somente contratos**, Status **Todos**, o mesmo mês e limpe
empresa/tipo. Negociações cadastradas diretamente no CRM não existem na tela
Parcelas e são uma origem adicional, identificada pelo filtro Origem.

O armazenamento ainda mantém o acumulado e a última data de pagamento por
parcela; pagamentos parciais em meses diferentes não são um extrato mensal.
Parcelas pagas sem data precisam ser corrigidas na origem e não têm mês inferido
pelo vencimento no modo Recebimentos. Nenhuma migração é necessária.


O período **Mês específico** usa por padrão **Negociações pela data do acordo**.
Assim, um acordo de novembro aparece em novembro mesmo sem pagamento e com
vencimento em dezembro. Esse critério preserva todas as parcelas e o valor total
do acordo na tela e no Excel. Os critérios de recebimentos por pagamento e de
recebíveis por pagamento/vencimento continuam disponíveis em **Consultar**.

### Parcelas pagas nos recebíveis mensais

A consulta inicial e “Limpar filtros” usam **Recebíveis: pagamentos e pendências**:
parcelas com recebimento usam o mês da data do pagamento; sem recebimento, o mês
do vencimento. A data de criação do acordo não limita essa consulta.
Nos modos mensais de parcelas, o filtro de status atua sobre cada parcela,
permitindo consultar uma parcela paga mesmo com outras parcelas pendentes no acordo.
A modalidade e o total original de parcelas são preservados (por exemplo, 2/3,
PARCELADA). O resumo do Excel inclui **PARCELAS COM PAGAMENTO**, inclusive parciais.
