/** 数据层：localStorage 持久化 + 日期逻辑（SPEC §2） */

export interface Habit {
  anchor: string
  behavior: string
  themeID: string
  createdAt: string // ISO
}

export type ThemeID = 'moss' | 'ink' | 'dusk' | 'lake'

const HABIT_KEY = 'th.habit'
const DONE_KEY = 'th.doneDays'
const DEBUG_DATE_KEY = 'th.debugDate'

/** Debug：覆盖"今天"。设置后所有日期逻辑（月历/曲线/同行天数/完成）都以此为今天 */
export function setDebugDate(iso: string | null) {
  if (iso) localStorage.setItem(DEBUG_DATE_KEY, iso)
  else localStorage.removeItem(DEBUG_DATE_KEY)
}

export function getDebugDate(): string | null {
  return localStorage.getItem(DEBUG_DATE_KEY)
}

/** 当前"今天"（可能被 debug 覆盖）。时间部分取正午，避免边界问题 */
export function now(): Date {
  const dbg = getDebugDate()
  if (dbg) {
    const d = new Date(`${dbg}T12:00:00`)
    if (!isNaN(d.getTime())) return d
  }
  return new Date()
}

/** 本地日期 → "YYYY-MM-DD"（不用 toISOString，避免时区错位） */
export function dayKey(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${dd}`
}

export function todayKey(): string {
  return dayKey(now())
}

export const store = {
  loadHabit(): Habit | null {
    try {
      const raw = localStorage.getItem(HABIT_KEY)
      return raw ? (JSON.parse(raw) as Habit) : null
    } catch {
      return null
    }
  },

  saveHabit(h: Habit) {
    localStorage.setItem(HABIT_KEY, JSON.stringify(h))
  },

  loadDoneDays(): Set<string> {
    try {
      const raw = localStorage.getItem(DONE_KEY)
      return new Set(raw ? (JSON.parse(raw) as string[]) : [])
    } catch {
      return new Set()
    }
  },

  markDone(key: string) {
    const days = store.loadDoneDays()
    days.add(key)
    localStorage.setItem(DONE_KEY, JSON.stringify([...days]))
  },

  /** 重新种下：清除习惯与全部记录 */
  reset() {
    localStorage.removeItem(HABIT_KEY)
    localStorage.removeItem(DONE_KEY)
  },
}

/** 近 N 天完成序列（索引 0 = 最早，最后一位 = 今天） */
export function doneSeries(days: number, doneDays: Set<string>): boolean[] {
  const out: boolean[] = []
  const base = now()
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(base)
    d.setDate(d.getDate() - i)
    out.push(doneDays.has(dayKey(d)))
  }
  return out
}

/** 同行天数：今天起往回连续（今天未完成不打断） */
export function companionDays(doneDays: Set<string>): number {
  let count = 0
  const cursor = now()
  if (doneDays.has(dayKey(cursor))) count++
  for (;;) {
    cursor.setDate(cursor.getDate() - 1)
    if (doneDays.has(dayKey(cursor))) count++
    else break
  }
  return count
}

/** 势头：s(i) = s(i-1)×0.6 + 近7天完成率×0.4（SPEC §2） */
export function momentumSeries(done: boolean[]): number[] {
  const out: number[] = []
  let s = 0.5
  for (let i = 0; i < done.length; i++) {
    const lo = Math.max(0, i - 6)
    let c = 0
    for (let j = lo; j <= i; j++) if (done[j]) c++
    s = s * 0.6 + (c / (i - lo + 1)) * 0.4
    out.push(s)
  }
  return out
}
