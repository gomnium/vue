<script setup lang="ts">
import { displayFieldValue } from '../core.js'
import { useTranslate } from '../locale.js'
import { computed, ref } from 'vue'
import { VCheckbox, VSelect, VTextarea, VTextField } from 'vuetify/components'
import GridTemporalInput from './GridTemporalInput.vue'
import RelationSelect from './RelationSelect.vue'
import type { Component } from 'vue'
import type { FieldType, GridField, GridSource, OptionValue } from '../types.js'
const t = useTranslate()
const props = defineProps<{ field: GridField; modelValue?: unknown; source: GridSource; renderers?: Record<string, Component> }>()
const emit = defineEmits<{ 'update:modelValue': [value: unknown] }>()
const f = computed(() => props.field)
const custom = computed(() => {
  const { renderers } = props
  const { component, type } = f.value
  if (renderers && component && Object.hasOwn(renderers, component)) return renderers[component]
  if (renderers && Object.hasOwn(renderers, type)) return renderers[type]
})
const inputTypes: Partial<Record<FieldType, string>> = { integer: 'number', float: 'number', date: 'date',
  datetime: 'datetime-local', time: 'time', decimal: 'text' }
const inputType = computed(() => {
  const { inputType, component, type } = f.value
  if (inputType && ['text', 'email', 'tel', 'url', 'search', 'password', 'number'].includes(inputType)) return inputType
  if (type === 'string' && component === 'email') return 'email'
  return inputTypes[type] || 'text'
})
const rules = computed(() => [
  (v: unknown) => !f.value.required || (v != null && (typeof v !== 'string' || !!v.trim()) && (!Array.isArray(v) || v.length > 0)) || t('ui.required', 'Required'),
  (v: unknown) => !Array.isArray(v) || v.length >= (f.value.minSelections || 0) || t('ui.select_more', 'Select more values'),
  (v: unknown) => !Array.isArray(v) || f.value.maxSelections == null || v.length <= f.value.maxSelections || t('ui.too_many', 'Too many selections')
])
const label = computed(() => {
  const text = t(f.value.labelKey, f.value.label || f.value.id)
  return f.value.required ? text + ' *' : text
})
const bind = computed(() => ({ label: label.value, 'aria-required': f.value.required || undefined, hint: t(f.value.descriptionKey, f.value.description || ''),
  rules: rules.value, disabled: f.value.disabled || f.value.readOnly }))
const jsonText = ref(props.modelValue == null ? '' : JSON.stringify(props.modelValue, null, 2))
function jsonRule(v: unknown) {
  if (typeof v !== 'string' || !v.trim()) return !f.value.required || t('ui.required', 'Required')
  try { JSON.parse(v); return true } catch { return t('ui.invalid_json', 'Enter valid JSON') }
}
function setJSON(v: string | null) {
  jsonText.value = v ?? ''
  if (jsonRule(v) === true) emit('update:modelValue', v?.trim() ? JSON.parse(v) : null)
}
function set(v: unknown) {
  if (v === '' || v == null) v = f.value.nullable ? null : (f.value.type === 'string' || f.value.type === 'text' ? '' : undefined)
  else if (['integer', 'float'].includes(f.value.type)) v = Number(v)
  else if (f.value.type === 'datetime') {
    const date = new Date(String(v))
    if (Number.isNaN(+date)) return
    v = date.toISOString()
  } else if (f.value.type === 'time' && /^\d{2}:\d{2}$/.test(String(v))) v = String(v) + ':00'
  emit('update:modelValue', v)
}
const relationValue = computed(() => {
  const isId = (v: unknown): v is OptionValue => typeof v === 'string' || typeof v === 'number'
  const value = props.modelValue
  return Array.isArray(value) ? value.filter(isId) : isId(value) ? value : null
})
const enumValue = computed(() => Array.isArray(props.modelValue) ? props.modelValue.filter((v): v is string => typeof v === 'string') :
  typeof props.modelValue === 'string' ? props.modelValue : null)
const inputValue = computed(() => {
  if (f.value.type !== 'datetime' || !props.modelValue) return props.modelValue == null ? null : String(props.modelValue)
  const d = new Date(String(props.modelValue))
  return Number.isNaN(+d) ? '' : new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19)
})
</script>
<template>
  <VTextField v-if="field.readOnly" :label="label" :model-value="displayFieldValue(field, modelValue)" readonly hide-details="auto" />
  <component v-else-if="custom" :is="custom" :field="field" :label="label" :aria-required="field.required || undefined" :model-value="modelValue" :source="source" @update:model-value="set" />
  <RelationSelect v-else-if="field.relation?.optionsRoute" v-bind="bind" :field="field" :source="source" :model-value="relationValue" @update:model-value="set" />
  <VSelect v-else-if="field.type === 'enum' || field.type === 'set'" v-bind="bind" :model-value="enumValue"
    item-title="label" item-value="value" :items="(field.values ?? field.choices?.map(c => c.value) ?? []).map(value => ({ value, label: t(field.choices?.find(c => c.value === value)?.labelKey, value) }))" :multiple="field.type === 'set'" :clearable="field.nullable" @update:model-value="set" />
  <VCheckbox v-else-if="field.type === 'boolean' && !field.nullable" v-bind="bind" :model-value="modelValue" @update:model-value="set" />
  <VSelect v-else-if="field.type === 'boolean'" v-bind="bind" :items="[{ title: t('ui.yes', 'Yes'), value: true }, { title: t('ui.no', 'No'), value: false }]" clearable :model-value="typeof modelValue === 'boolean' ? modelValue : null" @update:model-value="set" />
  <VTextarea v-else-if="field.type === 'json'" v-bind="bind" :rules="[jsonRule]" :model-value="jsonText" @update:model-value="setJSON" />
  <VTextarea v-else-if="field.type === 'text'" v-bind="bind" :maxlength="field.maxLength" :model-value="inputValue" @update:model-value="set" />
  <GridTemporalInput v-else-if="['date','datetime','time'].includes(field.type)" v-bind="bind" :type="field.type" :model-value="inputValue" @update:model-value="set" />
  <VTextField v-else v-bind="bind" :type="inputType" :min="field.min" :max="field.max"
    :minlength="field.minLength" :maxlength="field.maxLength" :pattern="field.pattern"
    :step="field.type === 'integer' ? 1 : 'any'" :inputmode="field.type === 'decimal' ? 'decimal' : undefined"
    :model-value="inputValue" @update:model-value="set" />
</template>
