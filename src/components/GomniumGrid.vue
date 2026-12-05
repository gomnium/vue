<script setup lang="ts">
import { usePageTitle } from '../pageOutlet.js'
import { useGomniumDateFormat } from '../preferences.js'
import { useTranslate } from '../locale.js'
import { gridViewRoutes } from '../gridRoutes.js'
import { inject, computed, onMounted, onScopeDispose, ref, shallowRef, watch, h } from 'vue'
import GomniumEditPage from "./GomniumEditPage.vue"
import { VIcon, VAlert, VBtn, VCheckboxBtn, VProgressLinear, VDataTableServer, VCard, VTextField } from 'vuetify/components'
import { actionsFor, columns, displayValue, displayFieldValue, formFields, projectAssignments, maxSortFields, nextSort, messageOf } from '../core.js'
import { pushRoute, useUnsavedChanges } from '../navigationGuard.js'
import { useFilterMemory } from '../filterMemory.js'
import { useGrid } from '../useGrid.js'
import GomniumConfirmDialog from './GomniumConfirmDialog.vue'
import GomniumPageActions from './GomniumPageActions.vue'
import GridPagination from './GridPagination.vue'
import GomniumDialog from './GomniumDialog.vue'
import { useGomniumNotifications } from '../notifications.js'
import GomniumEditor from './GomniumEditor.vue'
import QuickFilterField from './QuickFilterField.vue'
import { quickControl, quickExpression, type QuickFilterInput } from '../quickFilters.js'

import type { Component } from 'vue'
import type { GridSlots } from '../slots.js'
import type { ActionContext, ActionHandler, BeforeSave, EditMode, EditorState, Filter, GridSchema, GridAction, GridField, GridQuery, GridRow, GridSource, PrepareForm, Values } from '../types.js'

const t = useTranslate()
const formatDate = useGomniumDateFormat()
const props = defineProps<{
  rowActionsPosition?: 'left' | 'right'
  hideQuickSearch?: boolean
  routePath?: string
  editorPresentation?: 'dialog' | 'page'
  editorLayoutUser?: string
  editorFullscreen?: boolean
  showRefresh?: boolean
  pauseRefresh?: boolean
  source: GridSource; panel?: boolean; detailRoute?: string; prepareForm?: PrepareForm; beforeSave?: BeforeSave
  deleteMessage?: (row: GridRow) => string
  handlers?: Record<string, ActionHandler>; renderers?: Record<string, Component>
  label?: (key: string | undefined, fallback: string) => string
}>()
const label = (key: string | undefined, fallback: string) => props.label?.(key, fallback) ?? t(key, fallback)
const emit = defineEmits<{ saved: [mode: EditMode]; deleted: [row: GridRow]; refreshed: []; action: [context: ActionContext] }>()
const showPageTitle = usePageTitle()
const slots = defineSlots<GridSlots>()
type Dialog = EditorState | { kind: 'details'; fields: GridField[]; action: GridAction; record: Values; row?: GridRow } |
  { kind: 'confirm'; action: GridAction; row?: GridRow }
