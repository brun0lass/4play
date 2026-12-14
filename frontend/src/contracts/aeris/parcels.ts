import { z } from 'zod'

/**
 * Ponto de retirada de pacotes (F612–F616, dono 09/12, roteiro do Swat): a
 * loja recebe os pacotes do Mercado Livre, guarda na prateleira com endereço
 * ("A1-B") e entrega quando o cliente vem buscar.
 */

export const ParcelStatusSchema = z.enum(['waiting', 'delivered', 'returned'])

export const Parcel = z.object({
  id: z.string(),
  branchId: z.string(),
  trackingCode: z.string(),
  partyId: z.string(),
  customerName: z.string(),
  customerPhone: z.string().nullable(),
  slotId: z.string().nullable(),
  /** "A1-B"; nulo quando foi guardado sem prateleira. */
  address: z.string().nullable(),
  status: ParcelStatusSchema,
  note: z.string().nullable(),
  arrivedAt: z.string(),
  receivedByName: z.string().nullable(),
  deliveredAt: z.string().nullable(),
  deliveredByName: z.string().nullable(),
  pickedUpBy: z.string().nullable(),
  returnedAt: z.string().nullable(),
  returnReason: z.string().nullable(),
  noticeStatus: z.enum(['pending', 'sent', 'skipped']),
  noticeSentAt: z.string().nullable(),
  version: z.number().int(),
})

export type Parcel = z.infer<typeof Parcel>

export const ParcelSlot = z.object({
  id: z.string(),
  shelf: z.string(),
  address: z.string(),
  waiting: z.number().int(),
})

export type ParcelSlot = z.infer<typeof ParcelSlot>

export const ParcelLocker = z.object({
  id: z.string(),
  code: z.string(),
  position: z.number().int(),
  slots: z.array(ParcelSlot),
})

export type ParcelLocker = z.infer<typeof ParcelLocker>

export const ParcelLockersResponse = z.object({
  /** O nome da filial, para o texto do aviso ("aqui na Loja do Centro"). */
  branchName: z.string(),
  lockers: z.array(ParcelLocker),
})

export type ParcelLockersResponse = z.infer<typeof ParcelLockersResponse>

const shelfCode = z
  .string()
  .trim()
  .min(1)
  .max(4)
  .regex(/^[A-Za-z0-9]+$/, 'Use letras ou números.')

export const CreateParcelLockerRequest = z.object({
  code: z
    .string()
    .trim()
    .min(1, 'Dê um nome ao armário, como A1.')
    .max(12)
    .regex(/^[A-Za-z0-9]+$/, 'Use letras ou números, como A1.'),
  shelves: z.array(shelfCode).max(26).default(['A', 'B', 'C', 'D']),
})

export type CreateParcelLockerRequest = z.input<
  typeof CreateParcelLockerRequest
>

export const AddParcelShelfRequest = z.object({ shelf: shelfCode })

export type AddParcelShelfRequest = z.input<typeof AddParcelShelfRequest>

export const ParcelCustomer = z.object({
  partyId: z.string(),
  name: z.string(),
  phone: z.string().nullable(),
  waiting: z.number().int(),
})

export type ParcelCustomer = z.infer<typeof ParcelCustomer>

export const ParcelCustomersQuery = z.object({
  q: z.string().trim().max(80).default(''),
})

export const ParcelCustomersResponse = z.object({
  customers: z.array(ParcelCustomer),
})

export type ParcelCustomersResponse = z.infer<typeof ParcelCustomersResponse>

export const ParcelListQuery = z.object({
  q: z.string().trim().max(80).optional(),
  status: z
    .enum(['waiting', 'delivered', 'returned', 'all'])
    .default('waiting'),
  partyId: z.string().optional(),
})

export type ParcelListQuery = z.input<typeof ParcelListQuery>

export const ParcelListResponse = z.object({ items: z.array(Parcel) })

export type ParcelListResponse = z.infer<typeof ParcelListResponse>

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .default(null)
    .transform((value) => (value === '' ? null : value))

