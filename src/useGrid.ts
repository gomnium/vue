import { computed, onScopeDispose, ref, shallowRef } from 'vue'
import type { GridSource, GridSchema, GridPage, GridRow, GridQuery } from './types.js'
import { actionsFor, columns, messageOf } from './core.ts'

export function useGrid(source: GridSource, initialize?: (schema: GridSchema) => GridQuery) {
  const schema = shallowRef<GridSchema | null>(null), page = shallowRef<GridPage | null>(null)
  const busy = ref(false), error = ref('')
  const query = ref<GridQuery>({})
  const projected = shallowRef<string[]>([])
  let pending: AbortController | undefined
  onScopeDispose(() => pending?.abort())

  function replaceSource(next: GridSource) {
    pending?.abort()
    source = next
    schema.value = null
    page.value = null
    query.value = {}
    projected.value = []
    busy.value = false
    error.value = ''
  }

  async function load(changes: GridQuery = {}, fresh = false, background = false): Promise<void> {
    pending?.abort()
    const controller = new AbortController()
    pending = controller
    const { signal } = controller
    busy.value = true
    error.value = ''
    const retainPage = !fresh && ('sort' in changes || 'q' in changes || 'filters' in changes)
    if (!background && !retainPage) page.value = null
    try {
      if (fresh || !schema.value) {
        projected.value = []
        const next = await source.schema(signal)
        if (signal.aborted) return
        if (next.version !== '1') throw new Error('Unsupported Gomnium grid version')
        schema.value = next
        query.value = { page: 1, pageSize: next.grid.pageSize, ...initialize?.(next) }
      }
      Object.assign(query.value, changes)
      const result = await source.query(query.value, signal)
      if (signal.aborted) return
      if (result.version !== '1' || result.gridId !== schema.value.grid.id) throw new Error('Unexpected grid response')
      if (result.schemaVersion !== schema.value.schemaVersion) {
        schema.value = null
        if (fresh) throw new Error('Grid permissions changed during refresh. Reload to try again.')
        return await load({}, true)
      }
      if (!result.rows.length && result.pagination.hasPrevious && (query.value.page ?? 1) > 1) {
        return await load({ page: result.pagination.totalPages || 1 })
      }
      projected.value = result.columns ?? schema.value.columns
      page.value = result
    } catch (e) {
      if (!signal.aborted) {
        if (retainPage) page.value = null
        error.value = messageOf(e)
      }
    } finally {
      if (!signal.aborted) busy.value = false
    }
  }
  const headers = computed(() => schema.value ? columns(schema.value, { columns: projected.value }) : [])
  const actions = (row?: GridRow) => page.value && schema.value ? actionsFor(schema.value, page.value, row) : []
  return { schema, page, query, headers, busy, error, actions, load, replaceSource }
}
