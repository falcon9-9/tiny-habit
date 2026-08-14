/** 月历角标（SPEC §5.3）：完整月历，在配方文字下层 */

import { dayKey, now } from './store'

export function buildCal(container: HTMLElement, monthLbl: HTMLElement, doneDays: Set<string>) {
  container.innerHTML = ''
  const today = now()
  const y = today.getFullYear()
  const mo = today.getMonth()
  const todayD = today.getDate()
  const CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二']
  monthLbl.textContent = CN[mo] + '月'

  const firstDow = (new Date(y, mo, 1).getDay() + 6) % 7 // 0=周一
  const dim = new Date(y, mo + 1, 0).getDate()
  const todayRow = Math.floor((firstDow + todayD - 1) / 7)

  // 顶部留 5px：容纳椭圆圈的上扩（圈比行高出 5px，否则第一行的圈被裁掉）
  const PAD_TOP = 5
  container.style.paddingTop = PAD_TOP + 'px'

  // 当前周椭圆圈
  const ring = document.createElement('div')
  ring.className = 'week-ring'
  ring.style.top = `${todayRow * 23}px`
  container.appendChild(ring)

  for (let i = 0; i < firstDow; i++) {
    const c = document.createElement('div')
    c.className = 'cell blank-c' + (todayRow === 0 ? '' : ' row-off')
    container.appendChild(c)
  }
  for (let d = 1; d <= dim; d++) {
    const c = document.createElement('div')
    const row = Math.floor((firstDow + d - 1) / 7)
    let cls = 'cell'
    if (row !== todayRow) cls += ' row-off'
    const key = dayKey(new Date(y, mo, d))
    if (d === todayD) {
      cls += ' today'
      if (doneDays.has(key)) cls += ' done'
    } else if (d > todayD) {
      cls += ' future'
    } else {
      cls += doneDays.has(key) ? ' done' : ' miss'
    }
    c.className = cls
    c.textContent = String(d)
    container.appendChild(c)
  }

  // 当前周在第 3 行及以后 → 脚本定位使其居中；第 1-2 行保持自然位置。
  // 视窗本身禁用手动滚动，避免与页面的长按和大地平移手势冲突。
  const clip = container.parentElement
  if (clip && clip.classList.contains('grid-clip')) {
    const target = todayRow >= 2 ? (todayRow - 2) * 23 + PAD_TOP : 0
    // 视窗 108px；内容不足以支撑居中时，给 grid 补底部 padding
    const totalRows = Math.ceil((firstDow + dim) / 7)
    const natural = PAD_TOP + totalRows * 16 + (totalRows - 1) * 7
    const pad = Math.max(0, target + 108 - natural)
    container.style.paddingBottom = pad + 'px'
    clip.scrollTop = target
  }
}
