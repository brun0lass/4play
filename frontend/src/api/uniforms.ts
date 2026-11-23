import {
  CreateIncidentRequest,
  IncidentListResponse,
  ClientEventListResponse,
  TeamActivityResponse,
  TeamActivitySummaryResponse,
  type ClientEventSummaryType,
  type TeamActivityEventType,
  type TeamActivitySummaryResponseType,
  IncidentResponse,
  ResolveIncidentRequest,
  SectorResponse,
  SectorStatsResponse,
  MaterialRatesResponse,
  SaveMaterialRatesRequest,
  DayCloseRequest,
  DayCloseResponse,
  DayCloseListResponse,
  SetPrintQueueRequest,
  type SectorStatsResponseType,
  type MaterialRateType,
  type SaveMaterialRatesBody,
  type DayCloseBody,
  type DayCloseType,
  type SetPrintQueueBody,
  SendSectorRequest,
  SendSectorResponse,
  SetSectorDoneRequest,
  type CreateIncidentBody,
  type IncidentSummaryType,
  type SectorResponseType,
  type SendSectorBody,
  type SendSectorResponseType,
  type SetSectorDoneBody,
  ConvertIntakeResponse,
  CreateIntakeRequest,
  IntakeDetailResponse,
  IntakeListResponse,
  IntakeResponse,
  IntakeSubmissionSchema,
  IntakeVersionRequest,
  PublicIntakeResponse,
  PublicIntakeSubmitResponse,
  ReopenIntakeRequest,
  CreateQuoteRequest,
  QuoteListResponse,
  QuoteResponse,
  UpdateQuoteRequest,
  type CreateQuoteBody,
  type QuoteSummaryType,
  type UpdateQuoteBody,
  type CreateIntakeBody,
  type IntakeDetailResponseType,
  type IntakeSubmissionBody,
  type IntakeSummaryType,
  type PublicIntakeResponseType,
  AddCommentRequest,
  BatchResponse,
  CancelSewingJobRequest,
  CreateSeamstressRequest,
  CreateSewingJobRequest,
  DeliverSewingJobRequest,
  SeamstressListResponse,
  SeamstressResponse,
  SewingJobListResponse,
  SewingJobResponse,
  UpdateSeamstressRequest,
  UpdateSewingJobRequest,
  type CreateSeamstressBody,
  type CreateSewingJobBody,
  type DeliverSewingJobBody,
  type SeamstressSummaryType,
  type SewingJobSummaryType,
  type UpdateSeamstressBody,
  type UpdateSewingJobBody,
  CustomerProductionHistoryResponse,
  MoveStageRequest,
  MoveStageResponse,
  ProductionAttachmentSummary,
  ProductionOrderResponse,
  ProductionQueueResponse,
  ProductionSheetVersionResponse,
  ProductionTimelineEntrySchema,
  RepeatProductionOrderRequest,
  RepeatProductionOrderResponse,
  ReplaceGradeRequest,
  ReplacePersonalizationRequest,
  ReplacePrintersRequest,
  SaveArtRequest,
  SaveOrderMarksRequest,
  OrderMarksResponse,
  AssignDesignerRequest,
  AssignDesignerResponse,
  SaveArtResponse,
  SplitBatchRequest,
  UniformMemberListResponse,
  UniformPrinterListResponse,
  UniformPrinterSummary,
  UniformViewerResponse,
  type AddCommentBody,
  type ProductionBatchType,
  type ProductionOrderSummaryType,
  type SplitBatchBody,
  type MoveStageBody,
  type MoveStageResponseType,
  type ProductionAttachmentSummaryType,
  type ProductionOrderResponseType,
  type ProductionQueueQueryInput,
  type ProductionQueueResponseType,
  type ProductionTimelineEntryType,
  type RepeatProductionOrderBody,
  type RepeatProductionOrderResponseType,
  type ReplaceGradeBody,
  type ReplacePersonalizationBody,
  type SaveArtBody,
  type SaveOrderMarksBody,
  type OrderMarksResponseType,
  type SaveArtResponseType,
  type UniformMemberSummaryType,
  type UniformPrinterSummaryType,
  type UniformViewerResponseType,
  type AddGradePieceBody,
  AddGradePieceRequest,
  AddGradePieceResponse,
  type SetGradeQuantityBody,
  AnswerArtApprovalRequest,
  ArtApprovalListResponse,
  ArtApprovalResponse,
  CreateArtApprovalRequest,
  PublicArtApprovalResponse,
  type AnswerArtApprovalBody,
  type ArtApprovalSummaryType,
  type CreateArtApprovalBody,
  type PublicArtApprovalResponseType,
  LinkQuoteOrderRequest,
  type LinkQuoteOrderBody,
  SetGradeQuantityRequest,
  SetGradeQuantityResponse,
  type UpdateOrderFreightBody,
  type UpdateProductionSheetBody,
  UpdateOrderFreightRequest,
  UpdateProductionSheetRequest,
  CreateSizeChartRequest,
  SizeChartListResponse,
  SizeChartResponse,
  UpdateSizeChartRequest,
  type CreateSizeChartBody,
  type SizeChartType,
  type UpdateSizeChartBody,
} from '@/contracts/aeris/uniforms.ts'
import { z } from 'zod'

