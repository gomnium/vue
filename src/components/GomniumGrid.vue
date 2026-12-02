<script setup lang="ts">
import { useTranslate } from '../locale.js'
import { computed, onMounted, onScopeDispose, ref, shallowRef, useId, watch, h } from 'vue'
import { VAlert, VBtn, VCard, VCheckboxBtn, VDialog, VProgressLinear, VTable } from 'vuetify/components'
import { actionsFor, displayValue, formFields, maxSortFields, nextSort, messageOf } from '../core.js'
import { useGrid } from '../useGrid.js'
import GomniumConfirmDialog from './GomniumConfirmDialog.vue'
import GridPagination from './GridPagination.vue'
import GomniumEditor from './GomniumEditor.vue'
import QuickFilterField from './QuickFilterField.vue'
import { quickControl, quickExpression, type QuickFilterInput } from '../quickFilters.js'

import type { Component } from 'vue'
import type { GridSlots } from '../slots.js'
import type { ActionContext, ActionHandler, BeforeSave, EditMode, EditorState, Filter, GridAction, GridField, GridQuery, GridRow, GridSource, PrepareForm, Values } from '../types.js'

const t = useTranslate()
const props = defineProps<{
  rowActionsPosition?: 'left' | 'right'
  source: GridSource; panel?: boolean; detailRoute?: string; prepareForm?: PrepareForm; beforeSave?: BeforeSave
  deleteMessage?: (row: GridRow) => string
  handlers?: Record<string, ActionHandler>; renderers?: Record<string, Component>
  label?: (key: string | undefined, fallback: string) => string
}>()
const label = (key: string | undefined, fallback: string) => props.label?.(key, fallback) ?? t(key, fallback)
const emit = defineEmits<{ saved: [mode: EditMode]; deleted: [row: GridRow]; action: [context: ActionContext] }>()
const slots = defineSlots<GridSlots>()
type Dialog = EditorState | { kind: 'details'; action: GridAction; record: Values; row?: GridRow } |
  { kind: 'confirm'; action: GridAction; row?: GridRow }
const { schema, page, headers, query, error, busy, actions, load } = useGrid(props.source)
const dialog = shallowRef<Dialog | null>(null), notice = ref('')
const selected = ref<string[]>([]), acting = ref(false)
let controller: AbortController | undefined
onScopeDispose(() => controller?.abort())
async function reload(changes: GridQuery = {}, fresh = false) {
  selected.value = []
  await load(changes, fresh)
}
const showQuick = ref(false)
const quickInputs = ref<Record<string, QuickFilterInput>>({})
const advancedFilter = shallowRef<Filter>()
const quickError = ref('')
let filterTimer: ReturnType<typeof setTimeout> | undefined
onScopeDispose(() => clearTimeout(filterTimer))
watch(schema, () => {
  clearTimeout(filterTimer)
  quickInputs.value = {}
  advancedFilter.value = undefined
  quickError.value = ''
  showQuick.value = false
})
function applyFilters() {
  clearTimeout(filterTimer)
  const terms: Filter[] = []
  if (advancedFilter.value) terms.push(advancedFilter.value)
  for (const f of headers.value) {
    const input = quickInputs.value[f.id]
    if (!input) continue
    try {
      const term = quickExpression(f, input, t)
      if (term) terms.push(term)
    } catch (err) {
      quickError.value = label(f.labelKey, f.label || f.id) + ': ' + messageOf(err)
      return
    }
  }
  quickError.value = ''
  reload({ page: 1, filters: terms.length > 1 ? { and: terms } : terms[0] })
}
function updateQuick(id: string, input: QuickFilterInput) {
  quickInputs.value[id] = input
  if (!input.from && !input.to && (input.value == null || input.value === '' || (Array.isArray(input.value) && !input.value.length))) {
    delete quickInputs.value[id]
  }
  clearTimeout(filterTimer)
  filterTimer = setTimeout(applyFilters, 300)
}
function applyAdvanced(filter?: Filter) {
  advancedFilter.value = filter
  applyFilters()
}
function clearQuick() {
  quickInputs.value = {}
  applyFilters()
}
onMounted(() => reload({}, true))
defineExpose({ reload, schema, page })
const selectionActions = computed(() => page.value && schema.value?.grid.rowSelection
  ? actionsFor(schema.value, page.value, null, 'selection') : [])
