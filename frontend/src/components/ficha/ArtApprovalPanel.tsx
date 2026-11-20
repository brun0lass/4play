import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { BadgeCheck, Check, Copy, MessageCircle, Send, X } from 'lucide-react'
import { useEffect, useState } from 'react'

import { cancelArtApproval, createArtApproval, fetchArtApprovals } from '@/api/uniforms'
import { Section } from '@/components/ficha/Section'
import { useToast } from '@/components/Toast'
import { Badge, Button, ErrorBox } from '@/components/ui'
import type { ArtApprovalSummaryType, ProductionAttachmentSummaryType } from '@/contracts/aeris/uniforms.ts'
import { dateTime } from '@/lib/format'
import { errorMessage } from '@/lib/http'
import { keys } from '@/lib/queries'
import type { Tone } from '@/lib/uniforms'

/** O endereço que o cliente abre. */
export const artApprovalUrl = (token: string): string => `${window.location.origin}/arte/${token}`

const STATUS: Record<ArtApprovalSummaryType['status'], { label: string; tone: Tone }> = {
  aberto: { label: 'Esperando o cliente', tone: 'info' },
  aprovado: { label: 'Aprovada', tone: 'success' },
  ajuste: { label: 'Pediu ajuste', tone: 'warning' },
  cancelado: { label: 'Cancelado', tone: 'neutral' },
  expirado: { label: 'Venceu', tone: 'neutral' },
}

/**
 * O link para o cliente aprovar a arte (F466). O sócio, 10/11: "os designers
 * colocam a arte no sistema, o sistema gera um link para o WhatsApp, o cliente
 * entra e aprova, e fica documentado que a aprovação do layout foi por aqui".
 *
 * Escolhe as imagens (a mais nova já vem marcada), gera, copia ou manda pelo
 * WhatsApp. O cliente aprova ou pede ajuste com o nome; a arte do pedido muda
 * sozinha e a resposta fica aqui, com data e hora.
 */
