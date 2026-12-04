import type { Filter, GridField, OptionValue } from './types.js'
import { filterExpression } from './core.ts'

export interface QuickFilterInput {
  value?: OptionValue | boolean | OptionValue[] | null
  from?: string
  to?: string
}

export function quickControl(field: GridField) {
  if (!field.filterable) return
  const has = (op: string) => field.filterOperators?.includes(op)
  if (['date', 'datetime', 'time'].includes(field.type) && has('between')) return 'range'
  if (field.relation?.optionsRoute && (has('eq') || has('hasAny') || has('hasAll') || has('in'))) return 'relation'
  if (field.type === 'set' && (has('containsAny') || has('containsAll'))) return 'multi'
  if (field.type === 'enum' || field.type === 'boolean' || field.choices?.length || field.selections?.length) {
    if (has('eq') || has('in')) return 'select'
  }
  if (['integer', 'decimal', 'float'].includes(field.type) && has('eq')) return 'number'
  if (['string', 'text', 'uuid'].includes(field.type) && ['containsFold', 'contains', 'startsWith', 'eq'].some(has)) return 'text'
  if (['date', 'datetime', 'time'].includes(field.type) && has('eq')) return 'temporal'
}

function timeValue(field: GridField, value: string) {
  if (field.type === 'datetime') return new Date(value).toISOString()
  if (field.type === 'time' && value.length === 5) return value + ':00'
  return value
}

export function quickExpression(field: GridField, input: QuickFilterInput,
  translate: (key: string, fallback: string) => string = (_key, fallback) => fallback): Filter | undefined {
  const control = quickControl(field)
  if (!control) return
  const ops = field.filterOperators || []
  const term = (op: string, value: unknown) => filterExpression(field, op, value, translate)
  if (control === 'range') {
    const dateTime = field.type === 'datetime'
    const from = input.from && timeValue(field, dateTime && input.from.length === 10 ? input.from + 'T00:00' : input.from)
    if (dateTime && input.to?.length === 10) {
      // Local midnight on the following day also handles 23- and 25-hour days.
      const next = new Date(input.to + 'T00:00')
      next.setDate(next.getDate() + 1)
      if (from && from >= next.toISOString()) throw new Error(translate('ui.range_order', 'From must be before or equal to To.'))
      if (ops.includes('before') && (!from || (ops.includes('eq') && ops.includes('after')))) {
        const upper = term('before', next.toISOString())
        return from ? { and: [{ or: [term('eq', from), term('after', from)] }, upper] } : upper
      }
      if (from) return term('between', [from, new Date(+next - 1).toISOString().replace('.999Z', '.999999Z')])
      throw new Error(translate('ui.range_both', 'Enter both ends of the range.'))
    }
    const to = input.to && timeValue(field, input.to)
    if (from && to) {
      if (from > to) throw new Error(translate('ui.range_order', 'From must be before or equal to To.'))
      return term('between', [from, to])
    }
    const bound = from || to
    if (!bound) return
    const comparison = from ? 'after' : 'before'
    if (!ops.includes(comparison) || !ops.includes('eq')) throw new Error(translate('ui.range_both', 'Enter both ends of the range.'))
    return { or: [term('eq', bound), term(comparison, bound)] }
  }
  const value = input.value
  if (value == null || value === '' || (Array.isArray(value) && !value.length)) return
  if (control === 'multi') return term(ops.includes('containsAny') ? 'containsAny' : 'containsAll', value)
  if (control === 'relation' && Array.isArray(value)) {
    const op = ['hasAny', 'hasAll', 'in'].find(op => ops.includes(op))
    if (!op) throw new Error(translate('ui.filter_single', 'Multiple values are unavailable for this field.'))
    return term(op, value)
  }
  if (control === 'text') {
    const op = ['containsFold', 'contains', 'startsWith', 'eq'].find(op => ops.includes(op))!
    return term(op, value)
  }
  if (field.type === 'decimal' && !/^-?(0|[1-9]\d*)(\.\d+)?$/.test(String(value))) throw new Error(translate('ui.filter_decimal', 'Enter a decimal number.'))
  if (control === 'temporal') return term('eq', timeValue(field, String(value)))
  return ops.includes('eq') ? term('eq', value) : term('in', [value])
}
