/**
 * O CPF ou o CNPJ escrito pela pessoa (o orçamento, F604 do Aeris).
 *
 * A mesma conta do Aeris (`@aeris/organization`): 11 dígitos é CPF, 14 é CNPJ
 * — que pode ter letras no corpo desde julho de 2026. Aqui é só para a tela
 * avisar na hora; quem confere e grava é o servidor.
 */

const ALL_IDENTICAL = /^(.)\1+$/

/** Tira só a pontuação que se digita ou cola: ponto, traço, barra e espaço. */
export const normalizeDocument = (typed: string): string => typed.replace(/[.\-/\s]/g, '').toUpperCase()

/** Módulo 11, com o valor de cada caractere pelo código menos o do zero (vale para as letras do CNPJ novo). */
const checkDigit = (body: string, weights: readonly number[]): number => {
  let sum = 0
  for (let index = 0; index < weights.length; index += 1) {
    sum += (body.charCodeAt(index) - 48) * (weights[index] ?? 0)
  }
  const remainder = sum % 11
  return remainder < 2 ? 0 : 11 - remainder
}

const CPF_WEIGHTS = [10, 9, 8, 7, 6, 5, 4, 3, 2]
const CNPJ_WEIGHTS = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]

const validCpf = (value: string): boolean => {
  if (!/^\d{11}$/.test(value) || ALL_IDENTICAL.test(value)) return false
  const first = checkDigit(value, CPF_WEIGHTS)
  const second = checkDigit(value, [11, ...CPF_WEIGHTS])
  return value.endsWith(`${String(first)}${String(second)}`)
}

const validCnpj = (value: string): boolean => {
  if (!/^[0-9A-Z]{12}\d{2}$/.test(value) || ALL_IDENTICAL.test(value)) return false
  const first = checkDigit(value, CNPJ_WEIGHTS)
  const second = checkDigit(value, [6, ...CNPJ_WEIGHTS])
  return value.endsWith(`${String(first)}${String(second)}`)
}

/** CPF ou CNPJ, já sem a pontuação; nulo quando não confere. Vazio não é erro: é sem documento. */
export const documentKind = (typed: string): 'cpf' | 'cnpj' | null => {
  const value = normalizeDocument(typed)
  if (validCpf(value)) return 'cpf'
  if (validCnpj(value)) return 'cnpj'
  return null
}

/** Para o papel: `111.444.777-35`, `35.776.002/0001-51`. O que não confere fica como veio. */
export const formatDocument = (stored: string | null | undefined): string => {
  if (!stored) return ''
  const value = normalizeDocument(stored)
  const kind = documentKind(value)
  if (kind === 'cpf') return `${value.slice(0, 3)}.${value.slice(3, 6)}.${value.slice(6, 9)}-${value.slice(9)}`
  if (kind === 'cnpj')
    return `${value.slice(0, 2)}.${value.slice(2, 5)}.${value.slice(5, 8)}/${value.slice(8, 12)}-${value.slice(12)}`
  return stored
}

/** O nome do campo no papel. */
export const documentLabel = (stored: string | null | undefined): string =>
  stored && documentKind(stored) === 'cpf' ? 'CPF' : stored && documentKind(stored) === 'cnpj' ? 'CNPJ' : 'CPF/CNPJ'
