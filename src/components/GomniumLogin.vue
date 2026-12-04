<script setup lang="ts">
import { useGomniumNotifications } from '../notifications.js'
import { useTranslate } from '../locale.js'
import { computed, ref } from 'vue'
import { VAlert, VBtn, VTextField } from 'vuetify/components'
import type { Client, LoginProvider, Session } from '../types.js'
import { ApiError, messageOf } from '../core.js'

const t = useTranslate()
const toast = useGomniumNotifications()
const props = withDefaults(defineProps<{
  login?: Client['login']
  brand?: string
  logo?: string
  image?: string
  appearance?: 'split' | 'seamless'
  imageSide?: 'left' | 'right'
  notice?: string
  providers?: LoginProvider[]
}>(), { imageSide: 'left', providers: () => [] })
const slots = defineSlots<{
  brand?(): unknown; notice?(): unknown; visual?(): unknown; heading?(): unknown
  'before-fields'?(): unknown; submit?(props: { busy: boolean }): unknown; footer?(): unknown
}>()
const split = computed(() => !!(props.appearance || props.brand || props.logo || props.image || props.notice || slots.brand || slots.notice || slots.visual))
const emit = defineEmits<{ authenticated: [session: Session] }>()
const identifier = ref(''), password = ref(''), busy = ref(false), error = ref('')
async function submit() {
  if (busy.value || !props.login) return
  busy.value = true
  error.value = ''
  try {
    const session = await props.login({ identifier: identifier.value, password: password.value })
    emit('authenticated', session)
  } catch (e) {
    error.value = e instanceof ApiError && e.status === 401 ? t('ui.bad_login', 'Check your identifier and password.') : messageOf(e)
    toast?.error(error.value)
  } finally {
    password.value = ''
    busy.value = false
  }
}
</script>
<template>
  <section class="gm-login" :class="{ 'gm-split': split, 'gm-seamless': appearance === 'seamless', 'gm-has-brand': brand || logo || slots.brand, 'gm-visual-right': imageSide === 'right' }">
    <div v-if="brand || logo || slots.brand" class="gm-brand"><slot name="brand"><img v-if="logo" :src="logo" :alt="brand ? '' : 'Logo'" /><span>{{ brand }}</span></slot></div>
    <aside v-if="split" class="gm-login-visual">
      <div class="gm-art"><slot name="visual"><img v-if="image" :src="image" alt="" />
        <div v-else-if="appearance === 'seamless'" class="gm-sheets" aria-hidden="true"><i /><i /><i /></div>
      </slot></div>
      <div v-if="notice || slots.notice" class="gm-notice" role="status"><slot name="notice">{{ notice }}</slot></div>
    </aside>
    <div class="gm-login-panel"><div class="gm-login-form">
      <slot name="heading"><h1>{{ t('ui.signin', 'Sign in') }}</h1></slot>
      <form v-if="login" @submit.prevent="submit">
        <slot name="before-fields" />
        <VTextField v-model="identifier" variant="outlined" :label="t('ui.identifier', 'Username or email')" autocomplete="username" required />
        <VTextField v-model="password" variant="outlined" type="password" :label="t('ui.password', 'Password')" autocomplete="current-password" required />
        <VAlert v-if="error && !toast" type="error" role="alert" class="mb-4">{{ error }}</VAlert>
        <slot name="submit" :busy="busy"><VBtn block color="primary" variant="flat" size="large" type="submit" :loading="busy">{{ t('ui.signin', 'Sign in') }}</VBtn></slot>
      </form>
      <div v-if="providers.length" class="gm-providers">
        <div v-if="login" class="gm-divider">{{ t('ui.providers', 'or continue with') }}</div>
        <VBtn v-for="provider in providers" :key="provider.id" :href="provider.href" :prepend-icon="provider.icon"
          variant="outlined" block>{{ provider.label }}</VBtn>
      </div>
      <slot name="footer" />
    </div></div>
  </section>
</template>
<style scoped>
.gm-login { background:rgb(var(--v-theme-surface)); color:rgb(var(--v-theme-on-surface)); }
.gm-login:not(.gm-split) { max-width:28rem; margin-inline:auto; }
.gm-split { position:relative; display:grid; grid-template-columns:1fr 1fr; min-height:100dvh; }
.gm-login-visual { position:relative; isolation:isolate; display:flex; flex-direction:column; justify-content:flex-end; gap:1rem;
  padding:clamp(1.5rem,4.5vw,5rem); color:rgb(var(--v-theme-on-primary)); background:rgb(var(--v-theme-primary)); }
