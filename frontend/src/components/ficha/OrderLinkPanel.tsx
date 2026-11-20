import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Copy, Link2, MessageCircle, X } from 'lucide-react'
import { useState } from 'react'

import { cancelIntake, createIntake, fetchIntakes } from '@/api/uniforms'
import { Section } from '@/components/ficha/Section'
import { useToast } from '@/components/Toast'
import { Button, ErrorBox } from '@/components/ui'
import type { IntakeSummaryType, ProductionOrderResponseType } from '@/contracts/aeris/uniforms.ts'
import { dateTime } from '@/lib/format'
import { errorMessage } from '@/lib/http'
import { keys } from '@/lib/queries'
import { ReviewDialog, linkUrl } from '@/pages/Links'

type Order = ProductionOrderResponseType['order']

/**
 * O link do cliente de dentro do pedido (F465). O sócio, 10/11: "o orçamento
 * vira um pedido, e dentro do pedido a gente tem a função de gerar o link —
 * vai precisar da grade, aí tem que mandar o link para o cliente".
 *
 * O link já sai com o cliente, as peças e o tecido do pedido; o cliente
 * preenche tamanhos, nomes e números, e "Conferir" grava no próprio pedido
 * (não cria outro). Um link aberto por pedido.
 */
export const OrderLinkPanel = ({ order, editable }: { order: Order; editable: boolean }) => {
  const queryClient = useQueryClient()
  const toast = useToast()
  const [reviewing, setReviewing] = useState<string | null>(null)
  const links = useQuery({
    queryKey: [...keys.intakesAll, 'pedido', order.id],
    queryFn: ({ signal }) => fetchIntakes(undefined, signal, order.id),
  })
  const refresh = () => void queryClient.invalidateQueries({ queryKey: keys.intakesAll })

  const create = useMutation({
    mutationFn: () => createIntake({ orderId: order.id, expiresInDays: 7 }),
    onSuccess: (intake) => {
      refresh()
      void navigator.clipboard?.writeText(linkUrl(intake.token)).then(
        () => toast('Link gerado e copiado. Mande para o cliente.'),
        () => toast('Link gerado. Copie e mande para o cliente.')
      )
    },
  })
  const cancel = useMutation({
    mutationFn: (intake: IntakeSummaryType) => cancelIntake(intake.id, intake.version),
    onSuccess: refresh,
  })

  const current = links.data?.find((intake) => intake.status === 'aberto' || intake.status === 'enviado')
  const last = links.data?.[0]

  return (
    <Section title="Link do cliente" icon={<Link2 className="h-3.5 w-3.5" />}>
      {links.isError && <ErrorBox message={errorMessage(links.error)} />}
      {current?.status === 'aberto' && (
        <OpenLink intake={current} editable={editable} onCancel={() => cancel.mutate(current)} cancelling={cancel.isPending} />
      )}
      {current?.status === 'enviado' && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-lime/40 p-3 text-sm">
          <Check className="h-4 w-4 shrink-0" />
          <span className="flex-1">
            <strong>O cliente mandou a grade</strong>
            {current.submittedAt && ` em ${dateTime(current.submittedAt)}`}. Confira e grave no pedido.
          </span>
          {editable && (
            <Button size="sm" variant="ink" onClick={() => setReviewing(current.id)}>
              Conferir
            </Button>
          )}
        </div>
      )}
      {!current && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="flex-1 text-sm text-muted">
            {last?.status === 'convertido'
              ? `A grade do link foi gravada${last.submittedAt ? ` (o cliente mandou em ${dateTime(last.submittedAt)})` : ''}. Precisa de outra? Gere um link novo.`
              : 'Mande um link para o cliente preencher tamanho, nome e número de cada peça. As peças e o tecido já vão do pedido.'}
          </p>
          {editable && (
            <Button variant="lime" size="sm" icon={<Link2 className="h-4 w-4" />} busy={create.isPending} onClick={() => create.mutate()}>
              Gerar link para o cliente
            </Button>
          )}
        </div>
      )}
      {create.isError && (
        <div className="mt-2">
          <ErrorBox message={errorMessage(create.error)} />
        </div>
      )}
      {cancel.isError && (
        <div className="mt-2">
          <ErrorBox message={errorMessage(cancel.error)} />
        </div>
      )}
      <ReviewDialog
        id={reviewing}
        onClose={() => {
          setReviewing(null)
          refresh()
        }}
      />
    </Section>
  )
}

const OpenLink = ({
  intake,
  editable,
  onCancel,
  cancelling,
}: {
  intake: IntakeSummaryType
  editable: boolean
  onCancel: () => void
  cancelling: boolean
}) => {
  const toast = useToast()
  const url = linkUrl(intake.token)
  const text = `Oi! Preencha a grade do seu pedido da 4Play por aqui: tamanho, nome e número de cada peça. ${url}`
  return (
    <div className="space-y-2">
      <p className="text-sm">
        <strong>Link aberto</strong> — o cliente ainda não mandou. Vale até {dateTime(intake.expiresAt)}.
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
            Cancelar o link
          </Button>
        )}
      </div>
    </div>
  )
}
