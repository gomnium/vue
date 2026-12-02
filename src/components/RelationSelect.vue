<script setup lang="ts">
import { useTranslate } from '../locale.js'
import { computed, onScopeDispose, ref, watch } from 'vue'
import { VAlert, VAutocomplete, VBtn } from 'vuetify/components'
import type { GridField, GridSource, Option, OptionPage, OptionValue } from '../types.js'
import { messageOf } from '../core.js'
const t = useTranslate()
defineOptions({ inheritAttrs: false })
const props = defineProps<{field: GridField; modelValue?: OptionValue | OptionValue[] | null; source: GridSource; rules?: ((v: unknown) => string | boolean)[]}>()
const emit = defineEmits<{ 'update:modelValue': [value: OptionValue | OptionValue[] | null] }>()
const items = ref<Option[]>([]), search = ref(''), busy = ref(false), error = ref(''), more = ref(false)
const cache = new Map((props.field.selections || []).map(o => [o.value, o]))
let page = 0
let timer: ReturnType<typeof setTimeout> | undefined
let request: AbortController | undefined
const options = computed(() => {
  const selected = [props.modelValue].flat().filter(v => v != null).map(value => cache.get(value) || { value, label: String(value) })
  return [...new Map([...selected, ...items.value].map(o => [o.value, o])).values()]
})
async function load(append = false) {
  request?.abort()
  const local = new AbortController()
  request = local
  busy.value = true
  error.value = ''
  try {
    const next = append ? page + 1 : 1
    const response = await props.source.call<OptionPage>(props.field.relation?.optionsRoute, {
      body: { page: next, q: search.value || '' }, signal: local.signal
    })
    if (local.signal.aborted) return
    for (const option of response.options) cache.set(option.value, option)
    items.value = append ? [...items.value, ...response.options] : response.options
    more.value = response.pagination.hasNext
    page = next
  } catch (e) {
    if (!local.signal.aborted) error.value = messageOf(e)
  } finally {
    if (!local.signal.aborted) busy.value = false
  }
}
watch(search, () => {
  clearTimeout(timer)
  request?.abort()
  more.value = false
  items.value = []
  timer = setTimeout(load, 220)
}, { immediate: true })
onScopeDispose(() => { clearTimeout(timer); request?.abort() })
</script>
<template>
  <VAutocomplete v-model:search="search" :model-value="modelValue" :items="options"
    item-title="label" item-value="value" :label="t(field.labelKey, field.label || field.id)" v-bind="$attrs" :rules="rules"
    :multiple="field.relation?.multiple" :clearable="field.nullable || field.relation?.multiple"
    :loading="busy" no-filter @update:model-value="emit('update:modelValue', $event)">
    <template #append-item><VBtn v-if="more" block variant="text" :disabled="busy" @click.stop="load(true)">{{ t('ui.more', 'More options') }}</VBtn></template>
  </VAutocomplete>
  <VAlert v-if="error" type="error">{{ error }} <VBtn variant="text" @click="load()">{{ t('ui.retry', 'Retry') }}</VBtn></VAlert>
</template>
