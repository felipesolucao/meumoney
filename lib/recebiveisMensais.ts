import { hojeBrasil, type Negociacao } from './negociacoes';

export function resumoRecebiveisMensais(lista: Negociacao[], hoje = hojeBrasil()) {
  const meses = new Map<string, { mes: string; contratado: number; acordos: number; pago: number; aReceber: number; emAtraso: number }>();
  for (const n of lista) {
    for (const p of n.parcelas) {
      // Competência do vencimento: antecipações e parciais não escondem saldo futuro.
      const mes = p.vencimento?.slice(0, 7) || '';
      const linha = meses.get(mes) ?? { mes, contratado: 0, acordos: 0, pago: 0, aReceber: 0, emAtraso: 0 };
      const saldo = Math.max(0, p.valorCentavos - p.pagoCentavos);
      linha[n.contratoId ? 'contratado' : 'acordos'] += p.valorCentavos;
      linha.pago += p.pagoCentavos;
      linha.aReceber += saldo;
      if (p.vencimento && p.vencimento < hoje) linha.emAtraso += saldo;
      meses.set(mes, linha);
    }
  }
  return [...meses.values()].sort((a, b) => (a.mes || '9999').localeCompare(b.mes || '9999'));
}
