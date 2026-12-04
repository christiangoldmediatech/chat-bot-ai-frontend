import { DateTime } from 'luxon'

import { DEFAULT_BUSINESS_TIMEZONE, formatBusinessDate } from '~/utils/business-date'

export type AccountingTab = 'summary' | 'incomes' | 'invoices' | 'expenses'
export type AccountingRecordStatus = 'ACTIVE' | 'VOIDED'
export type IncomeSource = 'SUBSCRIPTION' | 'ONE_OFF'
export type OneOffIncomeCategory = 'MARKETING' | 'WEB_DEVELOPMENT' | 'SETUP' | 'CONSULTING' | 'OTHER'
export type ExpenseCategory =
  | 'INFRASTRUCTURE'
  | 'AI_MODELS'
  | 'WHATSAPP_META'
  | 'TOOLS'
  | 'PAYROLL'
  | 'TAXES'
  | 'MARKETING'
  | 'OTHER'

export const ACCOUNTING_TABS: AccountingTab[] = ['summary', 'incomes', 'invoices', 'expenses']
export const ONE_OFF_INCOME_CATEGORIES: OneOffIncomeCategory[] = [
  'MARKETING',
  'WEB_DEVELOPMENT',
  'SETUP',
  'CONSULTING',
  'OTHER',
]
export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'INFRASTRUCTURE',
  'AI_MODELS',
  'WHATSAPP_META',
  'TOOLS',
  'PAYROLL',
  'TAXES',
  'MARKETING',
  'OTHER',
]
export const ACCOUNTING_DEFAULT_CURRENCY = 'USD'
export const ACCOUNTING_PAGE_SIZE = 50
export const ACCOUNTING_MAX_PAGE_SIZE = 200
export const ACCOUNTING_MAX_FILE_BYTES = 10 * 1024 * 1024
export const ACCOUNTING_FILE_ACCEPT = 'application/pdf,image/jpeg,image/png,image/webp'
export const ACCOUNTING_XML_ACCEPT = '.xml,text/xml,application/xml'
export const ACCOUNTING_AMOUNT_PATTERN = '\\d{1,8}(\\.\\d{1,2})?'
export const ACCOUNTING_CURRENCY_PATTERN = '[A-Za-z]{3}'

const MAX_UNINVOICED_PAGES = 25

export interface AccountingCompanyOption {
  id: string
  name: string
  excludedFromAccounting?: boolean
}

export interface CurrencyTotal {
  currency: string
  total: string
  count: number
}

export interface IncomeInvoiceRef {
  id: string
  number: string
}

export interface IncomeItem {
  id: string
  source: IncomeSource
  tenantId: string | null
  customerName: string
  concept: string | null
  category: OneOffIncomeCategory | null
  plan: string | null
  monthsCovered: number | null
  amount: string
  currency: string
  date: string
  note: string | null
  invoice: IncomeInvoiceRef | null
  receiptUrl: string | null
  status: string
}

export interface PaginatedIncomes {
  items: IncomeItem[]
  total: number
  page: number
  limit: number
  totals: CurrencyTotal[]
}

export interface InvoiceItem {
  id: string
  tenantId: string | null
  customerName: string
  number: string
  issuedAt: string
  currency: string
  total: string
  note: string | null
  fileName: string
  fileMimeType: string
  fileUrl: string
  xmlFileName: string | null
  xmlUrl: string | null
  status: AccountingRecordStatus
  voidedAt: string | null
  voidReason: string | null
  incomes: IncomeItem[]
  createdAt: string
}

export interface PaginatedInvoices {
  items: InvoiceItem[]
  total: number
  page: number
  limit: number
}

export interface ExpenseItem {
  id: string
  tenantId: string | null
  tenantName: string | null
  category: ExpenseCategory
  vendor: string | null
  description: string
  amount: string
  currency: string
  incurredAt: string
  note: string | null
  receiptUrl: string | null
  receiptFileName: string | null
  receiptMimeType: string | null
  status: AccountingRecordStatus
  voidedAt: string | null
  createdAt: string
}