import { track } from '@/lib/analytics'
import { qs, request } from '@/lib/http'

/**
 * `/api/v1/uniforms` — a fila de produção da 4Play (F170/F171 do Aeris).
 *
 * A conta precisa da chave `uniformes` ligada; sem ela toda rota responde
 * 403 `feature_not_enabled`.
 */

const BASE = '/api/v1/uniforms'

export const fetchQueue = async (
  query: ProductionQueueQueryInput,
  signal?: AbortSignal
): Promise<ProductionQueueResponseType> =>
  ProductionQueueResponse.parse(
    await request(
      `${BASE}/orders${qs(query as Record<string, string | number | undefined>)}`,
      {
        signal,
      }
    )
  )

export const fetchOrder = async (
  id: string,
  signal?: AbortSignal
): Promise<ProductionOrderResponseType> =>
  ProductionOrderResponse.parse(
    await request(`${BASE}/orders/${id}`, { signal })
  )

export const saveSheet = async (
  id: string,
  input: UpdateProductionSheetBody
): Promise<number> =>
  ProductionSheetVersionResponse.parse(
    await request(`${BASE}/orders/${id}`, {
      method: 'PUT',
      body: UpdateProductionSheetRequest.parse(input),
    })
  ).version

/**
 * A peça da grade que não está nos itens vira item (F422 do Aeris): o Aeris
 * conta a quantidade na grade e cobra o preço da tabela no tecido do pedido.
 */
export const addGradePiece = async (id: string, input: AddGradePieceBody) =>
  AddGradePieceResponse.parse(
    await request(`${BASE}/orders/${id}/grade-pieces`, {
      method: 'POST',
      body: AddGradePieceRequest.parse(input),
    })
  )

/** O item com a quantidade que a grade dá, mesmo preço (F464 do Aeris). */
export const setGradeQuantity = async (id: string, input: SetGradeQuantityBody) =>
  SetGradeQuantityResponse.parse(
    await request(`${BASE}/orders/${id}/grade-quantity`, {
      method: 'POST',
      body: SetGradeQuantityRequest.parse(input),
    })
  )

/**
 * Só o frete da ficha (F422 do Aeris) — o "Editar itens" mexe nele sem
 * regravar o atendimento. Repassado, entra no total do pedido de vendas.
 */
export const saveFreight = async (
  id: string,
  input: UpdateOrderFreightBody
): Promise<number> =>
  ProductionSheetVersionResponse.parse(
    await request(`${BASE}/orders/${id}/freight`, {
      method: 'PUT',
      body: UpdateOrderFreightRequest.parse(input),
    })
  ).version

export const saveGrade = async (
  id: string,
  input: ReplaceGradeBody
): Promise<number> =>
  ProductionSheetVersionResponse.parse(
    await request(`${BASE}/orders/${id}/grade`, {
      method: 'PUT',
      body: ReplaceGradeRequest.parse(input),
    })
  ).version

export const savePersonalization = async (
  id: string,
  input: ReplacePersonalizationBody
): Promise<number> =>
  ProductionSheetVersionResponse.parse(
    await request(`${BASE}/orders/${id}/personalization`, {
      method: 'PUT',
      body: ReplacePersonalizationRequest.parse(input),
    })
  ).version

