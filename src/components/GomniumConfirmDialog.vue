<script setup lang="ts">
import GomniumDialog from './GomniumDialog.vue'
import { VBtn } from 'vuetify/components'
import { useTranslate } from '../locale.js'

defineProps<{
  title: string
  confirmLabel: string
  cancelLabel?: string
  destructive?: boolean
  busy?: boolean
}>()
const open = defineModel<boolean>({ required: true })
const emit = defineEmits<{ confirm: []; cancel: [] }>()
const t = useTranslate()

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
  <GomniumDialog :model-value="open" :title="title" :width="460" :busy="busy" @close="cancel">
    <slot />
    <template #actions>
      <VBtn variant="text" :disabled="busy" @click="cancel">{{ cancelLabel ?? t('ui.cancel', 'Cancel') }}</VBtn>
      <VBtn variant="flat" :loading="busy" :color="destructive ? 'error' : 'primary'" @click="confirm">{{ confirmLabel }}</VBtn>
    </template>
  </GomniumDialog>
</template>
