<script setup lang="ts">
import GomniumRefreshButton from './GomniumRefreshButton.vue'

defineProps<{ refresh?: () => void | Promise<void>; busy?: boolean; paused?: boolean }>()
</script>

<template>
  <div class="gm-page-actions d-flex align-center justify-end ga-2">
    <GomniumRefreshButton v-if="refresh" :refresh="refresh" :busy="busy" :paused="paused" />
    <slot />
  </div>
</template>

<style scoped>
.gm-page-actions { margin-inline-start:auto; }
</style>