export interface PaginatedExpenses {
  items: ExpenseItem[]
  total: number
  page: number
  limit: number
  totals: CurrencyTotal[]
}

export interface AccountingMonth {
  month: string
  subscriptionIncome: string
  oneOffIncome: string
  income: string
  expenses: string
  net: string
}

export interface AccountingYear {
  year: string
  subscriptionIncome: string
  oneOffIncome: string
  income: string
  expenses: string
  net: string
}

export interface AccountingCategoryTotal {
  category: string
  total: string
}

export interface AccountingCurrencySummary {
  currency: string
  income: string
  expenses: string
  net: string
  uninvoicedIncome: string
  uninvoicedCount: number
  months: AccountingMonth[]
  years?: AccountingYear[]
  expensesByCategory: AccountingCategoryTotal[]
}

export interface AccountingSummary {
  currencies: AccountingCurrencySummary[]
}

export interface AccountingRangeQuery {
  tenantId?: string
  dateFrom?: string
  dateTo?: string
  page?: number
  limit?: number
}

export interface IncomesQuery extends AccountingRangeQuery {
  invoiced?: boolean
  source?: IncomeSource | ''
}

export interface InvoicesQuery extends AccountingRangeQuery {
  status?: AccountingRecordStatus | ''
}

export interface ExpensesQuery extends AccountingRangeQuery {
  category?: ExpenseCategory | ''
  includeVoided?: boolean
}

export interface OneOffIncomeInput {
  tenantId?: string
  customerName?: string
  category: OneOffIncomeCategory
  concept: string
  amount: string
  currency: string
  receivedAt: string
  note: string
}

export interface ExpenseInput {
  tenantId?: string
  category: ExpenseCategory
  vendor: string
  description: string
  amount: string
  currency: string
  incurredAt: string
  note: string
}

export interface InvoiceInput {
  number: string
  issuedAt: string
  note: string
}

export interface InvoiceIncomeSelection {
  paymentIds: string[]
  oneOffIncomeIds: string[]
}

type QueryValue = string | number | boolean | undefined

function cleanQuery(query: Record<string, QueryValue>): Record<string, string | number | boolean> {
  const cleaned: Record<string, string | number | boolean> = {}
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === '') continue
    cleaned[key] = value
  }
  return cleaned
}

function appendFields(form: FormData, fields: Record<string, string | undefined>): void {
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined) form.append(key, value)
  }
}

function appendSelection(form: FormData, selection: InvoiceIncomeSelection): void {
  if (selection.paymentIds.length > 0) form.append('paymentIds', selection.paymentIds.join(','))
  if (selection.oneOffIncomeIds.length > 0) form.append('oneOffIncomeIds', selection.oneOffIncomeIds.join(','))
}

export function splitIncomeSelection(incomes: IncomeItem[]): InvoiceIncomeSelection {
  return {
    paymentIds: incomes.filter(income => income.source === 'SUBSCRIPTION').map(income => income.id),
    oneOffIncomeIds: incomes.filter(income => income.source === 'ONE_OFF').map(income => income.id),
  }
}

export function accountingCustomerKey(row: { tenantId: string | null, customerName: string }): string {
  return row.tenantId !== null
    ? `tenant:${row.tenantId}`
    : `name:${row.customerName.trim().toLowerCase()}`
}

export function moneyToCents(amount: string): number {
  const negative = amount.trim().startsWith('-')
  const [whole = '0', fraction = ''] = amount.trim().replace('-', '').split('.')
  const cents = Number.parseInt(whole || '0', 10) * 100 + Number.parseInt(fraction.padEnd(2, '0').slice(0, 2) || '0', 10)
  if (!Number.isFinite(cents)) return 0
  return negative ? -cents : cents
}

export function centsToMoney(cents: number): string {
  const sign = cents < 0 ? '-' : ''
  const absolute = Math.abs(cents)
  return `${sign}${Math.floor(absolute / 100)}.${String(absolute % 100).padStart(2, '0')}`
}

