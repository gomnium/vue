<script setup lang="ts">
import { computed, ref } from 'vue'
import { VBtn, VDivider, VList, VListItem, VMenu, VSelect, VAlert } from 'vuetify/components'
import GomniumDialog from './GomniumDialog.vue'
import { dateFormats, dateFormatter } from '../preferences.js'
import { useGomniumNotifications } from '../notifications.js'
import { useGomniumLocale, useTranslate } from '../locale.js'
import type { DateFormat, Preferences, Session } from '../types.js'
const props=defineProps<{ session: Session; busy?: boolean; savePreferences?: (value:Preferences)=>Promise<void> }>()
defineEmits<{ logout: [] }>()
const profile = ref(false)
const t = useTranslate()
const locale=useGomniumLocale(), toast=useGomniumNotifications()
const language=ref(''), format=ref<DateFormat>('locale'), saving=ref(false), failure=ref('')
const dirty=computed(()=>language.value!==(props.session.preferences?.language || '') || format.value!==(props.session.preferences?.dateFormat || 'locale'))
const languages=computed(()=>[{title:t('ui.browser_language','Use browser language'),value:''},...(locale?.languages.value.map(l=>({title:l.name,value:l.tag})) || [])])
const formats=computed(()=>dateFormats.map(value=>({value,title:value==='locale'? t('ui.language_default','Language default')+' · '+dateFormatter(language.value||locale?.language.value)('2026-12-31','date'):value+' · '+dateFormatter(language.value||locale?.language.value,value)('2026-12-31','date')})))
function openProfile(){
 language.value=props.session.preferences?.language || '';format.value=props.session.preferences?.dateFormat || 'locale'
 failure.value=''; profile.value=true
}
async function save(){
 if (!props.savePreferences || saving.value) return
 saving.value=true; failure.value=''
 try{await props.savePreferences({language:language.value,dateFormat:format.value});profile.value=false;toast?.success(t('ui.saved','Changes saved.'))}
 catch{failure.value=t('ui.preferences_failed','Could not save your preferences.');toast?.error(failure.value)}
 finally{saving.value=false}
}
const account = 'svg:M12 3a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Zm0 2a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 21v-2c0-3.5 4.5-5.5 9-5.5s9 2 9 5.5v2H3Zm2-2h14c0-1.7-3.2-3.5-7-3.5S5 17.3 5 19Z'
</script>
<template>
  <VMenu location="bottom end">
    <template #activator="{ props }"><VBtn v-bind="props" :icon="account" variant="text" :loading="busy"
      :aria-label="t('ui.account', 'Account')" :title="t('ui.account', 'Account')" /></template>
    <VList min-width="170" density="compact">
      <VListItem :title="t('ui.profile', 'Profile')" @click="openProfile" />
      <VDivider />
      <VListItem :title="t('ui.logout', 'Sign out')" :disabled="busy" @click="$emit('logout')" />
    </VList>
  </VMenu>
  <GomniumDialog :model-value="profile" :title="t('ui.profile', 'Profile')" :width="500" :close-icon="!savePreferences" :dirty="dirty" :busy="saving" @close="profile = false">
    <template v-if="savePreferences">
      <VSelect v-model="language" :items="languages" :label="t('ui.default_language','Default language')" />
      <VSelect v-model="format" :items="formats" :label="t('ui.date_format','Date format')" />
      <VAlert v-if="failure && !toast" type="error">{{ failure }}</VAlert>
    </template>
    <p class="mb-3">{{ session.user.id }}</p>
    <h3>{{ t('ui.permissions', 'Permissions') }}</h3>
    <ul class="ps-5"><li v-for="permission in session.permissions" :key="permission">{{ permission }}</li></ul>
    <template v-if="savePreferences" #actions="{close}">
      <VBtn variant="text" :disabled="saving" @click="close">{{ t('ui.cancel','Cancel') }}</VBtn>
      <VBtn color="primary" variant="flat" :loading="saving" :disabled="!dirty" @click="save">{{ t('ui.save','Save') }}</VBtn>
    </template>
  </GomniumDialog>
</template>
