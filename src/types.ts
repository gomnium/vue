// Data returned by application detail routes and custom field renderers.
export type Values = Record<string, unknown>
export type EditMode = 'create' | 'update'
export type Direction = 'asc' | 'desc'
export type Placement = 'row' | 'toolbar' | 'selection'
export type FieldType = 'string' | 'text' | 'integer' | 'float' | 'decimal' | 'boolean' |
  'date' | 'time' | 'datetime' | 'enum' | 'set' | 'uuid' | 'json' | 'relation'
export type OptionValue = string | number
export interface Option { value: OptionValue; label: string }
export interface RelationAssignment {
  input: string
  valueField: string
  labelField: string
  create?: boolean
  update?: boolean
}
export interface Relation {
  assignment?: RelationAssignment
  kind?: string
  target?: string
  optionsRoute?: string
  multiple?: boolean
  valueType?: FieldType
  allowedFields?: string[]
}
export interface GridField {
  confirmDateFilter?: boolean
  id: string
  type: FieldType
  views: Partial<Record<EditMode | 'table' | 'detail' | 'export', boolean>>
  label?: string
  labelKey?: string
  descriptionKey?: string
  exposure?: string
  jsonType?: string
  position?: number
  width?: string
  searchable?: boolean
  unique?: boolean
  precision?: number
  scale?: number
  defaultSort?: { direction: Direction; priority: number }
  nullOrders?: string[]
  description?: string
  component?: string
  inputType?: string
  default?: unknown
  nullable?: boolean
  required?: boolean
  roleRequired?: { create?: boolean; update?: boolean }
  readOnly?: boolean
  primary?: boolean
  visible?: boolean
  disabled?: boolean
  sortable?: boolean
  filterable?: boolean
  filterOperators?: string[]
  sortDirections?: Direction[]
  choices?: { value: string; labelKey?: string }[]
  values?: string[]
  relation?: Relation
  selections?: Option[]
  writeKey?: string
  min?: string
  max?: string
  minLength?: number
  maxLength?: number
  minSelections?: number
  maxSelections?: number
  pattern?: string
}
export interface Availability { enabled: boolean; reasonKey?: string }
export interface GridAction extends Availability {
  label?: string
  viewRoute?: string
  id: string
  placement: Placement
  route?: string
  labelKey?: string
  icon?: string
  emphasis?: string
  export?: boolean
  confirm?: boolean
}
export interface GridRow { key?: string; values: Values; actions?: Record<string, Availability> }
export interface Predicate { field: string; operator: string; value?: unknown }
export type Filter = Predicate | { and: Filter[] } | { or: Filter[] }
export interface GridQuery {
  page?: number
  pageSize?: number
  sort?: { field: string; direction: Direction; nulls?: string }[]
  q?: string
  filters?: Filter
}
export interface GridSchema {
  rowKey?: boolean
  version: string
  schemaVersion: string
  grid: {
    id: string; title?: string; titleKey?: string; description?: string; descriptionKey?: string
    maxPageSize?: number; advancedFilter?: boolean; count?: boolean
    subtitle?: string; subtitleKey?: string; help?: string; helpKey?: string; emptyKey?: string
    pageSize: number; allowedPageSizes: number[]
    rowActionsPosition?: 'left' | 'right'
    stripedRows?: boolean
    persistentQuickFilter?: boolean
    quickFiltersAlwaysVisible?: boolean
    rowActions: boolean; rowSelection: boolean; pagination: boolean; filtering: boolean
    quickSearch: boolean; showTitle: boolean; showDescription: boolean
  }
  columns: string[]
  fields: GridField[]
  actions?: GridAction[]
  defaultSort?: GridQuery['sort']
}
export interface Pagination {
  page: number; pageSize: number; hasPrevious: boolean; hasNext: boolean
  totalPages?: number; totalRows?: number
}
export interface GridPage {
  version: string; gridId: string; schemaVersion: string
  applied?: GridQuery; columns?: string[]; rows: GridRow[]; actions?: GridAction[]; pagination: Pagination
}
export interface OptionPage { options: Option[]; pagination: Pagination }
export type DateFormat = 'locale' | 'dd.MM.yyyy' | 'yyyy-MM-dd' | 'dd/MM/yyyy' | 'MM/dd/yyyy'
export interface Preferences { language: string; dateFormat: DateFormat }
export interface GridPageResource {
  base: string
  detail?: string
  keyFormat?: 'g1' | 'raw'
  viewSchemas?: boolean
  routes: Record<string, { method: string; operation: string; keys?: string[]; keyTypes?: string[] }>
}
export interface Session { pages?: Record<string,{ id:string; title:string; permission:string; grid?:string; gridResource?:GridPageResource; path?:string; component?:string; builtin?:boolean; customTitle?:boolean }[]>; preferences?: Preferences; user: { id: string }; permissions: string[]; applications?: { id: string; api: number }[] }
export interface Credentials { identifier: string; password: string }
export interface RequestOptions { signal?: AbortSignal; method?: string; body?: unknown }
export interface ClientOptions {
  fetch?: typeof fetch
  onUnauthorized?: () => void
  sessionEpoch?: () => number
  auth?: { me: string; login: string; logout: string }
}
export interface Client {
  request<T = unknown>(path: string, options?: RequestOptions): Promise<T>
  me(signal?: AbortSignal): Promise<Session>
  login(credentials: Credentials): Promise<Session>
  logout(): Promise<null>
}
export interface Binding { method: string; path: string | ((row: GridRow) => string) }
export interface Resource { id: string; viewSchemas?: boolean; base?: string; routes: Record<string, Binding> }
export interface GridSource {
  viewSchema?(view: EditMode | 'detail', signal?: AbortSignal): Promise<GridSchema>
  schema(signal?: AbortSignal): Promise<GridSchema>
  query(body: GridQuery, signal?: AbortSignal): Promise<GridPage>
  supports(name?: string): boolean
  call<T = unknown>(name: string | undefined, options?: {row?: GridRow; body?: unknown; signal?: AbortSignal}): Promise<T>
}
export interface PreparedForm { fields: GridField[]; record: Values }
export interface FormContext extends PreparedForm { schema: GridSchema; mode: EditMode }
export interface EditorState extends PreparedForm { kind: EditMode; action: GridAction; row?: GridRow }
export interface ActionContext {
  action: GridAction; row?: GridRow; selected: string[]; source: GridSource; signal: AbortSignal
}
export type PrepareForm = (context: FormContext) => PreparedForm | Promise<PreparedForm>
export type BeforeSave = (body: Values, editor: EditorState) => Values | Promise<Values>
export type ActionHandler = (context: ActionContext) => void | Promise<void>

export interface NavigationBadge { count:number; color: 'error' | 'warning' }
export interface NavigationItem {
  linkedGroup?: boolean
  initiallyCollapsed?: boolean
  badge?: NavigationBadge
  type?: 'item'
  id: string
  title: string
  icon?: string
  children?: NavigationEntry[]
}

export type NavigationEntry = NavigationItem
  | { type: 'header'; id: string; title: string }
  | { type: 'divider'; id: string }

export interface NavigationApplication {
  id: string
  title: string
  icon: string
  items: NavigationEntry[]
}

export interface LoginProvider {
  id: string
  label: string
  href: string
  icon?: string
}
