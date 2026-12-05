<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { VBtn, VCard, VCardActions, VCardText, VDialog } from 'vuetify/components'
import { useUnsavedChanges } from '../navigationGuard.js'
import { useTranslate } from '../locale.js'

const props = withDefaults(defineProps<{
  modelValue: boolean; title: string; width?: number; fullscreen?: boolean; closeIcon?: boolean; dirty?: boolean; busy?: boolean
}>(), { width: 620 })
useUnsavedChanges(() => props.modelValue && !!props.dirty, () => props.modelValue && !!props.busy)
const emit = defineEmits<{ close: [] }>()
const t = useTranslate()
const titleId = useId()
const heading = ref<HTMLElement>()
const discard = ref(false)
let opener: HTMLElement | null = null
let editing: HTMLElement | null = null
watch(() => props.modelValue, open => {
  if (open && typeof document !== 'undefined') {
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    discard.value = false
  } else restore()
}, { immediate: true })
function restore() {
  const target = opener
  opener = null
  if (target) void nextTick(() => { if (target.isConnected) target.focus({ preventScroll: true }) })
}
onBeforeUnmount(restore)
function close() {
  if (props.busy) return
  if (props.dirty && !discard.value) {
    editing = document.activeElement instanceof HTMLElement ? document.activeElement : null
    discard.value = true
    void nextTick(() => heading.value?.focus())
  } else emit('close')
}
defineExpose({ close })
function keepEditing() {
  discard.value = false
  void nextTick(() => (editing?.isConnected ? editing : heading.value)?.focus())
}
function escape(event: KeyboardEvent) {
  if (event.defaultPrevented) return
  event.stopPropagation()
  event.preventDefault()
  if (discard.value) keepEditing()
  else close()
}
</script>
<template>
  <VDialog :model-value="modelValue" persistent no-click-animation scrollable :fullscreen="fullscreen" :max-width="fullscreen ? undefined : width"
    :aria-labelledby="titleId" @after-enter="heading?.focus({ preventScroll: true })">
    <VCard :rounded="fullscreen ? 0 : 'lg'" class="gm-dialog" @keydown.esc="escape">
      <header class="gm-dialog-heading">
        <h2 :id="titleId" ref="heading" tabindex="-1">{{ discard ? t('ui.discard_title', 'Discard changes?') : title }}</h2>
        <VBtn v-if="closeIcon && !discard" icon="$close" variant="text" :disabled="busy"
          :aria-label="t('ui.close', 'Close')" :title="t('ui.close', 'Close')" @click="close" />
      </header>
      <VCardText v-show="!discard" class="gm-dialog-body"><slot :close="close" /></VCardText>
      <VCardActions v-if="$slots.actions" v-show="!discard" class="gm-dialog-actions"><slot name="actions" :close="close" /></VCardActions>
      <template v-if="discard">
        <VCardText class="gm-dialog-body">{{ t('ui.discard_message', 'Your edits have not been saved.') }}</VCardText>
        <VCardActions class="gm-dialog-actions">
          <VBtn variant="text" @click="keepEditing">{{ t('ui.keep_editing', 'Keep editing') }}</VBtn>
          <VBtn variant="flat" color="error" @click="emit('close')">{{ t('ui.discard', 'Discard changes') }}</VBtn>
        </VCardActions>
      </template>
    </VCard>
  </VDialog>
</template>
<style scoped>
.gm-dialog-heading { flex:none; display:flex; align-items:center; justify-content:space-between; gap:1rem; min-height:3.75rem; padding:.75rem 1.5rem; background:rgb(var(--v-theme-primary)); color:rgb(var(--v-theme-on-primary)); }
.gm-dialog-heading h2 { margin:0; font-size:1.2rem; line-height:1.4; font-weight:600; overflow-wrap:anywhere; }
.gm-dialog-heading h2:focus { outline:none; }
.gm-dialog .gm-dialog-body { padding:1.5rem; overflow-y:auto; }
.gm-dialog-actions { justify-content:flex-end; flex-wrap:wrap; gap:.5rem; padding:.75rem 1.5rem 1rem; }
</style>