export const ReceiveParcelRequest = z.object({
  trackingCode: z
    .string()
    .trim()
    .min(3, 'Leia ou digite o código do pacote.')
    .max(60),
  /** O cliente já cadastrado; ou `newCustomer` para cadastrar na hora. */
  partyId: z.string().optional(),
  newCustomer: z
    .object({
      name: z.string().trim().min(2, 'Escreva o nome do cliente.').max(120),
      phone: z
        .string()
        .trim()
        .refine(
          (value) => {
            const digits = value.replace(/\D/g, '')
            return digits.length >= 10 && digits.length <= 13
          },
          { message: 'Telefone com DDD, como (33) 99999-8888.' }
        ),
    })
    .optional(),
  slotId: z.string().nullable().default(null),
  note: optionalText(200),
  /** Manda o aviso no WhatsApp (quando a loja tem número ligado). */
  notify: z.boolean().default(true),
})

export type ReceiveParcelRequest = z.input<typeof ReceiveParcelRequest>

export const ParcelResponse = z.object({ item: Parcel })

export type ParcelResponse = z.infer<typeof ParcelResponse>

export const DeliverParcelsRequest = z.object({
  ids: z.array(z.string()).min(1).max(100),
  /** Quem levou, quando não é o próprio cliente ("a filha"). */
  pickedUpBy: optionalText(80),
})

export type DeliverParcelsRequest = z.input<typeof DeliverParcelsRequest>

export const DeliverParcelsResponse = z.object({
  items: z.array(Parcel),
  /** Quantos já tinham saído antes (outro celular entregou). */
  skipped: z.number().int(),
})

export type DeliverParcelsResponse = z.infer<typeof DeliverParcelsResponse>

export const ReturnParcelRequest = z.object({
  version: z.number().int().positive(),
  reason: optionalText(200),
})

export type ReturnParcelRequest = z.input<typeof ReturnParcelRequest>

export const MoveParcelRequest = z.object({
  version: z.number().int().positive(),
  slotId: z.string().nullable(),
})

export type MoveParcelRequest = z.input<typeof MoveParcelRequest>

export const ParcelSummaryQuery = z.object({
  staleDays: z.coerce.number().int().min(1).max(90).default(7),
})

export const ParcelSummaryResponse = z.object({
  arrivedToday: z.number().int(),
  deliveredToday: z.number().int(),
  returnedToday: z.number().int(),
  waiting: z.number().int(),
  stale: z.number().int(),
  staleDays: z.number().int(),
  stalest: z.array(Parcel),
  /** A loja tem número de WhatsApp ligado para o aviso automático? */
  autoNotice: z.boolean(),
})

export type ParcelSummaryResponse = z.infer<typeof ParcelSummaryResponse>

/* O aviso: o mesmo texto no automático (worker) e no botão wa.me da tela. */

const digitsOf = (value: string): string => value.replace(/\D/g, '')

/** O primeiro nome, para a mensagem: "MARIA DAS GRAÇAS" → "Maria". */
const firstName = (name: string): string => {
  const word = name.trim().split(/\s+/)[0] ?? ''
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
}

/** O texto do aviso (o mesmo do botão wa.me da tela). */
export const parcelNoticeText = (input: {
  readonly customerName: string
  readonly branchName: string
  readonly count: number
}): string => {
  const name = firstName(input.customerName)
  const what =
    input.count === 1
      ? 'chegou 1 pacote seu'
      : `chegaram ${String(input.count)} pacotes seus`
  return `Olá${name === '' ? '' : `, ${name}`}! ${what.charAt(0).toUpperCase()}${what.slice(1)} do Mercado Livre aqui na ${input.branchName}. Pode vir buscar quando quiser. 📦`
}

/** `5533999998888`: o número do WhatsApp a partir do telefone guardado. */
export const parcelWaId = (phone: string | null): string | null => {
  if (phone === null) return null
  const digits = digitsOf(phone)
  if (digits.length === 10 || digits.length === 11) return `55${digits}`
  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13))
    return digits
  return null
}

/** O link wa.me com o aviso pronto; nulo sem telefone que sirva. */
export const parcelWhatsAppLink = (input: {
  readonly phone: string | null
  readonly customerName: string
  readonly branchName: string
  readonly count: number
}): string | null => {
  const waId = parcelWaId(input.phone)
  if (waId === null) return null
  return `https://wa.me/${waId}?text=${encodeURIComponent(parcelNoticeText(input))}`
}
