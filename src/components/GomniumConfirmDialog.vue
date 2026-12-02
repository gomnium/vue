<script setup lang="ts">
import { useId } from 'vue'
import { VBtn, VCard, VCardActions, VCardText, VCardTitle, VDialog } from 'vuetify/components'
import { useTranslate } from '../locale.js'

defineProps<{
  title: string
  confirmLabel: string
  cancelLabel?: string
  destructive?: boolean
}>()
const open = defineModel<boolean>({ required: true })
const emit = defineEmits<{ confirm: []; cancel: [] }>()
const t = useTranslate()
const titleId = useId()
const messageId = useId()

function confirm() {
  if (!open.value) return
  emit('confirm')
  open.value = false
}

function cancel() {
  emit('cancel')
  open.value = false
}
</script>

<template>
  <VDialog v-model="open" persistent max-width="440" :aria-labelledby="titleId" :aria-describedby="messageId">
    <VCard rounded="lg">
      <VCardTitle :id="titleId" tag="h2" class="gm-title">{{ title }}</VCardTitle>
      <VCardText :id="messageId" class="gm-message"><slot /></VCardText>
      <VCardActions class="gm-actions">
        <VBtn variant="text" @click="cancel">{{ cancelLabel ?? t('ui.cancel', 'Cancel') }}</VBtn>
        <VBtn variant="flat" :color="destructive ? 'error' : 'primary'" @click="confirm">{{ confirmLabel }}</VBtn>
      </VCardActions>
    </VCard>
  </VDialog>
</template>

<style scoped>
.gm-title {
  padding: 1.5rem 1.5rem .5rem;
  font-size: 1.25rem;
  line-height: 1.35;
  font-weight: 600;
  white-space: normal;
  overflow-wrap: anywhere;
}
.gm-message { padding: 0 1.5rem 1.25rem; overflow-wrap: anywhere; }
.gm-actions { justify-content: flex-end; flex-wrap: wrap; gap: .5rem; padding: 0 1.5rem 1.25rem; }
</style>
