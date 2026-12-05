import type { FormContext, GridField, Option, PreparedForm, Relation, Values } from './types.js'

function isObject(value: unknown): value is Values {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function option(relation: Relation, projected: unknown): Option | undefined {
  if (!isObject(projected)) return
  const { valueField, labelField } = relation.assignment!
  const value = projected[valueField], label = projected[labelField]
  if (typeof label !== 'string') return
  if (relation.valueType === 'integer') {
    if (typeof value === 'number' && Number.isSafeInteger(value)) return { value, label }
  } else if (typeof value === 'string' && value.length) return { value, label }
}

function selections(relation: Relation, projected: unknown): Option[] | undefined {
  if (!relation.multiple) {
    if (projected === null) return []
    const selected = option(relation, projected)
    return selected && [selected]
  }
  // Editing replaces the whole collection. A summary or a partial page cannot seed a safe replacement.
  if (!isObject(projected) || projected.hasMore !== false || !Array.isArray(projected.items) ||
      (projected.total != null && projected.total !== projected.items.length)) return
  const options = projected.items.map(item => option(relation, item))
  if (options.every(o => o !== undefined) && new Set(options.map(o => o.value)).size === options.length) {
    return options
  }
}

/** Project only explicitly authorized assignments. Keep read-only relation summaries on incomplete reads. */
export function projectAssignments({ schema, record, fields, mode }: FormContext,
  supports: (route: string) => boolean): PreparedForm {
  const inputFields = new Map(schema.fields.map(f => [f.id, f]))
  const result = new Map(fields.map(f => [f.id, f]))
  const draft = { ...record }
  for (const field of schema.fields) {
    const { id, relation } = field
    if (!relation?.assignment) continue
    const { input } = relation.assignment
    const scalar = input !== id ? inputFields.get(input) : undefined
    const selected = mode === 'create' ? [] : selections(relation, record[id])
    const scalarWritable = !scalar || (!scalar.primary && !scalar.readOnly && !scalar.disabled && scalar.views[mode])
    const consistent = mode === 'create' || !scalar || !Object.hasOwn(record, input) ||
      (!relation.multiple && record[input] === (selected?.[0]?.value ?? null))
    if (!input || field.disabled || !relation.assignment[mode] || !relation.optionsRoute || !supports(relation.optionsRoute) ||
        !scalarWritable || !consistent || !selected) {
      result.delete(input)
      result.delete(id)
      if (mode === 'update') {
        if (Object.hasOwn(record, id) && (field.views.table || field.views.detail)) {
          result.set(id, { ...field, readOnly: true })
        } else if (scalar && Object.hasOwn(record, input)) {
          result.set(input, { ...scalar, readOnly: true })
        }
      }
      continue
    }
    if (input !== id) result.delete(id)
    const selector: GridField = {
      ...field, ...scalar, id: input, type: 'relation', views: { [mode]: true }, readOnly: false,
      label: field.label, labelKey: field.labelKey, relation, selections: selected,
      required: field.required || field.roleRequired?.[mode] || scalar?.required || scalar?.roleRequired?.[mode]
    }
    result.set(input, selector)
    if (relation.multiple || mode === 'update') {
      draft[input] = relation.multiple ? selected.map(item => item.value) : selected[0]?.value ?? null
    }
  }
  return { fields: [...result.values()], record: draft }
}