const { schema, page, headers, query, error, busy, actions, load, replaceSource } = useGrid(props.source, initializeFilters)
const dialog = shallowRef<Dialog | null>(null), notice = ref('')
const selected = ref<string[]>([]), acting = ref(false)
let controller: AbortController | undefined
onScopeDispose(() => controller?.abort())
async function reload(changes: GridQuery = {}, fresh = false) {
  selected.value = []
  await load(changes, fresh)
}
const search = ref('')
let searchTimer: ReturnType<typeof setTimeout> | undefined
onScopeDispose(() => clearTimeout(searchTimer))
function searchRows(value: string | null) {
  search.value = value || ''
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => reload({page:1, q:search.value}), 300)
}
const filterOutline = 'svg:M15,19.88C15.04,20.18 14.94,20.5 14.71,20.71C14.32,21.1 13.69,21.1 13.3,20.71L9.29,16.7C9.06,16.47 8.96,16.16 9,15.87V10.75L4.21,4.62C3.87,4.19 3.95,3.56 4.38,3.22C4.57,3.08 4.78,3 5,3V3H19V3C19.22,3 19.43,3.08 19.62,3.22C20.05,3.56 20.13,4.19 19.79,4.62L15,10.75V19.88M7.04,5L11,10.06V15.58L13,17.58V10.05L16.96,5H7.04Z'
const filterRemove = 'svg:M14.73,20.83L17.58,18L14.73,15.17L16.15,13.76L19,16.57L21.8,13.76L23.22,15.17L20.41,18L23.22,20.83L21.8,22.24L19,19.4L16.15,22.24L14.73,20.83M13,19.88C13.04,20.18 12.94,20.5 12.71,20.71C12.32,21.1 11.69,21.1 11.3,20.71L7.29,16.7C7.06,16.47 6.96,16.16 7,15.87V10.75L2.21,4.62C1.87,4.19 1.95,3.56 2.38,3.22C2.57,3.08 2.78,3 3,3V3H17V3C17.22,3 17.43,3.08 17.62,3.22C18.05,3.56 18.13,4.19 17.79,4.62L13,10.75V19.88M5.04,5L9,10.06V15.58L11,17.58V10.05L14.96,5H5.04Z'
const showQuick = ref(false)
const quickInputs = ref<Record<string, QuickFilterInput>>({})
const filterButtonLabel = computed(() => showQuick.value || schema.value?.grid.quickFiltersAlwaysVisible
  ? t('ui.clear_filters', 'Clear quick filters') : t('ui.quick_filter', 'Quick filter'))
const advancedFilter = shallowRef<Filter>()
const quickError = ref('')
let filterTimer: ReturnType<typeof setTimeout> | undefined
onScopeDispose(() => clearTimeout(filterTimer))
const memory = useFilterMemory()
let memoryId = ''
function initializeFilters(next: GridSchema): GridQuery {
  clearTimeout(filterTimer)
  clearTimeout(searchTimer)
  search.value = ''
  advancedFilter.value = undefined
  quickError.value = ''
  const key = JSON.stringify([memory.view(), next.grid.id, next.schemaVersion])
  memoryId = next.grid.persistentQuickFilter ? key : ''
  quickInputs.value = memoryId ? { ...memory.entries.get(key) } : {}
  showQuick.value = Object.keys(quickInputs.value).length > 0
  return { filters: currentFilter(columns(next, { columns: next.columns })) }
}
function currentFilter(fields = headers.value): Filter | undefined {
  const terms: Filter[] = []
  if (advancedFilter.value) terms.push(advancedFilter.value)
  for (const f of fields) {
    const input = quickInputs.value[f.id]
    if (!input) continue
    const term = quickExpression(f, input, t)
    if (term) terms.push(term)
  }
  return terms.length > 1 ? { and: terms } : terms[0]
}
function remember() {
  if (!memoryId) return
  if (Object.keys(quickInputs.value).length) memory.entries.set(memoryId, { ...quickInputs.value })
  else memory.entries.delete(memoryId)
}
function applyFilters() {
  clearTimeout(filterTimer)
  try {
    const filters = currentFilter()
    quickError.value = ''
    reload({ page: 1, filters })
  } catch (err) { quickError.value = messageOf(err) }
}
function updateQuick(id: string, input: QuickFilterInput) {
  quickInputs.value[id] = input
  if (!input.from && !input.to && (input.value == null || input.value === '' || (Array.isArray(input.value) && !input.value.length))) {
    delete quickInputs.value[id]
  }
  clearTimeout(filterTimer)
  if (memoryId) {
    try { currentFilter(); remember() } catch { /* Keep the last valid filter. */ }
  }
  filterTimer = setTimeout(applyFilters, 300)
}
function applyAdvanced(filter?: Filter) {
  advancedFilter.value = filter
  applyFilters()
}
function toggleQuick() {
  if (!schema.value?.grid.quickFiltersAlwaysVisible) {
    showQuick.value = !showQuick.value
    if (showQuick.value) return
  }
  if (!Object.keys(quickInputs.value).length) return
  quickInputs.value = {}
  remember()
  applyFilters()
}
async function openPage() {
  if (props.routePath && window.location.pathname !== props.routePath) await restoreView()
  else await reload({}, true)
}
onMounted(() => {
  window.addEventListener('popstate', restoreView)
  void openPage()
})
onScopeDispose(() => {
  if (typeof window !== 'undefined') window.removeEventListener('popstate', restoreView)
})
watch([() => props.source, () => props.routePath], () => {
  controller?.abort()
  clearTimeout(filterTimer)
  clearTimeout(searchTimer)
  acting.value = false
  dialog.value = null
  confirmDiscard.value = false
  selected.value = []
  notice.value = ''
  replaceSource(props.source)
  void openPage()
})
async function refresh() {
  await load({}, false, true)
  if (!error.value) emit('refreshed')
}
defineExpose({ reload, refresh, schema, page })
const selectionActions = computed(() => page.value && schema.value?.grid.rowSelection
  ? actionsFor(schema.value, page.value, null, 'selection') : [])
