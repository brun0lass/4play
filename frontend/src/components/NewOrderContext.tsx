import { createContext, useContext } from 'react'

import type { QuoteSummaryType } from '@/contracts/aeris/uniforms.ts'

/**
 * Abre o "Novo pedido" de qualquer tela (o menu, o quadro, o painel vazio) —
 * ou a partir de um orçamento, já preenchido com ele (F465).
 * `null` para quem não pode criar pedido: a tela esconde o botão.
 */
export const NewOrderContext = createContext<((quote?: QuoteSummaryType) => void) | null>(null)

export const useNewOrder = () => useContext(NewOrderContext)
