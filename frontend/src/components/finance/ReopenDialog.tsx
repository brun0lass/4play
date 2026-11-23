import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, RotateCcw } from 'lucide-react'
import { useEffect, useState } from 'react'

import { fetchEntry, reverseSettlement, type Entry } from '@/api/finance'
import { useToast } from '@/components/Toast'
import { Button, ErrorBox, Modal, Spinner } from '@/components/ui'
import { dateTime, day, money } from '@/lib/format'
import { errorMessage } from '@/lib/http'

/**
 * Reabrir um lançamento (sócio da 4Play, 19/11: "fiz um recebimento errado
 * [...] quero abrir ele de novo"). Desfaz as baixas que ainda valem — o Aeris
 * grava cada estorno como uma linha nova, então a baixa errada e o estorno
 * ficam no histórico — e o título volta para "em aberto" com o valor que
 * faltava antes delas.
 */
export const ReopenDialog = ({ entry, onClose }: { entry: Entry | null; onClose: () => void }) => {
  const queryClient = useQueryClient()
  const toast = useToast()
  const [note, setNote] = useState('')

  useEffect(() => {
    if (entry) setNote('')
  }, [entry])

  const detail = useQuery({
    queryKey: ['finance', 'entry', entry?.id],
    queryFn: ({ signal }) => fetchEntry(entry!.id, signal),
    enabled: entry !== null,
  })

  // As baixas que ainda valem: nem estornadas, nem elas mesmas um estorno.
  const active = (detail.data?.settlements ?? []).filter((s) => s.reversesSettlementId === null && !s.isReversed)
  const undone = active.reduce((sum, s) => sum + Math.round(Number(s.amount) * 100), 0) / 100
  const raised = active.flatMap((s) => (s.raisedEntry && s.raisedEntry.status !== 'cancelled' ? [s.raisedEntry] : []))
  const receiving = entry?.direction === 'receivable'

  const mutation = useMutation({
    mutationFn: async () => {
      if (!detail.data) return null
      let version = detail.data.version
      let last = detail.data
      // Da mais nova para a mais velha; cada estorno devolve a versão nova.
      for (const settlement of [...active].reverse()) {
        last = await reverseSettlement(detail.data.id, settlement.id, {
          version,
          note: note.trim() || 'Lançamento reaberto pela tela do financeiro.',
        })
        version = last.version
      }
      return last
    },
    onSuccess: (updated) => {
      if (updated) toast(`Lançamento reaberto — ${updated.partyName} volta para "em aberto" com ${money(updated.outstanding)}.`)
      void queryClient.invalidateQueries({ queryKey: ['finance'] })
      onClose()
    },
    onError: () => {
      // Pode ter desfeito parte: a lista e o título precisam mostrar o que ficou.
      void queryClient.invalidateQueries({ queryKey: ['finance'] })
    },
  })

  return (
    <Modal
      open={entry !== null}
      title="Reabrir lançamento"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="ink"
            icon={<RotateCcw className="h-4 w-4" />}
            busy={mutation.isPending}
            disabled={active.length === 0 || detail.isPending}
            onClick={() => mutation.mutate()}
          >
            Reabrir
          </Button>
        </>
      }
    >
      {entry && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-paper p-4">
            <p className="font-extrabold">{entry.partyName}</p>
            <p className="text-sm text-muted">{entry.description}</p>
            <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm">
              <span>
                Vence <strong>{day(entry.dueAt)}</strong>
              </span>
              <span>
                Valor <strong>{money(entry.amount)}</strong>
              </span>
            </div>
          </div>

          {detail.isPending && <Spinner label="Buscando as baixas…" />}
          {detail.isError && <ErrorBox message={errorMessage(detail.error)} onRetry={() => void detail.refetch()} />}

          {detail.data && active.length === 0 && (
            <p className="text-sm font-semibold text-muted">Este lançamento não tem baixa para desfazer.</p>
          )}

          {active.length > 0 && (
            <>
              <div>
                <span className="label">{active.length === 1 ? 'A baixa que será desfeita' : 'As baixas que serão desfeitas'}</span>
                <ul className="space-y-1 text-sm">
                  {active.map((s) => (
                    <li key={s.id} className="flex justify-between gap-3 rounded-lg bg-paper px-3 py-2">
                      <span>
                        {dateTime(s.settledOn)} · {s.paymentMethodName ?? '—'}
                        {s.note ? <span className="block text-[11px] text-muted">{s.note}</span> : null}
                      </span>
                      <strong>{money(s.paidAmount)}</strong>
                    </li>
                  ))}
                </ul>
              </div>
              <p className="text-sm">
                Volta para <strong>{receiving ? 'A receber' : 'A pagar'} → Em aberto</strong> com{' '}
                <strong>{money((Number(detail.data?.outstanding ?? 0) + undone).toFixed(2))}</strong>. A baixa errada e o estorno
                ficam registrados, com quem fez e quando.
              </p>
              {raised.length > 0 && (
                <p className="flex gap-2 rounded-xl bg-amber-50 p-3 text-xs font-semibold text-amber-900">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  Esta baixa criou {raised.length === 1 ? 'outro título' : `${String(raised.length)} títulos`} a prazo (
                  {raised.map((r) => `${money(r.amount)} para ${day(r.dueAt)}`).join(', ')}), que será cancelado junto.
                </p>
              )}
              <div>
                <label className="label" htmlFor="reopen-note">
                  Por que reabrir? (opcional)
                </label>
                <input
                  id="reopen-note"
                  maxLength={500}
                  className="field"
                  placeholder="Ex.: recebimento lançado no cliente errado"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
            </>
          )}

          {mutation.isError && <ErrorBox message={errorMessage(mutation.error)} />}
        </div>
      )}
    </Modal>
  )
}
