<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { VBtn, VBtnToggle, VCard, VCardActions, VDatePicker, VMenu, VTextField } from 'vuetify/components'
import { useTranslate } from '../locale.js'
import { useGomniumDateFormat } from '../preferences.js'
import type { QuickFilterInput } from '../quickFilters.js'
import type { GridField } from '../types.js'
import GridTemporalInput from './GridTemporalInput.vue'

const props = defineProps<{ field: GridField; input: QuickFilterInput; label: string }>()
const emit = defineEmits<{ change: [value: QuickFilterInput] }>()
const t = useTranslate(), format = useGomniumDateFormat()
type Mode = 'between' | 'from' | 'to'
const open = ref(false), mode = ref<Mode>('between'), days = ref<Date[]>([])
const times = ref({ from: '', to: '' })
const sides = computed(() => mode.value === 'between' ? ['from', 'to'] as const : [mode.value])
const titles = computed(() => ({ between: t('ui.between', 'Between'), from: t('ui.from', 'From'), to: t('ui.until', 'Until') }))
const modes = computed(() => {
  const ops = props.field.filterOperators || []
  return (['from','between','to'] as const).filter(m => m === 'between' || (ops.includes('eq') && ops.includes(m === 'from' ? 'after' : 'before')))
})
const display = (s: string) => format(s, s.includes('T') ? 'datetime' : 'date')
const summary = computed(() => {
  const { from, to } = props.input
  if (from && to) return display(from) + ' – ' + display(to)
  return from ? titles.value.from + ' ' + display(from) : to ? titles.value.to + ' ' + display(to) : ''
})
watch(open, visible => {
  if (!visible) return
  const { from, to } = props.input
  mode.value = from && !to ? 'from' : to && !from ? 'to' : 'between'
  days.value = [from, to].filter((s): s is string => !!s).map(s => new Date(s.slice(0,10) + 'T00:00:00'))
  times.value = { from: from?.split('T')[1] || '', to: to?.split('T')[1] || '' }
})
function selectMode(value: Mode) {
  if (mode.value === value) return
  mode.value = value
  days.value = []
  times.value = { from: '', to: '' }
}
function selectDays(value: unknown) {
  const dates = (Array.isArray(value) ? value : [value]).filter((d): d is Date => d instanceof Date)
  // Vuetify clears a range when the second click is on its starting day.
  days.value = mode.value === 'between' && !dates.length && days.value.length === 1
    ? [days.value[0], days.value[0]] : dates
  if (!props.field.confirmDateFilter) apply()
}
function selectTime(side: 'from' | 'to', value: string | null) {
  times.value[side] = value || ''
  if (!props.field.confirmDateFilter) apply(false)
}
function bound(day: Date, time: string) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return day.getFullYear() + '-' + pad(day.getMonth()+1) + '-' + pad(day.getDate()) + (time ? 'T' + time : '')
}
const ready = computed(() => {
  if (mode.value !== 'between') return days.value.length === 1
  if (days.value.length < 2) return false
  return +days.value[0] !== +days.value[1] || !times.value.to || times.value.from <= times.value.to
})
function apply(close = true) {
  if (!ready.value) return
  const result: QuickFilterInput = {}
  if (mode.value !== 'to') result.from = bound(days.value[0], times.value.from)
  if (mode.value !== 'from') result.to = bound(days.value[days.value.length - 1], times.value.to)
  emit('change', result)
  if (close) open.value = false
}
</script>
<template>
  <VMenu v-model="open" :close-on-content-click="false">
    <template #activator="{ props: activator }">
      <VTextField v-bind="activator" readonly clearable variant="outlined" density="compact" hide-details
        prepend-inner-icon="$calendar" :aria-label="label" :placeholder="t('ui.date_range','Date range')" :model-value="summary"
        @click:clear.stop="emit('change', {}); open = false" />
    </template>
    <VCard>
      <VBtnToggle :model-value="mode" mandatory density="compact" color="primary" class="ma-2" @update:model-value="selectMode">
        <VBtn v-for="m in modes" :key="m" :value="m">{{ titles[m] }}</VBtn>
      </VBtnToggle>
      <VDatePicker hide-header :multiple="mode === 'between' ? 'range' : false"
        :model-value="mode === 'between' ? days : days[0] ?? null" @update:model-value="selectDays" />
      <div v-if="field.type === 'datetime'" class="d-flex ga-2 px-3">
        <GridTemporalInput v-for="side in sides" :key="side" type="time" :label="titles[side] + ' · ' + t('ui.time','Time')"
          density="compact" hide-details :model-value="times[side]" @update:model-value="selectTime(side, $event)" />
      </div>
      <VCardActions v-if="field.confirmDateFilter" class="justify-end">
        <VBtn @click="open = false">{{ t('ui.cancel','Cancel') }}</VBtn>
        <VBtn color="primary" :disabled="!ready" @click="apply()">{{ t('ui.apply','Apply') }}</VBtn>
      </VCardActions>
    </VCard>
  </VMenu>
</template>
