import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { clsx } from 'clsx'

import { fetchCostCenters, setEntryCostCenter, type CostCenter, type Direction, type Entry } from '@/api/finance'
import { useToast } from '@/components/Toast'
import { KIND_LABEL, kindOrder } from '@/lib/finance-closing'
import { errorMessage } from '@/lib/http'

/** Os centros de custo da conta, uma consulta para a tela toda. */
export const useCostCenters = (enabled = true) =>
  useQuery({
    queryKey: ['finance', 'cost-centers'],
    queryFn: ({ signal }) => fetchCostCenters(signal),
    staleTime: 60_000,
    enabled,
  })

/**
 * As opções agrupadas pelo tipo — para a pagar, os custos primeiro; para a
 * receber, as receitas. O arquivado só aparece se for o valor atual.
 */
export const CostCenterOptions = ({
  centers,
  direction,
  current,
}: {
  centers: readonly CostCenter[]
  direction: Direction
  current: string | null
}) => (
  <>
    {kindOrder(direction).map((kind) => {
      const group = centers.filter((center) => center.kind === kind && (!center.archived || center.id === current))
      if (group.length === 0) return null
      return (
        <optgroup key={kind} label={KIND_LABEL[kind]}>
          {group.map((center) => (
            <option key={center.id} value={center.id}>
              {center.name}
              {center.archived ? ' (arquivado)' : ''}
            </option>
          ))}
        </optgroup>
      )
    })}
  </>
)

/**
 * O centro de custo na linha da lista: troca ali mesmo, com a versão que a
 * lista leu (o Aeris recusa se outra pessoa mexeu antes).
 */
export const EntryCostCenter = ({
  entry,
  centers,
  canEdit,
}: {
  entry: Entry
  centers: readonly CostCenter[] | undefined
  canEdit: boolean
}) => {
  const queryClient = useQueryClient()
  const toast = useToast()
  const mutation = useMutation({
    mutationFn: (costCenterId: string | null) => setEntryCostCenter(entry.id, { version: entry.version, costCenterId }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['finance'] }),
    onError: (error) => {
      toast(errorMessage(error), 'error')
      void queryClient.invalidateQueries({ queryKey: ['finance', 'entries'] })
    },
  })

  if (!canEdit || centers === undefined) {
    return entry.costCenterName ? (
      <span className="rounded-full bg-paper px-2 py-0.5 text-[11px] font-bold">{entry.costCenterName}</span>
    ) : (
      <span className="text-[11px] text-muted">—</span>
    )
  }

  return (
    <select
      aria-label={`Centro de custo de ${entry.description}`}
      value={entry.costCenterId ?? ''}
      disabled={mutation.isPending}
      onChange={(event) => mutation.mutate(event.target.value === '' ? null : event.target.value)}
      className={clsx(
        'max-w-44 cursor-pointer truncate rounded-full border px-2 py-1 text-[11px] font-bold transition',
        entry.costCenterId ? 'border-line bg-paper' : 'border-dashed border-amber-400 bg-amber-50 text-amber-800',
        mutation.isPending && 'opacity-60'
      )}
    >
      <option value="">Sem centro</option>
      <CostCenterOptions centers={centers} direction={entry.direction} current={entry.costCenterId} />
    </select>
  )
}
