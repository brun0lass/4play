import { z } from 'zod'

import { SearchModeSchema } from './search-mode.ts'

/**
 * As preferências de quem usa — F127.
 *
 * O servidor não guarda JSON livre: só as chaves daqui, cada uma com o formato
 * dela, validado na gravação e de novo na leitura. Uma chave nova é uma linha
 * nesta lista e um schema — nunca "qualquer coisa que a tela mandar".
 */

/**
 * As colunas que a lista de Produtos sabe mostrar.
 *
 * Os ids moram no contrato, e não só na tela, porque o servidor recusa id
 * desconhecido: sem isto, uma coluna renomeada na tela deixaria preferências
 * gravadas apontando para o nada, e a lista abriria sem as colunas da pessoa.
 */
export const PRODUCT_COLUMN_IDS = [
  'photo',
  'sku',
  'name',
  'brand',
  // F163: a família da peça — tela, bateria.
  'category',
  'unit',
  'gtin',
  'ncm',
  // F141
  'supplierReference',
  'location',
  'price',
  'cost',
  'margin',
  'stock',
  'available',
  /** Quanto vendeu nas 8 semanas e em 30 dias, e até quando o estoque dá (F493). */
  'sales',
  'lastPurchaseAt',
  'priceChangedAt',
  'condition',
  'warranty',
  'weight',
  'status',
  'createdAt',
  'updatedAt',
] as const

export type ProductColumnId = (typeof PRODUCT_COLUMN_IDS)[number]

/** As colunas que a lista de Clientes sabe mostrar. */
export const PARTY_COLUMN_IDS = [
  'code',
  'name',
  'document',
  'roles',
  'kind',
  'phone',
  'email',
  /** Rua, número e bairro do endereço principal (pedido de 19/10). */
  'address',
  'city',
  'creditLimit',
  'voucherBalance',
  /** O fiado em aberto, e se já venceu (F489). */
  'receivable',
  'salesperson',
  /** O vendedor do cliente — a carteira (F210). */
  'portfolio',
  'createdAt',
  'lastPurchaseAt',
  'stateRegistration',
  'status',
] as const

export type PartyColumnId = (typeof PARTY_COLUMN_IDS)[number]

/**
 * As colunas que a lista de Estoque sabe mostrar — F167.
 *
 * `sku`, `name`, `onHand`, `reserved`, `available` e `updatedAt` são as de
 * sempre; as outras nasceram quando o catálogo passou de cinco mil peças e a
 * loja precisou ver a barra da etiqueta e o dinheiro ao lado do saldo.
 */
export const STOCK_COLUMN_IDS = [
  'sku',
  'gtin',
  'name',
  'brand',
  'supplierReference',
  'category',
  'unit',
  'onHand',
  'reserved',
  'available',
  'cost',
  'price',
  'margin',
  'costValue',
  'saleValue',
  'updatedAt',
  /** A venda das 8 semanas e dos 30 dias (F525). */
  'sales',
] as const

export type StockColumnId = (typeof STOCK_COLUMN_IDS)[number]

/**
 * As colunas que a fila de produção sabe mostrar — F170.
 *
 * Na ordem da planilha "FILA DE PRODUÇÃO" da 4Play, que é a ordem em que a
 * loja lê um pedido: quem é, quem desenha, quando sai, do que é feito, quanto
 * vale, em qual máquina, o que falta e em que pé está.
 */
export const PRODUCTION_COLUMN_IDS = [
  'number',
  'customer',
  'city',
  'designer',
  'dispatchDate',
  'fabric',
  'personalized',
  'pieces',
  'total',
  'paymentMark',
  'ticket',
  'salesperson',
  'printers',
  'artReady',
  'productionFileReady',
  'gradeChecked',
  'logistics',
  'event',
  'notes',
  'artStatus',
  'stage',
] as const

export type ProductionColumnId = (typeof PRODUCTION_COLUMN_IDS)[number]

/**
 * As colunas da lista de Orçamentos, na ordem de quem usa (27/11).
 *
 * O dono: "tem que conseguir mudar a ordem das colunas, arrastar". O caixa
 * quer o Total colado no nome; a vendedora, a Situação. A caixa de marcar e os
 * botões ficam sempre nas pontas e não entram aqui.
 */
export const ORCAMENTO_COLUMN_IDS = [
  'number',
  'customer',
  'total',
  'payment',
  'situation',
  'salesperson',
  'age',
] as const

export type OrcamentoColumnId = (typeof ORCAMENTO_COLUMN_IDS)[number]

/**
 * Onde a busca procura o texto, por tela — F167.
 *
 * Preferência de pessoa e não da loja, como as colunas: o balconista procura
 * pelo começo do nome, quem confere nota procura pelo pedaço do meio. Guardada
 * no servidor pela mesma razão das colunas — vale em qualquer computador em
 * que ela entrar, inclusive no desktop da loja.
 */
const searchMode = SearchModeSchema

