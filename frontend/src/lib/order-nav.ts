import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import { fetchQueue } from '@/api/uniforms'
import { keys } from '@/lib/queries'
import { orderRef, type Order } from '@/lib/uniforms'

/**
 * As setas de pedido anterior e próximo na ficha (o sócio, 17/11: "às vezes
 * eu tenho que voltar pro pedido pra ir pro próximo pedido").
 *
 * A lista de onde a pessoa veio (a Planilha, a Lista ou o Quadro) guarda a
 * ordem que mostrou, e a ficha anda nela. Fica nesta aba do navegador
 * (`sessionStorage`). Aberta por um link, sem lista guardada, a ficha anda na
 * fila como a Planilha mostra: o evento em cima, depois pelo despacho.
 */

export type OrderStep = { id: string; ref: string }

const KEY = '4play.pedidos.sequencia'

/** Os pedidos de evento em cima; o resto na ordem que veio (despacho). */
export const eventsFirst = (items: readonly Order[]): Order[] =>
  [...items].sort((a, b) => Number(b.event) - Number(a.event))

export const rememberOrderList = (
  orders: readonly Pick<Order, 'id' | 'number'>[]
): void => {
  const steps: OrderStep[] = orders.map((order) => ({
    id: order.id,
    ref: orderRef(order),
  }))
  try {
    sessionStorage.setItem(KEY, JSON.stringify(steps))
  } catch {
    /* sem armazenamento: a ficha usa a fila */
  }
}

const remembered = (): OrderStep[] | null => {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (
      Array.isArray(parsed) &&
      parsed.every(
        (step: unknown) =>
          typeof step === 'object' &&
          step !== null &&
          typeof (step as OrderStep).id === 'string' &&
          typeof (step as OrderStep).ref === 'string'
      )
    )
      return parsed as OrderStep[]
  } catch {
    /* guardado estragado: a ficha usa a fila */
  }
  return null
}

/** A fila como a Planilha pede, só quando a ficha não tem lista guardada. */
const FALLBACK_QUERY = {
  pageSize: 500,
  sort: 'dispatchDate',
  direction: 'asc',
} as const

export const useOrderNeighbors = (
  id: string
): {
  previous: OrderStep | null
  next: OrderStep | null
  position: number
  total: number
} | null => {
  // Lido uma vez por pedido: a lista não muda enquanto a ficha está aberta.
  const stored = useMemo(() => {
    const list = remembered()
    return list?.some((step) => step.id === id) ? list : null
  }, [id])
  const queue = useQuery({
    queryKey: keys.queue(FALLBACK_QUERY),
    queryFn: ({ signal }) => fetchQueue(FALLBACK_QUERY, signal),
    enabled: stored === null,
    staleTime: 60_000,
  })
  const list = useMemo(
    () =>
      stored ??
      (queue.data
        ? eventsFirst(queue.data.items).map((order) => ({
            id: order.id,
            ref: orderRef(order),
          }))
        : null),
    [stored, queue.data]
  )
  const index = list?.findIndex((step) => step.id === id) ?? -1
  if (!list || index < 0) return null
  return {
    previous: list[index - 1] ?? null,
    next: list[index + 1] ?? null,
    position: index + 1,
    total: list.length,
  }
}
