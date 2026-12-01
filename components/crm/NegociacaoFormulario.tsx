'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { IconClose } from '../Icons';
import NegociacaoEmpresaBusca from './NegociacaoEmpresaBusca';
import { preencherEmpresa } from '../../lib/negociacaoEmpresa';
import type { DadosNegociacao, Negociacao, ParcelaNegociacao } from '../../lib/negociacoes';
import { centavos, gerarParcelas, hojeBrasil, moeda, saldoNegociacao, STATUS, statusParcela, prepararNegociacaoParaSalvar } from '../../lib/negociacoes';

export default function NegociacaoFormulario({ inicial, onSalvar, onExcluir, onFechar }: { inicial: Negociacao | null; onSalvar: (dados: DadosNegociacao) => Promise<void>; onExcluir?: () => Promise<void>; onFechar: () => void }) {
  const [dados, setDados] = useState<DadosNegociacao>(() => inicial ?? { leadId: null, empresa: '', cnpj: '', telefone: '', telefone2: '', tipo: 'avista', dataNegociacao: hojeBrasil(), debitoCentavos: 0, totalCentavos: 0, parcelasOriginais: 1, observacoes: '', parcelas: [] });
  const [minutosBoleto, setMinutosBoleto] = useState(0);
  const [avisoNotificacao, setAvisoNotificacao] = useState('');
  const [quantidade, setQuantidade] = useState(inicial?.parcelas.length ?? 1);
  const [primeiro, setPrimeiro] = useState(inicial?.parcelas[0]?.vencimento || hojeBrasil());
  const [empresaVinculada, setEmpresaVinculada] = useState(inicial?.lead?.nome ?? (inicial?.leadId ? inicial.empresa : ''));
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const ocupado = salvando || excluindo;
  const [montado, setMontado] = useState(false);
  const painelRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const anterior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    const pagina = document.querySelector<HTMLElement>('.neg-page');
    const overflowPagina = pagina?.style.overflow ?? '';
    document.body.style.overflow = 'hidden';
    if (pagina) pagina.style.overflow = 'hidden';
    setMontado(true);
    return () => {
      document.body.style.overflow = overflow;
      if (pagina) pagina.style.overflow = overflowPagina;
      anterior?.focus();
    };
  }, []);
  useEffect(() => { if (montado) painelRef.current?.focus(); }, [montado]);
  function fechar() { if (!ocupado) onFechar(); }
  function teclado(e: React.KeyboardEvent<HTMLFormElement>) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); }
    if (e.key !== 'Tab') return;
    const elementos = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], [tabindex="0"]')).filter(el => !el.matches(':disabled') && el.getClientRects().length > 0);
    const primeiro = elementos[0];
    const ultimo = elementos[elementos.length - 1];
    if (!primeiro) { e.preventDefault(); return; }
    if (e.shiftKey && (document.activeElement === primeiro || document.activeElement === e.currentTarget)) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && (document.activeElement === ultimo || document.activeElement === e.currentTarget)) { e.preventDefault(); primeiro.focus(); }
  }
  function campo<K extends keyof DadosNegociacao>(chave: K, valor: DadosNegociacao[K]) { setDados(d => ({ ...d, [chave]: valor })); }
  function parcela(i: number, alteracoes: Partial<ParcelaNegociacao>) { campo('parcelas', dados.parcelas.map((p, j) => j === i ? { ...p, ...alteracoes } : p)); }
  function gerar() {
    if (dados.parcelas.some(p => p.pagoCentavos > 0)) { setErro('O cronograma possui pagamentos. Edite as parcelas existentes para preservá-los.'); return; }
    try { campo('parcelas', gerarParcelas(dados.totalCentavos, dados.tipo === 'avista' ? 1 : quantidade, primeiro)); setErro(''); }
    catch (e) { setErro(e instanceof Error ? e.message : 'Não foi possível gerar parcelas.'); }
  }
  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    await salvarDados(dados);
  }
  async function salvarDados(proximos: DadosNegociacao) {
    if (ocupado) return;
    setErro(''); setSalvando(true);
    try { await onSalvar(prepararNegociacaoParaSalvar({ ...proximos, ...(!inicial ? { boletoLembreteEm: minutosBoleto && !dados.boletoEnviado ? new Date(Date.now() + minutosBoleto * 60000).toISOString() : null } : {}) }, quantidade, primeiro)); }
    catch (e) { setErro(e instanceof Error ? e.message : 'Não foi possível salvar.'); }
    finally { setSalvando(false); }
  }
  async function pagarCombinado(i: number) {
    const p = dados.parcelas[i];
    const dataPagamento = p.dataPagamento || p.vencimento;
    if (!dataPagamento || dataPagamento > hojeBrasil()) {
      setErro('Para usar Pago, informe a data do pagamento até hoje ou um vencimento até hoje.');
      return;
    }
    const proximos = { ...dados, parcelas: dados.parcelas.map((item, j) => j === i ? { ...item, pagoCentavos: item.valorCentavos, dataPagamento } : item) };
    await salvarDados(proximos);
  }
  async function excluir() {
    if (!onExcluir || ocupado) return;
    setErro(''); setExcluindo(true);
    try { await onExcluir(); }
    catch (e) { setErro(e instanceof Error ? e.message : 'Não foi possível excluir.'); }
    finally { setExcluindo(false); }
  }
  async function permitirNotificacoes() {
    if (!('Notification' in window)) { setAvisoNotificacao('Este navegador não oferece notificações. O aviso aparecerá nesta página.'); return; }
    try {
      const permissao = await Notification.requestPermission();
      setAvisoNotificacao(permissao === 'granted' ? 'Notificações do navegador ativadas.' : 'Notificações não autorizadas. O aviso continuará aparecendo nesta página.');
    } catch { setAvisoNotificacao('Não foi possível ativar notificações. O aviso aparecerá nesta página.'); }
  }
  if (!montado) return null;
  return createPortal(<div className="crm-app crm-painel-overlay neg-overlay" onClick={fechar}>
    <form ref={painelRef} className="crm-painel neg-painel" role="dialog" aria-modal="true" aria-labelledby="neg-painel-titulo" tabIndex={-1} onKeyDown={teclado} onClick={e => e.stopPropagation()} onSubmit={salvar}>
      <div className="crm-painel-header">
        <div className="crm-painel-avatar">{dados.empresa.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(parte => parte[0]).join('').toUpperCase() || '?'}</div>
        <div className="neg-painel-titulo">
          <h2 id="neg-painel-titulo" className="crm-painel-nome">{inicial ? 'Detalhes da negociação' : 'Nova negociação'}</h2>
          <div className="crm-painel-sub">{dados.empresa || 'Preencha os dados e salve'}</div>
          <div className="crm-painel-tags">
            <span className="crm-badge">{dados.tipo === 'avista' ? 'À vista' : 'Parcelada'}</span>
            <span className="crm-badge">{dados.leadId ? 'Vinculada ao funil' : 'Sem vínculo'}</span>
          </div>
        </div>
        <button type="button" className="crm-icon-btn" onClick={fechar} disabled={ocupado} aria-label="Fechar"><IconClose size={16} /></button>
      </div>
      <div className="crm-painel-body neg-painel-body">
      <fieldset disabled={ocupado}>
        <div className="neg-painel-colunas">
        <div className="crm-painel-secao">
        <h3 className="crm-painel-secao-titulo">Dados principais</h3>
        <div className="neg-form-grid">
          <NegociacaoEmpresaBusca valor={dados.empresa} onChange={valor => campo('empresa', valor)} onSelecionar={empresa => { setDados(d => preencherEmpresa(d, empresa)); setEmpresaVinculada(empresa.nome); }} />
          <label>CNPJ<input className="crm-input" required inputMode="numeric" maxLength={18} value={dados.cnpj} onChange={e => campo('cnpj', e.target.value)} placeholder="00.000.000/0000-00" /></label>
          <label>Telefone 1<input className="crm-input" type="tel" maxLength={30} value={dados.telefone ?? ''} onChange={e => campo('telefone', e.target.value)} placeholder="(00) 00000-0000" /></label>
          <label>Telefone 2<input className="crm-input" type="tel" maxLength={30} value={dados.telefone2 ?? ''} onChange={e => campo('telefone2', e.target.value)} placeholder="(00) 00000-0000" /></label>
          <label>Data da negociação<input className="crm-input" type="date" required value={dados.dataNegociacao} onChange={e => campo('dataNegociacao', e.target.value)} /></label>
          <label>Tipo<select className="crm-input" value={dados.tipo} onChange={e => { campo('tipo', e.target.value as DadosNegociacao['tipo']); setQuantidade(e.target.value === 'avista' ? 1 : 2); }}><option value="avista">À vista</option><option value="parcelada">Parcelada</option></select></label>
        </div>
        <h3 className="crm-painel-secao-titulo">Financeiro</h3>
        <div className="neg-form-grid">
          <label>Débito original em aberto (R$)<input className="crm-input" type="number" min="0.01" max="20000000" step="0.01" required value={dados.debitoCentavos / 100 || ''} onChange={e => campo('debitoCentavos', centavos(e.target.value))} /></label>
          <label>Total negociado (R$)<input className="crm-input" type="number" min="0.01" max="20000000" step="0.01" required value={dados.totalCentavos / 100 || ''} onChange={e => campo('totalCentavos', centavos(e.target.value))} /></label>
          <label>Parcelas originais em aberto<input className="crm-input" type="number" min="1" max="10000" required value={dados.parcelasOriginais} onChange={e => campo('parcelasOriginais', Number(e.target.value))} /></label>
          <label>Parcelar em quantas vezes<input className="crm-input" type="number" min={dados.tipo === 'avista' ? 1 : 2} max="360" disabled={dados.tipo === 'avista'} value={dados.tipo === 'avista' ? 1 : quantidade} onChange={e => setQuantidade(Number(e.target.value))} /></label>
          <label>Primeiro vencimento<input className="crm-input" type="date" value={primeiro} onChange={e => setPrimeiro(e.target.value)} /></label>
        </div>
        {dados.leadId ? <div className="neg-vinculo" role="status"><span>Vinculada no funil: <strong>{empresaVinculada}</strong>. Valores e parcelas podem ser ajustados neste acordo.</span><button className="crm-btn crm-btn-ghost" type="button" onClick={() => { campo('leadId', null); setEmpresaVinculada(''); }}>Remover vínculo</button></div> : <p className="crm-hint">Selecione uma empresa nos resultados da busca para vincular ao funil. O preenchimento manual salva sem vínculo.</p>}
        <p className="crm-hint">Ao salvar um acordo vinculado, a empresa vai para Aguardando pagamento. Quando todos os acordos dela estiverem quitados, vai para Negociado.</p>
        </div>
        <aside className="crm-painel-secao" aria-label="Resumo da negociação">
          <h3 className="crm-painel-secao-titulo">Resumo da negociação</h3>
          <dl className="neg-painel-resumo">
            <div><dt>Débito original</dt><dd>{moeda(dados.debitoCentavos)}</dd></div>
            <div><dt>Total negociado</dt><dd>{moeda(dados.totalCentavos)}</dd></div>
            <div><dt>Total pago</dt><dd>{moeda(dados.parcelas.reduce((s, p) => s + p.pagoCentavos, 0))}</dd></div>
            <div><dt>Saldo a receber</dt><dd>{moeda(saldoNegociacao(dados))}</dd></div>
          </dl>
          <section className="neg-boleto" aria-label="Envio do boleto">
            <h3 className="crm-painel-secao-titulo">Envio do boleto</h3>
            <label className="neg-boleto-check"><input type="checkbox" checked={dados.boletoEnviado ?? false} onChange={e => { setDados(d => ({ ...d, boletoEnviado: e.target.checked, boletoLembreteEm: e.target.checked ? null : d.boletoLembreteEm })); if (e.target.checked) setMinutosBoleto(0); }} /> Boleto enviado</label>
            {!inicial && !dados.boletoEnviado && <label>Lembrete para enviar o novo boleto<select className="crm-input" value={minutosBoleto} onChange={e => setMinutosBoleto(Number(e.target.value))}><option value={0}>Não iniciar timer</option><option value={10}>Iniciar timer de 10 minutos ao salvar</option><option value={15}>Iniciar timer de 15 minutos ao salvar</option></select></label>}
            {inicial?.boletoLembreteEm && !dados.boletoEnviado && <p className="crm-hint">Lembrete programado para {new Date(inicial.boletoLembreteEm).toLocaleString('pt-BR')}. Marque o boleto como enviado e salve para encerrar o lembrete.</p>}
            {(minutosBoleto > 0 || dados.boletoLembreteEm) && !dados.boletoEnviado && <><button type="button" className="crm-btn crm-btn-ghost" onClick={() => void permitirNotificacoes()}>Ativar notificações do navegador</button><p className="crm-hint">Mantenha a página de negociações aberta para receber o aviso. Abas suspensas podem atrasar a notificação.</p></>}
            {avisoNotificacao && <p className="crm-hint" role="status">{avisoNotificacao}</p>}
          </section>
          <label>Observações<textarea className="crm-input" maxLength={5000} rows={6} value={dados.observacoes} onChange={e => campo('observacoes', e.target.value)} /></label>
        </aside>
        </div>
        <h3 className="crm-painel-secao-titulo">Parcelas e pagamentos</h3>
        <button className="crm-btn crm-btn-ghost" type="button" onClick={gerar}>{dados.parcelas.length ? 'Refazer cronograma mensal' : 'Gerar cronograma mensal'}</button>
        <p className="crm-hint">Se o cronograma estiver vazio, ele será gerado automaticamente ao salvar. Ajuste valores e datas abaixo. Valor pago é o total já recebido da parcela, incluindo juros e multas, e pode superar o valor original; a data corresponde ao pagamento daquela parcela e define em qual mês ela aparece, mesmo em pagamentos parciais. Pago e Em atraso são calculados automaticamente.</p>
        <div className="neg-parcelas">
          {dados.parcelas.map((p, i) => <section className="neg-parcela" key={p.numero} aria-label={`Parcela ${p.numero}`}>
            <div className="neg-parcela-cabecalho"><h4>Parcela {p.numero}/{dados.parcelas.length}</h4><span className={`neg-status ${statusParcela(p)}`}>{STATUS[statusParcela(p)]}</span></div>
            <label>Valor combinado (R$)<input aria-label={`Valor parcela ${p.numero}`} className="crm-input" type="number" min="0.01" step="0.01" required value={p.valorCentavos / 100} onChange={e => parcela(i, { valorCentavos: centavos(e.target.value) })} /></label>
            <label>Vencimento combinado<input aria-label={`Vencimento parcela ${p.numero}`} className="crm-input" type="date" value={p.vencimento} onChange={e => parcela(i, { vencimento: e.target.value })} /></label>
            <label>Situação<select aria-label={`Situação parcela ${p.numero}`} className="crm-input" value={p.situacao} onChange={e => parcela(i, { situacao: e.target.value as ParcelaNegociacao['situacao'] })}><option value="em_aberto">Em aberto</option><option value="aguardando">Aguardando pagamento</option></select></label>
            <label>Total pago (R$)<input aria-label={`Total pago parcela ${p.numero}`} className="crm-input" type="number" min="0" step="0.01" required value={p.pagoCentavos / 100} onChange={e => parcela(i, { pagoCentavos: centavos(e.target.value) })} /></label>
            <label>Data do pagamento<input aria-label={`Data pagamento parcela ${p.numero}`} className="crm-input" type="date" required={p.pagoCentavos > 0} max={hojeBrasil()} value={p.dataPagamento} onChange={e => parcela(i, { dataPagamento: e.target.value })} /></label>
            {dados.tipo === 'avista' ? <>
              <p className="crm-hint">“Pago” salva o valor integral usando a data do pagamento informada; se estiver vazia, usa o vencimento combinado. Para pagamento parcial, preencha o total pago e a data e use “Salvar negociação”.</p>
              <button type="button" className="crm-btn crm-btn-primary" disabled={ocupado || p.pagoCentavos >= p.valorCentavos} onClick={() => void pagarCombinado(i)}>{salvando ? 'Salvando…' : 'Pago'}</button>
            </> : <button type="button" className="crm-btn crm-btn-ghost" disabled={p.pagoCentavos >= p.valorCentavos} onClick={() => parcela(i, { pagoCentavos: p.valorCentavos, dataPagamento: hojeBrasil() })}>Quitar hoje</button>}
          </section>)}
        </div>
        <p className="crm-hint">Cronograma: {dados.parcelas.length} parcela(s) • Soma: {moeda(dados.parcelas.reduce((s, p) => s + p.valorCentavos, 0))}</p>
        {erro && <p className="crm-error" role="alert">{erro}</p>}
      </fieldset>
      </div>
      <div className="crm-painel-footer">
        {inicial && onExcluir && <button className="crm-btn crm-btn-danger neg-excluir" type="button" disabled={ocupado} onClick={() => void excluir()}>{excluindo ? 'Excluindo…' : 'Excluir negociação'}</button>}
        <button className="crm-btn crm-btn-ghost" type="button" onClick={fechar} disabled={ocupado}>Cancelar</button>
        <button className="crm-btn crm-btn-primary" type="submit" disabled={ocupado}>{salvando ? 'Salvando…' : 'Salvar negociação'}</button>
      </div>
    </form>
  </div>, document.body);
}
