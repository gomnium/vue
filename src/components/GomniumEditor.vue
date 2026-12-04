<script setup lang="ts">
import { useGomniumNotifications } from '../notifications.js'
import { useTranslate } from '../locale.js'
import { computed, h, ref, watch } from 'vue'
import { VAlert, VBtn, VForm, VTooltip } from 'vuetify/components'
import type { Component } from 'vue'
import type { EditorSlots } from '../slots.js'
import type { EditMode, GridField, GridSource, Values } from '../types.js'
import { initialDraft, writeBody, messageOf } from '../core.js'
import EditorLayout from './EditorLayout.vue'
import GomniumField from './GomniumField.vue'
const t = useTranslate()
const toast = useGomniumNotifications()
const props = defineProps<{ pageLayout?: boolean; layoutKey?: string; fields: GridField[]; mode: EditMode; record: Values; save: (body: Values) => Promise<unknown>; renderers?: Record<string, Component>; source: GridSource }>()
const slots = defineSlots<EditorSlots>()
const emit = defineEmits<{ saved: []; cancel: []; dirty: [value: boolean]; busy: [value: boolean] }>()
const initial = initialDraft(props.fields, props.record)
const draft = ref<Values>(JSON.parse(JSON.stringify(initial)))
const form = ref<InstanceType<typeof VForm> | null>(null), busy = ref(false), error = ref('')
const payload = computed(() => writeBody(props.fields, initial, draft.value, props.mode))
watch(() => JSON.stringify(draft.value) !== JSON.stringify(initial), dirty => emit('dirty', dirty))
const arranging = ref(false)
const canSave = computed(() => !arranging.value && Object.keys(payload.value).length > 0)
watch(busy, value => emit('busy', value), { flush: 'sync' })
function RenderField({ field }: { field: GridField }) {
  const value = draft.value[field.id]
  const set = (next: unknown) => { draft.value[field.id] = next }
  const override = slots[`field-${field.id}`]
  return override ? override({ field, value, draft: draft.value, set, mode: props.mode })
    : h(GomniumField, { field, source: props.source, renderers: props.renderers, modelValue: value, 'onUpdate:modelValue': set })
}
async function submit(event: Event) {
  if (busy.value || !canSave.value) return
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
    <slot name="form-layout" :fields="fields" :draft="draft" :mode="mode" :render-field="RenderField">
      <slot name="editor-fields" :fields="fields" :draft="draft" :mode="mode">
        <EditorLayout v-model:arranging="arranging" :enabled="pageLayout" :fields="fields" :storage-key="layoutKey" v-slot="{ field }">
          <RenderField :field="field" />
        </EditorLayout>
      </slot>
    </slot>
    <slot name="after-fields" :draft="draft" :mode="mode" />
    <VAlert v-if="error && !toast" type="error" class="mb-4">{{ error }}</VAlert>
    <slot name="form-actions" :can-save="canSave && !busy" :busy="busy" :draft="draft" :cancel="() => emit('cancel')">
      <div class="d-flex ga-2 justify-end">
        <VBtn variant="text" :disabled="busy" @click="emit('cancel')">{{ t('ui.cancel', 'Cancel') }}</VBtn>
        <VTooltip :disabled="arranging || mode !== 'update' || canSave" :text="t('ui.no_changes','No changes to save')">
          <template #activator="{props:tip}"><span v-bind="tip" :tabindex="mode === 'update' && !canSave ? 0 : undefined">
            <VBtn type="submit" color="primary" variant="flat" :loading="busy" :disabled="!canSave || busy">{{ t('ui.save', 'Save') }}</VBtn>
          </span></template>
        </VTooltip>
      </div>
    </slot>
  </VForm>
</template>
