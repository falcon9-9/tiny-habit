/** 主题与灵感库（SPEC §5.1 / §6） */

import type { ThemeID } from './store'

export const THEMES: { id: ThemeID; name: string }[] = [
  { id: 'moss', name: '苔' },
  { id: 'ink', name: '墨' },
  { id: 'dusk', name: '暮' },
  { id: 'lake', name: '湖' },
]

/** 主题按钮的双色渐变（bg 50% / accent 50%） */
export const THEME_SWATCH: Record<ThemeID, [string, string]> = {
  moss: ['#F7F6F1', '#6F8F72'],
  ink: ['#121212', '#D9A05B'],
  dusk: ['#191627', '#E88C7D'],
  lake: ['#F2F5F6', '#3E7C8A'],
}

export const ANCHORS = [
  '刷完牙', '倒完早晨的咖啡', '坐到工位上', '午饭后放下筷子',
  '进家门放下钥匙', '躺上床', '合上电脑', '洗完澡',
]

export const BEHAVIORS = [
  '做 2 个俯卧撑', '深呼吸 3 次', '喝一口水', '读一段书',
  '写下今天最重要的一件事', '拉伸 30 秒', '说一件感恩的事', '把一件东西放回原位',
]

/** "过大行为"检测：提示但不拦截（SPEC §4.1） */
const TOO_BIG = /(\d{2,}\s*(分钟|个|页|km|公里))|(半小时|一小时|跑步|健身房)/

export function isTooBig(text: string): boolean {
  return TOO_BIG.test(text)
}

export function randomFrom(pool: string[], excluding?: string): string {
  const candidates = pool.filter((t) => t !== excluding)
  return candidates[Math.floor(Math.random() * candidates.length)] ?? pool[0]
}

/** 从 app 根元素读当前主题的 CSS 变量 */
export function cssVar(name: string): string {
  const app = document.getElementById('app')!
  return getComputedStyle(app).getPropertyValue(name).trim()
}

/** accent 解析为 "r,g,b"（canvas alpha 渐变用） */
export function accentRGB(): string {
  const el = document.createElement('div')
  el.style.color = cssVar('--accent')
  document.body.appendChild(el)
  const m = getComputedStyle(el).color.match(/\d+/g)
  el.remove()
  return m ? m.slice(0, 3).join(',') : '111,143,114'
}
