import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const names = {
  it: {
    button: 'Dettagli dello stato di Synthetic 1',
    stale: 'Non aggiornato', reason: 'Nessun segnale di lavoro',
    labels: ['Motivo dello stato', 'Ultima valutazione valida', 'Ultimo output del terminale'],
  },
  en: {
    button: 'Status details for Synthetic 1',
    stale: 'Not updated', reason: 'No sign of work',
    labels: ['Status reason', 'Last valid evaluation', 'Last terminal output'],
  },
}

export async function smokeSessionDisclosure({ driver, until, report, root, lastValid }) {
  const selector = (index, control) => '.session:nth-child(' + index + ') ' + control
  const evaluate = (fn, ...args) => driver.evaluate('(' + fn.toString() + ')(...' + JSON.stringify(args) + ')')
  const call = (name, ...args) => driver.evaluate('terminalProbe[' + JSON.stringify(name) + '](...' + JSON.stringify(args) + ')')
  const click = (target) => evaluate(value => document.querySelector(value).click(), target)
  const opening = selector(1, '.session-disclosure')
  const second = selector(2, '.session-disclosure')
  const firstName = selector(1, '.session-name')
  const originalWrites = (await report()).writes.length
  const current = () => evaluate(() => ({
    layout: document.querySelector('.tiles').dataset.layout,
    session: document.querySelector('.tile.is-active')?.dataset.sessionId,
  }))
  const initial = await current()
  const key = async (value, code, windowsVirtualKeyCode) => {
    for (const type of ['keyDown', 'keyUp']) {
      const text = value === 'Enter' ? '\r' : value === ' ' ? ' ' : undefined
      await driver.request('Input.dispatchKeyEvent', { type, key: value, code, windowsVirtualKeyCode,
        ...(type === 'keyDown' && text ? { text, unmodifiedText: text } : {}) })
    }
  }
  const expanded = (target = opening) => evaluate(button => document.querySelector(button).getAttribute('aria-expanded'), target)
  const details = () => evaluate((button) => {
    const control = document.querySelector(button)
    const panel = document.getElementById(control.getAttribute('aria-controls'))
    return {
      hidden: panel.hidden, label: control.getAttribute('aria-label'),
      fields: [...panel.querySelectorAll('dt')].map(node => node.textContent),
      values: [...panel.querySelectorAll('dd')].map(node => node.textContent),
      evaluatedAt: panel.querySelectorAll('time')[0]?.dateTime,
      lastOutputAt: panel.querySelectorAll('time')[1]?.dateTime,
    }
  }, opening)
  const axButton = async (name, expected) => {
    const tree = await driver.request('Accessibility.getFullAXTree')
    const button = tree.nodes.find(node => node.role?.value === 'button' && node.name?.value === name)
    assert(button && !button.ignored, 'Status disclosure is absent from the accessibility tree')
    assert.equal(button.properties.find(property => property.name === 'expanded')?.value?.value, expected)
    if (expected) {
      const labels = name === names.it.button ? names.it.labels : names.en.labels
      const readable = tree.nodes.filter(node => !node.ignored).map(node => node.name?.value)
      const timeValues = await evaluate(() => [...document.querySelectorAll('.session:first-child .session-details time')]
        .map(node => node.textContent))
      const reason = name === names.it.button ? names.it.reason : names.en.reason
      assert(timeValues.length === 2 && [...labels, reason, ...timeValues].every(value => readable.includes(value)),
        'Status labels or values are absent from the accessibility tree')
    }
  }
  const capture = async (name) => {
    const shot = await driver.request('Page.captureScreenshot')
    await writeFile(path.join(root, name + '.png'), Buffer.from(shot.data, 'base64'))
  }

  assert.equal(await expanded(), 'false')
  assert((await details()).hidden)
  assert((await evaluate(() => document.querySelector('.session .session-status').textContent)).includes(names.it.stale))
  assert(!(await evaluate(() => document.querySelector('.session .session-status').title)).includes(names.it.reason))
  await axButton(names.it.button, false)
  await evaluate(button => document.querySelector(button).focus(), firstName)
  await key('Tab', 'Tab', 9)
  assert(await evaluate(button => document.activeElement.matches(button), opening), 'Disclosure is outside the tab order')
  await key('Enter', 'Enter', 13)
  await until(async () => await expanded() === 'true', 'Enter opens disclosure')
  assert(!(await details()).hidden)
  await axButton(names.it.button, true)
  assert.equal((await details()).evaluatedAt, lastValid)
  const lastOutputAt = (await details()).lastOutputAt
  assert(lastOutputAt && lastOutputAt !== lastValid)
  assert.equal(await expanded(second), 'false')
  await key(' ', 'Space', 32)
  await until(async () => await expanded() === 'false', 'Space closes disclosure')
  assert(await evaluate(button => document.activeElement.matches(button), opening), 'Collapsing moved keyboard focus')
  assert.deepEqual(await current(), initial)
  assert.equal((await report()).writes.length, originalWrites, 'Disclosure keystrokes reached the PTY')

  const secondId = '00000000-0000-4000-8000-000000000002'
  await call('name', secondId, 'Synthetic session with an intentionally long name for the compact sidebar layout')
  // An intentional preference change should only affect the tooltip, never open a panel.
  await driver.evaluate('plancia.updateSettings({showReasons:true})')
  await until(() => evaluate(reason => document.querySelector('.session .session-status').title.includes(reason), names.it.reason), 'optional reason')
  assert.equal(await expanded(), 'false')
  assert.equal(await expanded(second), 'false')

  for (const [width, height] of [[1280, 820], [860, 560]]) {
    await driver.request('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
    if (width === 860) {
      await until(() => evaluate(() => document.querySelector('.sidebar-slot').inert), 'collapsed menu inert')
      await evaluate(() => document.querySelector('.menu-btn').focus())
      await key('Enter', 'Enter', 13)
      await until(() => evaluate(() => document.querySelector('.menu-btn').getAttribute('aria-expanded') === 'true'
        && document.activeElement.matches('.session-name[aria-current]')), 'keyboard opens session menu')
      await key('Tab', 'Tab', 9)
      assert(await evaluate(button => document.activeElement.matches(button), opening), 'Narrow menu disclosure is outside the tab order')
      await delay(240)
    }
    for (const locale of ['it', 'en']) for (const theme of ['dark', 'light']) {
      await driver.evaluate('plancia.updateSettings(' + JSON.stringify({ locale, theme }) + ')')
      await until(async () => (await details()).label === names[locale].button &&
        await evaluate(value => document.documentElement.dataset.theme === value, theme), 'disclosure language and theme')
      assert(await evaluate((staleLabel) => {
        const first = document.querySelector('.session')
        const second = first.nextElementSibling
        const title = second.querySelector('.session-name')
        const cwd = second.querySelector('.path')
        const badge = first.querySelector('.session-status')
        const { right } = first.getBoundingClientRect()
        return title.scrollWidth > title.clientWidth && cwd.scrollWidth > cwd.clientWidth
          && getComputedStyle(title).whiteSpace === 'nowrap' && getComputedStyle(cwd).whiteSpace === 'nowrap'
          && badge.textContent === staleLabel && badge.getBoundingClientRect().right <= right
          && !first.querySelector('.session-body time') && first.querySelector('.session-details').hidden
      }, names[locale].stale), 'Collapsed long names, path or stale badge overflowed')
      const captureCase = (locale === 'it' && theme === 'dark') || (locale === 'en' && theme === 'light')
      if (captureCase) await capture('m48-r2-' + locale + '-' + theme + '-' + width + '-collapsed')
      await click(opening)
      const disclosure = await details()
      assert.deepEqual(disclosure.fields, names[locale].labels)
      assert(disclosure.values[0].includes(names[locale].reason))
      assert.equal(disclosure.evaluatedAt, lastValid)
      assert.equal(disclosure.lastOutputAt, lastOutputAt)
      assert(await evaluate(() => {
        const card = document.querySelector('.session')
        const panel = card.querySelector('.session-details')
        const top = [...panel.children].map(row => row.getBoundingClientRect().top)
        return top.every((at, index) => index === 0 || at > top[index - 1])
          && panel.scrollWidth <= panel.clientWidth + 1
          && panel.getBoundingClientRect().right <= card.getBoundingClientRect().right
      }), 'Expanded rows are clipped or overlap')
      if (captureCase) {
        if (width === 1280) await axButton(names[locale].button, true)
        await capture('m48-r2-' + locale + '-' + theme + '-' + width + '-expanded')
      }
      await click(opening)
    }
  }

  await evaluate(button => document.querySelector(button).dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true })), second)
  assert.equal(await expanded(second), 'true')
  assert.equal(await expanded(), 'false')
  assert.deepEqual(await current(), initial, 'Modified disclosure click selected or pinned a session')
  assert(await evaluate(() => Boolean(document.querySelector('.sidebar-slot.is-open'))), 'Disclosure closed the narrow menu')
  await click(opening)
  await call('freshness', 'resume')
  const resumedAt = await until(async () => {
    const { evaluatedAt } = await details()
    return evaluatedAt !== lastValid && evaluatedAt
  }, 'open panel receives a fresh evaluation')
  await until(async () => (await details()).evaluatedAt !== resumedAt, 'open panel receives a periodic heartbeat')
  assert.equal(await expanded(), 'true')
  assert.equal(await expanded(second), 'true')
  assert.equal((await details()).lastOutputAt, lastOutputAt)
  assert.deepEqual(await current(), initial)
  assert.equal((await report()).subscriptions.length, 3)
  assert.equal((await report()).writes.length, originalWrites)
  await click('.scrim')
  assert(await evaluate(() => document.activeElement.matches('.menu-btn') && document.querySelector('.sidebar-slot').inert))
  await driver.request('Emulation.clearDeviceMetricsOverride')
  await call('name', secondId, 'Synthetic 2')
  await evaluate(() => document.querySelector('.tile.is-active .term-host').dispatchEvent(new MouseEvent(
    'contextmenu', { bubbles: true, cancelable: true, clientX: 450, clientY: 210 },
  )))
  await until(() => evaluate(() => document.querySelectorAll('.term-menu [role="menuitem"]').length === 2), 'terminal menu after disclosure')
  await key('Escape', 'Escape', 27)
  await until(() => evaluate(() => !document.querySelector('.term-menu')
    && Boolean(document.activeElement.closest('.tile.is-active .xterm'))), 'terminal focus after closing its menu')
  assert.deepEqual(await current(), initial)
}
