/** 填空组件：contenteditable 内联编辑 + 灵感轮换 + 降档排版（SPEC §5.4 / v8 方案） */

const SERIF = '"Noto Serif SC","Songti SC","STSong",serif'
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
  readonly editing: boolean
  /** 更新未提交时展示的灵感文本 */
  setPreview(text: string): void
  /** 配对轮换时统一控制淡出状态 */
  setFading(fading: boolean): void
  /** 直接设置为已提交的固定文本（已有习惯时） */
  setFixed(text: string): void
}

export function makeBlank(opts: {
  blankEl: HTMLElement
  ghostEl: HTMLElement
  initialText: string
  isLocked: () => boolean // 种下后锁定
  onCommit: (value: string | null) => void
}): BlankHandle {
  const { blankEl, ghostEl, initialText, isLocked, onCommit } = opts
  const lineEl = blankEl.closest('.c-line') as HTMLElement

  let current = initialText
  let userValue: string | null = null

  ghostEl.textContent = current
  fitLine(lineEl, current)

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
      onCommit(v)
    } else {
      userValue = null
      ghostEl.textContent = current
      fitLine(lineEl, current)
      blankEl.classList.remove('filled')
      onCommit(null)
    }
  })

  return {
    get committed() { return userValue !== null },
    get value() { return userValue ?? current },
    get editing() { return blankEl.classList.contains('editing') },
    setPreview(text: string) {
      if (userValue !== null || blankEl.classList.contains('editing') || isLocked()) return
      current = text
      ghostEl.textContent = text
      fitLine(lineEl, text)
    },
    setFading(fading: boolean) {
      ghostEl.classList.toggle('fading', fading)
    },
    setFixed(text: string) {
      userValue = text
      ghostEl.textContent = text
      fitLine(lineEl, text)
      blankEl.classList.add('filled')
    },
  }
}
