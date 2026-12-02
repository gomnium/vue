<script setup lang="ts">
import { VBtn, VList, VListItem, VMenu } from 'vuetify/components'
import { useGomniumLocale, useTranslate } from '../locale.js'
const locale = useGomniumLocale()
const t = useTranslate()
const globe = 'svg:M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm7.8 9H16a18 18 0 0 0-1.7-6.6A8 8 0 0 1 19.8 11ZM12 4c1.1 1.7 1.8 4.3 2 7h-4c.2-2.7.9-5.3 2-7ZM9.7 4.4A18 18 0 0 0 8 11H4.2a8 8 0 0 1 5.5-6.6ZM4.2 13H8c.2 2.5.7 4.8 1.7 6.6A8 8 0 0 1 4.2 13Zm7.8 7c-1.1-1.7-1.8-4.3-2-7h4c-.2 2.7-.9 5.3-2 7Zm2.3-.4A18 18 0 0 0 16 13h3.8a8 8 0 0 1-5.5 6.6Z'
</script>
<template>
  <VMenu v-if="locale" location="bottom end">
    <template #activator="{ props }">
      <VBtn v-bind="props" variant="text" :icon="globe" :aria-label="t('ui.language', 'Language')" :title="t('ui.language', 'Language')" />
    </template>
    <VList density="compact">
      <VListItem v-for="lang in locale.languages.value" :key="lang.tag" :title="lang.name" :lang="lang.tag"
        :active="lang.tag === locale.language.value" @click="locale.select(lang.tag)" />
      <VListItem v-if="locale.error.value" :title="t('ui.retry_language', 'Retry loading languages')" @click="locale.select()" />
    </VList>
  </VMenu>
</template>
