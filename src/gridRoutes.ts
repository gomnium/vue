import type { InjectionKey } from 'vue'
import type { ActionHandler } from './types.js'

/** Names advertised by grid actions, mapped to navigation in the host app. */
export const gridViewRoutes: InjectionKey<ReadonlyMap<string, ActionHandler>> = Symbol('gomnium.gridViewRoutes')
