<script setup lang="ts">
import { computed } from 'vue'
import { VDateInput, VMenu, VTextField, VTimePicker } from 'vuetify/components'
import { useTranslate } from '../locale.js'

defineOptions({ inheritAttrs: false })
const props = defineProps<{ type: string; label: string; modelValue?: string | null; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: string | null] }>()
const t = useTranslate()
const day = computed(() => props.modelValue?.split('T')[0] || '')
const time = computed(() => props.type === 'time' ? props.modelValue : props.modelValue?.split('T')[1])
function setDate(value: unknown) {
  if (!(value instanceof Date) || Number.isNaN(+value)) return emit('update:modelValue', null)
  const date = [value.getFullYear(), String(value.getMonth()+1).padStart(2,'0'), String(value.getDate()).padStart(2,'0')].join('-')
  emit('update:modelValue', props.type === 'datetime' ? date + 'T' + (time.value || '00:00') : date)
}
function setTime(value: string | null) {
  emit('update:modelValue', props.type === 'datetime' ? day.value + 'T' + (value || '00:00') : value)
}
</script>
<template>
  <VDateInput v-if="type !== 'time'" v-bind="$attrs" :label="label" :disabled="disabled" clearable
    prepend-icon="" prepend-inner-icon="$calendar" :model-value="day ? new Date(day + 'T00:00:00') : null" @update:model-value="setDate" />
  <VMenu v-if="type === 'time' || (type === 'datetime' && day)" :close-on-content-click="false" :disabled="disabled">
    <template #activator="{props: activator}">
      <VTextField v-bind="{ ...$attrs, ...activator }" readonly :disabled="disabled" :label="type === 'time' ? label : label + ' · ' + t('ui.time','Time')" :model-value="time" :clearable="type === 'time'" @click:clear="setTime(null)" />
    </template>
    <VTimePicker format="24hr" :model-value="time || undefined" @update:model-value="setTime" />
  </VMenu>
</template>
