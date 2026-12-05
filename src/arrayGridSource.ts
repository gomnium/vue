import type { GridSource, GridField, GridRow, GridAction, GridSchema, Filter } from './types.js'

function matches(row: GridRow, filter: Filter): boolean {
  if ('and' in filter) return filter.and.every(term => matches(row, term))
  if ('or' in filter) return filter.or.some(term => matches(row, term))
  const value = row.values[filter.field]
  if (filter.operator === 'eq') return value === filter.value
  return filter.operator === 'containsFold' && String(value ?? '').toLowerCase().includes(String(filter.value).toLowerCase())
}

/** Paged grid for records the caller already holds. Mutations use grid action handlers. */
export function arrayGridSource(options: {
  id: string
  fields: Pick<GridField, 'id' | 'label' | 'labelKey' | 'type'>[]
  rows: () => GridRow[]
  quickFilters?: Record<string, 'text' | string[]>
  actions?: (GridAction & { permission?: string })[]
  permissions?: readonly string[]
}): GridSource {
  const { id, fields, rows } = options
  const actions = (options.actions ?? []).filter(action => !action.permission || options.permissions?.includes(action.permission))
  const columns = fields.map(field => {
    const filter = options.quickFilters?.[field.id]
    const column: GridField = { ...field, views: { table: true } }
    if (filter) {
      column.filterable = true
      column.filterOperators = [filter === 'text' ? 'containsFold' : 'eq']
      if (Array.isArray(filter)) column.choices = filter.map(value => ({ value }))
    }
    return column
  })
  const filtering = columns.some(field => field.filterable)
  const pageSizes = [10, 25, 50]
  const schema: GridSchema = {
    version: '1', schemaVersion: '1', rowKey: true,
    grid: { id, pageSize: 10, allowedPageSizes: pageSizes, count: true,
      pagination: true, rowSelection: false, rowActions: actions.some(a => a.placement === 'row'),
      filtering, advancedFilter: filtering, quickSearch: false, showTitle: false, showDescription: false },
    columns: fields.map(f => f.id), fields: columns, actions
  }
  return {
    schema: async () => schema,
    async query(query) {
      const filter = query.filters
      const records = filtering && filter ? rows().filter(row => matches(row, filter)) : rows()
      const pageSize = pageSizes.includes(query.pageSize ?? 0) ? query.pageSize! : 10
      const totalPages = Math.ceil(records.length / pageSize)
      const page = Math.max(1, query.page ?? 1)
      const start = (page - 1) * pageSize
      return { version: '1', gridId: id, schemaVersion: '1', actions,
        rows: records.slice(start, start + pageSize),
        pagination: { page, pageSize, totalRows: records.length, totalPages, hasPrevious: page > 1, hasNext: page < totalPages } }
    },
    supports: () => false,
    async call() { throw new Error('Array grid actions require a handler') }
  }
}
