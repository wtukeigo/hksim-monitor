// Japanese / English text and small preferences. The same file ships in all three
// apps. A classic script, so it also works from file: URLs.
(root => {
  'use strict'
  const text = new Map(), listeners = []
  const doc = root.document
  // The macOS shells keep preferences themselves: hostPrefs in, messageHandlers.prefs out.
  const host = root.hostPrefs, bridge = root.webkit?.messageHandlers?.prefs
  const scope = (doc?.documentElement.dataset.app || 'app') + '.'
  const prefs = {
    get(key) {
      if (host) return host[key] ?? null
      try { return root.localStorage.getItem(scope + key) } catch { return null }
    },
    set(key, value) {
      if (host) { host[key] = value; bridge?.postMessage({key, value}) }
      else try { root.localStorage.setItem(scope + key, value) } catch { /* private mode */ }
    }
  }
  const known = lang => lang === 'ja' || lang === 'en'
  function detect() {
    if (!doc) return 'ja'
    const saved = prefs.get('language')
    if (known(saved)) return saved
    return /^ja\b/i.test(root.navigator?.language || '') ? 'ja' : 'en'
  }
  const i18n = {
    lang: detect(),
    prefs,
    entries: text,
    // add({key: ['日本語', 'English']}). A pair per key keeps both languages together.
    add(dictionary) {
      for (const [key, pair] of Object.entries(dictionary)) {
        if (text.has(key)) throw Error('Duplicate text key: ' + key)
        text.set(key, pair)
      }
    },
    has: key => text.has(key),
    t(key, values) {
      const pair = text.get(key)
      if (!pair) return key
      return pair[i18n.lang === 'ja' ? 0 : 1].replace(/\{(\w+)\}/g, (all, name) => values?.[name] ?? all)
    },
    // Data can carry {ja, en}. User input and file contents stay plain strings.
    say: value => value && typeof value === 'object' && 'ja' in value ? value[i18n.lang] : value,
    onChange(fn) { listeners.push(fn) },
    set(lang) {
      if (!known(lang) || lang === i18n.lang) return
      i18n.lang = lang
      prefs.set('language', lang)
      apply()
      for (const fn of listeners) fn(lang)
    },
    apply
  }
  function apply(node = doc) {
    if (!node) return
    if (node === doc) doc.documentElement.lang = i18n.lang
    for (const el of node.querySelectorAll('[data-i18n]')) el.textContent = i18n.t(el.dataset.i18n)
    // data-i18n-attr="title:key aria-label:key"
    for (const el of node.querySelectorAll('[data-i18n-attr]'))
      for (const part of el.dataset.i18nAttr.split(' ')) {
        const at = part.indexOf(':')
        el.setAttribute(part.slice(0, at), i18n.t(part.slice(at + 1)))
      }
    for (const box of node.querySelectorAll('[data-language]')) {
      if (!box.children.length) {
        box.setAttribute('role', 'group')
        box.setAttribute('aria-label', '言語 / Language')
        for (const [lang, name] of [['ja', '日本語'], ['en', 'English']]) {
          const button = doc.createElement('button')
          Object.assign(button, {type: 'button', textContent: name, lang})
          button.dataset.lang = lang
          button.onclick = () => i18n.set(lang)
          box.append(button)
        }
      }
      for (const button of box.children) button.setAttribute('aria-pressed', button.dataset.lang === i18n.lang)
    }
  }
  root.I18N = i18n
  // Deferred scripts still add their text after this one, so wait for DOMContentLoaded.
  if (doc && doc.readyState !== 'complete') doc.addEventListener('DOMContentLoaded', () => apply())
  else apply()
})(globalThis)
