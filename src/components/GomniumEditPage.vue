<script setup lang="ts">
import { VBtn } from 'vuetify/components'
import { useTranslate } from '../locale.js'

defineProps<{ busy?: boolean }>()
defineEmits<{ back: [] }>()
const t = useTranslate()
</script>
<template>
  <section class="gm-edit-page">
    <div class="gm-edit-content"><slot /></div>
    <footer><VBtn variant="outlined" :disabled="busy" @click="$emit('back')">{{ t('ui.back','Back') }}</VBtn></footer>
  </section>
</template>
<style scoped>
.gm-edit-page { display:flex; flex-direction:column; min-width:0; }
.gm-edit-content { background:rgb(var(--v-theme-surface)); border:1px solid rgba(var(--v-border-color),.16); border-radius:.85rem; padding:clamp(1rem,1.5vw,1.5rem); }
footer { position:sticky; bottom:0; z-index:1; padding-block:.75rem; background:rgb(var(--v-theme-background)); }
</style>
