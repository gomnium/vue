<script setup lang="ts">
import { VBtn, VSnackbar } from 'vuetify/components'
import { useGomniumNotifications } from '../notifications.js'
import { useTranslate } from '../locale.js'

const service = useGomniumNotifications()
const toast = service?.current
const t = useTranslate()
function runAction() {
  const item = toast?.value
  if (!item?.action) return
  service?.dismiss(item.id)
  item.action.run()
}
</script>
<template>
  <VSnackbar v-if="toast" :key="toast.id" :model-value="true" location="top end" :z-index="4000"
    :color="toast.kind" :timeout="toast.kind === 'error' ? -1 : 5500"
    :prepend-icon="toast.kind === 'error' ? '$error' : '$success'"
    @update:model-value="open => { if (!open && toast) service?.dismiss(toast.id) }">
    <span :role="toast.kind === 'error' ? 'alert' : undefined">{{ toast.text }}</span>
    <template #actions>
      <VBtn v-if="toast.action" variant="text" @click="runAction">{{ toast.action.label }}</VBtn>
      <VBtn icon="$close" variant="text" size="small"
      :aria-label="t('ui.dismiss_notification', 'Dismiss notification')" @click="service?.dismiss(toast.id)" /></template>
  </VSnackbar>
</template>
