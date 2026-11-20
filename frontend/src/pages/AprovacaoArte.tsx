import { useMutation, useQuery } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { BadgeCheck, ChevronLeft, ChevronRight, PencilLine } from 'lucide-react'
import { useState } from 'react'
import { useParams } from 'react-router'

import { answerArtApproval, fetchPublicArtApproval } from '@/api/uniforms'
import { Logo } from '@/components/Logo'
import { Button, ErrorBox, Spinner } from '@/components/ui'
import type { PublicArtApprovalResponseType } from '@/contracts/aeris/uniforms.ts'
import { dateTime } from '@/lib/format'
import { ApiError, errorMessage } from '@/lib/http'

/**
 * A página que o cliente abre para aprovar a arte (F466). O sócio, 10/11: "o
 * cliente entra e aprova, e fica documentado que a aprovação do layout foi
 * por esse sistema".
 *
 * Só as imagens que a loja escolheu, o recado, e duas saídas: "Aprovo a arte"
 * ou "Preciso de ajuste" (com o que mudar). Sempre com o nome de quem
 * respondeu; uma resposta só — depois a página mostra o que ficou registrado.
 */
export const AprovacaoArtePage = () => {
  const { token = '' } = useParams()
  const page = useQuery({
    queryKey: ['public-art-approval', token],
    queryFn: ({ signal }) => fetchPublicArtApproval(token, signal),
    retry: false,
  })

  return (
    <div className="min-h-full bg-paper">
      <header className="bg-ink px-4 py-5">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <Logo className="h-9" />
          <span className="text-right text-[11px] font-bold tracking-[0.2em] text-white/50 uppercase">Aprovação da arte</span>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-6 sm:py-10">
        {page.isPending && <Spinner label="Abrindo a arte…" />}
        {page.isError && (
          <Notice
            title="Link não encontrado"
            text={
              page.error instanceof ApiError && page.error.status === 404
                ? 'Este link não existe ou foi trocado. Peça um novo para quem te atendeu.'
                : errorMessage(page.error)
            }
          />
        )}
        {page.data && <Content token={token} data={page.data} />}
      </main>
    </div>
  )
}

const Notice = ({ title, text }: { title: string; text: string }) => (
  <div className="card p-6 text-center">
    <p className="display text-2xl">{title}</p>
    <p className="mt-2 text-sm text-muted">{text}</p>
  </div>
)

const Content = ({ token, data: initial }: { token: string; data: PublicArtApprovalResponseType }) => {
  const [data, setData] = useState(initial)
  const [index, setIndex] = useState(0)
  const [name, setName] = useState('')
  const [asking, setAsking] = useState(false)
  const [comment, setComment] = useState('')
  const answer = useMutation({
    mutationFn: (decision: 'aprovado' | 'ajuste') =>
      answerArtApproval(token, { decision, name: name.trim(), comment: decision === 'ajuste' ? comment.trim() : null }),
    onSuccess: (fresh) => setData(fresh),
  })
  const image = data.images[index] ?? data.images[0]
  const nameOk = name.trim().length >= 2

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-extrabold tracking-[0.2em] text-muted uppercase">
          {data.orderNumber === null ? 'Seu pedido' : `Pedido #${String(data.orderNumber)}`}
        </p>
        <h1 className="display text-3xl">{data.customerName ?? 'A arte do seu uniforme'}</h1>
        {data.message && <p className="mt-2 rounded-2xl bg-white p-3 text-sm">{data.message}</p>}
      </div>

      {image ? (
        <div className="card overflow-hidden p-2">
          <div className="relative">
            <a href={image.url} target="_blank" rel="noreferrer" title="Abrir a imagem inteira">
              <img src={image.url} alt={image.caption ?? 'Arte do uniforme'} className="mx-auto max-h-[70vh] w-full rounded-2xl object-contain" />
            </a>
            {data.images.length > 1 && (
              <>
                <Arrow side="left" disabled={index === 0} onClick={() => setIndex(index - 1)} />
                <Arrow side="right" disabled={index === data.images.length - 1} onClick={() => setIndex(index + 1)} />
              </>
            )}
          </div>
          {data.images.length > 1 && (
            <div className="mt-2 flex gap-2 overflow-x-auto">
              {data.images.map((entry, at) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setIndex(at)}
                  className={clsx('h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2', at === index ? 'border-ink' : 'border-transparent opacity-70')}
                >
                  <img src={entry.thumbUrl} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <Notice title="Sem imagem" text="A imagem desta arte foi tirada. Peça um link novo para quem te atendeu." />
      )}

      {data.status === 'aberto' && (
        <div className="card space-y-4 p-5">
          <div>
            <label className="label" htmlFor="approver">
              Seu nome
            </label>
            <input
              id="approver"
              className="field h-12"
              autoComplete="name"
              maxLength={120}
              placeholder="Quem está aprovando"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          {asking ? (
            <div className="space-y-3">
              <label className="label" htmlFor="change">
                O que precisa mudar?
              </label>
              <textarea
                id="change"
                rows={4}
                maxLength={2000}
                className="field resize-y"
                placeholder="Ex.: o número maior nas costas, trocar o azul por preto…"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="ink"
                  size="lg"
                  icon={<PencilLine className="h-5 w-5" />}
                  busy={answer.isPending}
                  disabled={!nameOk || comment.trim().length < 3}
                  onClick={() => answer.mutate('ajuste')}
                >
                  Mandar o ajuste
                </Button>
                <Button variant="ghost" onClick={() => setAsking(false)}>
                  Voltar
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              <Button
                variant="lime"
                size="lg"
                icon={<BadgeCheck className="h-5 w-5" />}
                busy={answer.isPending}
                disabled={!nameOk}
                onClick={() => answer.mutate('aprovado')}
              >
                Aprovo a arte
              </Button>
              <Button variant="outline" size="lg" icon={<PencilLine className="h-5 w-5" />} onClick={() => setAsking(true)}>
                Preciso de ajuste
              </Button>
            </div>
          )}
          {!nameOk && <p className="text-xs text-muted">Escreva o seu nome para responder: ele fica registrado no pedido.</p>}
          {answer.isError && <ErrorBox message={errorMessage(answer.error)} />}
        </div>
      )}

      {data.status === 'aprovado' && (
        <Notice
          title="Arte aprovada"
          text={`Aprovada por ${data.respondedName ?? 'você'}${data.respondedAt ? ` em ${dateTime(data.respondedAt)}` : ''}. Obrigado! A produção segue com esta arte.`}
        />
      )}
      {data.status === 'ajuste' && (
        <Notice
          title="Ajuste pedido"
          text={`${data.respondedName ?? 'Você'} pediu${data.respondedAt ? ` em ${dateTime(data.respondedAt)}` : ''}: “${data.respondedComment ?? ''}”. A equipe vai mandar a arte nova.`}
        />
      )}
      {data.status === 'expirado' && (
        <Notice title="Link vencido" text="Este link passou da validade. Peça um novo para quem te atendeu." />
      )}
      {data.status === 'cancelado' && (
        <Notice title="Esta arte foi trocada" text="A loja mandou uma versão mais nova. Use o link mais recente que você recebeu." />
      )}
    </div>
  )
}

const Arrow = ({ side, disabled, onClick }: { side: 'left' | 'right'; disabled: boolean; onClick: () => void }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    aria-label={side === 'left' ? 'Imagem anterior' : 'Próxima imagem'}
    className={clsx(
      'absolute top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-ink/80 text-lime disabled:opacity-0',
      side === 'left' ? 'left-2' : 'right-2'
    )}
  >
    {side === 'left' ? <ChevronLeft className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />}
  </button>
)
