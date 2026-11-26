import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const mod = { exports: {} };
const output = ts.transpileModule(fs.readFileSync(new URL('../lib/recebiveisMensais.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
new Function('require', 'module', 'exports', output)(() => ({}), mod, mod.exports);
const { resumoRecebiveisMensais } = mod.exports;
const parcela = (vencimento, valorCentavos, pagoCentavos = 0) => ({ vencimento, valorCentavos, pagoCentavos, dataPagamento: '2026-10-01' });
test('soma contratos e avulsas de todos os anos, preservando saldo futuro parcialmente antecipado', () => {
  const lista = [
    { contratoId: 'c1', parcelas: [parcela('2026-09-01', 1000, 1000), parcela('2026-11-01', 1000, 300), parcela('2028-01-01', 1000, 200)] },
    { tipo: 'avista', parcelas: [parcela('2028-01-01', 500)] },
  ];
  const antes = JSON.stringify(lista);
  assert.deepEqual(resumoRecebiveisMensais(lista, '2026-11-26'), [
    { mes: '2026-09', contratado: 1000, acordos: 0, pago: 1000, aReceber: 0, emAtraso: 0 },
    { mes: '2026-11', contratado: 1000, acordos: 0, pago: 300, aReceber: 700, emAtraso: 700 },
    { mes: '2028-01', contratado: 1000, acordos: 500, pago: 200, aReceber: 1300, emAtraso: 0 },
  ]);
  assert.equal(JSON.stringify(lista), antes);
});
test('acréscimos não abatem outras parcelas, vencimento hoje não atrasa e sem data não desaparece', () => {
  const linhas = resumoRecebiveisMensais([{ contratoId: 'c', parcelas: [parcela('', 100), parcela('2026-11-01', 100, 150), parcela('2026-11-26', 200)] }], '2026-11-26');
  assert.deepEqual(linhas, [
    { mes: '2026-11', contratado: 300, acordos: 0, pago: 150, aReceber: 200, emAtraso: 0 },
    { mes: '', contratado: 100, acordos: 0, pago: 0, aReceber: 100, emAtraso: 0 },
  ]);
  assert.deepEqual(resumoRecebiveisMensais([], '2026-11-26'), []);
});