export function sumMoney(amounts: string[]): string {
  return centsToMoney(amounts.reduce((sum, amount) => sum + moneyToCents(amount), 0))
}

export function formatMoney(amount: string, currency: string): string {
  return `${amount} ${currency}`
}

export function isNegativeMoney(amount: string): boolean {
  return amount.trim().startsWith('-')
}

export function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return ''
  const parsed = DateTime.fromISO(iso).setZone(DEFAULT_BUSINESS_TIMEZONE)
  return parsed.isValid ? parsed.toISODate() ?? '' : ''
}

export function todayDateInputValue(): string {
  return DateTime.now().setZone(DEFAULT_BUSINESS_TIMEZONE).toISODate() ?? ''
}

export interface AccountingDateRange {
  dateFrom: string
  dateTo: string
}

export type AccountingRangePreset = 'thisYear' | 'last12Months' | 'allTime'

export const ACCOUNTING_RANGE_PRESETS: AccountingRangePreset[] = ['thisYear', 'last12Months', 'allTime']

export function accountingPresetRange(preset: AccountingRangePreset): AccountingDateRange {
  const now = DateTime.now().setZone(DEFAULT_BUSINESS_TIMEZONE)
  if (preset === 'thisYear') {
    return {
      dateFrom: now.startOf('year').toISODate() ?? '',
      dateTo: now.endOf('year').toISODate() ?? '',
    }
  }
  if (preset === 'last12Months') {
    return {
      dateFrom: now.minus({ months: 11 }).startOf('month').toISODate() ?? '',
      dateTo: now.toISODate() ?? '',
    }
  }
  return { dateFrom: '', dateTo: '' }
}

export function useAccountingFormat() {
  const { t, locale } = useI18n()

  function date(iso: string | null | undefined): string {
    return formatBusinessDate(iso, DEFAULT_BUSINESS_TIMEZONE, locale.value)
  }

  function month(value: string): string {
    const parsed = DateTime.fromFormat(value, 'yyyy-MM').setLocale(locale.value)
    return parsed.isValid ? parsed.toFormat('LLLL yyyy') : value
  }

  function incomeLabel(income: IncomeItem): string {
    if (income.source === 'ONE_OFF') return income.concept ?? ''
    const months = income.monthsCovered ?? 1
    const base = months === 1
      ? t('superadmin.accounting.incomes.subscriptionOne')
      : t('superadmin.accounting.incomes.subscriptionMany', { count: months })
    return income.plan ? `${base} · ${income.plan}` : base
  }

  function incomeDetail(income: IncomeItem): string {
    if (income.source === 'ONE_OFF' && income.category) {
      return t(`superadmin.accounting.incomeCategory.${income.category}`)
    }
    return t(`superadmin.accounting.source.${income.source}`)
  }

  return { date, month, incomeLabel, incomeDetail }
}

const BASE = '/superadmin/accounting'