export const ArtApprovalPanel = ({
  orderId,
  attachments,
  editable,
}: {
  orderId: string
  attachments: readonly ProductionAttachmentSummaryType[]
  editable: boolean
}) => {
  const queryClient = useQueryClient()
  const toast = useToast()
  const newestFirst = [...attachments].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const newest = newestFirst[0]?.id
  const [chosen, setChosen] = useState<string[]>(newest ? [newest] : [])
  const [message, setMessage] = useState('')
  const [making, setMaking] = useState(false)
  useEffect(() => {
    // Imagem nova: ela é a que o cliente vai querer ver.
    if (newest && !making) setChosen([newest])
  }, [newest, making])

  const approvals = useQuery({
    queryKey: [...keys.order(orderId), 'art-approvals'],
    queryFn: ({ signal }) => fetchArtApprovals(orderId, signal),
  })
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: keys.order(orderId) })
    void queryClient.invalidateQueries({ queryKey: keys.queueAll })
  }
  const create = useMutation({
    mutationFn: () =>
      createArtApproval(orderId, {
        attachmentIds: newestFirst.filter((a) => chosen.includes(a.id)).map((a) => a.id),
        message: message.trim() || null,
      }),
    onSuccess: (approval) => {
      setMaking(false)
      setMessage('')
      refresh()
      void navigator.clipboard?.writeText(artApprovalUrl(approval.token)).then(
        () => toast('Link de aprovação gerado e copiado.'),
        () => toast('Link de aprovação gerado.')
      )
    },
  })
  const cancel = useMutation({ mutationFn: cancelArtApproval, onSuccess: refresh })

  const list = approvals.data ?? []
  const open = list.find((entry) => entry.status === 'aberto')

  return (
    <Section title="Aprovação do cliente" icon={<BadgeCheck className="h-3.5 w-3.5" />}>
      {approvals.isError && <ErrorBox message={errorMessage(approvals.error)} />}
      {open && <OpenApproval approval={open} editable={editable} onCancel={() => cancel.mutate(open.id)} cancelling={cancel.isPending} />}

      {editable && !making && (
        <div className={clsx('flex flex-wrap items-center gap-3', open && 'mt-4 border-t border-line pt-4')}>
          <p className="flex-1 text-sm text-muted">
            {attachments.length === 0
              ? 'Envie a imagem da arte aqui ao lado para mandar o link de aprovação.'
              : open
                ? 'A arte mudou? Um link novo cancela o que está aberto.'
                : 'Mande a arte para o cliente aprovar pelo celular. A resposta fica registrada no pedido.'}
          </p>
          <Button variant="lime" size="sm" icon={<Send className="h-4 w-4" />} disabled={attachments.length === 0} onClick={() => setMaking(true)}>
            {open ? 'Gerar link novo' : 'Gerar link de aprovação'}
          </Button>
        </div>
      )}

      {making && (
        <div className="space-y-3 rounded-2xl bg-paper p-3">
          <p className="label">Quais imagens o cliente vê</p>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
            {newestFirst.map((attachment) => {
              const on = chosen.includes(attachment.id)
              return (
                <button
                  key={attachment.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setChosen((all) => (on ? all.filter((id) => id !== attachment.id) : [...all, attachment.id]))}
                  className={clsx(
                    'relative aspect-square overflow-hidden rounded-xl border-2 bg-white',
                    on ? 'border-ink' : 'border-transparent opacity-60 hover:opacity-100'
                  )}
                >
                  <img src={attachment.thumbUrl} alt={attachment.caption ?? 'Imagem do pedido'} className="h-full w-full object-cover" />
                  {on && (
                    <span className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-lime">
                      <Check className="h-3 w-3" />
                    </span>
                  )}
                </button>
              )
            })}
          </div>
          <div>
            <label className="label" htmlFor={`art-msg-${orderId}`}>
              Recado para o cliente (opcional)
            </label>
            <input
              id={`art-msg-${orderId}`}
              className="field"
              maxLength={500}
              placeholder="Confira os nomes e os números antes de aprovar."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="lime" size="sm" busy={create.isPending} disabled={chosen.length === 0} onClick={() => create.mutate()}>
              Gerar o link
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setMaking(false)}>
              Voltar
            </Button>
          </div>
          {create.isError && <ErrorBox message={errorMessage(create.error)} />}
        </div>
      )}
      {cancel.isError && (
        <div className="mt-2">
          <ErrorBox message={errorMessage(cancel.error)} />
        </div>
      )}

      {list.filter((entry) => entry !== open).length > 0 && (
        <ul className="mt-4 space-y-2 border-t border-line pt-3">
          {list
            .filter((entry) => entry !== open)
            .map((entry) => (
              <li key={entry.id} className="text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={STATUS[entry.status].tone}>{STATUS[entry.status].label}</Badge>
                  <span className="text-xs text-muted">
                    {entry.respondedAt
                      ? `${entry.respondedName ?? 'Cliente'} em ${dateTime(entry.respondedAt)}`
                      : `gerado em ${dateTime(entry.createdAt)}${entry.createdByName ? ` por ${entry.createdByName}` : ''}`}
                  </span>
                </div>
                {entry.respondedComment && (
                  <p className="mt-1 rounded-xl bg-amber-50 px-3 py-2 text-xs whitespace-pre-wrap text-amber-900">
                    “{entry.respondedComment}”
                  </p>
                )}
              </li>
            ))}
        </ul>
      )}
    </Section>
  )
}

const OpenApproval = ({
  approval,
  editable,
  onCancel,
  cancelling,
}: {
  approval: ArtApprovalSummaryType
  editable: boolean
  onCancel: () => void
  cancelling: boolean
}) => {
  const toast = useToast()
  const url = artApprovalUrl(approval.token)
  const text = `Oi! A arte do seu pedido da 4Play está pronta. Confira e aprove por aqui: ${url}`
  return (
    <div className="space-y-2">
      <p className="text-sm">
        <strong>Esperando o cliente</strong> — {approval.attachmentIds.length}{' '}
        {approval.attachmentIds.length === 1 ? 'imagem' : 'imagens'}, vale até {dateTime(approval.expiresAt)}.
      </p>
      <p className="truncate rounded-xl bg-paper px-3 py-2 font-mono text-xs">{url}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="ink"
          icon={<Copy className="h-3.5 w-3.5" />}
          onClick={() =>
            void navigator.clipboard?.writeText(url).then(
              () => toast('Link copiado.'),
              () => toast('Não deu para copiar. Selecione o link e copie.', 'error')
            )
          }
        >
          Copiar
        </Button>
        <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
          <Button size="sm" variant="outline" icon={<MessageCircle className="h-3.5 w-3.5" />}>
            WhatsApp
          </Button>
        </a>
        {editable && (
          <Button size="sm" variant="ghost" icon={<X className="h-3.5 w-3.5" />} busy={cancelling} onClick={onCancel}>
            Cancelar
          </Button>
        )}
      </div>
    </div>
  )
}
