import type { Client, ClientOptions, RequestOptions, GridSource, GridQuery, Resource, GridSchema, GridPage, GridRow, Placement, GridField, EditMode, Values, Predicate, Session } from './types.js'

export type * from './types.js'
export { gridPageResource, resolveGridPage } from './gridResource.ts'
export { projectAssignments } from './assignments.ts'

// The wire client has no Vue dependency. A resource maps named backend routes to HTTP.
export class ApiError extends Error {
  readonly status: number
  constructor(status: number, code: string) {
    super(code || `HTTP ${status}`)
    this.status = status
  }
}

export function createClient({ fetch: transport = globalThis.fetch, onUnauthorized, sessionEpoch,
  auth = { me: '/api/auth/me', login: '/api/auth/login', logout: '/api/auth/logout' } }: ClientOptions = {}): Client {
  async function request<T>(path: string, { method = 'GET', body, signal }: RequestOptions = {}): Promise<T> {
    if (!/^\/(?!\/)/.test(path) || path.includes('\\')) throw new Error('Expected a same-origin API path')
    const headers: Record<string, string> = { Accept: 'application/json' }
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    const started = sessionEpoch?.()
    const res = await transport(path, { method, credentials: 'same-origin', mode: 'same-origin', cache: 'no-store',
      redirect: 'error', headers, body: JSON.stringify(body), signal })
    if (!res.ok) {
      const error = await res.json().catch(() => ({}))
      if (res.status === 401 && !signal?.aborted && started === sessionEpoch?.()) onUnauthorized?.()
      throw new ApiError(res.status, error?.code || res.statusText)
    }
    return (res.status === 204 ? null : await res.json()) as T
  }
  return {
    request,
    me: signal => request<Session>(auth.me, { signal }),
    async login(credentials) {
      await request(auth.login, { method: 'POST', body: credentials })
      return request<Session>(auth.me)
    },
    logout: () => request<null>(auth.logout, { method: 'POST', body: {} })
  }
}

export function gridSource(client: Client, resource: Resource): GridSource {
  const base = resource.base || `/api/grids/${encodeURIComponent(resource.id)}`
  const routes = resource.routes || {}
  return {
    ...(resource.viewSchemas ? { viewSchema: (view: EditMode | 'detail', signal?: AbortSignal) =>
      client.request<GridSchema>(base + '/schema/view/' + view, { signal }) } : {}),
    schema: signal => client.request(base + '/schema', { signal }),
    query: (body, signal) => client.request(base + '/query', { method: 'POST', body, signal }),
    supports: name => typeof name === 'string' && Object.hasOwn(routes, name),
    call(name, { row, body, signal } = {}) {
      if (!name || !Object.hasOwn(routes, name)) throw new Error('No route binding for ' + name)
      const { method, path } = routes[name]
      if (typeof path === 'string') return client.request(path, { method, body, signal })
      if (!row) throw new Error('Missing row for ' + name)
      return client.request(path(row), { method, body, signal })
    }
  }
}

export function columns(schema: GridSchema, page: Pick<GridPage, 'columns'>): GridField[] {
  const allowed = new Set(schema.columns)
  const fields = new Map(schema.fields.filter(f => f.views.table && f.visible !== false).map(f => [f.id, f]))
  return (page.columns || schema.columns).filter(id => allowed.has(id) && fields.has(id)).map(id => fields.get(id)!)
}

export function actionsFor(schema: GridSchema, page: GridPage, row?: GridRow | null, placement: Placement = row ? 'row' : 'toolbar') {
  const available = new Map((page.actions || []).map(a => [a.id, a]))
  return (schema.actions || []).flatMap(action => {
    const current = available.get(action.id)
    if (!current || current.route !== action.route || current.placement !== action.placement) return []
    if (action.placement !== placement || (row && !schema.grid.rowActions)) return []
    const state = row ? row.actions?.[action.id] : current
    if (!state) return []
    return [{ ...action, enabled: !!(action.enabled && current.enabled && state.enabled),
      reasonKey: state.reasonKey || current.reasonKey || action.reasonKey }]
  })
}

export function formFields(schema: GridSchema, mode: EditMode, record: Values = {}) {
  return schema.fields.flatMap<GridField>(f => {
    if (f.views[mode] && !f.primary && !f.readOnly) return [{ ...f, required: f.required || f.roleRequired?.[mode] }]
    if (mode === 'update' && (f.views.detail || f.views.table) && Object.hasOwn(record, f.id)) return [{ ...f, readOnly: true }]
    return []
  })
}

