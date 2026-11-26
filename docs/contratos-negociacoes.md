# Contratos, negociações e funil

Os contratos aparecem na listagem e nos relatórios de Negociações, identificados pelo código do contrato. A ação **Pagar parcelas** abre as parcelas reais e permite receber valores, escolher a conta de destino, registrar pagamentos parciais e estornar. **Abrir contrato** leva ao cadastro original. A tela abre no mês atual em **Parcelas pelo vencimento (inclui acordos antigos)**. A opção **Todos os meses (inclui futuros)** soma todo o histórico de contratos e acordos. O filtro de origem permite consultar somente contratos ou negociações avulsas; o filtro de status permite consultar pagos, aguardando pagamento e atrasados. O filtro mensal existente continua valendo para contratos e acordos.

A listagem projeta `Contrato` e `Parcela` no formato dos recebíveis. Não cria uma cópia em `NegociacaoCrm`, nem uma receita financeira adicional. As duas telas utilizam `/api/parcelas/[id]`; pagamento, estado do contrato, funil e histórico são gravados na mesma transação serializável. A listagem é atualizada após a operação e ao voltar à aba de Negociações.

`Contrato.leadId` identifica a empresa no funil. Contratos do mesmo cliente reutilizam o vínculo. O primeiro contrato busca um CNPJ inequívoco, normalizado e pertencente ao mesmo usuário. Sem correspondência segura, cria um lead com origem **Contratos**. Não há associação pelo nome. Cadastros sem CPF/CNPJ continuam podendo receber pagamentos.

O estágio passa para **Negociado** somente quando todos os contratos e acordos vinculados têm todas as parcelas pagas. Pagamentos parciais e estornos mantêm ou retornam o estágio para **Aguardando pagamento**. Os valores dos leads gerados com origem **Contratos** refletem suas parcelas; dados importados de outros leads são preservados.

Acordos manuais preexistentes continuam independentes. Um mesmo CNPJ identifica a empresa, mas não prova que um acordo manual é uma cópia de determinado contrato; esses registros não são fundidos nem excluídos automaticamente.

## Implantação

Aplicar a migração `20261008190000_contratos_funil` antes de executar esta versão da aplicação, usando o fluxo de implantação existente (`prisma migrate deploy`). Ela cria a relação e inclui os contratos existentes no funil, sem alterar seus pagamentos ou criar negociações duplicadas. O script `npm start` do projeto já executa as migrações pendentes. Ambientes que não usam esse script precisam executar a migração explicitamente.

Esta alteração foi validada localmente. Nenhuma migração foi executada no banco de produção.

## Validação

- `node --test tests/*.test.mjs`: suíte completa aprovada.
- `npx tsc --noEmit`: aprovado.
- ESLint dos arquivos alterados: sem erros, com avisos de complexidade/tamanho.
- Migrações executadas em PostgreSQL isolado via PGlite, incluindo dados de contratos existentes, múltiplos contratos, usuários distintos, parciais, quitação legada, acordo pendente e exclusão do lead.
- O build de produção depende do download da fonte Inter do Google Fonts; esse acesso não está disponível neste ambiente.

## Recebíveis mensais

Na visão de todos os meses, o resumo por vencimento apresenta cada mês com parcelas cadastradas, inclusive anos futuros, separando valores de contratos e negociações avulsas, total, recebido, a receber e em atraso. Parcelas sem vencimento aparecem em uma linha própria. O resumo respeita os filtros da listagem.

A competência deste resumo é sempre o vencimento original: pagamentos antecipados ou parciais não deslocam o saldo futuro para outro mês. Recebido é o pagamento acumulado das parcelas daquele vencimento, não um extrato de entradas de caixa no mês. Atraso é parte do saldo a receber, e acréscimos em uma parcela não abatem outra. A seleção de mês específico e o Excel mantêm sua regra existente de competência por pagamento/vencimento. Não há criação de recebimentos ou alterações de dados.

## Parcelas do mês e totais por origem

O critério padrão é `vencimentos`: novembro inclui todas as parcelas com vencimento em novembro, mesmo de acordos feitos antes. Pagamentos totais ou parciais, feitos no mês ou fora dele, permanecem associados à parcela no mês do vencimento. A listagem apresenta o status de cada parcela e do conjunto de parcelas selecionadas. O resumo diário de novos acordos só aparece na consulta pela data do acordo.

A tabela de totais mostra Contratos + negociações, Somente negociações e Somente contratos, cada um com valor total, saldo recebido, saldo a receber e atraso. Todos seguem os filtros aplicados; atraso já está contido no saldo a receber. O Excel usa o mesmo critério e inclui a aba Totais por origem. Não há alteração de pagamentos, criação de receitas ou migração de banco.
