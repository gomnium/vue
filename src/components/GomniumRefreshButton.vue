<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { VBtn, VIcon, VTooltip } from 'vuetify/components'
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
          <VIcon :class="{ 'gm-refresh-spin': active }" aria-hidden="true"
            icon="svg:M17.65 6.35A8 8 0 1 0 20 12h-2a6 6 0 1 1-1.76-4.24L13 11h7V4z" />
        </template>
        {{ t('ui.refresh', 'Refresh') }}
      </VBtn>
    </template>
  </VTooltip>
</template>
<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .gm-refresh-spin { animation: gm-refresh-turn 3s linear infinite; }
  @keyframes gm-refresh-turn { to { transform: rotate(360deg); } }
}
</style>
