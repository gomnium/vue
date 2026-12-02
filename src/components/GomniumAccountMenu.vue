<script setup lang="ts">
import { ref, useId } from 'vue'
import { VBtn, VCard, VDialog, VDivider, VList, VListItem, VMenu } from 'vuetify/components'
import { useTranslate } from '../locale.js'
import type { Session } from '../types.js'
defineProps<{ session: Session; busy?: boolean }>()
defineEmits<{ logout: [] }>()
const profile = ref(false), heading = useId()
const t = useTranslate()
const account = 'svg:M12 3a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Zm0 2a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 21v-2c0-3.5 4.5-5.5 9-5.5s9 2 9 5.5v2H3Zm2-2h14c0-1.7-3.2-3.5-7-3.5S5 17.3 5 19Z'
</script>
<template>
  <VMenu location="bottom end">
    <template #activator="{ props }"><VBtn v-bind="props" :icon="account" variant="text" :loading="busy"
      :aria-label="t('ui.account', 'Account')" :title="t('ui.account', 'Account')" /></template>
    <VList min-width="170" density="compact">
      <VListItem :title="t('ui.profile', 'Profile')" @click="profile = true" />
      <VDivider />
      <VListItem :title="t('ui.logout', 'Sign out')" :disabled="busy" @click="$emit('logout')" />
    </VList>
  </VMenu>
  <VDialog v-model="profile" max-width="460" :aria-labelledby="heading">
    <VCard class="pa-5">
      <h2 :id="heading">{{ t('ui.profile', 'Profile') }}</h2>
      <p class="my-3">{{ session.user.id }}</p>
      <h3>{{ t('ui.permissions', 'Permissions') }}</h3>
      <ul class="ps-5"><li v-for="permission in session.permissions" :key="permission">{{ permission }}</li></ul>
      <VBtn class="align-self-end mt-4" variant="outlined" @click="profile = false">{{ t('ui.close', 'Close') }}</VBtn>
    </VCard>
  </VDialog>
</template>