const dialogTitle = useId()
const confirmText = computed(() => {
  const state = dialog.value
  if (state?.kind !== 'confirm') return ''
  if (state.action.id !== 'delete') return t('ui.confirm_action', 'Continue with this action?')
  return (state.row && props.deleteMessage?.(state.row)) || t('ui.delete_record', 'This record will be deleted.')
})
const actionIcons = new Map([
  ['edit', '$edit'],
  ['delete', 'svg:M6 7h12l-1 14H7L6 7Zm2 2 .7 10h6.6L16 9H8ZM4 4h5l1-2h4l1 2h5v2H4Z'],
  ['details', 'svg:M1 12s4-7.5 11-7.5S23 12 23 12s-4 7.5-11 7.5S1 12 1 12Zm2.5 0c1.8 2.6 4.8 5.5 8.5 5.5s6.7-2.9 8.5-5.5c-1.8-2.6-4.8-5.5-8.5-5.5S5.3 9.4 3.5 12ZM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z']
])
const captions: Record<string, string> = { details: 'View', edit: 'Edit', delete: 'Delete', create: 'Create' }
const actionLabel = (a: GridAction) => label(a.labelKey, t('actions.' + a.id, captions[a.id] || a.id))
const canRun = (a: GridAction) => a.enabled && (props.handlers?.[a.id] || (
  ['create', 'details', 'edit', 'delete'].includes(a.id) && props.source.supports(a.route) &&
  (a.id !== 'edit' || props.source.supports(props.detailRoute))
))
function cellText(field: GridField, value: unknown): string {
  if (Array.isArray(value)) return value.map(item => cellText(field, item)).join(', ') || '—'
  const choice = field.choices?.find(option => option.value === value)
  if (choice) return label(choice.labelKey, displayValue(value))
  if (typeof value === 'boolean') return value ? t('ui.yes', 'Yes') : t('ui.no', 'No')
  return displayValue(value)
}
const actionOrder = new Map(['details', 'edit', 'delete'].map((id, index) => [id, index]))
const rowActions = (row: GridRow) => actions(row).sort((a, b) =>
  (actionOrder.get(a.id) ?? 3) - (actionOrder.get(b.id) ?? 3))
const columnGroups = computed(() => {
  if (!schema.value?.grid.rowActions) return ['fields'] as const
  return (props.rowActionsPosition ?? schema.value.grid.rowActionsPosition) === 'left'
    ? ['actions', 'fields'] as const : ['fields', 'actions'] as const
})
const sorts = computed(() => query.value.sort ?? [])
const sortByField = computed(() => new Map(sorts.value.map((term, index) =>
  [term.field, { direction: term.direction, priority: index + 1 }] as const)))

