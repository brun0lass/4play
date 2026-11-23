import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { Landmark, Pencil } from 'lucide-react'
import { useEffect, useState } from 'react'

import { fetchBalance, saveOpeningBalance, type Balance } from '@/api/finance'
import { useAuth } from '@/auth/AuthProvider'
import { useToast } from '@/components/Toast'
import { Button, ErrorBox, Modal } from '@/components/ui'
import { dateTime, day, decimalToInput, money, toDecimal, todaySP } from '@/lib/format'
import { errorMessage } from '@/lib/http'

/**
 * O saldo do financeiro (sócio da 4Play, 19/11): "a gente precisa criar um
 * saldo inicial no financeiro" — editável, porque o valor só se sabe no dia.
 * Saldo = o inicial + o que entrou (baixas a receber, sinais e pagamentos de
 * venda) − o que saiu (baixas a pagar), da data do inicial até agora. A conta
 * é do Aeris (F468); aqui só se mostra e se edita o ponto de partida.
 */
export const BalanceBar = () => {
  const { can } = useAuth()
  const [editing, setEditing] = useState(false)
  const balance = useQuery({ queryKey: ['finance', 'balance'], queryFn: ({ signal }) => fetchBalance(signal) })
  const canEdit = can('finance.write')

  if (balance.isError) return <ErrorBox message={errorMessage(balance.error)} onRetry={() => void balance.refetch()} />
  const data = balance.data
  const opening = data?.opening ?? null
  const future = opening !== null && opening.asOf > todaySP()

  return (
    <section className="card mt-4 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-3xl p-5">
      <div className="flex items-center gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ink text-lime">
          <Landmark className="h-5 w-5" />
        </span>
        <h2 className="text-sm font-extrabold tracking-wider uppercase">Saldo</h2>
      </div>

      {data === undefined ? (
        <p className="text-sm text-muted">…</p>
      ) : opening === null ? (
        <p className="max-w-xl text-sm font-semibold text-muted">
          Ainda sem saldo inicial. Informe o dinheiro que a empresa tem no dia em que começa a lançar as contas — dá para mudar
          depois, quando souber o valor certo.
        </p>
      ) : (
        <>
          <div>
            <p className={clsx('display text-3xl', Number(data.balance) < 0 && 'text-red-600')}>{money(data.balance)}</p>
            <p className="text-xs font-bold text-muted">{future ? `começa a contar em ${day(opening.asOf)}` : 'agora'}</p>
          </div>
          <dl className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
            <Part label={`Saldo inicial em ${day(opening.asOf)}`} value={money(opening.amount)} />
            <Part label="+ Recebido de títulos" value={money(data.received)} />
            <Part label="+ Sinais e pagamentos de pedidos" value={money(data.sales)} />
            <Part label="− Contas pagas" value={money(data.paid)} />
          </dl>
        </>
      )}

      {canEdit && data !== undefined && (
        <Button
          size="sm"
          variant={opening === null ? 'lime' : 'outline'}
          className="ml-auto"
          icon={<Pencil className="h-3.5 w-3.5" />}
          onClick={() => setEditing(true)}
        >
          {opening === null ? 'Definir saldo inicial' : 'Editar saldo inicial'}
        </Button>
      )}
      {opening !== null && (
        <p className="w-full text-[11px] text-muted">
          Saldo inicial gravado {opening.updatedByName ? `por ${opening.updatedByName} ` : ''}em {dateTime(opening.updatedAt)}. Conta o que
          foi recebido e pago a partir de {day(opening.asOf)}; estorno de baixa desconta no dia em que foi feito.
        </p>
      )}

      <OpeningBalanceDialog open={editing} current={data ?? null} onClose={() => setEditing(false)} />
    </section>
  )
}

const Part = ({ label, value }: { label: string; value: string }) => (
  <div>
    <dt className="font-bold text-muted">{label}</dt>
    <dd className="font-extrabold">{value}</dd>
  </div>
)

/** Aceita "-1.500,00": a conta pode começar no vermelho. */
const toSignedDecimal = (text: string): string | null => {
  const trimmed = text.trim()
  const negative = trimmed.startsWith('-')
  const value = toDecimal(negative ? trimmed.slice(1) : trimmed)
  if (value === null) return null
  return negative && Number(value) !== 0 ? `-${value}` : value
}

const OpeningBalanceDialog = ({ open, current, onClose }: { open: boolean; current: Balance | null; onClose: () => void }) => {
  const queryClient = useQueryClient()
  const toast = useToast()
  const [date, setDate] = useState('')
  const [amount, setAmount] = useState('')

  useEffect(() => {
    if (!open) return
    const opening = current?.opening ?? null
    // Sem saldo ainda: sugere o 1º de janeiro que vem, que é quando o sócio vai começar.
    setDate(opening?.asOf ?? `${String(new Date().getFullYear() + 1)}-01-01`)
    setAmount(opening ? (Number(opening.amount) < 0 ? `-${decimalToInput(opening.amount.slice(1))}` : decimalToInput(opening.amount)) : '')
  }, [open, current])

  const value = toSignedDecimal(amount)
  const mutation = useMutation({
    mutationFn: () =>
      saveOpeningBalance({ asOf: date, amount: value ?? '0.00', version: current?.opening?.version ?? null }),
    onSuccess: (saved) => {
      queryClient.setQueryData(['finance', 'balance'], saved)
      toast(`Saldo inicial gravado: ${money(saved.opening?.amount)} em ${day(saved.opening?.asOf)}.`)
      onClose()
    },
  })

  return (
    <Modal
      open={open}
      title="Saldo inicial"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="lime" busy={mutation.isPending} disabled={value === null || date === ''} onClick={() => mutation.mutate()}>
            Gravar
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-muted">
          O dinheiro que a empresa tem (conta + caixa) no começo do dia escolhido. Dali em diante o sistema soma o que for recebido e
          desconta o que for pago. Pode mudar quando quiser — fica registrado quem mudou.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="ob-date">
              Dia
            </label>
            <input id="ob-date" type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="ob-amount">
              Saldo (R$)
            </label>
            <input
              id="ob-amount"
              inputMode="decimal"
              className={clsx('field text-lg font-extrabold', amount !== '' && value === null && 'border-red-400')}
              placeholder="0,00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <p className="mt-1 text-[11px] text-muted">Negativo com sinal de menos: -1.500,00</p>
          </div>
        </div>
        {mutation.isError && <ErrorBox message={errorMessage(mutation.error)} />}
      </div>
    </Modal>
  )
}
