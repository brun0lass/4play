import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Check } from 'lucide-react'

import { setGradeQuantity } from '@/api/uniforms'
import { useToast } from '@/components/Toast'
import { Button, ErrorBox, Modal } from '@/components/ui'
import { int, money } from '@/lib/format'
import type { QuantityGap } from '@/lib/grade-quantity'
import { errorMessage } from '@/lib/http'
import { keys } from '@/lib/queries'

/**
 * A grade não bate com a quantidade do item (o sócio, 18/11, pedido #146: a
 * grade foi para 120 conjuntos e o item ficou em 140, com o total de 140).
 *
 * Abre sozinho quando a grade é gravada com outra quantidade (o Bruno, 20/11:
 * um modal, não automático — a grade preenchida pela metade não pode derrubar
 * o total). Um clique põe no item o número da grade, com o mesmo preço de
 * cada; o Aeris confere a grade de novo antes de gravar (F464).
 */
export const GradeQuantityDialog = ({
  open,
  onClose,
  orderId,
  gaps,
  unitPrices,
}: {
  open: boolean
  onClose: () => void
  orderId: string
  gaps: readonly QuantityGap[]
  /** O preço de cada um, por produto — para dizer o total novo. */
  unitPrices: ReadonlyMap<string, string | null>
}) => (
  <Modal
    open={open}
    title="A grade não bate com o pedido"
    onClose={onClose}
    footer={
      <Button variant="ghost" onClick={onClose}>
        Agora não
      </Button>
    }
  >
    <div className="space-y-4">
      <p className="flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          A quantidade da grade é diferente da do item, então o total do pedido não é o da grade. Se a grade está certa,
          acerte o item; se a grade ainda está pela metade, deixe para depois.
        </span>
      </p>
      {gaps.map((gap) => (
        <GapCard key={gap.productId} orderId={orderId} gap={gap} unitPrice={unitPrices.get(gap.productId) ?? null} />
      ))}
    </div>
  </Modal>
)

const GapCard = ({ orderId, gap, unitPrice }: { orderId: string; gap: QuantityGap; unitPrice: string | null }) => {
  const queryClient = useQueryClient()
  const toast = useToast()
  const kit = gap.parts.length > 0
  const unit = kit ? 'conjuntos' : 'peças'

  const fix = useMutation({
    mutationFn: (quantity: number) => setGradeQuantity(orderId, { productId: gap.productId, quantity }),
    onSuccess: (done) => {
      toast(`${done.description}: de ${int(done.from)} para ${int(done.quantity)}. Total ${money(done.total)}.`)
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: keys.order(orderId) })
      void queryClient.invalidateQueries({ queryKey: keys.queueAll })
      void queryClient.invalidateQueries({ queryKey: ['sales-document', orderId] })
    },
  })

  return (
    <section className="rounded-2xl border border-line p-4">
      <p className="text-sm font-extrabold">{gap.description}</p>
      <div className="mt-3 grid grid-cols-2 gap-2 text-center">
        <div className="rounded-xl bg-paper p-2">
          <p className="text-[10px] font-extrabold tracking-wide uppercase opacity-70">No pedido</p>
          <p className="text-lg font-extrabold">{int(gap.ordered)}</p>
        </div>
        <div className="rounded-xl bg-lime p-2">
          <p className="text-[10px] font-extrabold tracking-wide uppercase opacity-70">Na grade</p>
          <p className="text-lg font-extrabold">{gap.grade === null ? '?' : int(gap.grade)}</p>
        </div>
      </div>
      {kit && (
        <p className="mt-2 text-xs text-muted">
          Na grade: {gap.parts.map((part) => `${int(part.count)} de ${part.label.toLocaleLowerCase('pt-BR')}`).join(', ')}.
        </p>
      )}

      {gap.grade === null ? (
        <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs font-semibold text-amber-900">
          As partes do conjunto não batem entre si, então a grade não diz quantos conjuntos são. Confira a grade; se o
          cliente pediu peça avulsa, acerte pelo <em>Editar itens</em>.
        </p>
      ) : (
        <>
          <Button
            variant="lime"
            className="mt-3"
            icon={<Check className="h-4 w-4" />}
            busy={fix.isPending}
            onClick={() => fix.mutate(gap.grade ?? 0)}
          >
            Acertar o pedido para {int(gap.grade)} {unit}
          </Button>
          {unitPrice !== null && (
            <p className="mt-1 text-[11px] text-muted">
              Mesmo preço de cada ({money(unitPrice)}): o item passa de {money((Number(unitPrice) * gap.ordered).toFixed(2))} para{' '}
              {money((Number(unitPrice) * gap.grade).toFixed(2))}.
            </p>
          )}
        </>
      )}
      {fix.isError && (
        <div className="mt-2">
          <ErrorBox message={errorMessage(fix.error)} />
        </div>
      )}
    </section>
  )
}
