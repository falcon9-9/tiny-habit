/** 应用入口：状态机 + 手势 + 完成序列编排 */

import './style.css'
import {
  store, todayKey, doneSeries, companionDays,
  setDebugDate, getDebugDate,
  type Habit, type ThemeID,
} from './store'
import { ANCHORS, BEHAVIORS, isTooBig, THEMES, THEME_SWATCH } from './theme'
import { World } from './world'
import { buildCal } from './calendar'
import { makeBlank, type BlankHandle } from './blank'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T

const app = $('#app'.slice(1))
const world = new World(
  $<HTMLCanvasElement>('land'),
  $<HTMLCanvasElement>('veil'),
)

/** 状态：onboarding(填空中) → ready(可种下) → daily(日常) */
type Stage = 'onboarding' | 'ready' | 'daily'
let stage: Stage = 'onboarding'
let habit: Habit | null = null

const hint = $('hint')
const hintText = $('hint-text')
const nudge = $('nudge')
const sky = $('sky')
const kicker = $('kicker')
const shine = $('shine')
const dayMark = $('day-mark')
const topbar = $('topbar')
const ghostCaption = $('ghost-caption')

// ================= 填空 =================

let anchorBlank: BlankHandle
let behaviorBlank: BlankHandle

function checkReady() {
  if (stage === 'onboarding' && anchorBlank.committed && behaviorBlank.committed) {
    stage = 'ready'
    hintText.textContent = '按住任意处，种下它'
    hint.classList.add('show')
  }
}

anchorBlank = makeBlank({
  blankEl: $('blank-anchor'), ghostEl: $('ghost-anchor'),
  pool: ANCHORS,
  isLocked: () => stage === 'daily',
  onRotate: () => world.morphGhost(),
  onCommit: () => checkReady(),
})
behaviorBlank = makeBlank({
  blankEl: $('blank-behavior'), ghostEl: $('ghost-behavior'),
  pool: BEHAVIORS,
  isLocked: () => stage === 'daily',
  onRotate: () => world.morphGhost(),
  onCommit: (v) => {
    nudge.classList.toggle('show', isTooBig(v))
    checkReady()
  },
})

// ================= 初始化：已有习惯直接进日常 =================

function refreshWorldData(animatePlant = false) {
  const days = store.loadDoneDays()
  world.setRealData(doneSeries(60, days), companionDays(days), { animatePlant })
  buildCal($('cal-grid'), $('month-lbl'), days)
}

function enterDaily(h: Habit, animatePlant: boolean) {
  habit = h
  stage = 'daily'
  app.dataset.theme = h.themeID
  world.refreshTheme()
  sky.classList.add('planted')
  kicker.classList.add('hidden')
  ghostCaption.classList.add('hidden')
  nudge.classList.remove('show')
  anchorBlank.setFixed(h.anchor)
  behaviorBlank.setFixed(h.behavior)
  refreshWorldData(animatePlant)
  const delay = animatePlant ? 1600 : 0
  setTimeout(() => {
    topbar.classList.add('show')
    updateHint()
  }, delay)
}

function updateHint() {
  if (stage !== 'daily') return
  if (world.todayDone) {
    hint.classList.remove('show')
  } else {
    hintText.textContent = '按住任意处，完成今天'
    hint.classList.add('show')
  }
}

const existing = store.loadHabit()
if (existing) {
  enterDaily(existing, false)
} else {
  ghostCaption.classList.remove('hidden')
}

// ================= 长按充能 =================

let charging = false
let lastHaptic = 0

function chargeTick() {
  if (!charging) return
  world.charge = Math.min(1, world.charge + 0.022)
  if (navigator.vibrate && world.charge > lastHaptic + 0.2) {
    navigator.vibrate(8)
    lastHaptic = world.charge
  }
  if (world.charge >= 1) {
    charging = false
    world.charge = 0
    lastHaptic = 0
    if (stage === 'ready') plant()
    else if (stage === 'daily' && !world.todayDone) completeToday()
    return
  }
  requestAnimationFrame(chargeTick)
}

