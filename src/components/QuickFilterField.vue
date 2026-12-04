<script setup lang="ts">
import { useTranslate } from '../locale.js'
import { computed } from 'vue'
import { VDefaultsProvider, VSelect, VTextField } from 'vuetify/components'
import GridDateRangeFilter from './GridDateRangeFilter.vue'
import GridTemporalInput from './GridTemporalInput.vue'
import RelationSelect from './RelationSelect.vue'
import { quickControl, type QuickFilterInput } from '../quickFilters.js'
import type { GridField, GridSource, OptionValue } from '../types.js'

const t = useTranslate()
const props = defineProps<{ field: GridField; source: GridSource; input: QuickFilterInput; label: string }>()
const emit = defineEmits<{ change: [value: QuickFilterInput] }>()
const control = computed(() => quickControl(props.field))
const options = computed(() => {
  if (props.field.type === 'boolean') return [{ label: t('ui.yes', 'Yes'), value: true }, { label: t('ui.no', 'No'), value: false }]
  return props.field.selections ?? (props.field.values ?? props.field.choices?.map(choice => choice.value) ?? [])
    .map(value => ({ label: t(props.field.choices?.find(c => c.value === value)?.labelKey, value), value }))
})
const selectValue = computed(() => props.input.value ?? (control.value === 'multi' ? [] : null))
const relationValue = computed(() => typeof props.input.value === 'boolean' ? null : props.input.value)
const relationField = computed(() => ({ ...props.field, nullable: true, label: props.label, labelKey: undefined,
  relation: { ...props.field.relation, multiple: props.field.filterOperators?.some(op => ['hasAny', 'hasAll'].includes(op)) ||
    !!(props.field.relation?.multiple && props.field.filterOperators?.includes('in')) } }))
function setValue(value: boolean | OptionValue | OptionValue[] | null) { emit('change', { value }) }
</script>
<template>
  <div v-if="control" class="gm-quick-field">
    <GridDateRangeFilter v-if="control === 'range' && field.type !== 'time'" :field="field" :input="input" :label="label" @change="emit('change', $event)" />
    <template v-else-if="control === 'range'">
      <GridTemporalInput v-for="side in (['from','to'] as const)" :key="side" variant="outlined" density="compact" hide-details
        :type="field.type" :label="side === 'from' ? t('ui.from','From') : t('ui.to','To')" :aria-label="label + ' ' + side"
        :model-value="input[side]" @update:model-value="emit('change', { ...input, [side]: $event || '' })" />
    </template>
    <VDefaultsProvider v-else-if="control === 'relation'" :defaults="{ VAutocomplete: { density: 'compact', hideDetails: true, variant: 'outlined' } }">
      <RelationSelect :field="relationField" :source="source" :model-value="relationValue" @update:model-value="setValue" />
    </VDefaultsProvider>
    <VSelect v-else-if="control === 'select' || control === 'multi'" :aria-label="label" variant="outlined" density="compact" hide-details clearable
      :multiple="control === 'multi'" :items="options" item-title="label" item-value="value" :model-value="selectValue" @update:model-value="setValue" />
    <GridTemporalInput v-else-if="control === 'temporal'" :type="field.type" :label="label" :model-value="String(input.value ?? '')" density="compact" hide-details @update:model-value="setValue" />
    <VTextField v-else :aria-label="label" :type="control === 'number' ? 'number' : 'text'"
      :step="field.type === 'integer' ? 1 : 'any'" variant="outlined" density="compact" hide-details clearable :model-value="input.value == null ? '' : String(input.value)" @update:model-value="setValue" />
  </div>
</template>
<style scoped>
.gm-quick-field { display:grid; gap:.25rem; }
.gm-quick-field { min-width:7.5rem; padding-block:.3rem; }
.gm-quick-field :deep(.v-field) { --v-input-control-height:2rem; --v-field-input-padding-top:.2rem; --v-field-input-padding-bottom:.2rem; font-size:.85rem; }
</style>