export function initialDraft(fields: GridField[], record: Values = {}): Values {
  return Object.fromEntries(fields.map(f => [f.id, Object.hasOwn(record, f.id) ? record[f.id] : f.default]))
}

export function writeBody(fields: GridField[], initial: Values, draft: Values, mode: EditMode): Values {
  const pairs = []
  for (const field of fields) {
    if (field.readOnly || field.disabled || field.primary || !field.views?.[mode]) continue
    const value = draft[field.id]
    if (value === undefined || (mode === 'update' && JSON.stringify(initial[field.id]) === JSON.stringify(value))) continue
    pairs.push([field.writeKey || field.id, value])
  }
  return Object.fromEntries(pairs)
}

// Grid v1 accepts up to eight ordered sort terms.
export const maxSortFields = 8
export function nextSort(current: NonNullable<GridQuery['sort']>, field: GridField): NonNullable<GridQuery['sort']> {
  if (!field.sortable) return current
  const terms = [...current]
  const index = terms.findIndex(term => term.field === field.id)
  const directions = (['asc', 'desc'] as const).filter(direction =>
    !field.sortDirections || field.sortDirections.includes(direction))
  const next = index < 0 ? directions[0] : directions[directions.indexOf(terms[index].direction) + 1]
  if (index < 0) {
    if (!next || terms.length >= maxSortFields) return current
    terms.push({ field: field.id, direction: next })
  } else if (next) {
    terms[index] = { ...terms[index], direction: next }
  } else {
    terms.splice(index, 1)
  }
  return terms
}

export function displayValue(value: unknown): string {
  if (value == null || value === '') return '—'
  if (Array.isArray(value)) return value.map(displayValue).join(', ') || '—'
  if (typeof value === 'object') {
    const data = value as Values
    if (Array.isArray(data.items)) return displayValue(data.items) + (data.hasMore ? ' …' : '')
    return typeof data.name === 'string' ? data.name : ([data.first_name, data.last_name].filter(Boolean).join(' ') || JSON.stringify(value))
  }
  return String(value)
}

export function displayFieldValue(field: GridField, value: unknown): string {
  const label = field.relation?.assignment?.labelField
  if (!label || !value || typeof value !== 'object') return displayValue(value)
  const data = value as Values
  if (Array.isArray(data.items)) {
    const items = data.items.map(item => displayFieldValue(field, item)).join(', ') || '—'
    return items + (data.hasMore ? ' …' : '')
  }
  return typeof data[label] === 'string' ? data[label] : displayValue(value)
}

const unary = ['isNull', 'isNotNull', 'isEmpty', 'exists', 'notExists']
const lists = ['in', 'between', 'containsAny', 'containsAll', 'hasAny', 'hasAll']
export const needsValue = (op: string) => !unary.includes(op)
export const needsList = (op: string) => lists.includes(op)
export function filterExpression(field: GridField | undefined, op: string | undefined, input?: unknown,
  translate: (key: string, fallback: string) => string = (_key, fallback) => fallback): Predicate {
  if (!op || !field?.filterable || !field.filterOperators?.includes(op)) throw new Error(translate('ui.filter_unavailable', 'Choose an available filter'))
  const expr: Predicate = { field: field.id, operator: op }
  if (!needsValue(op)) return expr
  function scalar(v: unknown) {
    if (v == null || String(v).trim() === '') throw new Error(translate('ui.filter_value', 'Enter a filter value'))
    if (field?.type === 'integer' || field?.type === 'float' || field?.relation?.valueType === 'integer') {
      const n = Number(v)
      if (!Number.isFinite(n) || (field.type !== 'float' && !Number.isSafeInteger(n))) throw new Error(translate('ui.filter_number', 'Enter a valid number'))
      return n
    }
    if (field?.type === 'boolean') {
      if (!['true', 'false'].includes(String(v))) throw new Error(translate('ui.filter_boolean', 'Enter true or false'))
      return String(v) === 'true'
    }
    return v
  }
  if (needsList(op)) {
    const values = Array.isArray(input) ? input : String(input ?? '').split(',').map(v => v.trim())
    if (!values.length || (op === 'between' && values.length !== 2)) throw new Error(translate('ui.filter_list', 'Enter the required list of values'))
    expr.value = values.map(scalar)
  } else expr.value = scalar(input)
  return expr
}

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
