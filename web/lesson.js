// "The first five minutes": a movable, closable panel. It never blocks the app underneath.
(() => {
  'use strict'
  const {t, prefs} = I18N
  I18N.add({
    'lesson.button': ['最初の5分', 'First 5 minutes'],
    'lesson.close': ['閉じて自由に操作する', 'Close and explore freely'],
    'lesson.move': ['見出しをドラッグすると移動できます', 'Drag the heading to move this panel'],
    'lesson.do': ['操作', 'Try this'],
    'lesson.look': ['観察するポイント', 'What to look for'],
    'lesson.ask': ['考えてみよう', 'Think about it'],
    'lesson.why': ['解説を見る', 'Show the explanation'],
    'lesson.set': ['この状態にする', 'Set this up for me'],
    'lesson.back': ['戻る', 'Back'],
    'lesson.next': ['次へ', 'Next'],
    'lesson.done': ['終わる', 'Finish'],
    'lesson.step': ['{n} / {all}', '{n} / {all}'],
  })
  // steps: number of steps. Text keys are lesson.<n>.title / do / look / ask / why.
  // actions: {n: function} puts the app in the state the step talks about.
  // Pass open = false to wait for the button instead of showing the panel on first launch.
  globalThis.Lesson = {mount({button, steps, actions = {}, open = true}) {
    let step = 1, answer = false
    const panel = document.createElement('aside')
    panel.id = 'lesson'
    panel.hidden = true
    panel.setAttribute('role', 'region')
    document.body.append(panel)
    const add = (parent, tag, text, props) => {
      const el = Object.assign(document.createElement(tag), props)
      if (text) el.textContent = text
      parent.append(el)
      return el
    }
    function draw() {
      panel.setAttribute('aria-label', t('lesson.button'))
      panel.replaceChildren()
      panel.dataset.step = step
      const head = add(panel, 'div', '', {className: 'lessonHead', title: t('lesson.move')})
      add(head, 'strong', t('lesson.button'))
      add(head, 'span', t('lesson.step', {n: step, all: steps}))
      const close = add(head, 'button', '×', {type: 'button', id: 'lessonClose', title: t('lesson.close')})
      close.setAttribute('aria-label', t('lesson.close'))
      close.onclick = hide
      const body = add(panel, 'div', '', {className: 'lessonBody'})
      add(body, 'h2', t(`lesson.${step}.title`))
      for (const part of ['do', 'look', 'ask']) {
        add(body, 'h3', t('lesson.' + part))
        add(body, 'p', t(`lesson.${step}.${part}`))
        if (part === 'do' && actions[step])
          add(body, 'button', t('lesson.set'), {type: 'button', id: 'lessonSet', onclick: actions[step]})
      }
      const why = add(body, 'details', '', {open: answer})
      add(why, 'summary', t('lesson.why'))
      add(why, 'p', t(`lesson.${step}.why`))
      why.ontoggle = () => { answer = why.open }
      const foot = add(panel, 'div', '', {className: 'lessonFoot'})
      add(foot, 'button', t('lesson.back'), {type: 'button', disabled: step === 1, onclick: () => go(step - 1)})
      add(foot, 'button', t(step === steps ? 'lesson.done' : 'lesson.next'),
        {type: 'button', id: 'lessonNext', onclick: () => step === steps ? hide() : go(step + 1)})
    }
    function go(n) {
      step = n
      answer = false
      draw()
      panel.querySelector('#lessonNext').focus()
    }
    function show() {
      draw()
      panel.hidden = false
      button.setAttribute('aria-expanded', 'true')
      prefs.set('lesson', 'open')
    }
    function hide() {
      panel.hidden = true
      button.setAttribute('aria-expanded', 'false')
      button.focus()
      prefs.set('lesson', 'closed')
    }
    panel.onkeydown = event => { if (event.key === 'Escape') hide() }
    let grab = null
    panel.onpointerdown = event => {
      if (!event.target.closest('.lessonHead') || event.target.closest('button')) return
      const box = panel.getBoundingClientRect()
      grab = [event.clientX - box.left, event.clientY - box.top]
      panel.setPointerCapture(event.pointerId)
    }
    panel.onpointermove = event => {
      if (!grab) return
      const place = (v, size, all) => Math.max(0, Math.min(all - Math.min(size, 80), v)) + 'px'
      Object.assign(panel.style, {right: 'auto', bottom: 'auto',
        left: place(event.clientX - grab[0], panel.offsetWidth, innerWidth),
        top: place(event.clientY - grab[1], panel.offsetHeight, innerHeight)})
    }
    panel.onpointerup = panel.onpointercancel = () => { grab = null }
    button.onclick = () => panel.hidden ? show() : hide()
    button.setAttribute('aria-expanded', 'false')
    button.setAttribute('aria-controls', 'lesson')
    I18N.onChange(() => { if (!panel.hidden) draw() })
    if (open && prefs.get('lesson') !== 'closed') show()
    return {show, hide, go}
  }}
})()