const toast = useGomniumNotifications()
const gridDialog = ref<InstanceType<typeof GomniumDialog>>()
const formDirty = ref(false)
const formBusy = ref(false)
watch(dialog, () => { formDirty.value = false; formBusy.value = false })
watch(error, message => { if (message) toast?.error(message) })
const confirmText = computed(() => {
  const state = dialog.value
  if (state?.kind !== 'confirm') return ''
  if (state.action.id !== 'delete') return t('ui.confirm_action', 'Continue with this action?')
  return (state.row && props.deleteMessage?.(state.row)) || t('ui.delete_record', 'This record will be deleted.')
})
const actionIcons = new Map([
  ['edit', '$edit'],
  ['delete', '$close'],
  ['details', 'svg:M1 12s4-7.5 11-7.5S23 12 23 12s-4 7.5-11 7.5S1 12 1 12Zm2.5 0c1.8 2.6 4.8 5.5 8.5 5.5s6.7-2.9 8.5-5.5c-1.8-2.6-4.8-5.5-8.5-5.5S5.3 9.4 3.5 12ZM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z']
])
const rowIcon = (action: GridAction) => action.icon || actionIcons.get(action.id)
const captions: Record<string, string> = { details: 'View', edit: 'Edit', delete: 'Delete', create: 'Create' }
const actionLabel = (a: GridAction) => label(a.labelKey, a.label || t('actions.' + a.id, captions[a.id] || a.id))
const viewRoutes = inject(gridViewRoutes, null)
const canRun = (a: GridAction) => a.enabled && (a.viewRoute ? viewRoutes?.has(a.viewRoute) : props.handlers?.[a.id] || (
  ['create', 'details', 'edit', 'delete'].includes(a.id) && props.source.supports(a.route) &&
  (a.id !== 'edit' || props.source.supports(props.detailRoute))
))
function cellText(field: GridField, value: unknown): string {
  if (Array.isArray(value)) return value.map(item => cellText(field, item)).join(', ') || '—'
  if (field.type === 'date' || field.type === 'datetime') return formatDate(value, field.type)
  const choice = field.choices?.find(option => option.value === value)
  if (choice) return label(choice.labelKey, displayValue(value))
  if (typeof value === 'boolean') return value ? t('ui.yes', 'Yes') : t('ui.no', 'No')
  return displayFieldValue(field, value)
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
  const advertised = current.find(a => a.id === action.id)
  if (!advertised || !canRun(advertised)) return
  action = advertised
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
    if (action.viewRoute) {
      const navigate = viewRoutes?.get(action.viewRoute)
      if (!navigate) return
      await navigate(context)
      if (signal.aborted) return
      emit('action', context)
    } else if (props.handlers?.[action.id]) {
      await props.handlers[action.id](context)
      if (signal.aborted) return
      emit('action', context)
      await reload()
    } else if (action.id === 'delete') {
      await props.source.call(action.route, { row, signal })
      if (signal.aborted) return
      if (row) emit('deleted', row)
      toast?.success(t('ui.deleted', 'Record deleted.'))
      await reload()
    } else if (['details', 'edit', 'create'].includes(action.id)) {
      await openView(action, row, signal)
      if (props.routePath && dialog.value && !signal.aborted) {
        const suffix = action.id === 'create' ? 'create' : action.id + '/' + encodeURIComponent(row!.key!)
        pushRoute(window, props.routePath + '/' + suffix)
      }
    } else {
      throw new Error('Register an action handler for ' + action.id)
    }
  } catch (e) {
    if (!signal.aborted) { notice.value = messageOf(e); toast?.error(notice.value) }
  } finally { if (!signal.aborted) acting.value = false }
}
async function openView(action: GridAction, row: GridRow | undefined, signal: AbortSignal) {
  const view = action.id === 'details' ? 'detail' : action.id === 'edit' ? 'update' : 'create'
  const [viewSchema, record] = await Promise.all([
    props.source.viewSchema?.(view, signal) ?? schema.value!,
    action.id === 'create' ? {} : props.source.call<Values>(
    action.id === 'details' ? action.route : props.detailRoute, { row, signal })
  ])
  if (signal.aborted) return
  if (action.id === 'details') { dialog.value = { kind: 'details', fields: viewSchema.fields, action, row, record }; return }
  const mode: EditMode = action.id === 'edit' ? 'update' : 'create'
  let form = projectAssignments({ schema: viewSchema, mode, fields: formFields(viewSchema, mode, record), record },
    route => props.source.supports(route))
  if (props.prepareForm) form = await props.prepareForm({ ...form, schema: viewSchema, mode })
  if (!signal.aborted) dialog.value = { kind: mode, action, row, ...form }
}