.gm-visual-right .gm-login-visual { grid-column:2; grid-row:1; }
.gm-art { position:absolute; inset:0; z-index:-1; overflow:hidden;
  background:radial-gradient(ellipse at 95% 100%,rgba(255,255,255,.23),transparent 55%),linear-gradient(150deg,transparent 45%,rgba(0,0,0,.16)); }
.gm-art::after { content:''; position:absolute; inset:0; background:linear-gradient(180deg,rgba(0,0,0,.18),transparent 35%); }
.gm-art :deep(img) { width:100%; height:100%; object-fit:cover; }
.gm-brand { position:absolute; z-index:1; top:clamp(1.5rem,4vw,3rem); inset-inline-start:4.5%; max-width:41%; color:rgb(var(--v-theme-on-primary)); display:flex; align-items:center; gap:.7rem; font-size:clamp(1.4rem,3vw,2.4rem); font-weight:650; }
.gm-visual-right .gm-brand { inset-inline-start:54.5%; }
.gm-seamless .gm-brand { inset-inline-start:54.5%; color:inherit; font-size:1.25rem; }
.gm-seamless.gm-visual-right .gm-brand { inset-inline-start:4.5%; }
.gm-seamless .gm-login-form h1 { font-family:Georgia,serif; font-weight:500; font-size:clamp(2.5rem,5vw,4.5rem); letter-spacing:-.045em; }
.gm-seamless .gm-login-visual { background:transparent; }
.gm-seamless .gm-art { background:none; }
.gm-seamless .gm-art::after { display:none; }
.gm-sheets { height:100%; position:relative; overflow:hidden; color:rgb(var(--v-theme-primary)); }
.gm-sheets::before { content:''; position:absolute; width:125%; height:110%; inset:12% auto auto 7%; border-radius:48% 65% 0 35%; background:color-mix(in srgb,currentColor 14%,rgb(var(--v-theme-surface))); transform:rotate(-14deg); }
.gm-sheets i { position:absolute; width:76%; aspect-ratio:1.45; top:35%; left:20%; border-radius:6%; transform:rotate(-22deg) translate(-9%,-12%); background:color-mix(in srgb,currentColor 50%,rgb(var(--v-theme-surface))); }
.gm-sheets i:nth-child(2) { transform:rotate(-9deg); background:color-mix(in srgb,currentColor 75%,rgb(var(--v-theme-surface))); }
.gm-sheets i:last-child { transform:rotate(7deg) translate(7%,12%); background:currentColor; box-shadow:0 1.2rem 2rem rgba(0,0,0,.1); }
.gm-sheets i:last-child::before,.gm-sheets i:last-child::after { content:''; position:absolute; left:10%; }
.gm-sheets i:last-child::before { top:15%; width:14%; aspect-ratio:1; border-radius:50%; background:rgb(var(--v-theme-on-primary)); opacity:.8; }
.gm-sheets i:last-child::after { top:48%; width:65%; height:28%; background:repeating-linear-gradient(180deg,rgb(var(--v-theme-on-primary)) 0 3%,transparent 3% 44%); opacity:.65; }
.gm-seamless.gm-has-brand .gm-login-panel { padding-block:6rem; }
.gm-brand img { max-height:3rem; max-width:12rem; object-fit:contain; }
.gm-notice { align-self:flex-start; padding:.75rem 1rem; border-radius:.5rem; background:rgb(var(--v-theme-surface)); color:rgb(var(--v-theme-on-surface)); }
.gm-login-panel { display:grid; align-items:center; justify-items:center; padding:clamp(1.5rem,5vw,5rem); }
.gm-login-form { width:100%; max-width:24rem; }
.gm-login-form h1 { margin:0 0 1.75rem; font-size:2rem; line-height:1.2; }
.gm-providers { display:grid; gap:.75rem; }
.gm-divider { display:flex; gap:.75rem; align-items:center; justify-content:center; margin:1.25rem 0 .25rem; font-size:.85rem; }
.gm-divider::before,.gm-divider::after { content:''; flex:1; border-top:1px solid rgba(var(--v-border-color),.2); }
@media (max-width:700px) {
  .gm-split { grid-template-columns:1fr; grid-template-rows:auto 1fr; }
  .gm-visual-right .gm-login-visual { grid-column:auto; grid-row:auto; }
  .gm-login-visual { min-height:7rem; }
  .gm-has-brand .gm-login-visual { padding-top:5.5rem; }
  .gm-seamless .gm-brand,.gm-visual-right .gm-brand,.gm-brand { inset-inline-start:1.5rem; max-width:80%; }
  .gm-seamless.gm-visual-right .gm-brand { inset-inline-start:1.5rem; }
  .gm-sheets { width:40%; margin-inline-start:auto; }
  .gm-seamless.gm-has-brand .gm-login-panel { padding-block:2rem; }
}
</style>