function decayTick() {
  if (charging) return
  world.charge = Math.max(0, world.charge - 0.06)
  if (world.charge > 0) requestAnimationFrame(decayTick)
}

// ================= 手势：长按充能 / 拖动平移 / 捏合与滚轮缩放 =================
// 今日未完成：单指按住=充能；今日已完成：单指拖动=平移看历史
// 双指捏合、滚轮：daily 模式下随时可缩放

const pointers = new Map<number, { x: number; y: number }>()
let panning = false
let lastPanX = 0
let pinchDist = 0

app.addEventListener('pointerdown', (e) => {
  const target = e.target as HTMLElement
  if (target.closest('.blank') || target.closest('.settings') || target.closest('.settings-ico')) return
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })

  if (pointers.size === 2) {
    // 进入捏合：取消充能/平移
    charging = false
    panning = false
    requestAnimationFrame(decayTick)
    const [a, b] = [...pointers.values()]
    pinchDist = Math.hypot(a.x - b.x, a.y - b.y)
    return
  }

  if (stage === 'daily' && world.todayDone) {
    panning = true
    lastPanX = e.clientX
    return
  }
  const canCharge = stage === 'ready' || (stage === 'daily' && !world.todayDone)
  if (!canCharge) return
  charging = true
  world.charge = 0
  lastHaptic = 0
  const r = app.getBoundingClientRect()
  world.chargeX = e.clientX - r.left
  world.chargeY = e.clientY - r.top
  requestAnimationFrame(chargeTick)
})

app.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId)
  if (p) { p.x = e.clientX; p.y = e.clientY }

  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()]
    const d = Math.hypot(a.x - b.x, a.y - b.y)
    if (pinchDist > 0 && stage === 'daily') {
      const r = app.getBoundingClientRect()
      world.zoom(d / pinchDist, (a.x + b.x) / 2 - r.left)
    }
    pinchDist = d
    return
  }

  if (panning) {
    world.pan(e.clientX - lastPanX)
    lastPanX = e.clientX
    return
  }
  if (!charging) return
  const r = app.getBoundingClientRect()
  world.chargeX = e.clientX - r.left
  world.chargeY = e.clientY - r.top
})

const stopPointer = (e: PointerEvent) => {
  pointers.delete(e.pointerId)
  if (pointers.size < 2) pinchDist = 0
  if (pointers.size === 0) panning = false
  if (charging) {
    charging = false
    requestAnimationFrame(decayTick)
  }
}
app.addEventListener('pointerup', stopPointer)
app.addEventListener('pointercancel', stopPointer)

// 桌面滚轮缩放
app.addEventListener('wheel', (e) => {
  if (stage !== 'daily') return
  e.preventDefault()
  const r = app.getBoundingClientRect()
  world.zoom(e.deltaY < 0 ? 1.06 : 0.94, e.clientX - r.left)
}, { passive: false })

// ================= 种下 =================

function plant() {
  const h: Habit = {
    anchor: anchorBlank.value,
    behavior: behaviorBlank.value,
    themeID: (app.dataset.theme as ThemeID) ?? 'moss',
    createdAt: new Date().toISOString(),
  }
  store.saveHabit(h)
  navigator.vibrate?.([10, 60, 30])
  enterDaily(h, true)
}

// ================= 完成今天（SPEC §4.3 完整编排） =================

function completeToday() {
  store.markDone(todayKey())
  const days = store.loadDoneDays()
  const companion = companionDays(days)

  // 幕1-4：彗星→绽放→波及→抬升（world 内部），抵达时接幕5
  world.celebrate(() => {
    navigator.vibrate?.([12, 50, 22, 50, 45])
    world.companion = companion
    buildCal($('cal-grid'), $('month-lbl'), days)
    updateHint()
    // 幕5：雾起字显（450ms 后，让尘光先飞一拍）
    dayMark.textContent = `同行 · 第 ${companion} 天`
    setTimeout(() => {
      shine.classList.add('show')
      setTimeout(() => shine.classList.remove('show'), 3000)
    }, 450)
  })
}