export const moveStage = async (
  id: string,
  input: MoveStageBody
): Promise<MoveStageResponseType> => {
  const moved = MoveStageResponse.parse(
    await request(`${BASE}/orders/${id}/stage`, {
      method: 'POST',
      body: MoveStageRequest.parse(input),
    })
  )
  track('pedido_etapa_alterada', { de: input.from, para: input.to, leva: false, forcado: input.force ?? false })
  return moved
}

/** Separa uma leva: estas peças vão, como leva nova, para outra etapa (F230 do Aeris). */
export const splitBatch = async (
  id: string,
  input: SplitBatchBody
): Promise<ProductionBatchType> =>
  BatchResponse.parse(
    await request(`${BASE}/orders/${id}/batches`, {
      method: 'POST',
      body: SplitBatchRequest.parse(input),
    })
  ).batch

/** Troca a etapa de uma leva separada inteira (F230). */
export const moveBatch = async (
  id: string,
  batchId: string,
  input: MoveStageBody
): Promise<ProductionBatchType> => {
  const { batch } = BatchResponse.parse(
    await request(`${BASE}/orders/${id}/batches/${batchId}/stage`, {
      method: 'POST',
      body: MoveStageRequest.parse(input),
    })
  )
  track('pedido_etapa_alterada', { de: input.from, para: input.to, leva: true, forcado: input.force ?? false })
  return batch
}

// ---------------------------------------------------------------------------
// As costureiras (F231 do Aeris)
// ---------------------------------------------------------------------------

export const fetchSeamstresses = async (
  status: 'active' | 'archived' | undefined,
  signal?: AbortSignal
): Promise<SeamstressSummaryType[]> =>
  SeamstressListResponse.parse(
    await request(`${BASE}/seamstresses${qs({ status })}`, { signal })
  ).seamstresses

export const createSeamstress = async (
  input: CreateSeamstressBody
): Promise<SeamstressSummaryType> =>
  SeamstressResponse.parse(
    await request(`${BASE}/seamstresses`, {
      method: 'POST',
      body: CreateSeamstressRequest.parse(input),
    })
  ).seamstress

export const updateSeamstress = async (
  id: string,
  input: UpdateSeamstressBody
): Promise<SeamstressSummaryType> =>
  SeamstressResponse.parse(
    await request(`${BASE}/seamstresses/${id}`, {
      method: 'PUT',
      body: UpdateSeamstressRequest.parse(input),
    })
  ).seamstress

export const fetchSeamstressJobs = async (
  id: string,
  statuses: string | undefined,
  signal?: AbortSignal
): Promise<SewingJobSummaryType[]> =>
  SewingJobListResponse.parse(
    await request(`${BASE}/seamstresses/${id}/jobs${qs({ statuses })}`, {
      signal,
    })
  ).jobs

export const fetchOrderSewing = async (
  orderId: string,
  signal?: AbortSignal
): Promise<SewingJobSummaryType[]> =>
  SewingJobListResponse.parse(
    await request(`${BASE}/orders/${orderId}/sewing`, { signal })
  ).jobs

export const createSewingJob = async (
  orderId: string,
  input: CreateSewingJobBody
): Promise<SewingJobSummaryType> =>
  SewingJobResponse.parse(
    await request(`${BASE}/orders/${orderId}/sewing`, {
      method: 'POST',
      body: CreateSewingJobRequest.parse(input),
    })
  ).job

export const updateSewingJob = async (
  id: string,
  input: UpdateSewingJobBody
): Promise<SewingJobSummaryType> =>
  SewingJobResponse.parse(
    await request(`${BASE}/sewing/${id}`, {
      method: 'PATCH',
      body: UpdateSewingJobRequest.parse(input),
    })
  ).job

/** Costura entregue: da terceirizada nasce a conta a pagar no prazo dela. */
export const deliverSewingJob = async (
  id: string,
  input: DeliverSewingJobBody
): Promise<SewingJobSummaryType> =>
  SewingJobResponse.parse(
    await request(`${BASE}/sewing/${id}/deliver`, {
      method: 'POST',
      body: DeliverSewingJobRequest.parse(input),
    })
  ).job

export const cancelSewingJob = async (
  id: string,
  version: number
): Promise<SewingJobSummaryType> =>
  SewingJobResponse.parse(
    await request(`${BASE}/sewing/${id}/cancel`, {
      method: 'POST',
      body: CancelSewingJobRequest.parse({ version }),
    })
  ).job

