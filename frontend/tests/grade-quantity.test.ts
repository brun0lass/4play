import assert from 'node:assert/strict'
import { test } from 'node:test'

import { gradeCheck, quantityGaps } from '../src/lib/grade-quantity.ts'

const charts = [
  { id: 'cm', name: 'Camiseta masculina', productIds: ['conj', 'camiseta'] },
  { id: 'cf', name: 'Camiseta feminina babylook', productIds: ['conj', 'camiseta'] },
  { id: 'sm', name: 'Shorts masculino', productIds: ['conj'] },
  { id: 'sf', name: 'Shorts feminino', productIds: ['conj'] },
]
const pieces = [
  {
    id: 'conj',
    name: 'Conjunto camiseta e shorts',
    parts: [
      { label: 'Camiseta', sizeChartIds: ['cm', 'cf'] },
      { label: 'Shorts', sizeChartIds: ['sm', 'sf'] },
    ],
  },
  { id: 'camiseta', name: 'Camiseta', parts: [] },
  { id: 'manguito', name: 'Manguito (o par)', parts: [] },
]

/** O pedido #146 (18/11): 140 conjuntos no item, a grade de 120. */
const grade146 = [
  { piece: 'Camiseta masculina', quantity: 100 },
  { piece: 'Shorts masculino', quantity: 100 },
  { piece: 'Camiseta feminina babylook', quantity: 20 },
  { piece: 'Shorts feminino', quantity: 20 },
]
const line146 = { description: 'Conjunto camiseta e shorts — 92% poliéster 8% elastano', quantity: '140.000' }

test('o #146: a grade dá 120 conjuntos e o item diz 140', () => {
  assert.deepEqual(quantityGaps({ lines: [line146], pieces, charts, counted: grade146 }), [
    {
      productId: 'conj',
      name: 'Conjunto camiseta e shorts',
      description: line146.description,
      ordered: 140,
      grade: 120,
      parts: [
        { label: 'Camiseta', count: 120 },
        { label: 'Shorts', count: 120 },
      ],
    },
  ])
})

test('o frete e o item que já bate não aparecem', () => {
  assert.deepEqual(
    quantityGaps({
      lines: [{ ...line146, quantity: '120' }, { description: 'Frete', quantity: '1', freight: true }],
      pieces,
      charts,
      counted: grade146,
    }),
    []
  )
})

test('partes que não batem: sem número', () => {
  const [gap] = quantityGaps({
    lines: [line146],
    pieces,
    charts,
    counted: [...grade146, { piece: 'Shorts feminino', quantity: 3 }],
  })
  assert.equal(gap?.grade, null)
})

test('a camiseta avulsa e a do conjunto dividem a peça: nenhum dos dois', () => {
  assert.deepEqual(
    quantityGaps({
      lines: [line146, { description: 'Camiseta — 92/8', quantity: '5' }],
      pieces,
      charts,
      counted: grade146,
    }),
    []
  )
})

test('grade vazia não acusa', () => {
  assert.deepEqual(quantityGaps({ lines: [line146], pieces, charts, counted: [] }), [])
})

// O #177 (30/11): 16 "Camiseta masculina" e uma "CAMISA INFANTIL MASC", peça que
// a loja cadastrou e não ligou a produto nenhum. O item diz 17.
const grade177 = [
  { piece: 'Camiseta masculina', quantity: 16 },
  { piece: 'CAMISA INFANTIL MASC', quantity: 1 },
]
const line177 = { description: 'Camiseta — 92% poliéster 8% elastano', quantity: '17.000000' }

test('o #177: a peça sem produto entra no único item de peça avulsa', () => {
  const check = gradeCheck({ lines: [line177], pieces, charts, counted: grade177 })
  assert.deepEqual(check.gaps, [])
  assert.deepEqual(check.unclaimed, [{ piece: 'CAMISA INFANTIL MASC', quantity: 1 }])
  assert.equal(check.unclaimedTo, 'Camiseta')
  // A diferença que ela não explica continua, já com ela na conta.
  const [gap] = quantityGaps({ lines: [{ ...line177, quantity: '20' }], pieces, charts, counted: grade177 })
  assert.equal(gap?.grade, 17)
})

test('a peça de outro produto da loja não é "sem produto"', () => {
  const check = gradeCheck({
    lines: [line177],
    pieces,
    charts,
    counted: [
      { piece: 'Camiseta masculina', quantity: 16 },
      { piece: 'Manguito (o par)', quantity: 1 },
    ],
  })
  assert.deepEqual(check.unclaimed, [])
  assert.equal(check.gaps[0]?.grade, 16)
})

test('com mais de um item, a falta que a peça sem produto cobre não vira aviso', () => {
  const lines = [line177, { description: 'Manguito (o par) — 92/8', quantity: '4' }]
  const counted = [...grade177, { piece: 'Manguito (o par)', quantity: 4 }]
  const check = gradeCheck({ lines, pieces, charts, counted })
  assert.deepEqual(check.gaps, [])
  assert.equal(check.unclaimedTo, null)
  const [gap] = quantityGaps({ lines: [{ ...line177, quantity: '19' }, lines[1]!], pieces, charts, counted })
  assert.equal(gap?.grade, 16)
})

test('no conjunto, a peça sem produto pode ser qualquer parte', () => {
  assert.deepEqual(
    quantityGaps({
      lines: [{ ...line146, quantity: '10' }],
      pieces,
      charts,
      counted: [
        { piece: 'Camiseta masculina', quantity: 9 },
        { piece: 'Shorts masculino', quantity: 10 },
        { piece: 'Camiseta babylook', quantity: 1 },
      ],
    }),
    []
  )
})
