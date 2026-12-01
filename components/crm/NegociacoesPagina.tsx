'use client';
import { useCallback, useEffect, useState } from 'react';
import { percentualNegociado, resumoNegociacoesDiarias } from '../../lib/negociacoesDiarias';
import { correspondeBuscaNegociacao, negociacoesDoPeriodo, type CriterioPeriodo } from '../../lib/negociacoesPeriodo';
import { resumoRecebiveisMensais } from '../../lib/recebiveisMensais';
import ContratoPagamentos from './ContratoPagamentos';
import Link from "../LinkComRetorno";
import CrmTopNav from './CrmTopNav';
import BotaoCopiar from './BotaoCopiar';
import { useRouter } from 'next/navigation';
import NegociacaoFormulario from './NegociacaoFormulario';
import type { DadosNegociacao, Negociacao } from '../../lib/negociacoes';
import { filtrarParcelasPorStatus, hojeBrasil, moeda, saldoNegociacao, resumoNegociacoesPorOrigem, resumoNegociacoes, STATUS, statusNegociacao, statusParcela } from '../../lib/negociacoes';

import useBoletoTimers from './useBoletoTimers';
import { segundosBoleto, textoTimerBoleto } from '../../lib/boletoTimer';

const data = (v: string) => v ? v.split('-').reverse().join('/') : '—';
const ORDENACOES = {
  'data-desc': 'Data da negociação: mais recente primeiro',
  'data-asc': 'Data da negociação: mais antiga primeiro',
  'valor-desc': 'Valor: maior para menor',
  'valor-asc': 'Valor: menor para maior',
};
type Ordenacao = keyof typeof ORDENACOES;