async function restoreView() {
  const base = props.routePath
  const path = window.location.pathname
  if (!base || (path !== base && !path.startsWith(base + '/'))) return
  controller?.abort()
  controller = new AbortController()
  const { signal } = controller
  dialog.value = null
  acting.value = true
  try {
    if (path === base) {
      await reload({}, true)
      return
    }
    const [mode, key] = path.slice(base.length + 1).split('/')
    if (!['create','edit','details'].includes(mode)) return
    const table = await props.source.schema(signal)
    if (signal.aborted) return
    schema.value = table
    const action = table.actions?.find(a => a.id === mode && canRun(a) && !a.viewRoute && !props.handlers?.[a.id])
    if (!action) throw new Error(t('ui.action_unavailable','This action is unavailable.'))
    await openView(action, key ? { key:decodeURIComponent(key), values:{} } : undefined, signal)
  } catch (e) {
    if (!signal.aborted) {
      toast?.error(messageOf(e))
      window.history.replaceState(window.history.state, '', base)
      await reload({}, true)
    }
  } finally { if (!signal.aborted) acting.value = false }
}
function returnToTable(refresh = false) {
  dialog.value = null
  if (props.routePath && window.location.pathname !== props.routePath) {
    pushRoute(window, props.routePath)
    if (!page.value || refresh) void reload({}, true)
  }
}
async function save(body: Values) {
  const edit = dialog.value
  if (!edit || (edit.kind !== 'create' && edit.kind !== 'update')) throw new Error('Editor is closed')
  const source = props.source
  const signal = controller?.signal
  const payload = props.beforeSave ? await props.beforeSave(body, edit) : body
  if (edit !== dialog.value || source !== props.source || signal?.aborted) throw new Error('Editor is closed')
  await source.call(edit.action.route, { row: edit.row, body: payload, signal })
}
function saved() {
  const mode = dialog.value?.kind
  if (mode !== 'create' && mode !== 'update') return
  if (props.routePath) returnToTable(true)
  else { dialog.value = null; void reload() }
  emit('saved', mode)
}
const detailFields = computed(() => {
  const current = dialog.value
  return current?.kind === 'details' ? current.fields.filter(f => f.views.detail && Object.hasOwn(current.record, f.id)) : []
})
const pageEdit = computed(() => props.editorPresentation === 'page' && (dialog.value?.kind === 'create' || dialog.value?.kind === 'update' || (!!props.routePath && dialog.value?.kind === 'details')))
useUnsavedChanges(() => pageEdit.value && formDirty.value, () => pageEdit.value && formBusy.value)
const confirmDiscard = ref(false)
function closeEditor() {
  if (!pageEdit.value) return gridDialog.value?.close()
  if (formBusy.value) return
  if (formDirty.value) confirmDiscard.value = true
  else returnToTable()
}
function DetailsView() {
  const view = dialog.value
  if (view?.kind !== 'details') return null
  return h('dl', detailFields.value.flatMap(f => {
    const value = view.record[f.id]
    const slot = slots[`detail-${f.id}`]
    return [h('dt', label(f.labelKey, f.label || f.id)), h('dd', slot ? slot({ record:view.record, value }) : cellText(f, value))]
  }))
}
function EditorView() {
  const edit = dialog.value
  if (!edit || (edit.kind !== 'create' && edit.kind !== 'update')) return null
  const editorSlots = Object.fromEntries(Object.entries(slots).filter(([key]) =>
    key.startsWith('field-') || ['editor-fields', 'before-fields', 'after-fields', 'form-layout', 'form-actions'].includes(key)))
  return h(GomniumEditor, { fields: edit.fields, mode: edit.kind, record: edit.record, source: props.source,
    pageLayout: pageEdit.value, layoutKey: props.editorLayoutUser && JSON.stringify([props.editorLayoutUser, schema.value?.grid.id, edit.kind]),
    renderers: props.renderers, save, onSaved: saved, onCancel: closeEditor,
    onDirty: (dirty: boolean) => { formDirty.value = dirty }, onBusy: (busy: boolean) => { formBusy.value = busy } }, editorSlots)
}
</script>
<template>
  <section class="gm-grid" :class="{ 'gm-panel': panel && !pageEdit }" :aria-busy="busy">
    <template v-if="schema && !pageEdit">
      <header v-if="slots.heading || (showPageTitle && schema.grid.showTitle) || (schema.grid.showDescription && schema.grid.description) || showRefresh || slots['heading-actions']" class="gm-heading">
        <div>
          <slot name="heading" :schema="schema">
            <h1 v-if="showPageTitle && schema.grid.showTitle">{{ label(schema.grid.titleKey, schema.grid.title || schema.grid.id) }}</h1>
            <p v-if="schema.grid.showDescription && schema.grid.description" class="gm-description">{{ label(schema.grid.descriptionKey, schema.grid.description) }}</p>
          </slot>
        </div>
        <GomniumPageActions v-if="showRefresh || slots['heading-actions']" :refresh="showRefresh ? refresh : undefined" :busy="busy || acting" :paused="!!dialog || pauseRefresh">
          <slot name="heading-actions" />
        </GomniumPageActions>
      </header>
      <slot name="summary" :schema="schema" />
      <div class="gm-toolbar">
        <slot name="primary-actions" />
        <VBtn v-for="a in actions()" :key="a.id" color="primary" :disabled="acting || !canRun(a)" @click="run(a)">{{ actionLabel(a) }}</VBtn>
        <slot name="after-primary-actions" :schema="schema" :query="query" :reload="reload" />
        <VBtn v-for="a in selectionActions" :key="a.id" :disabled="!selected.length || acting || !canRun(a)" @click="run(a)">{{ actionLabel(a) }}</VBtn>
        <VTextField v-if="!hideQuickSearch && schema.grid.quickSearch && headers.some(f => f.searchable)" class="gm-search" variant="outlined" density="compact" hide-details clearable :label="t('ui.search','Search')" :model-value="search" @update:model-value="searchRows" />
        <slot name="toolbar" :schema="schema" :reload="reload" :query="query" />
        <div v-if="schema.grid.filtering && schema.grid.advancedFilter && headers.some(quickControl)" class="gm-filter-tools">
          <VBtn v-if="!schema.grid.quickFiltersAlwaysVisible || Object.keys(quickInputs).length" size="small"
            :variant="showQuick || schema.grid.quickFiltersAlwaysVisible ? 'flat' : 'outlined'" color="primary"
            :icon="showQuick || schema.grid.quickFiltersAlwaysVisible ? filterRemove : filterOutline"
            :aria-label="filterButtonLabel" :title="filterButtonLabel"
            :aria-expanded="schema.grid.quickFiltersAlwaysVisible ? undefined : showQuick" @click="toggleQuick" />
        </div>
      </div>
      <slot v-if="slots.filters && schema.grid.filtering && schema.grid.advancedFilter" name="filters" :schema="schema" :apply="applyAdvanced" />
    </template>
    <VAlert v-if="quickError" type="warning">{{ quickError }}</VAlert>
    <VAlert v-if="error || notice" type="error" class="my-3">{{ error || notice }}
      <VBtn v-if="error" variant="text" @click="reload({}, true)">{{ t('ui.reload', 'Reload') }}</VBtn>
    </VAlert>
    <template v-if="schema && headers.length && !pageEdit">
      <VCard variant="outlined" rounded="lg" class="gm-grid-surface pa-4">
      <VProgressLinear :active="busy || acting" absolute location="top" indeterminate :aria-label="t('ui.loading', 'Loading')" />
      <VDataTableServer class="gm-table" :items="page?.rows || []" :headers="[]" item-value="key"
        :items-length="page?.pagination.totalRows ?? ((query.page || 1) + (page?.pagination.hasNext ? 1 : 0)) * (query.pageSize || 10)" :items-per-page="query.pageSize" :page="query.page"
        :items-per-page-options="schema.grid.allowedPageSizes" @update:page="reload({page:$event})"
        @update:items-per-page="reload({page:1,pageSize:$event})" hover :striped="schema.grid.stripedRows ? 'even' : undefined">
        <thead><tr class="gm-header-row">
          <template v-for="group in columnGroups" :key="group">
            <th v-if="group === 'actions'" class="gm-action-column">{{ t('ui.actions', 'Actions') }}</th>
            <template v-else>
              <th v-if="schema.grid.rowSelection">{{ t('ui.select', 'Select') }}</th>
              <th v-for="f in headers" :key="f.id" :aria-sort="sorts[0]?.field === f.id ? (sorts[0].direction === 'asc' ? 'ascending' : 'descending') : undefined">
                <button v-if="f.sortable" type="button" :disabled="!sortByField.has(f.id) && sorts.length >= maxSortFields" @click="reload({ page: 1, sort: nextSort(sorts, f) })">
                  {{ label(f.labelKey, f.label || f.id) }}
                  <span class="gm-sort-indicator" :class="{ invisible: !sortByField.has(f.id) }" aria-hidden="true">
                    <span class="gm-sort-arrow"><template v-if="sortByField.has(f.id)">{{ sortByField.get(f.id)?.direction === 'asc' ? '↑' : '↓' }}</template></span>
                    <span :class="{ 'gm-sort-priority': sortByField.has(f.id) }" class="gm-sort-number">{{ sortByField.get(f.id)?.priority }}</span>
                  </span>
                  <span v-if="sortByField.has(f.id)" class="d-sr-only">{{ sortDescription(f.id) }}</span>
                </button><template v-else>{{ label(f.labelKey, f.label || f.id) }}</template>
              </th>
            </template>
          </template>
        </tr>
        <tr v-if="(showQuick || schema.grid.quickFiltersAlwaysVisible) && schema.grid.filtering && schema.grid.advancedFilter && headers.some(quickControl)" class="gm-quick-filter-row" :aria-label="t('ui.filters', 'Column quick filters')">
          <template v-for="group in columnGroups" :key="group">
            <td v-if="group === 'actions'" class="gm-action-column" />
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
            <td v-if="group === 'actions'" class="gm-action-column"><div class="gm-actions">
              <slot name="row-actions" :row="row" :actions="rowActions(row)" :run="(a: GridAction) => run(a, row)">
                <VBtn v-for="a in rowActions(row)" :key="a.id" variant="text" size="small" :aria-label="actionLabel(a)" :title="a.reasonKey || actionLabel(a)"
                  :icon="rowIcon(a)"
                  :text="rowIcon(a) ? undefined : actionLabel(a)" :disabled="acting || !canRun(a)" @click="run(a, row)" />
              </slot>
            </div></td>
            <template v-else>
              <td v-if="schema.grid.rowSelection"><VCheckboxBtn v-model="selected" :value="row.key" :aria-label="t('ui.select_row', 'Select row {{.Number}}', { Number: i + 1 })" /></td>
              <td v-for="f in headers" :key="f.id"><slot :name="`cell-${f.id}` as const" :field="f" :row="row" :value="row.values[f.id]">{{ cellText(f, row.values[f.id]) }}</slot></td>
            </template>
          </template>
        </tr></tbody>
        <template v-if="slots.pagination || page?.pagination.totalRows == null || !schema.grid.pagination || !page?.rows.length" #bottom>
          <div v-if="page && !page.rows.length && !error" role="status" class="gm-empty">
            <slot name="empty"><VIcon aria-hidden="true" size="20" icon="svg:M3 4h18v16H3V4zm2 2v3h14V6H5zm0 5v7h14v-7H5z" />{{ t('ui.empty', 'No records found.') }}</slot>
          </div>
          <slot v-if="page?.rows.length && schema.grid.pagination" name="pagination" :page="page" :schema="schema" :reload="reload">
            <GridPagination :pagination="page.pagination" :sizes="schema.grid.allowedPageSizes" :row-count="page.rows.length" @change="reload($event)" />
          </slot>
        </template>
      </VDataTableServer>
      </VCard>
    </template>
    <GomniumConfirmDialog v-if="dialog?.kind === 'confirm'" :model-value="true"
      :title="dialog.action.id === 'delete' ? t('ui.confirm_delete', 'Are you sure you want to delete?') : actionLabel(dialog.action) + '?'"
      :confirm-label="actionLabel(dialog.action)" :destructive="dialog.action.id === 'delete'"
      @cancel="dialog = null" @confirm="run(dialog.action, dialog.row, true)">
      <slot name="confirmation" :action="dialog.action" :row="dialog.row">{{ confirmText }}</slot>
    </GomniumConfirmDialog>
    <GomniumEditPage class="gm-grid-edit-page" v-else-if="pageEdit && dialog" :busy="formBusy" @back="closeEditor">
      <h2 class="mb-3">{{ actionLabel(dialog.action) }}</h2>
      <DetailsView v-if="dialog.kind === 'details'" />
      <EditorView v-else />
      <GomniumConfirmDialog v-model="confirmDiscard" :title="t('ui.discard_title','Discard changes?')" :confirm-label="t('ui.discard','Discard')" destructive @confirm="returnToTable()" />
    </GomniumEditPage>
    <GomniumDialog v-else-if="dialog" ref="gridDialog" :model-value="true" :title="actionLabel(dialog.action)"
      :fullscreen="editorFullscreen && (dialog.kind === 'create' || dialog.kind === 'update')"
      :close-icon="dialog.kind === 'details'" :dirty="formDirty" :busy="formBusy" @close="returnToTable()">
      <DetailsView v-if="dialog.kind === 'details'" />
      <EditorView v-else />
    </GomniumDialog>
  </section>
