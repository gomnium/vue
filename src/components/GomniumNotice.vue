<script setup lang="ts">
import { VAlert } from 'vuetify/components'

withDefaults(defineProps<{ type?: 'info' | 'warning' | 'error' | 'success' }>(), { type: 'info' })
</script>
<template>
  <VAlert :type="type" variant="text" density="compact" class="gm-notice"
    :role="type === 'error' ? 'alert' : 'status'">
    <div class="gm-notice-text"><slot /></div>
    <template v-if="$slots.append" #append><slot name="append" /></template>
  </VAlert>
</template>
<style scoped>
.gm-notice { background:rgb(var(--v-theme-surface)); border:1px solid rgba(var(--v-theme-on-surface),.12); border-radius:1rem; }
.gm-notice-text { display:flex; flex-wrap:wrap; align-items:baseline; gap:0 .5rem; color:rgb(var(--v-theme-on-surface)); overflow-wrap:anywhere; }
</style>