function sortDescription(field: string) {
  const sort = sortByField.value.get(field)
  if (!sort) return ''
  return sort.direction === 'asc' ? t('ui.sorted_asc', 'Sorted ascending, priority {{.N}}', { N: sort.priority })
    : t('ui.sorted_desc', 'Sorted descending, priority {{.N}}', { N: sort.priority })
}
async function run(action: GridAction, row?: GridRow, confirmed = false) {
  if (!schema.value || acting.value || !canRun(action)) return
  const current = action.placement === 'selection' ? selectionActions.value : actions(row)
  if (!current.some(a => a.id === action.id && canRun(a))) return
  if (!confirmed && (action.confirm || action.id === 'delete')) {
    dialog.value = { kind: 'confirm', action, row }
    return
  }
  dialog.value = null
  notice.value = ''
  acting.value = true
  controller = new AbortController()
  const signal = controller.signal
  try {
    const context = { action, row, selected: [...selected.value], source: props.source, signal }
    if (props.handlers?.[action.id]) {
      await props.handlers[action.id](context)
      emit('action', context)
      await reload()
    } else if (action.id === 'delete') {
      await props.source.call(action.route, { row, signal })
      if (row) emit('deleted', row)
      await reload()
    } else if (['details', 'edit', 'create'].includes(action.id)) {
      const record = action.id === 'create' ? {} : await props.source.call<Values>(
        action.id === 'details' ? action.route : props.detailRoute, { row, signal })
      if (signal.aborted) return
      if (action.id === 'details') { dialog.value = { kind: 'details', action, row, record }; return }
      const mode: EditMode = action.id === 'edit' ? 'update' : 'create'
      let form = { fields: formFields(schema.value, mode), record }
      if (props.prepareForm) form = await props.prepareForm({ ...form, schema: schema.value, mode })
      if (!signal.aborted) dialog.value = { kind: mode, action, row, ...form }
    } else {
      throw new Error('Register an action handler for ' + action.id)
    }
  } catch (e) {
    if (!signal.aborted) notice.value = messageOf(e)
  } finally { acting.value = false }
}
async function save(body: Values) {
  const edit = dialog.value
  if (!edit || (edit.kind !== 'create' && edit.kind !== 'update')) throw new Error('Editor is closed')
  const payload = props.beforeSave ? await props.beforeSave(body, edit) : body
  await props.source.call(edit.action.route, { row: edit.row, body: payload })
}
function saved() {
  const mode = dialog.value?.kind
  if (mode !== 'create' && mode !== 'update') return
  dialog.value = null
  emit('saved', mode)
  reload()
}
const detailFields = computed(() => {
  const current = dialog.value
  return current?.kind === 'details' ? schema.value?.fields.filter(f => f.views.detail && Object.hasOwn(current.record, f.id)) : []
})
function EditorView() {
  const edit = dialog.value
  if (!edit || (edit.kind !== 'create' && edit.kind !== 'update')) return null
  const editorSlots = Object.fromEntries(Object.entries(slots).filter(([key]) =>
    key.startsWith('field-') || ['before-fields', 'after-fields', 'form-actions'].includes(key)))
  return h(GomniumEditor, { fields: edit.fields, mode: edit.kind, record: edit.record, source: props.source,
    renderers: props.renderers, save, onSaved: saved, onCancel: () => { dialog.value = null } }, editorSlots)
}
</script>
<template>
  <section class="gm-grid" :class="{ 'gm-panel': panel }" :aria-busy="busy">
    <template v-if="schema">
      <slot name="heading" :schema="schema">
        <h1 v-if="schema.grid.showTitle">{{ label(schema.grid.titleKey, schema.grid.title || schema.grid.id) }}</h1>
        <p v-if="schema.grid.showDescription && schema.grid.description" class="gm-description">{{ label(schema.grid.descriptionKey, schema.grid.description) }}</p>
      </slot>
      <div class="gm-toolbar">
        <VBtn v-for="a in actions()" :key="a.id" color="primary" :disabled="acting || !canRun(a)" @click="run(a)">{{ actionLabel(a) }}</VBtn>
        <VBtn v-for="a in selectionActions" :key="a.id" :disabled="!selected.length || acting || !canRun(a)" @click="run(a)">{{ actionLabel(a) }}</VBtn>
        <slot name="toolbar" :schema="schema" :reload="reload" :query="query" />
        <div v-if="schema.grid.filtering && schema.grid.advancedFilter && headers.some(quickControl)" class="gm-filter-tools">
          <VBtn v-if="Object.keys(quickInputs).length" variant="text" size="small" @click="clearQuick">{{ t('ui.clear_filters', 'Clear quick filters') }}</VBtn>
          <VBtn variant="tonal" :aria-expanded="showQuick" @click="showQuick = !showQuick">{{ t('ui.quick_filter', 'Quick filter') }}<span v-if="Object.keys(quickInputs).length"> ({{ Object.keys(quickInputs).length }})</span></VBtn>
        </div>
      </div>
      <slot v-if="slots.filters && schema.grid.filtering && schema.grid.advancedFilter" name="filters" :schema="schema" :apply="applyAdvanced" />
    </template>
    <VAlert v-if="quickError" type="warning">{{ quickError }}</VAlert>
    <VProgressLinear v-if="busy || acting" indeterminate :aria-label="t('ui.loading', 'Loading')" />
    <VAlert v-if="error || notice" type="error" class="my-3">{{ error || notice }}
      <VBtn v-if="error" variant="text" @click="reload({}, true)">{{ t('ui.reload', 'Reload') }}</VBtn>
    </VAlert>
    <template v-if="schema && headers.length">
      <VTable class="gm-table">
        <thead><tr class="gm-header-row">
          <template v-for="group in columnGroups" :key="group">
            <th v-if="group === 'actions'">{{ t('ui.actions', 'Actions') }}</th>
            <template v-else>
              <th v-if="schema.grid.rowSelection">{{ t('ui.select', 'Select') }}</th>
              <th v-for="f in headers" :key="f.id" :aria-sort="sorts[0]?.field === f.id ? (sorts[0].direction === 'asc' ? 'ascending' : 'descending') : undefined">
                <button v-if="f.sortable" type="button" :disabled="!sortByField.has(f.id) && sorts.length >= maxSortFields" @click="reload({ page: 1, sort: nextSort(sorts, f) })">
                  {{ label(f.labelKey, f.label || f.id) }}
                  <template v-if="sortByField.has(f.id)">
                    <span aria-hidden="true">{{ sortByField.get(f.id)?.direction === 'asc' ? '↑' : '↓' }}</span>
                    <span class="gm-sort-priority" aria-hidden="true">{{ sortByField.get(f.id)?.priority }}</span>
                    <span class="d-sr-only">{{ sortDescription(f.id) }}</span>
                  </template>
                </button><template v-else>{{ label(f.labelKey, f.label || f.id) }}</template>
              </th>
            </template>
          </template>
        </tr>
        <tr v-if="showQuick" class="gm-quick-filter-row" :aria-label="t('ui.filters', 'Column quick filters')">
          <template v-for="group in columnGroups" :key="group">
            <td v-if="group === 'actions'" />
            <template v-else>
              <td v-if="schema.grid.rowSelection" />
              <td v-for="f in headers" :key="f.id">
                <slot v-if="quickControl(f)" :name="`quick-filter-${f.id}` as const" :field="f" :input="quickInputs[f.id] || {}"
                  :set="(input: QuickFilterInput) => updateQuick(f.id, input)">
                  <QuickFilterField :field="f" :source="source" :label="t('ui.filter_field', 'Filter {{.Field}}', { Field: label(f.labelKey, f.label || f.id) })"
                    :input="quickInputs[f.id] || {}" @change="input => updateQuick(f.id, input)" />
                </slot>
              </td>
            </template>
          </template>
        </tr></thead>
        <tbody v-if="page"><tr v-for="(row, i) in page.rows" :key="row.key ?? i" :class="i % 2 === 0 ? 'gm-row-odd' : 'gm-row-even'">
          <template v-for="group in columnGroups" :key="group">
            <td v-if="group === 'actions'"><div class="gm-actions">
              <slot name="row-actions" :row="row" :actions="rowActions(row)" :run="(a: GridAction) => run(a, row)">
                <VBtn v-for="a in rowActions(row)" :key="a.id" variant="text" size="small" :aria-label="actionLabel(a)" :title="a.reasonKey || actionLabel(a)"
                  :icon="actionIcons.get(a.id)"
                  :text="actionIcons.has(a.id) ? undefined : actionLabel(a)" :disabled="acting || !canRun(a)" @click="run(a, row)" />
              </slot>
            </div></td>
            <template v-else>
              <td v-if="schema.grid.rowSelection"><VCheckboxBtn v-model="selected" :value="row.key" :aria-label="t('ui.select_row', 'Select row {{.Number}}', { Number: i + 1 })" /></td>
              <td v-for="f in headers" :key="f.id"><slot :name="`cell-${f.id}` as const" :field="f" :row="row" :value="row.values[f.id]">{{ cellText(f, row.values[f.id]) }}</slot></td>
            </template>
          </template>
        </tr></tbody>
      </VTable>
      <div v-if="page && !page.rows.length" class="pa-5 text-center"><slot name="empty">{{ t('ui.empty', 'No records found.') }}</slot></div>
      <slot v-if="page && schema.grid.pagination" name="pagination" :page="page" :schema="schema" :reload="reload">
        <GridPagination :pagination="page.pagination" :sizes="schema.grid.allowedPageSizes" :row-count="page.rows.length" @change="reload($event)" />
      </slot>
    </template>
    <GomniumConfirmDialog v-if="dialog?.kind === 'confirm'" :model-value="true"
      :title="dialog.action.id === 'delete' ? t('ui.confirm_delete', 'Are you sure you want to delete?') : actionLabel(dialog.action) + '?'"
      :confirm-label="actionLabel(dialog.action)" :destructive="dialog.action.id === 'delete'"
      @cancel="dialog = null" @confirm="run(dialog.action, dialog.row, true)">
      <slot name="confirmation" :action="dialog.action" :row="dialog.row">{{ confirmText }}</slot>
    </GomniumConfirmDialog>
    <VDialog v-else :model-value="!!dialog" persistent :max-width="620" :aria-labelledby="dialogTitle">
      <VCard v-if="dialog" class="pa-6">
        <h2 :id="dialogTitle" class="mb-4">{{ actionLabel(dialog.action) }}</h2>
        <template v-if="dialog.kind === 'details'">
          <dl><template v-for="f in detailFields" :key="f.id">
            <dt>{{ label(f.labelKey, f.label || f.id) }}</dt>
            <dd><slot :name="`detail-${f.id}` as const" :record="dialog.record" :value="dialog.record[f.id]">{{ cellText(f, dialog.record[f.id]) }}</slot></dd>
          </template></dl><VBtn class="mt-4" @click="dialog = null">{{ t('ui.close', 'Close') }}</VBtn>
        </template>
        <EditorView v-else />
      </VCard>
    </VDialog>
  </section>
