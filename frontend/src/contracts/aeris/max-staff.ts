import { z } from 'zod'

/**
 * O MAX dentro do sistema (F451–F453): o chat do Ctrl+K para a equipe.
 *
 * O MAX acha registros (que viram cartões clicáveis) e PROPÕE ações; a ação
 * só acontece quando a pessoa toca em Confirmar no cartão.
 */

export const MAX_STAFF_ROLE_VALUES = [
  'owner',
  'admin',
  'manager',
  'cashier',
  'trocador',
  'salesperson',
] as const

export const MaxStaffRef = z.object({
  tipo: z.enum(['cliente', 'pedido', 'produto']),
  id: z.string(),
  rotulo: z.string(),
  detalhe: z.string().nullable(),
  valor: z.string().nullable(),
  situacao: z.string().nullable(),
  especie: z.enum(['quote', 'order', 'sale']).optional(),
})
export type MaxStaffRef = z.infer<typeof MaxStaffRef>

export const MaxStaffActionKind = z.enum([
  'cancelar_documento',
  'converter_orcamento',
  'gerar_pix',
  'enviar_whatsapp',
  'criar_vale',
  'editar_cliente',
])
export type MaxStaffActionKind = z.infer<typeof MaxStaffActionKind>

export const MaxStaffAction = z.object({
  id: z.string(),
  kind: MaxStaffActionKind,
  status: z.enum([
    'proposed',
    'running',
    'done',
    'failed',
    'declined',
    'expired',
  ]),
  titulo: z.string(),
  linhas: z.array(z.object({ rotulo: z.string(), valor: z.string() })),
  perigoso: z.boolean(),
  botao: z.string(),
  ref: MaxStaffRef.nullable(),
  /** O que aconteceu, depois do Confirmar. */
  resultado: z.string().nullable(),
  erro: z.string().nullable(),
  /**
   * A rota pediu a senha de quem pode (gerente, dono): o cartão pede a senha,
   * chama `POST /auth/authorize` com isto e confirma de novo com o id.
   */
  autorizacao: z
    .object({
      action: z.string(),
      targetType: z.enum(['sales_document', 'party']),
      targetId: z.string(),
      reason: z.string(),
      detail: z.record(z.string(), z.unknown()).optional(),
    })
    .nullable(),
  /** O link e o copia-e-cola, depois do Pix gerado. */
  pix: z
    .object({ paymentUrl: z.string().nullable(), copyPaste: z.string() })
    .nullable(),
  createdAt: z.string(),
})
export type MaxStaffAction = z.infer<typeof MaxStaffAction>

export const MaxStaffMessage = z.object({
  id: z.string(),
  role: z.enum(['user', 'assistant']),
  text: z.string(),
  refs: z.array(MaxStaffRef),
  actions: z.array(MaxStaffAction),
  /** O que o MAX consultou para responder ("Resumo de vendas", "Garantias"). */
  consultas: z.array(z.string()).default([]),
  createdAt: z.string(),
})
export type MaxStaffMessage = z.infer<typeof MaxStaffMessage>

export const MaxStaffAskRequest = z.object({
  conversationId: z.uuid(),
  text: z.string().trim().min(1).max(2000),
  /** A tela aberta agora, para "cancela esse" (F454). */
  tela: z.string().max(80).optional(),
})
export type MaxStaffAskRequest = z.infer<typeof MaxStaffAskRequest>

export const MaxStaffAskResponse = z.object({
  question: MaxStaffMessage,
  answer: MaxStaffMessage,
})
export type MaxStaffAskResponse = z.infer<typeof MaxStaffAskResponse>

export const MaxStaffConversationResponse = z.object({
  messages: z.array(MaxStaffMessage),
})
export type MaxStaffConversationResponse = z.infer<
  typeof MaxStaffConversationResponse
>

/** As conversas desta pessoa com o MAX (dono, 19/11: "vários chats"). */
export const MaxStaffConversationsResponse = z.object({
  conversations: z.array(
    z.object({
      id: z.string(),
      titulo: z.string(),
      ultima: z.string(),
      mensagens: z.number().int(),
    })
  ),
})
export type MaxStaffConversationsResponse = z.infer<
  typeof MaxStaffConversationsResponse
>

export const MaxStaffConfirmRequest = z.object({
  /** De `POST /auth/authorize`, quando a ação pede o gerente. */
  authorisationId: z.string().optional(),
})
export type MaxStaffConfirmRequest = z.infer<typeof MaxStaffConfirmRequest>

export const MaxStaffActionResponse = z.object({ action: MaxStaffAction })
export type MaxStaffActionResponse = z.infer<typeof MaxStaffActionResponse>

export const MaxStaffAccessResponse = z.object({
  /** Esta pessoa vê o MAX no Ctrl+K. */
  canUse: z.boolean(),
  /** Esta pessoa muda quem usa e o teto. */
  canManage: z.boolean(),
})
export type MaxStaffAccessResponse = z.infer<typeof MaxStaffAccessResponse>

export const MaxStaffConfigBody = z.object({
  allowedRoles: z.array(z.enum(MAX_STAFF_ROLE_VALUES)).min(1),
  model: z.enum(['claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-opus-5-5']),
  /** Em dólares, com centavos ("3.00"). */
  dailyCapUsd: z.string().regex(/^\d{1,4}(\.\d{1,2})?$/u),
  questionsPerUserPerHour: z.number().int().min(1).max(500),
})
export type MaxStaffConfigBody = z.infer<typeof MaxStaffConfigBody>

export const MaxStaffConfigResponse = z.object({
  config: MaxStaffConfigBody,
  version: z.number().int().nullable(),
  /** O que já foi gasto hoje, em dólares. */
  spentTodayUsd: z.string(),
})
export type MaxStaffConfigResponse = z.infer<typeof MaxStaffConfigResponse>

export const SaveMaxStaffConfigRequest = z.object({
  config: MaxStaffConfigBody,
  version: z.number().int().nullable(),
})
export type SaveMaxStaffConfigRequest = z.infer<
  typeof SaveMaxStaffConfigRequest
>