// ---------------------------------------------------------------------------
// O setor e a grade (F239 do Aeris)
// ---------------------------------------------------------------------------

export const fetchSector = async (
  sector: string,
  signal?: AbortSignal
): Promise<SectorResponseType> =>
  SectorResponse.parse(await request(`${BASE}/sectors/${sector}`, { signal }))

export const setSectorDone = async (
  orderId: string,
  sector: string,
  input: SetSectorDoneBody
): Promise<void> => {
  await request(`${BASE}/orders/${orderId}/sectors/${sector}/done`, {
    method: 'PUT',
    body: SetSectorDoneRequest.parse(input),
  })
}

export const sendSector = async (
  orderId: string,
  sector: string,
  input: SendSectorBody
): Promise<SendSectorResponseType> =>
  SendSectorResponse.parse(
    await request(`${BASE}/orders/${orderId}/sectors/${sector}/send`, {
      method: 'POST',
      body: SendSectorRequest.parse(input),
    })
  )

// ---------------------------------------------------------------------------
// A produção por setor, a baixa do dia e a fila da impressão (F240–F242 do Aeris)
// ---------------------------------------------------------------------------

export const fetchSectorStats = async (
  query: { from: string; to: string; group: 'day' | 'week' | 'month' },
  signal?: AbortSignal
): Promise<SectorStatsResponseType> =>
  SectorStatsResponse.parse(
    await request(`${BASE}/stats/sectors${qs(query)}`, { signal })
  )

export const fetchMaterialRates = async (
  signal?: AbortSignal
): Promise<MaterialRateType[]> =>
  MaterialRatesResponse.parse(
    await request(`${BASE}/materials/rates`, { signal })
  ).rates

export const saveMaterialRates = async (
  input: SaveMaterialRatesBody
): Promise<MaterialRateType[]> =>
  MaterialRatesResponse.parse(
    await request(`${BASE}/materials/rates`, {
      method: 'PUT',
      body: SaveMaterialRatesRequest.parse(input),
    })
  ).rates

export const fetchDayCloses = async (
  signal?: AbortSignal
): Promise<DayCloseType[]> =>
  DayCloseListResponse.parse(await request(`${BASE}/day-closes`, { signal }))
    .closes

export const createDayClose = async (
  input: DayCloseBody
): Promise<DayCloseType> =>
  DayCloseResponse.parse(
    await request(`${BASE}/day-closes`, {
      method: 'POST',
      body: DayCloseRequest.parse(input),
    })
  ).close

export const setPrintQueue = async (
  input: SetPrintQueueBody
): Promise<void> => {
  await request(`${BASE}/print-queue`, {
    method: 'PUT',
    body: SetPrintQueueRequest.parse(input),
  })
}

// ---------------------------------------------------------------------------
// As ocorrências (F234 do Aeris)
// ---------------------------------------------------------------------------

export const fetchOrderIncidents = async (
  orderId: string,
  signal?: AbortSignal
): Promise<IncidentSummaryType[]> =>
  IncidentListResponse.parse(
    await request(`${BASE}/orders/${orderId}/incidents`, { signal })
  ).incidents

export const fetchIncidents = async (
  query: { statuses?: string; sectors?: string },
  signal?: AbortSignal
): Promise<IncidentSummaryType[]> =>
  IncidentListResponse.parse(
    await request(`${BASE}/incidents${qs(query)}`, { signal })
  ).incidents

export const createIncident = async (
  orderId: string,
  input: CreateIncidentBody
): Promise<IncidentSummaryType> =>
  IncidentResponse.parse(
    await request(`${BASE}/orders/${orderId}/incidents`, {
      method: 'POST',
      body: CreateIncidentRequest.parse(input),
    })
  ).incident

export const resolveIncident = async (
  id: string,
  version: number,
  resolution: string | null
): Promise<IncidentSummaryType> =>
  IncidentResponse.parse(
    await request(`${BASE}/incidents/${id}/resolve`, {
      method: 'POST',
      body: ResolveIncidentRequest.parse({ version, resolution }),
    })
  ).incident

// ---------------------------------------------------------------------------
// O link do cliente (F232 do Aeris)
// ---------------------------------------------------------------------------

