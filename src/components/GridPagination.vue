<script setup lang="ts">
import { useTranslate } from '../locale.js'
import { computed } from 'vue'
import { VBtn } from 'vuetify/components'
import type { GridQuery, Pagination } from '../types.js'

const t = useTranslate()
const props = defineProps<{ pagination: Pagination; sizes: number[]; rowCount: number }>()
const emit = defineEmits<{ change: [query: GridQuery] }>()
const start = computed(() => props.rowCount ? (props.pagination.page - 1) * props.pagination.pageSize + 1 : 0)
const range = computed(() => props.rowCount ? start.value + '–' + (start.value + props.rowCount - 1) : '0')
const rowLabel = computed(() => props.pagination.totalRows == null
  ? t('ui.range', '{{.Range}} rows', { Range: range.value })
  : t('ui.range_total', '{{.Range}} of {{.Total}} rows', { Range: range.value, Total: props.pagination.totalRows }))
const pageLabel = computed(() => props.pagination.totalPages
  ? t('ui.page_total', 'Page {{.Page}} of {{.Total}}', { Page: props.pagination.page, Total: props.pagination.totalPages })
  : t('ui.page', 'Page {{.Page}}', { Page: props.pagination.page }))
function resize(event: Event) {
  const pageSize = Number((event.target as HTMLSelectElement).value)
  if (props.sizes.includes(pageSize)) emit('change', { page: 1, pageSize })
}
</script>
<template>
  <nav class="gm-pagination" :aria-label="t('ui.pagination', 'Table pagination')">
    <label class="gm-size">{{ t('ui.rows_per_page', 'Rows per page') }}
      <select :value="pagination.pageSize" @change="resize">
        <option v-for="size in sizes" :key="size" :value="size">{{ size }}</option>
      </select>
    </label>
    <span role="status" class="gm-page-status">
      <span>{{ rowLabel }}</span>
      <span>{{ pageLabel }}</span>
    </span>
    <div class="gm-page-buttons">
      <VBtn variant="text" icon="$first" :aria-label="t('ui.first', 'First page')" :title="t('ui.first', 'First page')" :disabled="!pagination.hasPrevious" @click="emit('change', { page: 1 })" />
      <VBtn variant="text" icon="$prev" :aria-label="t('ui.previous', 'Previous page')" :title="t('ui.previous', 'Previous page')" :disabled="!pagination.hasPrevious" @click="emit('change', { page: pagination.page - 1 })" />
      <VBtn variant="text" icon="$next" :aria-label="t('ui.next', 'Next page')" :title="t('ui.next', 'Next page')" :disabled="!pagination.hasNext" @click="emit('change', { page: pagination.page + 1 })" />
      <VBtn variant="text" v-if="pagination.totalPages != null" icon="$last" :aria-label="t('ui.last', 'Last page')" :title="t('ui.last', 'Last page')" :disabled="!pagination.hasNext" @click="emit('change', { page: pagination.totalPages })" />
    </div>
  </nav>
</template>
<style scoped>
.gm-pagination, .gm-size, .gm-page-status, .gm-page-buttons { display:flex; align-items:center; }
.gm-pagination { flex-wrap:wrap; justify-content:flex-end; gap:.5rem 1.25rem; padding:.45rem .65rem; font-size:.85rem; }
.gm-size, .gm-page-status { gap:.65rem; }
.gm-size select { appearance:auto; cursor:pointer; height:1.625rem; font-size:.8125rem; padding:0 .25rem; color:inherit; background-color:rgb(var(--v-theme-surface)); border-bottom:1px solid currentColor; }
.gm-page-status { flex-wrap:wrap; font-variant-numeric:tabular-nums; }
.gm-page-status > span + span { padding-inline-start:.65rem; border-inline-start:1px solid rgba(var(--v-border-color),.22); }
.gm-page-buttons :deep(.v-btn) { width:2.25rem; height:2.25rem; background:transparent; box-shadow:none; color:inherit; }
.gm-page-buttons :deep(.v-btn:disabled) { background:transparent; opacity:1; color:rgba(var(--v-theme-on-surface),.32); }
.gm-page-buttons :deep(.v-btn:disabled .v-btn__overlay) { opacity:0; }
</style>