const cnpj = (v: string) => v.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
export default function NegociacoesPagina({ nomeUsuario }: { nomeUsuario: string }) {
  const router = useRouter();
  const [lista, setLista] = useState<Negociacao[]>([]);
  const { agora, vencidos } = useBoletoTimers(lista);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [editor, setEditor] = useState<Negociacao | 'novo' | null>(null);
  const [contratoAberto, setContratoAberto] = useState<string | null>(null);
  const [busca, setBusca] = useState(''); const [mes, setMes] = useState(() => hojeBrasil().slice(0, 7));
  const [criterio, setCriterio] = useState<CriterioPeriodo>('recebiveis');
  const [origem, setOrigem] = useState('');
  const [todoHistorico, setTodoHistorico] = useState(false);
  const [ordenacao, setOrdenacao] = useState<Ordenacao>('data-desc');
  const [tipo, setTipo] = useState(''); const [status, setStatus] = useState('');
  const [hoje, setHoje] = useState(hojeBrasil());
  const [exportando, setExportando] = useState(false);
  const carregar = useCallback(async () => {
    setCarregando(true); setErro('');
    try {
      const resposta = await fetch('/api/crm/negociacoes', { cache: 'no-store' });
      if (!resposta.ok) throw new Error('Não foi possível carregar as negociações. Tente atualizar a lista.');
      setLista(await resposta.json());
    } catch (e) { setErro(e instanceof Error ? e.message : 'Falha ao carregar.'); }
    finally { setCarregando(false); }
  }, []);
  useEffect(() => { void carregar(); const timer = window.setInterval(() => setHoje(hojeBrasil()), 60000); return () => window.clearInterval(timer); }, [carregar]);
  const porPeriodo = negociacoesDoPeriodo(lista, todoHistorico ? null : mes, criterio);
  const porStatus = !todoHistorico && criterio !== 'negociacoes'
    ? filtrarParcelasPorStatus(porPeriodo, status, hoje)
    : porPeriodo.filter(n => !status || statusNegociacao(n, hoje) === status);
  const filtradas = porStatus.filter(n => (!tipo || n.tipo === tipo) && correspondeBuscaNegociacao(n, busca) && (!origem || (origem === 'contratos' ? !!n.contratoId : !n.contratoId)));
  filtradas.sort((a, b) => {
    if (ordenacao === 'valor-desc') return b.totalCentavos - a.totalCentavos;
    if (ordenacao === 'valor-asc') return a.totalCentavos - b.totalCentavos;
    // Datas ausentes ficam no fim em ambos os sentidos.
    if (!a.dataNegociacao) return b.dataNegociacao ? 1 : 0;
    if (!b.dataNegociacao) return -1;
    return ordenacao === 'data-asc'
      ? a.dataNegociacao.localeCompare(b.dataNegociacao)
      : b.dataNegociacao.localeCompare(a.dataNegociacao);
  });
  const resumo = resumoNegociacoes(filtradas);
  const mensais = resumoRecebiveisMensais(filtradas, hoje);
  const acordosParaExportar = lista.filter(n => (!tipo || n.tipo === tipo) && (!status || statusNegociacao(n, hoje) === status) && correspondeBuscaNegociacao(n, busca) && (!origem || (origem === 'contratos' ? !!n.contratoId : !n.contratoId)));
  const diario = resumoNegociacoesDiarias(acordosParaExportar, mes, hoje);
  async function exportarExcel() {
    setExportando(true); setErro('');
    try {
      const { baixarRelatorioNegociacoes } = await import('../../lib/negociacoesExcel');
      const filtros = [origem && `Origem: ${origem}`, busca && `Empresa/CNPJ: ${busca}`, todoHistorico ? 'Todo o histórico' : `${criterio === 'vencimentos' ? 'Mês do vencimento das parcelas' : criterio === 'negociacoes' ? 'Mês das negociações' : criterio === 'recebimentos' ? 'Mês dos pagamentos' : 'Mês dos recebíveis'}: ${mes}`, tipo && `Tipo: ${tipo === 'avista' ? 'À vista' : 'Parcelada'}`, status && `Status: ${STATUS[status as keyof typeof STATUS]}`, `Ordenação: ${ORDENACOES[ordenacao]}`].filter(Boolean).join(' · ');
      await baixarRelatorioNegociacoes(filtradas, { hoje, mes: todoHistorico ? undefined : mes, filtros, criterio, acordosCompletos: lista.filter(n => acordosParaExportar.some(a => a.id === n.id) || filtradas.some(a => a.id === n.id)) });
      setAviso('Excel gerado com parcelas do período, acordos e resumo em abas separadas.');
    } catch { setErro('Não foi possível gerar o Excel. Tente novamente.'); }
    finally { setExportando(false); }
  }
  async function salvar(dados: DadosNegociacao) {
    const existente = editor && editor !== 'novo' ? editor : null;
    const resposta = await fetch(`/api/crm/negociacoes${existente ? `/${existente.id}` : ''}`, { method: existente ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...dados, versao: existente?.versao }) });
    if (!resposta.ok) { const json = await resposta.json().catch(() => ({})); throw new Error(json.error || 'Não foi possível salvar.'); }
    setEditor(null); setAviso(dados.leadId ? 'Negociação salva e funil atualizado.' : 'Negociação salva.'); router.refresh(); await carregar();
  }
  async function excluir(n: Negociacao) {
    if (!window.confirm(`Excluir a negociação de ${n.empresa} e seus pagamentos? Esta ação não pode ser desfeita.`)) return;
    const r = await fetch(`/api/crm/negociacoes/${n.id}?versao=${n.versao}`, { method: 'DELETE' });
    if (!r.ok) { const json = await r.json().catch(() => ({})); throw new Error(json.error || 'Não foi possível excluir.'); }
    setEditor(null); setAviso('Negociação excluída.'); router.refresh(); await carregar();
  }
  const atraso = filtradas.reduce((s, n) => s + n.parcelas.filter(p => statusParcela(p, hoje) === 'atrasado').reduce((t, p) => t + p.valorCentavos - p.pagoCentavos, 0), 0);
  return <div className="crm-app neg-app"><CrmTopNav nomeUsuario={nomeUsuario} /><main className="neg-page">
    <div className="neg-heading"><div><h1>Negociações</h1><p className="crm-hint">Empresas, contratos e acordos com pagamentos integrados ao funil.</p></div><div className="neg-actions"><button className="crm-btn crm-btn-ghost" disabled={carregando || exportando || (filtradas.length === 0 && !acordosParaExportar.some(n => todoHistorico || n.dataNegociacao.startsWith(`${mes}-`)))} onClick={() => void exportarExcel()}>{exportando ? 'Gerando Excel…' : 'Exportar Excel'}</button><button className="crm-btn crm-btn-ghost" disabled={carregando} onClick={() => void carregar()}>Atualizar</button><button className="crm-btn crm-btn-primary" disabled={editor !== null} onClick={() => { setEditor('novo'); setAviso(''); }}>Nova negociação</button></div></div>
    {erro && <p className="crm-error" role="alert">{erro}</p>}{aviso && <p role="status">{aviso}</p>}
    {vencidos.length > 0 && <div className="neg-boleto-alerta" role="alert"><strong>Hora de enviar o boleto</strong><ul>{vencidos.map(n => <li key={n.id}>{n.empresa} — prazo encerrado. <button className="crm-btn crm-btn-ghost" disabled={editor !== null} onClick={() => setEditor(n)}>Registrar envio</button></li>)}</ul></div>}
    {contratoAberto && <ContratoPagamentos key={contratoAberto} contratoId={contratoAberto} onFechar={() => setContratoAberto(null)} onAtualizar={carregar} />}
    {editor !== null && <NegociacaoFormulario key={editor === 'novo' ? 'novo' : editor.id} inicial={editor === 'novo' ? null : editor} onSalvar={salvar} onExcluir={editor === 'novo' ? undefined : () => excluir(editor)} onFechar={() => setEditor(null)} />}
    <div className="neg-filters">
      <label>Empresa ou CPF/CNPJ<input className="crm-input" type="search" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar negociação" /></label>
      <label>Período<select className="crm-input" value={todoHistorico ? 'todos' : 'mes'} onChange={e => setTodoHistorico(e.target.value === 'todos')}><option value="todos">Todos os meses (inclui futuros)</option><option value="mes">Mês específico</option></select></label>
      {!todoHistorico && <label>Mês de referência<input className="crm-input" type="month" value={mes} required onChange={e => setMes(e.target.value || hojeBrasil().slice(0, 7))} /></label>}
      {!todoHistorico && <label>Consultar<select className="crm-input" value={criterio} onChange={e => setCriterio(e.target.value as CriterioPeriodo)}><option value="vencimentos">Parcelas pelo vencimento (inclui acordos antigos)</option><option value="negociacoes">Negociações pela data do acordo</option><option value="recebimentos">Recebimentos pela data do pagamento</option><option value="recebiveis">Recebíveis: pagamentos e pendências</option></select></label>}
      <label>Origem<select className="crm-input" value={origem} onChange={e => setOrigem(e.target.value)}><option value="">Contratos e negociações CRM</option><option value="contratos">Somente contratos</option><option value="crm">Somente negociações CRM</option></select></label>
      <label>Tipo<select className="crm-input" value={tipo} onChange={e => setTipo(e.target.value)}><option value="">Todos</option><option value="avista">À vista</option><option value="parcelada">Parcelada</option></select></label>
      <label>{!todoHistorico && criterio !== 'negociacoes' ? 'Status da parcela' : 'Status do acordo'}<select className="crm-input" value={status} onChange={e => setStatus(e.target.value)}><option value="">Todos</option>{Object.entries(STATUS).map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></label>
      <label>Ordenar por<select className="crm-input" value={ordenacao} onChange={e => setOrdenacao(e.target.value as Ordenacao)}>{Object.entries(ORDENACOES).map(([valor, rotulo]) => <option key={valor} value={valor}>{rotulo}</option>)}</select></label>
      <button className="crm-btn crm-btn-ghost" onClick={() => { setBusca(''); setOrigem(''); setCriterio('recebiveis'); setTodoHistorico(false); setMes(hojeBrasil().slice(0, 7)); setTipo(''); setStatus(''); setOrdenacao('data-desc'); }}>Limpar filtros</button>
    </div>
    <h2>{todoHistorico ? 'Recebíveis de todos os meses, inclusive futuros' : criterio === 'negociacoes' ? 'Negociações do mês' : criterio === 'recebimentos' ? 'Recebimentos do mês' : 'Recebíveis do mês'}</h2>
    <div className="neg-kpis">{[[todoHistorico ? 'Valor total negociado e contratado' : criterio === 'negociacoes' ? 'Valor dos acordos do mês' : criterio === 'recebimentos' ? 'Total recebido no mês' : 'Recebíveis do mês', moeda(!todoHistorico && criterio === 'recebimentos' ? resumo.pago : resumo.negociado)], [!todoHistorico && criterio === 'recebimentos' ? 'Valor nominal das parcelas recebidas' : 'Total recebido', moeda(!todoHistorico && criterio === 'recebimentos' ? resumo.negociado : resumo.pago)], ['Empresas negociadas', resumo.empresas], [todoHistorico || criterio === 'negociacoes' ? 'Total de parcelas' : 'Parcelas do mês', filtradas.reduce((total, n) => total + n.parcelas.length, 0)]].map(([label, valor]) => <article key={label} className="neg-kpi"><span>{label}</span><strong>{carregando ? '…' : valor}</strong></article>)}</div>
    {todoHistorico ? <p className="crm-hint">Todos os contratos e negociações cadastrados, incluindo quitados, antigos, parcelas futuras e parcelas sem data. Os totais e o Excel seguem os filtros de empresa, tipo e status. Valores recebidos são os pagamentos acumulados registrados nas parcelas.</p> : criterio === 'vencimentos' ? <p className="crm-hint">Parcelas com vencimento no mês selecionado, incluindo contratos e negociações feitos anteriormente. Parcelas pagas permanecem no mês do vencimento e seus pagamentos entram em Saldo recebido, mesmo quando pagos em outro mês. Pagamentos parciais reduzem apenas o saldo da própria parcela. Em atraso faz parte do saldo a receber. Totais, status e Excel seguem as parcelas e os filtros selecionados.</p> : criterio === 'negociacoes' ? <p className="crm-hint">Acordos com data da negociação no mês selecionado, incluindo os ainda sem pagamento ou vencimento. Valores, parcelas e Excel mostram o acordo completo.</p> : <p className="crm-hint">{criterio === 'recebimentos' ? 'Somente parcelas com valor recebido e data de pagamento no mês, incluindo pagamentos parciais e contratos antigos. Para comparar com Parcelas → Recebidas, selecione Somente contratos e Status Todos. ' : ''}Exibindo parcelas do mês de {mes.split('-').reverse().join('/')}, inclusive de acordos anteriores. Totais, status e Excel consideram apenas essas parcelas. Parcelas com valor pago entram no mês da data do pagamento; no modo Recebíveis, as demais entram no mês do vencimento. Pagamentos parciais também transferem a parcela inteira. Parcelas sem essas datas não entram no filtro mensal.</p>}
    <section aria-label="Totais de contratos e negociações" aria-busy={carregando}>
      <h2>Totais por origem · {todoHistorico ? 'Todos os meses' : mes.split('-').reverse().join('/')}</h2>
      <div className="neg-table-scroll" role="region" aria-label="Totais por origem" tabIndex={0}><table className="neg-table">
        <thead><tr>{['Origem', 'Valor total', 'Saldo recebido', 'Saldo a receber', 'Em atraso'].map(t => <th key={t} scope="col">{t}</th>)}</tr></thead>
        <tbody>{resumoNegociacoesPorOrigem(filtradas, hoje).map(r => <tr key={r.origem}><th scope="row">{r.origem}</th>{([['Valor total', r.total], ['Saldo recebido', r.recebido], ['Saldo a receber', r.aReceber], ['Em atraso', r.atrasado]] as const).map(([label, valor]) => <td key={label} data-label={label}>{carregando ? '…' : moeda(valor)}</td>)}</tr>)}</tbody>
      </table></div>
    </section>
    <section className="neg-daily" aria-labelledby="neg-daily-title" aria-busy={carregando}>
      <h2 id="neg-daily-title">Resumo diário de negociações · {mes.split('-').reverse().join('/')}</h2>
      <label>Mês do relatório diário<input className="crm-input" type="month" value={mes} required onChange={e => setMes(e.target.value || hojeBrasil().slice(0, 7))} /></label>
      <p className="crm-hint">Por data da negociação, com os filtros de empresa, tipo e status do acordo. Empresas únicas por documento ou cadastro; valores completos dos acordos feitos no mês, incluindo parcelas futuras. O saldo a receber considera o principal pendente de cada parcela. Acréscimos recebidos não abatem outras parcelas.</p>
      {carregando ? <p role="status">Carregando resumo diário…</p> : <>
        <div className="neg-kpis neg-daily-kpis">
          <article className="neg-kpi"><span>Empresas atendidas no mês</span><strong>{diario.empresas}</strong></article>
          <article className="neg-kpi"><span>Valor negociado</span><strong>{moeda(diario.negociado)}</strong></article>
          {([
            ['Já recebido', diario.pago, 'recebido'],
            ['A receber dos acordos', diario.aReceber, 'a-receber'],
            ['Em aberto', diario.emAberto, 'em-aberto'],
            ['Aguardando pagamento', diario.aguardando, 'aguardando'],
            ['Em atraso', diario.emAtraso, 'atraso'],
          ] as const).map(([label, valor, classe]) => <article key={classe} className={`neg-kpi neg-daily-${classe}`}><span>{label}</span><strong>{moeda(valor)}</strong><small>{percentualNegociado(valor, diario.negociado)} do negociado</small></article>)}
        </div>
        {diario.dias.length ? <div className="neg-table-scroll neg-daily-table" role="region" aria-label="Resumo por dia da negociação" tabIndex={0}>
          <table className="neg-table"><thead><tr><th scope="col">Dia da negociação</th><th scope="col">Empresas atendidas</th><th scope="col">Valor negociado</th><th scope="col" className="neg-daily-recebido">Já recebido · %</th><th scope="col" className="neg-daily-a-receber">A receber · %</th><th scope="col" className="neg-daily-em-aberto">Em aberto · %</th><th scope="col" className="neg-daily-aguardando">Aguardando pagamento · %</th><th scope="col" className="neg-daily-atraso">Em atraso · %</th></tr></thead>
            <tbody>{diario.dias.map(dia => <tr key={dia.data}><th scope="row">{data(dia.data)}</th><td data-label="Empresas atendidas">{dia.empresas}</td><td data-label="Valor negociado">{moeda(dia.negociado)}</td><td data-label="Já recebido · %" className="neg-daily-recebido"><strong>{moeda(dia.pago)}</strong><small>{percentualNegociado(dia.pago, dia.negociado)}</small></td><td data-label="A receber · %" className="neg-daily-a-receber"><strong>{moeda(dia.aReceber)}</strong><small>{percentualNegociado(dia.aReceber, dia.negociado)}</small></td><td data-label="Em aberto · %" className="neg-daily-em-aberto"><strong>{moeda(dia.emAberto)}</strong><small>{percentualNegociado(dia.emAberto, dia.negociado)}</small></td><td data-label="Aguardando pagamento · %" className="neg-daily-aguardando"><strong>{moeda(dia.aguardando)}</strong><small>{percentualNegociado(dia.aguardando, dia.negociado)}</small></td><td data-label="Em atraso · %" className="neg-daily-atraso"><strong>{moeda(dia.emAtraso)}</strong><small>{percentualNegociado(dia.emAtraso, dia.negociado)}</small></td></tr>)}</tbody>
            <tfoot><tr><th scope="row">Total do mês (empresas únicas)</th><td data-label="Empresas atendidas">{diario.empresas}</td><td data-label="Valor negociado">{moeda(diario.negociado)}</td><td data-label="Já recebido · %" className="neg-daily-recebido">{moeda(diario.pago)}<small>{percentualNegociado(diario.pago, diario.negociado)}</small></td><td data-label="A receber · %" className="neg-daily-a-receber">{moeda(diario.aReceber)}<small>{percentualNegociado(diario.aReceber, diario.negociado)}</small></td><td data-label="Em aberto · %" className="neg-daily-em-aberto"><strong>{moeda(diario.emAberto)}</strong><small>{percentualNegociado(diario.emAberto, diario.negociado)}</small></td><td data-label="Aguardando pagamento · %" className="neg-daily-aguardando"><strong>{moeda(diario.aguardando)}</strong><small>{percentualNegociado(diario.aguardando, diario.negociado)}</small></td><td data-label="Em atraso · %" className="neg-daily-atraso">{moeda(diario.emAtraso)}<small>{percentualNegociado(diario.emAtraso, diario.negociado)}</small></td></tr></tfoot>
          </table>
        </div> : <p className="neg-empty">Nenhuma negociação feita no mês selecionado corresponde aos filtros.</p>}
        <p className="crm-hint">Percentuais sobre o valor negociado de cada dia ou do mês. O saldo a receber é dividido em em aberto, aguardando pagamento e em atraso. Em atraso considera vencimentos anteriores a hoje. Acréscimos recebidos podem fazer a soma dos percentuais de recebido e a receber superar 100%. Uma empresa pode aparecer em mais de um dia, mas é contada apenas uma vez no total do mês.</p>
      </>}
    </section>
    <div className="neg-totals"><span>Saldo a receber: <strong>{moeda(filtradas.reduce((s, n) => s + saldoNegociacao(n), 0))}</strong></span><span>Em atraso: <strong>{moeda(atraso)}</strong></span><span>À vista: <strong>{moeda(filtradas.filter(n => n.tipo === 'avista').reduce((s, n) => s + n.totalCentavos, 0))}</strong></span><span>Parcelado: <strong>{moeda(filtradas.filter(n => n.tipo === 'parcelada').reduce((s, n) => s + n.totalCentavos, 0))}</strong></span></div>
    {todoHistorico && !carregando && mensais.length > 0 && <section aria-labelledby="recebiveis-mensais-title">
      <h2 id="recebiveis-mensais-title">Recebíveis por mês de vencimento</h2>
      <p className="crm-hint">Contratos e negociações à vista ou parceladas, incluindo todos os meses futuros cadastrados. Recebido mostra o valor já pago das parcelas de cada mês, mesmo em pagamentos antecipados ou parciais. Em atraso faz parte do saldo a receber. Os filtros acima também se aplicam a este resumo.</p>
      <div className="neg-table-scroll" role="region" aria-label="Recebíveis mensais" tabIndex={0}><table className="neg-table">
        <thead><tr>{['Mês de vencimento', 'Contratos', 'Negociações avulsas', 'Total', 'Recebido', 'A receber', 'Em atraso'].map(t => <th scope="col" key={t}>{t}</th>)}</tr></thead>
        <tbody>{mensais.map(m => <tr key={m.mes || 'sem-data'}><th scope="row">{m.mes ? m.mes.split('-').reverse().join('/') : 'Sem vencimento'}</th><td data-label="Contratos">{moeda(m.contratado)}</td><td data-label="Negociações avulsas">{moeda(m.acordos)}</td><td data-label="Total">{moeda(m.contratado + m.acordos)}</td><td data-label="Recebido">{moeda(m.pago)}</td><td data-label="A receber">{moeda(m.aReceber)}</td><td data-label="Em atraso">{moeda(m.emAtraso)}</td></tr>)}</tbody>
      </table></div>
    </section>}
    {carregando ? <p role="status">Carregando negociações…</p> : <><p className="crm-hint">{filtradas.length} negociação(ões)</p><section className="neg-company-cards" aria-label="Empresas negociadas">
      {filtradas.map(n => { const segundos = segundosBoleto(n, agora); const pago = n.parcelas.reduce((s, p) => s + p.pagoCentavos, 0); const estado = statusNegociacao(n, hoje); const vencimento = n.parcelas.filter(p => p.pagoCentavos < p.valorCentavos && p.vencimento).map(p => p.vencimento).sort()[0]; return <article className="neg-company-card" key={n.id} aria-label={`Negociação de ${n.empresa}`}><dl className="neg-company-details">
        <div><dt>Data da negociação</dt><dd>{data(n.dataNegociacao)}</dd></div><div className="neg-company-cell"><dt>Empresa / CNPJ</dt><dd><div className="neg-company-copy"><strong title={n.empresa}>{n.empresa}</strong><BotaoCopiar valor={n.empresa} rotulo="nome da empresa" /></div><div className="neg-company-copy"><small>{cnpj(n.cnpj) || 'Documento não informado'}</small>{n.cnpj && <BotaoCopiar valor={n.cnpj} rotulo="CPF/CNPJ" />}</div>{n.contratoId && <small>Contrato {n.codigoContrato}</small>}<small className="neg-company-vinculo" title={n.lead ? `Vinculada: ${n.lead.nome}` : 'Sem vínculo com o funil'}>{n.lead ? `Vínculo: ${n.lead.nome}` : 'Sem vínculo'}</small></dd></div><div><dt>Tipo</dt><dd>{n.tipo === 'avista' ? 'À vista' : 'Parcelada'}</dd></div><div><dt>Qtd de parcelas</dt><dd>{n.totalParcelasAcordo}</dd></div><div><dt>{todoHistorico || criterio === 'negociacoes' ? 'Valor total' : 'Valor no mês'}</dt><dd>{moeda(n.totalCentavos)}</dd></div><div><dt>{todoHistorico || criterio === 'negociacoes' ? 'Parcelas' : 'Parcelas do mês'}</dt><dd>{n.parcelas.map(p => <small key={p.numero}>Parcela {p.numero}/{n.totalParcelasAcordo} · {data(p.vencimento)} · {moeda(p.valorCentavos)} · <span className={`neg-status ${statusParcela(p, hoje)}`}>{STATUS[statusParcela(p, hoje)]}</span></small>)}<small>{n.parcelas.filter(p => p.pagoCentavos >= p.valorCentavos).length} paga(s){!todoHistorico && criterio !== 'negociacoes' ? ' no período' : ' no acordo'}</small></dd></div><div><dt>Total recebido</dt><dd>{moeda(pago)}</dd></div><div><dt>Datas de recebimento</dt><dd>{n.parcelas.filter(p => p.pagoCentavos > 0).map(p => <small key={p.numero}>Parcela {p.numero}/{n.totalParcelasAcordo} · {n.tipo === 'parcelada' ? 'Negociação parcelada' : 'À vista'}: {data(p.dataPagamento)} · {moeda(p.pagoCentavos)}</small>)}</dd></div><div><dt>Vencimento em aberto</dt><dd>{data(vencimento)}</dd></div><div><dt>Status</dt><dd><span className={`neg-status ${estado}`}>{STATUS[estado]}</span></dd></div><div><dt>Envio do boleto</dt><dd>{n.boletoEnviado ? <span className="neg-status pago">Boleto enviado</span> : segundos !== null ? <span className={`neg-status ${segundos === 0 ? 'atrasado' : 'aguardando'}`} aria-label={segundos === 0 ? 'Prazo para envio do boleto encerrado' : `Tempo para enviar o boleto: ${textoTimerBoleto(segundos)}`}>{segundos === 0 ? 'Enviar boleto · prazo encerrado' : `Enviar boleto · ${textoTimerBoleto(segundos)}`}</span> : '—'}</dd></div><div className="neg-company-actions"><dt className="sr-only">Ações</dt><dd><div className="neg-actions">{n.contratoId ? <>{estado !== 'pago' && <button className="crm-btn crm-btn-primary" onClick={() => { setContratoAberto(n.contratoId ?? null); setEditor(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Pagar parcelas</button>}<Link className="crm-btn crm-btn-ghost" href={`/contratos/${n.contratoId}`}>Abrir contrato</Link></> : <><button className="crm-btn crm-btn-ghost" disabled={editor !== null} onClick={() => { setContratoAberto(null); setEditor(lista.find(acordo => acordo.id === n.id) ?? null); setAviso(''); }}>Editar / pagamentos</button></>}</div></dd></div>
      </dl></article>; })}
    </section>{filtradas.length === 0 && <div className="neg-empty">{lista.length ? 'Nenhum registro no período selecionado corresponde aos filtros.' : 'Cadastre sua primeira negociação para acompanhar os pagamentos.'}</div>}</>}
  </main></div>;
}
