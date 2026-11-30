import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useParams } from 'react-router'

import { fetchParty, type PartyDetail } from '@/api/parties'
import { todayLocal } from '@/components/catalog/StoreFields'
import { ErrorBox, Spinner } from '@/components/ui'
import type { ProductionOrderResponseType } from '@/contracts/aeris/uniforms.ts'
import { useAccess } from '@/lib/access'
import { formatCep } from '@/lib/cep'
import { errorMessage } from '@/lib/http'
import { useOrder, useQuotes } from '@/lib/queries'
import { orderRef } from '@/lib/uniforms'
import { PrintBar } from '@/pages/FichaImpressao'
import { QuoteSheet, type QuoteSheetData } from '@/pages/OrcamentoImpressao'

/**
 * O orçamento do pedido, para mandar ao cliente (o sócio, 30/11, na tela de
 * editar os itens: "da para colocar o orçamento para imprimir ou PDF para
 * mandar?").
 *
 * A mesma folha do orçamento, com os itens, os preços e o frete do pedido
 * como estão gravados, e a data de hoje. O cliente vem do cadastro (CPF/CNPJ,
 * telefone, e-mail) e o endereço é o da entrega, quando o pedido tem. Se o
 * pedido veio de um orçamento (F465), as condições de pagamento e o texto
 * das condições vêm dele. Não grava nada.
 */

type Order = ProductionOrderResponseType['order']

const cents = (value: string | null | undefined): number => Math.round(Number(value ?? '0') * 100)
const fromCents = (value: number): string => (value / 100).toFixed(2)

/** O "Cidade/Estado/CEP" do papel, numa linha. */
const cityLine = (city: string, uf: string | null, cep: string | null): string =>
  [uf ? `${city}/${uf}` : city, cep ? `CEP ${formatCep(cep)}` : null].filter(Boolean).join(' — ')

export const orderSheetData = (
  order: Order,
  party: PartyDetail | null,
  quote: { paymentTerms: string | null; paymentDate: string | null; conditions: string | null; project: string | null } | null,
  today: string
): QuoteSheetData => {
  const items = order.lines.filter((line) => !line.freight)
  const freightLine = order.lines.find((line) => line.freight)
  const subtotal = items.reduce((sum, line) => sum + cents(line.lineTotal), 0)
  // O frete repassado já é linha do pedido (F422); no pedido de antes, a ficha soma por fora.
  const freight = freightLine
    ? cents(freightLine.lineTotal)
    : order.freight?.charged && !order.freightInTotal
      ? cents(order.freight.amount)
      : 0
  const delivery = order.deliveryAddress
  const main = party?.addresses.find((address) => address.isMain) ?? party?.addresses[0] ?? null
  const street = (a: { street: string | null; number: string | null; district: string | null }) =>
    [[a.street, a.number].filter(Boolean).join(', '), a.district].filter(Boolean).join(' — ') || null

  return {
    reference: `Pedido ${orderRef(order)}`,
    date: today,
    validDays: null,
    validUntil: null,
    customerName: order.customerName,
    customerDocument: party?.document ?? null,
    customerAddress: delivery ? street(delivery) : main ? street(main) : null,
    customerCity: delivery
      ? cityLine(delivery.city, delivery.uf, delivery.cep)
      : main
        ? cityLine(main.city, main.uf, main.cep)
        : order.customerCity,
    customerPhone: party?.mainPhone ?? null,
    customerEmail: party?.mainEmail ?? null,
    salespersonName: order.salespersonName,
    project: quote?.project ?? null,
    paymentTerms: quote?.paymentTerms ?? null,
    paymentDate: quote?.paymentDate ?? null,
    conditions: quote?.conditions ?? null,
    lines: items.map((line) => ({
      quantity: Number(line.quantity),
      description: line.description,
      size: 'VÁRIOS',
      unitPrice: line.unitPrice ?? '0',
      amount: line.lineTotal ?? '0',
    })),
    subtotal: fromCents(subtotal),
    otherAmount: '0',
    freightAmount: fromCents(freight),
    total: fromCents(subtotal + freight),
  }
}

export const OrcamentoPedidoPage = () => {
  const { id = '' } = useParams()
  const access = useAccess()
  const detail = useOrder(id)
  const order = detail.data?.order
  const party = useQuery({
    queryKey: ['party', order?.customerPartyId],
    queryFn: ({ signal }) => fetchParty(order?.customerPartyId ?? '', signal),
    enabled: order !== undefined,
    retry: false,
  })
  // As condições do orçamento que virou este pedido (F465), para quem vê os orçamentos.
  const quotes = useQuotes(access.quotes)
  const quote = quotes.data?.find((entry) => entry.order?.id === id) ?? null
  const customer = order?.customerName

  // O nome que o navegador sugere ao salvar o PDF, como o do orçamento.
  useEffect(() => {
    if (!customer) return
    const before = document.title
    document.title = `${customer.toUpperCase()} - ORÇAMENTO 4PLAY`
    return () => {
      document.title = before
    }
  }, [customer])

  // Sem o cadastro (sem permissão ou fora do ar), o papel sai só com o que o pedido tem.
  const ready = order !== undefined && !party.isPending && (!access.quotes || !quotes.isPending)

  return (
    <div className="min-h-full bg-white p-6 text-ink print:p-0">
      <style>{'@media print { @page { size: A4 portrait; margin: 10mm } }'}</style>
      <PrintBar back={`/pedidos/${id}`} backLabel="Voltar para o pedido" />
      {detail.isPending && <Spinner />}
      {detail.isError && <ErrorBox message={errorMessage(detail.error)} />}
      {order && !ready && <Spinner />}
      {order && ready && (
        <div className="scroll-thin overflow-x-auto print:overflow-visible">
          <QuoteSheet quote={orderSheetData(order, party.data ?? null, quote, todayLocal())} />
        </div>
      )}
    </div>
  )
}