const visibleColumns = <const T extends readonly [string, ...string[]]>(
  ids: T
) =>
  z.object({
    // Ordem de quem marcou não importa aqui: a tela desenha na ordem dela.
    visible: z.array(z.enum(ids)).max(ids.length),
  })

export const PREFERENCE_SCHEMAS = {
  'table.products.columns': visibleColumns(PRODUCT_COLUMN_IDS),
  'table.parties.columns': visibleColumns(PARTY_COLUMN_IDS),
  'table.stock.columns': visibleColumns(STOCK_COLUMN_IDS),
  'table.production.columns': visibleColumns(PRODUCTION_COLUMN_IDS),
  // Tabela (a planilha) ou quadro (as etapas em colunas) — F171.
  'production.view': z.object({ view: z.enum(['table', 'board']) }),
  'search.mode': z.object({
    products: searchMode.default('anywhere'),
    stock: searchMode.default('anywhere'),
  }),
  // O último modelo de etiqueta escolhido. Nulo é "o padrão da loja".
  'labels.lastTemplateId': z.object({ templateId: z.uuid().nullable() }),
  /*
   * O nome que ESTE atendente dá ao contato no Atendimento (01/10).
   *
   * Só dele: o cadastro do cliente, o nome de perfil do WhatsApp e o que os
   * outros atendentes veem não mudam. Por contato (`communication_contact`),
   * com um teto para a preferência não crescer sem fim.
   */
  'inbox.contactNames': z.object({
    names: z
      .record(z.uuid(), z.string().trim().min(1).max(60))
      .refine((names) => Object.keys(names).length <= 2000, {
        message: 'Nomes demais guardados. Apague alguns antes.',
      }),
  }),
  /*
   * Os atalhos de mensagem DESTA vendedora no Atendimento (F297).
   *
   * O gerente da Elite, 20/10: "BOM DIA CLIENTE X" → "bom dia fulano, já
   * estamos abertos…", um clique e vai. Cada uma cria os seus; `{nome}` no
   * texto vira o primeiro nome do cliente.
   */
  'inbox.quickReplies': z.object({
    items: z
      .array(
        z.object({
          id: z.string().min(1).max(40),
          title: z.string().trim().min(1).max(40),
          text: z.string().trim().min(1).max(1000),
        })
      )
      .max(30),
  }),
  /*
   * As telas fixadas no menu lateral DESTA pessoa, na ordem dela (F471).
   *
   * Auditoria de 26/11: Financeiro, Cobranças, Relatórios e Preços tiveram de
   * 0 a 3 sessões em três dias, e o menu mostrava tudo igual para todo mundo.
   * Cada um fixa o que usa; o resto mora em "Mais telas". Ids de módulo como
   * texto: a lista de telas é do front, e uma tela que deixar de existir só é
   * ignorada na hora de desenhar.
   */
  'sidebar.pinned': z.object({
    modules: z.array(z.string().min(1).max(60)).max(60),
  }),
  /*
   * Orçamentos em lista ou em quadro (F472), por pessoa: o dono aprovou "deixa
   * os 2 layouts" (26/11). O caixa lê melhor a lista; quem olha a loja inteira,
   * o quadro com as etapas em colunas.
   */
  'orcamentos.view': z.object({ view: z.enum(['lista', 'quadro']) }),
  // A ordem das colunas da lista de Orçamentos, arrastadas pelo cabeçalho.
  'orcamentos.columns': z.object({
    order: z
      .array(z.enum(ORCAMENTO_COLUMN_IDS))
      .max(ORCAMENTO_COLUMN_IDS.length),
  }),
} as const

export const PREFERENCE_KEYS = [
  'table.products.columns',
  'table.parties.columns',
  'table.stock.columns',
  'table.production.columns',
  'production.view',
  'search.mode',
  'labels.lastTemplateId',
  'inbox.contactNames',
  'inbox.quickReplies',
  'sidebar.pinned',
  'orcamentos.view',
  'orcamentos.columns',
] as const satisfies readonly (keyof typeof PREFERENCE_SCHEMAS)[]

export const PreferenceKeySchema = z.enum(PREFERENCE_KEYS)
export type PreferenceKey = z.infer<typeof PreferenceKeySchema>

export type PreferenceValue<K extends PreferenceKey> = z.infer<
  (typeof PREFERENCE_SCHEMAS)[K]
>

export const PreferenceSummary = z.object({
  key: PreferenceKeySchema,
  value: z.record(z.string(), z.unknown()),
  version: z.number().int().min(1),
  updatedAt: z.string(),
})
export type PreferenceSummaryType = z.infer<typeof PreferenceSummary>

export const PreferenceList = z.object({
  preferences: z.array(PreferenceSummary),
})
export type PreferenceListType = z.infer<typeof PreferenceList>

export const SetPreferenceRequest = z.object({
  value: z.record(z.string(), z.unknown()),
  /** A versão lida. `0` é "ainda não existe": a primeira gravação. */
  version: z.number().int().min(0),
})
export type SetPreferenceRequestType = z.infer<typeof SetPreferenceRequest>
