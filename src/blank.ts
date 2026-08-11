/** 填空组件：contenteditable 内联编辑 + 灵感轮换 + 降档排版（SPEC §5.4 / v8 方案） */

import { randomFrom } from './theme'

const SERIF = '"Songti SC","Noto Serif SC","STSong",serif'
const measCtx = document.createElement('canvas').getContext('2d')!

/** 长文本降档：42 → 34 → 28（canvas 测宽） */
export function fitLine(lineEl: HTMLElement, text: string) {
  const app = document.getElementById('app')!
  const maxW = (lineEl.clientWidth || app.clientWidth - 72) - 4
  lineEl.classList.remove('fit-34', 'fit-28')
  measCtx.font = `900 42px ${SERIF}`
  if (measCtx.measureText(text).width <= maxW) return
  measCtx.font = `900 34px ${SERIF}`
  if (measCtx.measureText(text).width <= maxW) {
    lineEl.classList.add('fit-34')
    return
  }
  lineEl.classList.add('fit-28')
}

export interface BlankHandle {
  readonly committed: boolean
  readonly value: string
  /** 直接设置为已提交的固定文本（已有习惯时） */
  setFixed(text: string): void
  stop(): void
}

export function makeBlank(opts: {
  blankEl: HTMLElement
  ghostEl: HTMLElement
  pool: string[]
  isLocked: () => boolean // 种下后锁定
  onRotate?: () => void
  onCommit: (value: string) => void
}): BlankHandle {
  const { blankEl, ghostEl, pool, isLocked, onRotate, onCommit } = opts
  const lineEl = blankEl.closest('.c-line') as HTMLElement

  let current = pool[Math.floor(Math.random() * pool.length)]
  let userValue: string | null = null

  ghostEl.textContent = current
  fitLine(lineEl, current)

  function rotateTo(text: string) {
    ghostEl.classList.add('fading')
    setTimeout(() => {
      current = text
      ghostEl.textContent = text
      fitLine(lineEl, text)
      ghostEl.classList.remove('fading')
      onRotate?.()
    }, 700)
  }

  const timer = window.setInterval(() => {
    if (userValue === null && !blankEl.classList.contains('editing') && !isLocked()) {
      rotateTo(randomFrom(pool, current))
    }
  }, 3800)

  blankEl.addEventListener('click', () => {
    if (isLocked() || blankEl.classList.contains('editing')) return
    blankEl.classList.add('editing')
    ghostEl.contentEditable = 'true'
    ghostEl.focus()
    const range = document.createRange()
    range.selectNodeContents(ghostEl)
    const sel = getSelection()!
    sel.removeAllRanges()
    sel.addRange(range)
  })

  ghostEl.addEventListener('input', () => {
    fitLine(lineEl, ghostEl.textContent ?? '')
  })
  ghostEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      ghostEl.blur()
    }
  })
  ghostEl.addEventListener('blur', () => {
    blankEl.classList.remove('editing')
    ghostEl.contentEditable = 'false'
    const v = (ghostEl.textContent ?? '').trim()
    if (v) {
      userValue = v
      ghostEl.textContent = v
      fitLine(lineEl, v)
      blankEl.classList.add('filled')
      clearInterval(timer)
      onCommit(v)
    } else {
      ghostEl.textContent = current
      fitLine(lineEl, current)
    }
  })

  return {
    get committed() { return userValue !== null },
    get value() { return userValue ?? current },
    setFixed(text: string) {
      userValue = text
      ghostEl.textContent = text
      fitLine(lineEl, text)
      blankEl.classList.add('filled')
      clearInterval(timer)
    },
    stop() { clearInterval(timer) },
  }
}
