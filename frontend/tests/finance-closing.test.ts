import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  dayRange,
  dueState,
  monthLabel,
  monthShort,
  ordersLeaving,
  percentOf,
  perPiece,
  piecesOf,
  shiftMonth,
  splitOutflow,
} from '../src/lib/finance-closing.ts'

test('o dia do vencimento é o de São Paulo: hoje fica vermelho, ontem é vencido', () => {
  // Meio-dia de hoje, como a tela grava.
  assert.equal(dueState('2026-11-26T12:00:00-03:00', '2026-11-26'), 'today')
  // 23h de ontem em São Paulo é hoje em UTC — continua sendo ontem.
  assert.equal(dueState('2026-11-26T02:00:00Z', '2026-11-26'), 'overdue')
  assert.equal(dueState('2026-11-27T12:00:00-03:00', '2026-11-26'), 'later')
})

test('o filtro da lista vai do começo do primeiro dia ao fim do último', () => {
  assert.deepEqual(dayRange('2026-11-26', '2026-11-29'), {
    from: '2026-11-26T00:00:00-03:00',
    to: '2026-11-29T23:59:59.999-03:00',
  })
})

test('o que os pedidos pagam ao sair conta pelo despacho, de hoje até o fim do período', () => {
  const bounds = { today: '2026-11-26', weekEnd: '2026-11-29', monthEnd: '2026-11-30' }
  const orders = [
    { dispatchDate: '2026-11-25', outstanding: '100.00' }, // atrasado: não entra
    { dispatchDate: '2026-11-26', outstanding: '10.50' },
    { dispatchDate: '2026-11-29', outstanding: '200.00' },
    { dispatchDate: '2026-11-30', outstanding: '3000.00' },
    { dispatchDate: '2026-12-01', outstanding: '40000.00' },
    { dispatchDate: null, outstanding: '9.00' },
  ]
  assert.deepEqual(ordersLeaving(orders, 'today', bounds), { amount: '10.50', count: 1 })
  assert.deepEqual(ordersLeaving(orders, 'week', bounds), { amount: '210.50', count: 2 })
  assert.deepEqual(ordersLeaving(orders, 'month', bounds), { amount: '3210.50', count: 3 })
})

test('porcentagem e custo por peça sem dividir por zero', () => {
  assert.equal(percentOf('93743.29', '277014.96'), 33.8)
  assert.equal(percentOf('10.00', '0'), null)
  assert.equal(perPiece('277014.96', 5532), '50.08')
  assert.equal(perPiece('100.00', 0), null)
  assert.equal(perPiece('100.00', null), null)
})

test('os meses: nome, abreviado e a conta de virar o ano', () => {
  assert.equal(monthLabel('2026-11'), 'Novembro de 2026')
  assert.equal(monthShort('2027-03'), 'mar/27')
  assert.equal(shiftMonth('2026-11', 2), '2027-01')
  assert.equal(shiftMonth('2027-01', -1), '2026-12')
  assert.equal(shiftMonth('2026-11', -11), '2025-12')
})

test('empréstimo e lucro saem dos custos da operação; o sem centro é custo', () => {
  const lines = [
    { key: 'a', name: 'TECIDOS', kind: 'cost' as const, amount: '100.00' },
    { key: 'b', name: 'EMPRÉSTIMO', kind: 'debt' as const, amount: '30.00' },
    { key: 'c', name: 'LUCRO', kind: 'profit' as const, amount: '50.00' },
    { key: 'none', name: 'Sem centro de custo', kind: null, amount: '5.00' },
  ]
  const split = splitOutflow(lines)
  assert.deepEqual(split.operating.map((line) => line.key), ['a', 'none'])
  assert.deepEqual(split.debt.map((line) => line.key), ['b'])
  assert.deepEqual(split.profit.map((line) => line.key), ['c'])
})

test('as peças do mês: a da planilha vence; senão, as que saíram no sistema', () => {
  const production = [{ month: '2026-11', pieces: 4200 }]
  assert.equal(piecesOf({ month: '2026-10', deliveredPieces: 5532 }, production), 5532)
  assert.equal(piecesOf({ month: '2026-11', deliveredPieces: null }, production), 4200)
  assert.equal(piecesOf({ month: '2026-12', deliveredPieces: null }, production), null)
})