</template>
<style scoped>
.gm-grid-edit-page :deep(.gm-edit-content) {position:relative}
.gm-grid-edit-page h2 {padding-inline-end:3rem; margin-block-start:0}
.gm-grid-edit-page :deep(.gm-layout-menu) {position:absolute; inset-block-start:clamp(1rem,1.5vw,1.5rem); inset-inline-end:clamp(1rem,1.5vw,1.5rem)}
.gm-grid-edit-page :deep(footer) {position:static;background:transparent}
.gm-empty { display:flex; align-items:center; justify-content:center; gap:.6rem; padding:1.75rem 1rem; color:rgba(var(--v-theme-on-surface),.68); }
.gm-grid { min-width: 0; }
.gm-grid-surface { background:rgb(var(--v-theme-surface)); border-color:rgba(var(--v-border-color),.15); }
.gm-search { flex:1 1 22rem; max-width:min(100%, 22rem); min-width:0; }
.gm-panel { background:rgb(var(--v-theme-surface)); border:1px solid rgba(var(--v-border-color),.16); border-radius:.85rem; padding:clamp(1rem,1.5vw,1.5rem); }
.gm-grid h1 { margin:0; line-height:1.15; font-size: clamp(1.7rem, 4vw, 2.35rem); font-weight: 650; letter-spacing: -.035em; }
.gm-description { margin:.35rem 0 0; }
.gm-toolbar,.gm-actions,.gm-filter-tools { display:flex; gap:.5rem; align-items:center; }
.gm-action-column { width:1%; white-space:nowrap; }
.gm-actions { gap:.125rem; width:max-content; }
.gm-actions :deep(.v-btn--icon) { width:2rem; height:2rem; }
.gm-toolbar { flex-wrap:wrap; margin-block:1rem; }
.gm-toolbar:empty { display:none; }
.gm-filter-tools { flex-wrap:wrap; justify-content:flex-end; margin-inline-start:auto; }
.gm-heading { display:flex; align-items:center; justify-content:space-between; gap:1rem; margin-bottom:1rem; }
.gm-table :deep(.v-data-table-footer__items-per-page > .v-select) { width:4.25rem; }
.gm-table :deep(.v-data-table-footer__items-per-page .v-field) { font-size:.8125rem; --v-field-padding-start:.5rem; --v-field-padding-end:0px; padding-inline-end:.375rem; --v-input-control-height:1.625rem; --v-field-input-padding-top:0px; --v-field-input-padding-bottom:0px; }
.gm-table th { white-space:nowrap; }
.gm-quick-filter-row > td { vertical-align: top; }
.gm-header-row > th {

  font-weight:600;
}

.gm-table th button {
  appearance:none; background:none; border:0; padding:.45rem 0; display:inline-flex; align-items:center;
  gap:.25rem; width:100%; font:inherit; color:inherit; cursor:pointer;
}
.gm-table th button:focus-visible { outline:2px solid rgb(var(--v-theme-primary)); outline-offset:2px; }
.gm-sort-indicator { display:inline-flex; align-items:center; gap:.25rem; }
.gm-sort-indicator.invisible { visibility:hidden; }
.gm-sort-arrow { width:1em; }
.gm-sort-number { display:inline-grid; place-items:center; min-width:1.35em; height:1.35em; border-radius:50%;
  font-size:.75rem; font-weight:600; background:rgb(var(--v-theme-primary)); color:rgb(var(--v-theme-on-primary)); }
.gm-table th button:disabled { opacity:.45; cursor:default; }
dt { font-weight:600; } dd { margin-bottom:.7rem; overflow-wrap:anywhere; }
</style>