</template>
<style scoped>
.gm-grid { min-width: 0; }
.gm-panel { background:rgb(var(--v-theme-surface)); border:1px solid rgba(var(--v-border-color),.16); border-radius:.85rem; padding:clamp(1rem,1.5vw,1.5rem); }
.gm-grid h1 { margin:0; line-height:1.15; font-size: clamp(1.7rem, 4vw, 2.35rem); font-weight: 650; letter-spacing: -.035em; }
.gm-description { margin:.35rem 0 0; }
.gm-toolbar,.gm-actions,.gm-filter-tools { display:flex; gap:.5rem; align-items:center; }
.gm-actions { gap:.125rem; }
.gm-actions :deep(.v-btn--icon) { width:2rem; height:2rem; }
.gm-toolbar { flex-wrap:wrap; margin-block:1rem; }
.gm-toolbar:empty { display:none; }
.gm-filter-tools { flex-wrap:wrap; justify-content:flex-end; margin-inline-start:auto; }
.gm-table { border:1px solid rgba(var(--v-border-color),.18); border-radius:.6rem; }
.gm-table th { white-space:nowrap; }
.gm-quick-filter-row > td { vertical-align: top; }
.gm-header-row > th {
  background-color:color-mix(in srgb, rgb(var(--v-theme-surface)), rgb(var(--v-theme-on-surface)) 10%);
  font-weight:600;
}
.gm-row-odd { background-color:rgb(var(--v-theme-surface)); }
.gm-row-even { background-color:color-mix(in srgb, rgb(var(--v-theme-surface)), rgb(var(--v-theme-on-surface)) 4%); }
.gm-table th button {
  appearance:none; background:none; border:0; padding:.45rem 0; display:inline-flex; align-items:center;
  gap:.25rem; width:100%; font:inherit; color:inherit; cursor:pointer;
}
.gm-table th button:focus-visible { outline:2px solid rgb(var(--v-theme-primary)); outline-offset:2px; }
.gm-sort-priority { display:inline-grid; place-items:center; min-width:1.35em; height:1.35em; border-radius:50%;
  font-size:.75rem; font-weight:600; background:rgb(var(--v-theme-primary)); color:rgb(var(--v-theme-on-primary)); }
.gm-table th button:disabled { opacity:.45; cursor:default; }
dt { font-weight:600; } dd { margin-bottom:.7rem; overflow-wrap:anywhere; }
</style>
