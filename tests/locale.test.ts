import assert from 'node:assert/strict'
import test from 'node:test'
import { createGomniumLocale, matchLanguage } from '../src/locale.ts'

test('language choice follows browser preferences, regional matches, then the manifest default', () => {
  assert.equal(matchLanguage(['en', 'de'], ['fr-FR', 'de-AT', 'en-US'], 'en'), 'de')
  assert.equal(matchLanguage(['de', 'de-CH'], ['de-CH'], 'de'), 'de-CH')
  assert.equal(matchLanguage(['en', 'de'], ['*', 'ja-JP'], 'en'), 'en')
})

test('explicit selection survives reinitialization and failed catalog loads', async t => {
  const stored = new Map<string, string>()
  t.mock.getter(globalThis, 'navigator', () => ({ languages: ['de-AT'] }) as unknown as Navigator)
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => stored.get(key), setItem: (key: string, value: string) => stored.set(key, value)
  } })
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { documentElement: { lang: '' } } })
  t.after(() => { Reflect.deleteProperty(globalThis, 'localStorage'); Reflect.deleteProperty(globalThis, 'document') })
  const makeLocale = () => createGomniumLocale(async (_url, selection) => {
    const tags = ['en', 'de']
    const language = typeof selection === 'string' ? selection : selection(tags, 'en')
    if (!tags.includes(language)) throw new Error('Unavailable language')
    return { catalog: { language, languages: tags.map(tag => ({ tag, name: tag })) }, manifest: { revision: '1' },
      translate: key => key === 'ui.close' ? (language === 'de' ? 'Schließen' : 'Close') : key }
  }, new URL('https://example.test/locales/'))
  const current = makeLocale()
  await current.select()
  assert.equal(current.t('ui.close', 'Close'), 'Schließen')
  await current.select('en')
  const restored = makeLocale()
  await restored.select()
  assert.equal(restored.language.value, 'en')
  await restored.select('fr')
  assert.equal(restored.error.value, true)
  assert.equal(restored.language.value, 'en')
  assert.equal(document.documentElement.lang, 'en')
})

test('key-only labels use the published default before a language is loaded', () => {
  const locale = createGomniumLocale(async () => { throw new Error('offline') },
    new URL('https://example.test/locales/'), 'test.language',
    (key, data) => key === 'directory.greeting' ? 'Hello ' + data?.Name : key)
  assert.equal(locale.t('directory.greeting', undefined, { Name: 'Anna' }), 'Hello Anna')
  assert.equal(locale.t('directory.unknown', 'Unknown'), 'Unknown')
  assert.equal(locale.t('directory.missing'), 'directory.missing')
})
