<script setup lang="ts">
import { useGomniumNotifications } from '../notifications.js'
import { useTranslate } from '../locale.js'
import { computed, ref, watch } from 'vue'
import { VAlert, VBtn, VForm } from 'vuetify/components'
import type { Component } from 'vue'
import type { EditorSlots } from '../slots.js'
import type { EditMode, GridField, GridSource, Values } from '../types.js'
import { initialDraft, writeBody, messageOf } from '../core.js'
import GomniumField from './GomniumField.vue'
const t = useTranslate()
const toast = useGomniumNotifications()
const props = defineProps<{ fields: GridField[]; mode: EditMode; record: Values; save: (body: Values) => Promise<unknown>; renderers?: Record<string, Component>; source: GridSource }>()
defineSlots<EditorSlots>()
const emit = defineEmits<{ saved: []; cancel: []; dirty: [value: boolean]; busy: [value: boolean] }>()
const initial = initialDraft(props.fields, props.record)
const draft = ref<Values>(JSON.parse(JSON.stringify(initial)))
const form = ref<InstanceType<typeof VForm> | null>(null), busy = ref(false), error = ref('')
const payload = computed(() => writeBody(props.fields, initial, draft.value, props.mode))
watch(() => JSON.stringify(draft.value) !== JSON.stringify(initial), dirty => emit('dirty', dirty))
watch(busy, value => emit('busy', value), { flush: 'sync' })
async function submit(event: Event) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    if (!form.value || !(event.target instanceof HTMLFormElement) || !(await form.value.validate()).valid || !event.target.reportValidity()) return
    if (!Object.keys(payload.value).length) throw new Error(t('ui.no_fields', 'No fields to save'))
    await props.save(payload.value)
    toast?.success(t('ui.saved', 'Changes saved.'))
    emit('saved')
  } catch (e) { error.value = messageOf(e); toast?.error(error.value) }
  finally { busy.value = false }
}
</script>
<template>
  <VForm ref="form" @submit.prevent="submit">
    <slot name="before-fields" :draft="draft" :mode="mode" />
    <div v-for="field in fields" :key="field.id" class="mb-1">
      <slot :name="`field-${field.id}` as const" :field="field" :value="draft[field.id]" :draft="draft"
        :set="(v: unknown) => draft[field.id] = v" :mode="mode">
        <GomniumField :field="field" :source="source" :renderers="renderers" v-model="draft[field.id]" />
      </slot>
    </div>
    <slot name="after-fields" :draft="draft" :mode="mode" />
    <VAlert v-if="error && !toast" type="error" class="mb-4">{{ error }}</VAlert>
    <slot name="form-actions" :busy="busy" :draft="draft" :cancel="() => emit('cancel')">
      <div class="d-flex ga-2 justify-end">
        <VBtn variant="text" :disabled="busy" @click="emit('cancel')">{{ t('ui.cancel', 'Cancel') }}</VBtn>
        <VBtn type="submit" color="primary" :loading="busy" :disabled="!Object.keys(payload).length">{{ t('ui.save', 'Save') }}</VBtn>
      </div>
    </slot>
  </VForm>
</template>