/** A página pública: sem login, só o token. */
export const fetchPublicIntake = async (
  token: string,
  signal?: AbortSignal
): Promise<PublicIntakeResponseType> =>
  PublicIntakeResponse.parse(
    await request(`${BASE}/public/intakes/${token}`, { signal })
  )

export const submitPublicIntake = async (
  token: string,
  input: IntakeSubmissionBody
) =>
  PublicIntakeSubmitResponse.parse(
    await request(`${BASE}/public/intakes/${token}`, {
      method: 'POST',
      body: IntakeSubmissionSchema.parse(input),
    })
  )

export const fetchIntakes = async (
  statuses: string | undefined,
  signal?: AbortSignal,
  /** Só os links feitos de dentro deste pedido (F465 do Aeris). */
  orderId?: string
): Promise<IntakeSummaryType[]> =>
  IntakeListResponse.parse(
    await request(`${BASE}/intakes${qs({ statuses, orderId })}`, { signal })
  ).intakes

export const fetchIntake = async (
  id: string,
  signal?: AbortSignal
): Promise<IntakeDetailResponseType> =>
  IntakeDetailResponse.parse(await request(`${BASE}/intakes/${id}`, { signal }))

export const createIntake = async (
  input: CreateIntakeBody
): Promise<IntakeSummaryType> =>
  IntakeResponse.parse(
    await request(`${BASE}/intakes`, {
      method: 'POST',
      body: CreateIntakeRequest.parse(input),
    })
  ).intake

export const cancelIntake = async (
  id: string,
  version: number
): Promise<IntakeSummaryType> =>
  IntakeResponse.parse(
    await request(`${BASE}/intakes/${id}/cancel`, {
      method: 'POST',
      body: IntakeVersionRequest.parse({ version }),
    })
  ).intake

/** Reabre o link enviado para o cliente editar, antes de virar pedido. */
export const reopenIntake = async (
  id: string,
  version: number
): Promise<IntakeSummaryType> =>
  IntakeResponse.parse(
    await request(`${BASE}/intakes/${id}/reopen`, {
      method: 'POST',
      body: ReopenIntakeRequest.parse({ version }),
    })
  ).intake

/** A conferência vira pedido: o cadastro do cliente novo, o pedido e a ficha. */
export const convertIntake = async (id: string, version: number) =>
  ConvertIntakeResponse.parse(
    await request(`${BASE}/intakes/${id}/convert`, {
      method: 'POST',
      body: IntakeVersionRequest.parse({ version }),
    })
  )

/** Os orçamentos da loja, do mais novo para o mais velho. */
export const fetchQuotes = async (
  signal?: AbortSignal
): Promise<QuoteSummaryType[]> =>
  QuoteListResponse.parse(await request(`${BASE}/quotes`, { signal })).quotes

export const fetchQuote = async (
  id: string,
  signal?: AbortSignal
): Promise<QuoteSummaryType> =>
  QuoteResponse.parse(await request(`${BASE}/quotes/${id}`, { signal })).quote

export const createQuote = async (
  input: CreateQuoteBody
): Promise<QuoteSummaryType> =>
  QuoteResponse.parse(
    await request(`${BASE}/quotes`, {
      method: 'POST',
      body: CreateQuoteRequest.parse(input),
    })
  ).quote

export const updateQuote = async (
  id: string,
  input: UpdateQuoteBody
): Promise<QuoteSummaryType> =>
  QuoteResponse.parse(
    await request(`${BASE}/quotes/${id}`, {
      method: 'PUT',
      body: UpdateQuoteRequest.parse(input),
    })
  ).quote

/** Some da lista, e o número não volta a ser usado. */
/** O orçamento virou este pedido (F465 do Aeris). */
export const linkQuoteOrder = async (
  id: string,
  input: LinkQuoteOrderBody
): Promise<QuoteSummaryType> =>
  QuoteResponse.parse(
    await request(`${BASE}/quotes/${id}/order`, {
      method: 'PUT',
      body: LinkQuoteOrderRequest.parse(input),
    })
  ).quote

export const archiveQuote = async (id: string): Promise<void> => {
  await request(`${BASE}/quotes/${id}`, { method: 'DELETE' })
}

/** Os pedidos do cliente, abertos e entregues, do mais novo para o mais velho (F229). */
export const fetchCustomerHistory = async (
  partyId: string,
  signal?: AbortSignal
): Promise<ProductionOrderSummaryType[]> =>
  CustomerProductionHistoryResponse.parse(
    await request(`${BASE}/customers/${partyId}/orders`, { signal })
  ).orders