// ================= 设置（竖向滑动唤起） =================

const settings = $('settings')

// 上滑/下滑 ≥80px 且横向偏移小 → 打开设置。与长按充能互斥：滑动会先取消充能
let swipeStartY = 0
let swipeStartX = 0
let swipeTracking = false

app.addEventListener('pointerdown', (e) => {
  const target = e.target as HTMLElement
  if (target.closest('.blank') || target.closest('.settings') || target.closest('.settings-ico')) return
  swipeTracking = true
  swipeStartX = e.clientX
  swipeStartY = e.clientY
})
app.addEventListener('pointermove', (e) => {
  if (!swipeTracking) return
  const dx = e.clientX - swipeStartX
  const dy = e.clientY - swipeStartY
  if (Math.abs(dy) > 80 && Math.abs(dy) > Math.abs(dx) * 1.5) {
    swipeTracking = false
    charging = false            // 取消充能
    requestAnimationFrame(decayTick)
    openSettings()
  }
})
app.addEventListener('pointerup', () => { swipeTracking = false })
app.addEventListener('pointercancel', () => { swipeTracking = false })

function openSettings() {
  const list = $('theme-list')
  list.innerHTML = ''
  for (const t of THEMES) {
    const [bg, ac] = THEME_SWATCH[t.id]
    const b = document.createElement('button')
    b.title = t.name
    b.style.background = `linear-gradient(135deg, ${bg} 50%, ${ac} 50%)`
    if (app.dataset.theme === t.id) b.classList.add('on')
    b.addEventListener('click', () => {
      app.dataset.theme = t.id
      world.refreshTheme()
      if (habit) {
        habit.themeID = t.id
        store.saveHabit(habit)
      }
      list.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b))
    })
    list.appendChild(b)
  }
  // Debug 日期回显
  const dbgInput = $<HTMLInputElement>('debug-date')
  dbgInput.value = getDebugDate() ?? ''
  settings.classList.add('show')
}

$('btn-settings').addEventListener('click', () => openSettings())

$('btn-close-settings').addEventListener('click', () => settings.classList.remove('show'))
settings.addEventListener('click', (e) => {
  if (e.target === settings) settings.classList.remove('show')
})

$('btn-replant').addEventListener('click', () => {
  if (confirm('确定重新种下？当前习惯与全部记录将被清除。')) {
    store.reset()
    location.reload()
  }
})

// ================= Debug：覆盖今天日期 =================

$<HTMLInputElement>('debug-date').addEventListener('change', (e) => {
  const v = (e.target as HTMLInputElement).value
  setDebugDate(v || null)
  location.reload()
})
$('btn-clear-debug').addEventListener('click', () => {
  setDebugDate(null)
  location.reload()
})

// Debug 激活时顶部显示角标
if (getDebugDate()) {
  const badge = document.createElement('div')
  badge.className = 'debug-badge'
  badge.textContent = `DEBUG · 今天 = ${getDebugDate()}`
  app.appendChild(badge)
}

// ================= 0 点跨天刷新 =================

let lastDay = todayKey()
setInterval(() => {
  const now = todayKey()
  if (now !== lastDay) {
    lastDay = now
    if (stage === 'daily') {
      refreshWorldData(false)
      updateHint()
    }
  }
}, 30_000)

// 从后台切回也检查一次（iOS PWA 常见场景）
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    const now = todayKey()
    if (now !== lastDay) {
      lastDay = now
      if (stage === 'daily') {
        refreshWorldData(false)
        updateHint()
      }
    }
  }
})

// ================= PWA =================

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`)
}
