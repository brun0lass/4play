import { useMutation, useQueryClient } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { Archive, ArchiveRestore, Plus } from 'lucide-react'
import { useState } from 'react'

import { createCostCenter, updateCostCenter, type CostCenter, type CostCenterKind } from '@/api/finance'
import { useCostCenters } from '@/components/finance/CostCenterSelect'
import { useToast } from '@/components/Toast'
import { Button, ErrorBox, Modal, Spinner } from '@/components/ui'
import { KIND_LABEL } from '@/lib/finance-closing'
import { errorMessage } from '@/lib/http'

const KINDS: CostCenterKind[] = ['revenue', 'cost', 'debt', 'profit']

/**
 * Os centros de custo (sócio, 24/11: as abas de centro de custo da planilha).
 * O tipo diz como o fechamento soma: receita, custo da operação, ou fora da
 * operação (empréstimo e lucro dos sócios). Arquivar tira da escolha sem mexer
 * nas contas que já têm o centro.
 */
export const CostCentersDialog = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
  const centers = useCostCenters(open)
  const queryClient = useQueryClient()
  const toast = useToast()
  const [name, setName] = useState('')
  const [kind, setKind] = useState<CostCenterKind>('cost')

  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['finance'] })

  const create = useMutation({
    mutationFn: () => createCostCenter({ name: name.trim(), kind }),
    onSuccess: (center) => {
      toast(`${center.name} criado.`)
      setName('')
      refresh()
    },
  })

  const update = useMutation({
    mutationFn: ({ center, change }: { center: CostCenter; change: { kind?: CostCenterKind; archived?: boolean; name?: string } }) =>
      updateCostCenter(center.id, { version: center.version, ...change }),
    onSuccess: refresh,
    onError: (error) => {
      toast(errorMessage(error), 'error')
      refresh()
    },
  })

  const active = (centers.data ?? []).filter((center) => !center.archived)
  const archived = (centers.data ?? []).filter((center) => center.archived)

  return (
    <Modal open={open} title="Centros de custo" onClose={onClose} wide footer={<Button onClick={onClose}>Fechar</Button>}>
      <form
        className="mb-5 flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          if (name.trim() !== '') create.mutate()
        }}
      >
        <label className="min-w-48 flex-1">
          <span className="label">Novo centro</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Ex.: TECIDOS" className="field" />
        </label>
        <label>
          <span className="label">Tipo</span>
          <select value={kind} onChange={(e) => setKind(e.target.value as CostCenterKind)} className="field">
            {KINDS.map((option) => (
              <option key={option} value={option}>
                {KIND_LABEL[option]}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" variant="lime" busy={create.isPending} disabled={name.trim() === ''} icon={<Plus className="h-4 w-4" />}>
          Criar
        </Button>
      </form>
      {create.isError && <ErrorBox message={errorMessage(create.error)} />}

      {centers.isPending && <Spinner />}
      {centers.isError && <ErrorBox message={errorMessage(centers.error)} onRetry={() => void centers.refetch()} />}
      {centers.data && (
        <>
          <p className="mb-2 text-xs text-muted">
            Empréstimo e lucro dos sócios ficam fora da operação no fechamento (como na planilha): não entram no custo por peça.
          </p>
          <table className="w-full text-left text-sm">
            <thead className="text-[11px] tracking-wider text-muted uppercase">
              <tr className="border-b border-line">
                <th className="py-2 font-bold">Centro</th>
                <th className="py-2 font-bold">Tipo</th>
                <th className="py-2 text-right font-bold">Contas</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {[...active, ...archived].map((center) => (
                <tr key={center.id} className={clsx('border-b border-line last:border-0', center.archived && 'text-muted')}>
                  <td className="py-2 font-bold">
                    {center.name}
                    {center.archived && <span className="ml-2 text-[11px] font-semibold">arquivado</span>}
                  </td>
                  <td className="py-2">
                    <select
                      aria-label={`Tipo de ${center.name}`}
                      value={center.kind}
                      disabled={update.isPending}
                      onChange={(e) => update.mutate({ center, change: { kind: e.target.value as CostCenterKind } })}
                      className="rounded-full border border-line bg-white px-2 py-1 text-xs font-bold"
                    >
                      {KINDS.map((option) => (
                        <option key={option} value={option}>
                          {KIND_LABEL[option]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2 text-right">{center.entryCount}</td>
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      disabled={update.isPending}
                      onClick={() => update.mutate({ center, change: { archived: !center.archived } })}
                      className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-[11px] font-bold text-muted hover:border-ink/40 hover:text-ink"
                    >
                      {center.archived ? (
                        <>
                          <ArchiveRestore className="h-3 w-3" /> Voltar
                        </>
                      ) : (
                        <>
                          <Archive className="h-3 w-3" /> Arquivar
                        </>
                      )}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {centers.data.length === 0 && <p className="py-4 text-center text-sm text-muted">Nenhum centro de custo ainda.</p>}
        </>
      )}
    </Modal>
  )
}
