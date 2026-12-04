import type { QuickFilterInput } from './quickFilters.js'
import type { FunctionalComponent, Slot } from 'vue'
import type { EditMode, Filter, GridAction, GridField, GridPage, GridQuery, GridRow, GridSchema, Values } from './types.js'

type FormScope = { draft: Values; mode: EditMode }
type FieldScope = FormScope & { field: GridField; value: unknown; set(value: unknown): void }
export interface EditorSlots {
  'editor-fields'?: Slot<FormScope & { fields: GridField[] }>
  'form-layout'?: Slot<FormScope & { fields: GridField[]; renderField: FunctionalComponent<{ field: GridField }> }>
  'before-fields'?: Slot<FormScope>
  'after-fields'?: Slot<FormScope>
  'form-actions'?: Slot<{ busy: boolean; canSave: boolean; draft: Values; cancel(): void }>
  [field: `field-${string}`]: Slot<FieldScope> | undefined
}
export interface GridSlots extends EditorSlots {
  'heading-actions'?: Slot
  'after-primary-actions'?: GridSlots['toolbar']
  'primary-actions'?: Slot
  summary?: Slot<{ schema: GridSchema }>
  heading?: Slot<{ schema: GridSchema }>
  toolbar?: Slot<{ schema: GridSchema; query: GridQuery; reload(changes?: GridQuery, fresh?: boolean): Promise<void> }>
  pagination?: Slot<{ page: GridPage; schema: GridSchema; reload(changes?: GridQuery): Promise<void> }>
  filters?: Slot<{ schema: GridSchema; apply(filter?: Filter): void }>
  empty?: Slot
  'row-actions'?: Slot<{ row: GridRow; actions: GridAction[]; run(action: GridAction): void }>
  confirmation?: Slot<{ row?: GridRow; action: GridAction }>
  [quick: `quick-filter-${string}`]: Slot<{field: GridField; input: QuickFilterInput; set(input: QuickFilterInput): void}> | undefined
  [cell: `cell-${string}`]: Slot<{field: GridField; row: GridRow; value: unknown}> | undefined
  [detail: `detail-${string}`]: Slot<{record: Values; value: unknown}> | undefined
}