export const saveArt = async (
  id: string,
  input: SaveArtBody
): Promise<SaveArtResponseType> =>
  SaveArtResponse.parse(
    await request(`${BASE}/orders/${id}/art`, {
      method: 'PUT',
      body: SaveArtRequest.parse(input),
    })
  )

/**
 * Um clique numa marca da Planilha — PDF de impressão, mockup ou evento
 * (F463 do Aeris). Só muda a que vier; sem versão.
 */
export const saveOrderMarks = async (
  id: string,
  input: SaveOrderMarksBody
): Promise<OrderMarksResponseType> =>
  OrderMarksResponse.parse(
    await request(`${BASE}/orders/${id}/marks`, {
      method: 'PUT',
      body: SaveOrderMarksRequest.parse(input),
    })
  )

/** O designer escolhido no atendimento (F304); nulo tira. */
export const assignDesigner = async (
  id: string,
  designerUserId: string | null
): Promise<number> =>
  AssignDesignerResponse.parse(
    await request(`${BASE}/orders/${id}/designer`, {
      method: 'PUT',
      body: AssignDesignerRequest.parse({ designerUserId }),
    })
  ).artVersion

export const replacePrinters = async (
  id: string,
  printerIds: string[]
): Promise<void> => {
  await request(`${BASE}/orders/${id}/printers`, {
    method: 'PUT',
    body: ReplacePrintersRequest.parse({ printerIds }),
  })
}

export const addComment = async (
  id: string,
  input: AddCommentBody
): Promise<ProductionTimelineEntryType> =>
  ProductionTimelineEntrySchema.parse(
    await request(`${BASE}/orders/${id}/comments`, {
      method: 'POST',
      body: AddCommentRequest.parse(input),
    })
  )

export const repeatOrder = async (
  id: string,
  input: RepeatProductionOrderBody
): Promise<RepeatProductionOrderResponseType> =>
  RepeatProductionOrderResponse.parse(
    await request(`${BASE}/orders/${id}/repeat`, {
      method: 'POST',
      body: RepeatProductionOrderRequest.parse(input),
    })
  )

export const uploadAttachment = async (
  id: string,
  file: File
): Promise<ProductionAttachmentSummaryType[]> => {
  const form = new FormData()
  form.append('file', file)
  return z.array(ProductionAttachmentSummary).parse(
    await request(`${BASE}/orders/${id}/attachments`, {
      method: 'POST',
      body: form,
    })
  )
}

export const deleteAttachment = async (
  id: string,
  attachmentId: string
): Promise<void> => {
  await request(`${BASE}/orders/${id}/attachments/${attachmentId}`, {
    method: 'DELETE',
  })
}

export const fetchPrinters = async (
  status?: 'active' | 'archived',
  signal?: AbortSignal
): Promise<UniformPrinterSummaryType[]> =>
  UniformPrinterListResponse.parse(
    await request(`${BASE}/printers${qs({ status })}`, { signal })
  ).printers

export const createPrinter = async (
  name: string
): Promise<UniformPrinterSummaryType> =>
  UniformPrinterSummary.parse(
    await request(`${BASE}/printers`, { method: 'POST', body: { name } })
  )

export const updatePrinter = async (
  id: string,
  input: { name?: string; status?: 'active' | 'archived'; version: number }
): Promise<UniformPrinterSummaryType> =>
  UniformPrinterSummary.parse(
    await request(`${BASE}/printers/${id}`, { method: 'PATCH', body: input })
  )

export const fetchViewer = async (
  signal?: AbortSignal
): Promise<UniformViewerResponseType> =>
  UniformViewerResponse.parse(await request(`${BASE}/me`, { signal }))

export const fetchMembers = async (
  signal?: AbortSignal
): Promise<UniformMemberSummaryType[]> =>
  UniformMemberListResponse.parse(await request(`${BASE}/members`, { signal }))
    .members

export const replaceMemberFunctions = async (
  userId: string,
  functions: ('atendimento' | 'arte' | 'producao')[]
): Promise<void> => {
  await request(`${BASE}/members/${userId}/functions`, {
    method: 'PUT',
    body: { functions },
  })
}

