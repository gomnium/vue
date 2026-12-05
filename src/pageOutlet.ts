import { computed, defineComponent, h, inject, provide, type ComputedRef, type InjectionKey, type PropType } from 'vue'
import type { ApplicationPlugin } from './applications.js'
import type { Client, Session } from './types.js'

interface PageSelection {
  plugin: ApplicationPlugin
  key: string
  page: string
  path?: string
}
const showTitle = Symbol('show-page-title') as InjectionKey<ComputedRef<boolean>>

// A standalone view renders its title unless the surrounding layout owns it.
export function usePageTitle() {
  return inject(showTitle, () => computed(() => true), true)
}

export const GomniumPageOutlet = defineComponent({
  name: 'GomniumPageOutlet',
  props: {
    current: { type: Object as PropType<PageSelection>, required: true },
    client: { type: Object as PropType<Client>, required: true },
    session: { type: Object as PropType<Session>, required: true },
    titleInLayout: Boolean,
  },
  emits: { select: (_page: string) => true },
  setup(props, { emit }) {
    provide(showTitle, computed(() => !props.titleInLayout))
    return () => {
      const { page, plugin, key, path } = props.current
      return h(plugin.pages?.[page]?.view ?? plugin.view, {
        key: JSON.stringify([props.session.user.id, key]),
        application: plugin.id, page, client: props.client, session: props.session,
        ...(page.startsWith('grid:') ? { routePath: path } : {}),
        onSelect: (page: string) => emit('select', page),
      })
    }
  },
})
