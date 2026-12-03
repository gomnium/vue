<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { VBtn, VIcon, VProgressCircular, VTooltip } from 'vuetify/components'
import { useTranslate } from '../locale.js'

const props = defineProps<{ refresh: () => void | Promise<void>; busy?: boolean; paused?: boolean }>()
const t = useTranslate()
const active = ref(false), running = ref(false)
let timer: ReturnType<typeof setInterval> | undefined
const hint = computed(() => active.value
  ? t('ui.refresh_stop', 'Stop automatic refresh (every 5 seconds)')
  : t('ui.refresh_start', 'Refresh now and repeat every 5 seconds'))
async function tick() {
  if (running.value || props.busy || props.paused || document.hidden) return
  running.value = true
  try { await props.refresh() } finally { running.value = false }
}
function toggle() {
  active.value = !active.value
  clearInterval(timer)
  if (active.value) {
    timer = setInterval(tick, 5000)
    void tick()
  }
}
onBeforeUnmount(() => clearInterval(timer))
</script>
<template>
  <VTooltip :text="hint" location="bottom">
    <template #activator="{ props: tooltip }">
      <VBtn v-bind="tooltip" :variant="active ? 'flat' : 'outlined'" :color="active ? 'primary' : undefined"
        size="small" :aria-pressed="active" @click="toggle">
        <template #prepend>
          <VProgressCircular v-if="running || busy" indeterminate :size="16" :width="2" />
          <VIcon v-else :icon="active ? 'svg:M18 8h-1V6a5 5 0 0 0-10 0v2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10a2 2 0 0 0-2-2Zm-9-2a3 3 0 1 1 6 0v2H9Zm9 14H6V10h12Z' : 'svg:M17.65 6.35A8 8 0 1 0 20 12h-2a6 6 0 1 1-1.76-4.24L13 11h7V4z'" />
        </template>
        {{ t('ui.refresh', 'Refresh') }}
      </VBtn>
    </template>
  </VTooltip>
</template>