export const setMemberClientLink = async (userId: string, enabled: boolean): Promise<void> => {
  await request(`${BASE}/members/${userId}/client-link`, {
    method: 'PUT',
    body: { enabled },
  })
}

// ---------------------------------------------------------------------------
// A tabela da loja: o tecido, o descontinuado e as cobranças (F258 do Aeris)
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// A tabela de medidas (F259 do Aeris)
// ---------------------------------------------------------------------------

export const fetchSizeCharts = async (
  signal?: AbortSignal
): Promise<SizeChartType[]> =>
  SizeChartListResponse.parse(await request(`${BASE}/size-charts`, { signal }))
    .charts

export const createSizeChart = async (
  input: CreateSizeChartBody
): Promise<SizeChartType> =>
  SizeChartResponse.parse(
    await request(`${BASE}/size-charts`, {
      method: 'POST',
      body: CreateSizeChartRequest.parse(input),
    })
  ).chart

export const updateSizeChart = async (
  id: string,
  input: UpdateSizeChartBody
): Promise<SizeChartType> =>
  SizeChartResponse.parse(
    await request(`${BASE}/size-charts/${id}`, {
      method: 'PUT',
      body: UpdateSizeChartRequest.parse(input),
    })
  ).chart

export const deleteSizeChart = async (
  id: string,
  version: number
): Promise<void> => {
  await request(`${BASE}/size-charts/${id}${qs({ version })}`, {
    method: 'DELETE',
  })
}

/** O diário da ficha (F279): do mais novo para o mais velho. Só quem gerencia lê. */
export const fetchClientEvents = async (
  query: { orderId?: string; userId?: string; kinds?: string; from?: string; limit?: number },
  signal?: AbortSignal
): Promise<ClientEventSummaryType[]> =>
  ClientEventListResponse.parse(await request(`${BASE}/client-events${qs(query)}`, { signal })).events

// ---------------------------------------------------------------------------
// O link de aprovação da arte (F466 do Aeris)
// ---------------------------------------------------------------------------

export const fetchArtApprovals = async (
  orderId: string,
  signal?: AbortSignal
): Promise<ArtApprovalSummaryType[]> =>
  ArtApprovalListResponse.parse(
    await request(`${BASE}/orders/${orderId}/art-approvals`, { signal })
  ).approvals

export const createArtApproval = async (
  orderId: string,
  input: CreateArtApprovalBody
): Promise<ArtApprovalSummaryType> =>
  ArtApprovalResponse.parse(
    await request(`${BASE}/orders/${orderId}/art-approvals`, {
      method: 'POST',
      body: CreateArtApprovalRequest.parse(input),
    })
  ).approval

export const cancelArtApproval = async (id: string): Promise<ArtApprovalSummaryType> =>
  ArtApprovalResponse.parse(
    await request(`${BASE}/art-approvals/${id}/cancel`, { method: 'POST' })
  ).approval

export const fetchPublicArtApproval = async (
  token: string,
  signal?: AbortSignal
): Promise<PublicArtApprovalResponseType> =>
  PublicArtApprovalResponse.parse(
    await request(`${BASE}/public/art-approvals/${token}`, { signal })
  )

export const answerArtApproval = async (
  token: string,
  input: AnswerArtApprovalBody
): Promise<PublicArtApprovalResponseType> =>
  PublicArtApprovalResponse.parse(
    await request(`${BASE}/public/art-approvals/${token}`, {
      method: 'POST',
      body: AnswerArtApprovalRequest.parse(input),
    })
  )

/**
 * A atividade da equipe (F467 do Aeris): tudo que cada pessoa fez, do mais
 * novo para o mais velho. `before` pede a página seguinte.
 */
export const fetchTeamActivity = async (
  query: { userId?: string; orderId?: string; actions?: string; from?: string; to?: string; before?: string; limit?: number },
  signal?: AbortSignal
): Promise<TeamActivityEventType[]> =>
  TeamActivityResponse.parse(await request(`${BASE}/activity${qs(query)}`, { signal })).events

/** Quanto cada pessoa fez entre dois dias (AAAA-MM-DD, inclusive). */
export const fetchTeamActivitySummary = async (
  query: { from: string; to: string },
  signal?: AbortSignal
): Promise<TeamActivitySummaryResponseType> =>
  TeamActivitySummaryResponse.parse(await request(`${BASE}/activity/summary${qs(query)}`, { signal }))
