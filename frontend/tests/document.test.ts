import assert from 'node:assert/strict'
import { test } from 'node:test'

import { documentKind, documentLabel, formatDocument } from '../src/lib/document.ts'

test('CPF e CNPJ conferem como no Aeris, com ou sem pontuação', () => {
  assert.equal(documentKind('111.444.777-35'), 'cpf')
  assert.equal(documentKind('11144477735'), 'cpf')
  assert.equal(documentKind('35.776.002/0001-51'), 'cnpj')
  assert.equal(documentKind('111.444.777-36'), null)
  assert.equal(documentKind('35.776.002/0001-52'), null)
  assert.equal(documentKind('11111111111'), null)
  assert.equal(documentKind('12345'), null)
  assert.equal(documentKind(''), null)
})

test('o CNPJ alfanumérico de julho de 2026', () => {
  // O exemplo da Receita: 12.ABC.345/01DE-35.
  assert.equal(documentKind('12.ABC.345/01DE-35'), 'cnpj')
  assert.equal(documentKind('12abc34501de35'), 'cnpj')
  assert.equal(documentKind('12.ABC.345/01DE-36'), null)
})

test('o papel mostra formatado, e o que não confere como veio', () => {
  assert.equal(formatDocument('11144477735'), '111.444.777-35')
  assert.equal(formatDocument('35776002000151'), '35.776.002/0001-51')
  assert.equal(formatDocument('12ABC34501DE35'), '12.ABC.345/01DE-35')
  assert.equal(formatDocument('123'), '123')
  assert.equal(formatDocument(null), '')
  assert.equal(documentLabel('11144477735'), 'CPF')
  assert.equal(documentLabel('35776002000151'), 'CNPJ')
})