export function useAccounting() {
  const api = useApi()

  function incomes(query: IncomesQuery): Promise<PaginatedIncomes> {
    return api.get<PaginatedIncomes>(`${BASE}/incomes`, {
      query: cleanQuery({ ...query }),
    })
  }

  async function uninvoicedIncomes(): Promise<IncomeItem[]> {
    const collected: IncomeItem[] = []
    for (let page = 1; page <= MAX_UNINVOICED_PAGES; page += 1) {
      const result = await incomes({ invoiced: false, page, limit: ACCOUNTING_MAX_PAGE_SIZE })
      collected.push(...result.items)
      if (result.items.length === 0 || collected.length >= result.total) break
    }
    return collected
  }

  function oneOffForm(input: Partial<OneOffIncomeInput>, file: File | null): FormData {
    const form = new FormData()
    appendFields(form, {
      tenantId: input.tenantId,
      customerName: input.customerName,
      category: input.category,
      concept: input.concept,
      amount: input.amount,
      currency: input.currency,
      receivedAt: input.receivedAt,
      note: input.note,
    })
    if (file) form.append('file', file)
    return form
  }

  function expenseForm(input: Partial<ExpenseInput>, file: File | null): FormData {
    const form = new FormData()
    appendFields(form, {
      tenantId: input.tenantId,
      category: input.category,
      vendor: input.vendor,
      description: input.description,
      amount: input.amount,
      currency: input.currency,
      incurredAt: input.incurredAt,
      note: input.note,
    })
    if (file) form.append('file', file)
    return form
  }

  return {
    summary: (query: { dateFrom?: string, dateTo?: string }): Promise<AccountingSummary> =>
      api.get<AccountingSummary>(`${BASE}/summary`, { query: cleanQuery({ ...query }) }),

    incomes,
    uninvoicedIncomes,

    createOneOffIncome: (input: OneOffIncomeInput, file: File | null): Promise<IncomeItem> =>
      api.post<IncomeItem>(`${BASE}/one-off-incomes`, oneOffForm(input, file)),
    updateOneOffIncome: (
      id: string,
      input: Partial<Omit<OneOffIncomeInput, 'tenantId'>>,
      file: File | null,
    ): Promise<IncomeItem> =>
      api.patch<IncomeItem>(`${BASE}/one-off-incomes/${id}`, oneOffForm(input, file)),
    voidOneOffIncome: (id: string): Promise<IncomeItem> =>
      api.post<IncomeItem>(`${BASE}/one-off-incomes/${id}/void`),

    invoices: (query: InvoicesQuery): Promise<PaginatedInvoices> =>
      api.get<PaginatedInvoices>(`${BASE}/invoices`, { query: cleanQuery({ ...query }) }),
    createInvoice: (
      input: InvoiceInput,
      selection: InvoiceIncomeSelection,
      file: File,
      xml: File | null,
    ): Promise<InvoiceItem> => {
      const form = new FormData()
      form.append('number', input.number)
      form.append('issuedAt', input.issuedAt)
      if (input.note) form.append('note', input.note)
      appendSelection(form, selection)
      form.append('file', file)
      if (xml) form.append('xml', xml)
      return api.post<InvoiceItem>(`${BASE}/invoices`, form)
    },
    updateInvoice: (
      id: string,
      input: InvoiceInput,
      selection: InvoiceIncomeSelection | null,
      file: File | null,
      xml: File | null,
    ): Promise<InvoiceItem> => {
      const form = new FormData()
      form.append('number', input.number)
      form.append('issuedAt', input.issuedAt)
      form.append('note', input.note)
      if (selection) {
        form.append('replaceIncomes', 'true')
        appendSelection(form, selection)
      }
      if (file) form.append('file', file)
      if (xml) form.append('xml', xml)
      return api.patch<InvoiceItem>(`${BASE}/invoices/${id}`, form)
    },
    voidInvoice: (id: string, reason: string): Promise<InvoiceItem> =>
      api.post<InvoiceItem>(`${BASE}/invoices/${id}/void`, reason ? { reason } : {}),

    expenses: (query: ExpensesQuery): Promise<PaginatedExpenses> =>
      api.get<PaginatedExpenses>(`${BASE}/expenses`, {
        query: cleanQuery({ ...query, includeVoided: query.includeVoided ? true : undefined }),
      }),
    createExpense: (input: ExpenseInput, file: File | null): Promise<ExpenseItem> =>
      api.post<ExpenseItem>(`${BASE}/expenses`, expenseForm(input, file)),
    updateExpense: (
      id: string,
      input: Partial<Omit<ExpenseInput, 'tenantId'>>,
      file: File | null,
    ): Promise<ExpenseItem> =>
      api.patch<ExpenseItem>(`${BASE}/expenses/${id}`, expenseForm(input, file)),
    voidExpense: (id: string): Promise<ExpenseItem> =>
      api.post<ExpenseItem>(`${BASE}/expenses/${id}/void`),
  }
}
