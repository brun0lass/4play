import assert from 'node:assert/strict'
import { test } from 'node:test'

import { quantityGaps } from '../src/lib/grade-quantity.ts'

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
