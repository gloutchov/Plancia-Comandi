import { useEffect, useRef, useState } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { WebLinksAddon } from '@xterm/addon-web-links'
import type { ITheme } from '@xterm/xterm'
import type { RuntimeLimits } from '../shared/appConfig'
import { appShortcut, isCopyKey, isPasteKey, isPlainCtrlC, plainCtrlCAction, type KeyLike } from '../shortcuts'
import { TerminalMenu } from './TerminalMenu'
import { dropIntoTerminal, pasteIntoTerminal, registerTerminalEdit, writeClipboardText, type TerminalPasteGuard } from '../terminalEdit'
import type { PasteConfirmationAccess } from '../pasteConfirmation'
import { TerminalStream } from '../terminalStream'
import { applyFitScrollbarWidth } from '../scrollbarFit'

const FONT = '"JetBrains Mono", "Cascadia Mono", "SF Mono", Menlo, Consolas, monospace'

export function TerminalView({
  sessionId,
  shellId,
  isolated,
  theme,
  fontSize,
  active,
  visible,
  platform,
  limits,
  fitToken,
  copyLabel,
  pasteLabel,
  pasteConfirmation,
  onShortcut,
  onEscape,
  onActivate,
}: {
  sessionId: string
  shellId: string
  isolated?: boolean
  theme: ITheme
  fontSize: number
  active: boolean
  visible: boolean
  platform: string
  limits: RuntimeLimits
  fitToken: string
  copyLabel: string
  pasteLabel: string
  pasteConfirmation: PasteConfirmationAccess
  onShortcut: (event: KeyLike) => void
  onEscape: () => boolean
  onActivate: () => void
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const termRef = useRef<Terminal | null>(null)
  const fitRef = useRef<FitAddon | null>(null)
  const shortcutRef = useRef(onShortcut)
  const escapeRef = useRef(onEscape)
  const shellRef = useRef(shellId)
  const limitsRef = useRef(limits)
  const visibleRef = useRef(visible)
  const activeRef = useRef(active)
  const confirmationRef = useRef(pasteConfirmation)
  const pasteGuardRef = useRef<TerminalPasteGuard | undefined>(undefined)
  const [menu, setMenu] = useState<{ x: number; y: number; selection: string } | null>(null)
  shortcutRef.current = onShortcut
  escapeRef.current = onEscape
  shellRef.current = shellId
  limitsRef.current = limits
  visibleRef.current = visible
  activeRef.current = active
  confirmationRef.current = pasteConfirmation

  useEffect(() => {
    const host = hostRef.current
    const bridge = window.plancia
    if (!host || !bridge) return

    const term = new Terminal({
      cursorBlink: true,
      cursorStyle: 'bar',
      cursorWidth: 2,
      fontFamily: FONT,
      fontSize,
      lineHeight: 1.2,
      theme,
      scrollback: 8000,
      drawBoldTextInBrightColors: true,
      rightClickSelectsWord: false,
    })
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.loadAddon(
      new WebLinksAddon((event, uri) => {
        event.preventDefault()
        window.plancia?.openExternal(uri)
      }),
    )
    term.open(host)
    termRef.current = term
    fitRef.current = fit

    let disposed = false
    const pasteGuard: TerminalPasteGuard = {
      sessionId,
      isolated,
      isAvailable: () => !disposed && visibleRef.current,
      confirmation: confirmationRef.current,
    }
    pasteGuardRef.current = pasteGuard
    const stream = new TerminalStream(term)
    const unsubscribe = bridge.onData((chunk) => {
      if (chunk.id === sessionId) stream.push(chunk)
    })

    term.onData((data) => bridge.write(sessionId, data))

    term.attachCustomKeyEventHandler((event) => {
      if (event.type !== 'keydown') return true
      const key: KeyLike = {
        key: event.key,
        metaKey: event.metaKey,
        ctrlKey: event.ctrlKey,
        shiftKey: event.shiftKey,
        altKey: event.altKey,
      }
      if (isCopyKey(key, platform)) {
        const selection = term.getSelection()
        if (selection) writeClipboardText(selection)
        return false
      }
      if (isPasteKey(key, platform)) {
        event.preventDefault()
        event.stopPropagation()
        void pasteIntoTerminal(term, shellRef.current, limitsRef.current, {
          role: 'shortcut',
          id: String(event.timeStamp),
        }, undefined, pasteGuard)
        return false
      }
      if (isPlainCtrlC(key)) {
        const action = plainCtrlCAction(platform, term.hasSelection())
        if (action === 'copy') {
          writeClipboardText(term.getSelection())
          term.clearSelection()
          return false
        }
        return true
      }
      if (event.key === 'Escape' && escapeRef.current()) return false
      if (appShortcut(key, platform)) {
        shortcutRef.current(key)
        return false
      }
      return true
    })

    const publishSize = () => {
      if (disposed || !visibleRef.current) return
      if (host.clientWidth < 2 || host.clientHeight < 2) return
      try {
        applyFitScrollbarWidth(term)
        fit.fit()
      } catch {
        return
      }
      bridge.resize(sessionId, term.cols, term.rows)
    }

    const observer = new ResizeObserver(() => publishSize())
    observer.observe(host)

    const frame = requestAnimationFrame(() => {
      publishSize()
      void bridge.subscribe(sessionId).then((snapshot) => {
        if (disposed) return
        stream.restore(snapshot, () => {
          if (disposed) return
          publishSize()
          if (activeRef.current && visibleRef.current) term.focus()
        })
      })
    })

    const unsubscribeEdit = registerTerminalEdit(sessionId, {
      term,
      shellId,
      pasteGuard,
      hasFocus: () => {
        const activeElement = document.activeElement
        return !!activeElement && host.contains(activeElement)
      },
    })

    return () => {
      disposed = true
      if (pasteGuardRef.current === pasteGuard) pasteGuardRef.current = undefined
      stream.dispose()
      cancelAnimationFrame(frame)
      observer.disconnect()
      unsubscribe()
      unsubscribeEdit()
      term.dispose()
      termRef.current = null
      fitRef.current = null
    }
    // The terminal is created once per session. Theme and font size update below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, platform])

  useEffect(() => {
    const term = termRef.current
    const fit = fitRef.current
    if (!term) return
    term.options.theme = theme
    if (!fit || !visible) return
    try {
      applyFitScrollbarWidth(term)
      fit.fit()
      window.plancia?.resize(sessionId, term.cols, term.rows)
    } catch {
      // A theme change can arrive before the pane has a size.
    }
  }, [theme, sessionId, visible])

  useEffect(() => {
    const term = termRef.current
    const fit = fitRef.current
    if (!term || !fit || !visible) return
    term.options.fontSize = fontSize
    try {
      applyFitScrollbarWidth(term)
      fit.fit()
      window.plancia?.resize(sessionId, term.cols, term.rows)
    } catch {
      // Font changes can arrive before the pane has a size.
    }
  }, [fontSize, sessionId, visible])

  useEffect(() => {
    const term = termRef.current
    const fit = fitRef.current
    if (!term || !fit || !visible) return
    let inner = 0
    const fitNow = () => {
      applyFitScrollbarWidth(term)
      fit.fit()
      window.plancia?.resize(sessionId, term.cols, term.rows)
    }
    const outer = requestAnimationFrame(() => {
      try {
        fitNow()
      } catch {
        // The pane may still be hidden.
      }
      inner = requestAnimationFrame(() => {
        try {
          fitNow()
        } catch {
          // Ignore a second fit that races with disposal.
        }
      })
    })
    const onResize = () => {
      try {
        fitNow()
      } catch {
        // The window can resize while the terminal is closing.
      }
    }
    window.addEventListener('resize', onResize)
    return () => {
      cancelAnimationFrame(outer)
      cancelAnimationFrame(inner)
      window.removeEventListener('resize', onResize)
    }
  }, [fitToken, sessionId, visible])

  useEffect(() => {
    if (active && visible) termRef.current?.focus()
    if (!visible) setMenu(null)
  }, [active, visible])

  return (
    <div
      className="term-host"
      onPasteCapture={event => {
        event.preventDefault()
        event.stopPropagation()
        const term = termRef.current
        if (!term) return
        onActivate()
        void pasteIntoTerminal(term, shellRef.current, limitsRef.current, {
          role: 'direct', id: `native:${event.timeStamp}`,
        }, undefined, pasteGuardRef.current)
      }}
      onMouseDownCapture={(event) => {
        if (event.button === 2) event.stopPropagation()
      }}
      onMouseDown={(event) => {
        if (event.button === 2) {
          event.preventDefault()
          event.stopPropagation()
        }
        onActivate()
      }}
      onDragOver={(event) => {
        event.preventDefault()
        if (event.dataTransfer) event.dataTransfer.dropEffect = isolated && event.dataTransfer.types.includes('Files') ? 'none' : 'copy'
      }}
      onDrop={(event) => {
        event.preventDefault()
        event.stopPropagation()
        const term = termRef.current
        const transfer = event.dataTransfer
        if (!term || !transfer) return
        if (isolated && transfer.files.length > 0) return
        const paths = [...transfer.files].map((file) => window.plancia?.pathForFile(file) ?? '').filter((value) => value.length > 0)
        onActivate()
        void dropIntoTerminal(term, shellRef.current, paths, transfer.getData('text/plain') ?? '', limitsRef.current, pasteGuardRef.current)
      }}
      onContextMenu={(event) => {
        event.preventDefault()
        event.stopPropagation()
        const term = termRef.current
        if (!term) return
        onActivate()
        setMenu({ x: event.clientX, y: event.clientY, selection: term.getSelection() })
      }}
    >
      {/* FitAddon measures its direct parent. Keep that surface free of padding. */}
      <div ref={hostRef} className="term-surface" />
      {menu ? (
        <TerminalMenu
          x={menu.x}
          y={menu.y}
          canCopy={menu.selection.length > 0}
          copyLabel={copyLabel}
          pasteLabel={pasteLabel}
          onCopy={() => {
            writeClipboardText(menu.selection)
            setMenu(null)
            termRef.current?.focus()
          }}
          onPaste={(event) => {
            const term = termRef.current
            setMenu(null)
            if (term) {
              void pasteIntoTerminal(term, shellRef.current, limitsRef.current, {
                role: 'direct',
                id: `${event.timeStamp}:${event.clientX}:${event.clientY}`,
              }, undefined, pasteGuardRef.current)
            }
            term?.focus()
          }}
          onClose={() => {
            setMenu(null)
            termRef.current?.focus()
          }}
        />
      ) : null}
    </div>
  )
}
