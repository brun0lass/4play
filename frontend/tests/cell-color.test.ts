import assert from 'node:assert/strict'
import { test } from 'node:test'

import { cellKey, cellLabel, colorKey, colorName, piecesText } from '../src/lib/uniforms.ts'

// O pedido do sócio, 09/12 (F630 do Aeris): cada cor da grade é a sua célula.
const azulM = { piece: 'Camisa', size: 'M' as const, quantity: 6, person: null, color: 'Azul' }
const azulG = { piece: 'Camisa', size: 'G' as const, quantity: 4, person: null, color: 'Azul' }
const verde = { piece: 'Camisa', size: 'M' as const, quantity: 10, person: null, color: 'Verde' }
const shorts = { piece: 'Shorts', size: 'M' as const, quantity: 5, person: null, color: '' }
const joao = {
  piece: 'Camisa',
  size: 'M' as const,
  quantity: 1,
  person: { key: 'joão#10', name: 'JOÃO', number: '10' },
  color: 'Verde',
}

test('a chave da célula tem a cor, com a mesma regra do Aeris', () => {
  assert.equal(cellKey(azulM), 'camisa|M||azul')
  assert.equal(cellKey({ ...azulM, color: '  AZUL ' }), 'camisa|M||azul')
  assert.equal(cellKey(shorts), 'shorts|M')
  assert.equal(cellKey({ ...shorts, color: '—' }), 'shorts|M')
  // O personalizado continua com a pessoa; a cor dele não entra.
  assert.equal(cellKey(joao), 'camisa|M|joão#10')
  assert.equal(colorKey('Azul | Branco'), 'azul / branco')
})

test('o rótulo diz a cor, sem o RGB da cor de fora da lista', () => {
  assert.equal(cellLabel(azulM), 'Camisa Azul M')
  assert.equal(cellLabel(shorts), 'Shorts M')
  assert.equal(cellLabel(joao), 'Camisa M · JOÃO 10')
  assert.equal(colorName('Azul piscina #00cfd5'), 'Azul piscina')
  assert.equal(colorName('#00cfd5'), '#00cfd5')
  assert.equal(colorName('—'), '')
})

test('o texto das peças separa as cores', () => {
  assert.equal(
    piecesText([azulM, azulG, verde, shorts]),
    '10 Camisa Azul (6 M · 4 G) · 10 Camisa Verde (M) · 5 Shorts (M)'
  )
})
