/**
 * 大地世界渲染（SPEC §3 / §5.6 / craft.md 参数）
 * 两种形态：
 *  - ghost: 幽灵虚线大地（onboarding，随灵感轮换变形）
 *  - real:  真实势头大地（种下后，真数据驱动）
 * 以及粒子系统（常驻微尘 / 事件尘光 / 彗星）与完成序列编排。
 */

import { momentumSeries } from './store'
import { cssVar, accentRGB } from './theme'

const DAYS = 60
const GN = 40 // 幽灵曲线控制点数

interface Mote {
  f: number; h: number; vf: number; r: number; tw: number; sp: number
}
interface Dust {
  x: number; y: number; vx: number; vy: number
  g: number; r: number; life: number; decay: number; delay: number
}
interface Comet { f: number; v: number; trail: { x: number; y: number; life: number }[] }

export class World {
  private ctx: CanvasRenderingContext2D
  private vtx: CanvasRenderingContext2D
  private W = 0
  private H = 0
  private argb = '111,143,114'

  // 模式
  mode: 'ghost' | 'real' = 'ghost'

  // 幽灵大地
  private ghostCur: number[] = []
  private ghostTarget: number[] = []
  private ghostAlpha = 1

  // 真实大地
  private done: boolean[] = []
  private mBefore: number[] = []
  private mAfter: number[] = []
  private landLift = 0 // 完成时大地抬升 0→1
  private plantK = 0 // 种下扫掠 0→1
  todayDone = false
  private todayPop = 1
  companion = 0

  // 粒子
  private motes: Mote[] = []
  private dust: Dust[] = []
  private comet: Comet | null = null

  // 充能
  charge = 0
  chargeX = 0
  chargeY = 0

  // 视图：平移/缩放（dayW 12~64，offsetX ≤ 0 向过去）
  private dayW = 30
  private offsetX = 0

  private breathT = 0
  private raf = 0

  constructor(
    private land: HTMLCanvasElement,
    private veil: HTMLCanvasElement,
  ) {
    this.ctx = land.getContext('2d')!
    this.vtx = veil.getContext('2d')!
    this.ghostCur = this.genGhost()
    this.ghostTarget = [...this.ghostCur]
    for (let i = 0; i < 20; i++) {
      this.motes.push({
        f: Math.random() * (DAYS - 1), h: 8 + Math.random() * 55,
        vf: (Math.random() - 0.5) * 0.005, r: 1.3 + Math.random() * 2.1,
        tw: Math.random() * Math.PI * 2, sp: 0.012 + Math.random() * 0.02,
      })
    }
    this.resize()
    window.addEventListener('resize', () => this.resize())
    this.loop(0)
  }

  refreshTheme() {
    this.argb = accentRGB()
  }

  destroy() {
    cancelAnimationFrame(this.raf)
  }

  // ============ 数据接入 ============

  /** 进入真实大地模式（已有习惯，或种下动画结束后） */
  setRealData(done: boolean[], companion: number, opts?: { animatePlant?: boolean }) {
    this.done = [...done]
    this.todayDone = done[done.length - 1] ?? false
    this.companion = companion
    // 势头双轨：完成前/完成后，用于抬升插值
    const before = [...done]; before[before.length - 1] = false
    const after = [...done]; after[after.length - 1] = true
    this.mBefore = momentumSeries(before)
    this.mAfter = momentumSeries(after)
    this.landLift = this.todayDone ? 1 : 0
    this.mode = 'real'
    if (opts?.animatePlant) {
      this.plantK = 0
      this.ghostAlpha = 1
      this.animatePlanting()
    } else {
      this.plantK = 1
      this.ghostAlpha = 0
    }
  }

  morphGhost() {
    if (this.mode === 'ghost') this.ghostTarget = this.genGhost()
  }

  // ============ 完成序列（SPEC §4.3 多幕编排） ============

  /** 幕1-4：彗星 → 绽放 → 波及 → 抬升。onArrive 在彗星抵达时回调（接雾起字显） */
  celebrate(onArrive: () => void) {
    this.resetView()                    // 庆祝前回到默认视图，彗星路径可预期
    const startF = Math.max(0, DAYS - 1 - (this.W - 100) / this.dayW)
    this.comet = { f: startF, v: 0.28, trail: [] }
    this.onCometArrive = () => {
      this.todayDone = true
      this.done[this.done.length - 1] = true
      // 绽放：今日节点向上扇形
      const p = this.realPt(DAYS - 1)
      for (let i = 0; i < 30; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.1
        const v = 1.6 + Math.random() * 2.8
        this.dust.push({
          x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          g: 0.05, r: 1.6 + Math.random() * 2.4, life: 1,
          decay: 0.011 + Math.random() * 0.012, delay: 0,
        })
      }
      // 波及：风从今天荡回过去，完成日地表扬尘
      for (let i = 0; i < DAYS - 1; i++) {
        if (!this.done[i] || Math.random() > 0.25) continue
        const q = this.realPt(i)
        if (q.x < 0 || q.x > this.W) continue
        this.dust.push({
          x: q.x + (Math.random() - 0.5) * 8, y: q.y,
          vx: (Math.random() - 0.5) * 0.4, vy: -(0.8 + Math.random() * 1.4),
          g: 0.022, r: 1 + Math.random() * 1.8, life: 1,
          decay: 0.008 + Math.random() * 0.008,
          delay: (DAYS - 1 - i) * 0.012,
        })
      }
      // 抬升 900ms ease-out + 节点出生
      this.todayPop = 0
      const t0 = performance.now()
      const lift = (t: number) => {
        const k = Math.min(1, (t - t0) / 900)
        this.landLift = 1 - Math.pow(1 - k, 3)
        this.todayPop = Math.min(1, (t - t0) / 700)
        this.todayPop = 1 - Math.pow(1 - this.todayPop, 3)
        if (k < 1) requestAnimationFrame(lift)
      }
      requestAnimationFrame(lift)
      onArrive()
    }
  }

  private onCometArrive: (() => void) | null = null

  // ============ 内部 ============

  private genGhost(): number[] {
    let s = 7 + Math.floor(Math.random() * 1000)
    const rand = () => ((s = (s * 16807) % 2147483647), s / 2147483647)
    const arr: number[] = []
    let v = 0.3 + rand() * 0.3
    for (let i = 0; i < GN; i++) {
      v += (rand() - 0.42) * 0.12
      v = Math.max(0.1, Math.min(0.95, v))
      arr.push(v)
    }
    return arr
  }

  private resize() {
    const app = document.getElementById('app')!
    const dpr = window.devicePixelRatio || 1
    this.W = app.clientWidth
    this.H = app.clientHeight
    for (const c of [this.land, this.veil]) {
      c.width = this.W * dpr
      c.height = this.H * dpr
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.vtx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  private animatePlanting() {
    // 幽灵碎成尘光
    for (let i = 0; i < GN; i += 2) {
      const p = this.ghostPt(i)
      this.dust.push({
        x: p.x, y: p.y, vx: (Math.random() - 0.5) * 0.6, vy: -(0.5 + Math.random() * 1.2),
        g: 0.018, r: 1.2 + Math.random() * 1.8, life: 1,
        decay: 0.010 + Math.random() * 0.008, delay: i * 0.014,
      })
    }
    const t0 = performance.now()
    const grow = (t: number) => {
      const k = Math.min(1, (t - t0) / 1600)
      this.ghostAlpha = Math.max(0, 1 - k * 1.8)
      this.plantK = k < 0.25 ? 0 : 1 - Math.pow(1 - (k - 0.25) / 0.75, 2.5)
      if (k < 1) requestAnimationFrame(grow)
    }
    requestAnimationFrame(grow)
  }

  private ghostPt(i: number) {
    return {
      x: -10 + (this.W + 20) * (i / (GN - 1)),
      y: this.H * 0.86 - this.ghostCur[i] * this.H * 0.16,
    }
  }

  private noise(i: number) {
    return Math.sin(i * 1.7) * 0.018 + Math.sin(i * 0.53 + 1) * 0.012
  }

  private realPt(i: number) {
    const m = this.mBefore[i] + (this.mAfter[i] - this.mBefore[i]) * this.landLift
    return {
      x: this.W - 64 - (DAYS - 1 - i) * this.dayW + this.offsetX,
      y: this.H * (0.84 - (m + this.noise(i)) * 0.34),
    }
  }

  /** 平移（dx 像素）；offsetX ≥ 0 = 向过去回看，0 = 今天贴右侧 */
  pan(dx: number) {
    const max = Math.max(0, (DAYS - 1) * this.dayW - (this.W - 100))
    this.offsetX = Math.max(0, Math.min(max, this.offsetX + dx))
  }

  /** 缩放（factor 相对倍数，cx 为缩放锚点 x 坐标）：锚点下的日期保持不动 */
  zoom(factor: number, cx: number) {
    const old = this.dayW
    this.dayW = Math.min(64, Math.max(12, this.dayW * factor))
    const k = this.dayW / old
    // x_i = W-64-(D-1-i)*dayW+offsetX；保持 cx 处日期不动的解：
    this.offsetX = k * this.offsetX + (this.W - 64 - cx) * (k - 1)
    const max = Math.max(0, (DAYS - 1) * this.dayW - (this.W - 100))
    this.offsetX = Math.max(0, Math.min(max, this.offsetX))
  }

  /** 回到"今天在右侧"的默认视图 */
  resetView() {
    this.offsetX = 0
  }

  private pointAtReal(f: number) {
    const i = Math.max(0, Math.min(DAYS - 2, Math.floor(f)))
    const k = f - i
    const a = this.realPt(i)
    const b = this.realPt(i + 1)
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }
  }

  private glowDot(c: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number) {
    const g = c.createRadialGradient(x, y, 0, x, y, r * 3.2)
    g.addColorStop(0, `rgba(${this.argb},${alpha})`)
    g.addColorStop(0.4, `rgba(${this.argb},${alpha * 0.35})`)
    g.addColorStop(1, `rgba(${this.argb},0)`)
    c.fillStyle = g
    c.beginPath(); c.arc(x, y, r * 3.2, 0, 7); c.fill()
    c.beginPath(); c.arc(x, y, r, 0, 7)
    c.fillStyle = `rgba(${this.argb},${Math.min(1, alpha * 1.6)})`
    c.fill()
  }

  // ============ 主循环 ============

  private loop = (t: number) => {
    this.breathT = t / 1000
    this.draw()
    this.drawVeil()
    this.raf = requestAnimationFrame(this.loop)
  }

  private draw() {
    const { ctx, W, H } = this
    ctx.clearRect(0, 0, W, H)
    const accent = cssVar('--accent')
    const faint = cssVar('--text-3')

    // 幽灵形变缓动
    for (let i = 0; i < GN; i++) {
      this.ghostCur[i] += (this.ghostTarget[i] - this.ghostCur[i]) * 0.04
    }

    // —— 幽灵大地 ——
    if (this.ghostAlpha > 0.01) {
      const pts = Array.from({ length: GN }, (_, i) => this.ghostPt(i))
      const path = new Path2D()
      path.moveTo(pts[0].x, pts[0].y)
      for (let i = 1; i < GN; i++) {
        const xc = (pts[i - 1].x + pts[i].x) / 2
        const yc = (pts[i - 1].y + pts[i].y) / 2
        path.quadraticCurveTo(pts[i - 1].x, pts[i - 1].y, xc, yc)
      }
      // 填充
      const fill = new Path2D(path)
      fill.lineTo(W + 20, H + 20); fill.lineTo(-20, H + 20); fill.closePath()
      const g = ctx.createLinearGradient(0, H * 0.66, 0, H)
      g.addColorStop(0, `rgba(${this.argb},${0.07 * this.ghostAlpha})`)
      g.addColorStop(1, `rgba(${this.argb},0.01)`)
      ctx.fillStyle = g
      ctx.fill(fill)
      // 虚线
      ctx.setLineDash([3, 9])
      ctx.strokeStyle = accent
      ctx.globalAlpha = 0.30 * this.ghostAlpha
      ctx.lineWidth = 2.5
      ctx.lineCap = 'round'
      ctx.stroke(path)
      ctx.setLineDash([])
      ctx.globalAlpha = 1
    }

    // —— 真实大地 ——
    if (this.mode === 'real' && this.plantK > 0) {
      const pts = Array.from({ length: DAYS }, (_, i) => this.realPt(i))
      const last = pts[DAYS - 1]

      // 填充
      const fill = new Path2D()
      fill.moveTo(-20, pts[0].y)
      for (let i = 1; i < DAYS; i++) {
        const xc = (pts[i - 1].x + pts[i].x) / 2
        const yc = (pts[i - 1].y + pts[i].y) / 2
        fill.quadraticCurveTo(pts[i - 1].x, pts[i - 1].y, xc, yc)
      }
      fill.lineTo(W + 20, last.y); fill.lineTo(W + 20, H + 20)
      fill.lineTo(-20, H + 20); fill.closePath()
      const boost = this.landLift * 0.35
      const g = ctx.createLinearGradient(0, H * 0.42, 0, H)
      g.addColorStop(0, `rgba(${this.argb},${(0.18 + boost * 0.10) * this.plantK})`)
      g.addColorStop(0.55, `rgba(${this.argb},${(0.08 + boost * 0.05) * this.plantK})`)
      g.addColorStop(1, `rgba(${this.argb},0.02)`)
      ctx.fillStyle = g
      ctx.fill(fill)

      // 地平线：完成实线 / 缺席虚线（线不断），plantK 扫掠裁剪
      const sweepX = this.plantK * (W + 40)
      for (let i = 0; i < DAYS - 1; i++) {
        const p1 = pts[i], p2 = pts[i + 1]
        if (p2.x < -30 || p1.x > Math.min(W + 30, sweepX)) continue
        const solid = this.done[i] && (this.done[i + 1] || i + 1 === DAYS - 1)
        ctx.beginPath()
        ctx.moveTo(p1.x, p1.y)
        ctx.lineTo(Math.min(p2.x, sweepX), p1.y + (p2.y - p1.y) * Math.min(1, (sweepX - p1.x) / (p2.x - p1.x)))
        if (solid) {
          ctx.strokeStyle = accent
          ctx.globalAlpha = 0.95
          ctx.lineWidth = 3.5
          ctx.setLineDash([])
        } else {
          ctx.strokeStyle = faint
          ctx.globalAlpha = 0.45
          ctx.lineWidth = 2
          ctx.setLineDash([2, 7])
        }
        ctx.lineCap = 'round'
        ctx.stroke()
      }
      ctx.setLineDash([])
      ctx.globalAlpha = 1
      // 扫掠前锋
      if (this.plantK < 1) {
        this.glowDot(ctx, sweepX, this.pointAtReal(Math.min(DAYS - 1.01, (sweepX - (W - 64 - (DAYS - 1) * this.dayW + this.offsetX)) / this.dayW)).y, 4, 0.9)
      }

      // 完成日节点
      for (let i = 0; i < DAYS - 1; i++) {
        if (!this.done[i]) continue
        const p = pts[i]
        if (p.x < -10 || p.x > W + 10 || p.x > sweepX) continue
        ctx.beginPath(); ctx.arc(p.x, p.y, 3.5, 0, 7)
        ctx.fillStyle = accent
        ctx.globalAlpha = 0.85
        ctx.fill()
        ctx.globalAlpha = 1
      }

      // 今天节点
      if (this.plantK > 0.92) {
        const br = 1 + Math.sin(this.breathT * 1.9) * 0.14
        if (this.todayDone) {
          const r = 8 * this.todayPop
          if (r > 0) {
            ctx.beginPath(); ctx.arc(last.x, last.y, r + 9, 0, 7)
            ctx.fillStyle = accent; ctx.globalAlpha = 0.16; ctx.fill(); ctx.globalAlpha = 1
            ctx.beginPath(); ctx.arc(last.x, last.y, r, 0, 7)
            ctx.fillStyle = accent; ctx.fill()
          }
        } else {
          ctx.beginPath(); ctx.arc(last.x, last.y, 6.5 * br, 0, 7)
          ctx.strokeStyle = accent; ctx.lineWidth = 2.2; ctx.stroke()
          ctx.beginPath(); ctx.arc(last.x, last.y, 6.5 * br + 7, 0, 7)
          ctx.strokeStyle = accent; ctx.globalAlpha = 0.18; ctx.lineWidth = 1.5; ctx.stroke()
          ctx.globalAlpha = 1
        }
        // "第 N 天" 写进世界
        if (this.plantK > 0.98) {
          ctx.font = '600 13px -apple-system, "PingFang SC", sans-serif'
          ctx.textAlign = 'center'
          ctx.fillStyle = cssVar('--accent-deep')
          ctx.globalAlpha = 0.9
          ctx.fillText(
            this.todayDone ? `第 ${this.companion} 天` : '今天',
            last.x, last.y - 30,
          )
          ctx.globalAlpha = 1
        }
      }
    }

    // —— 常驻微尘 ——
    for (const m of this.motes) {
      m.f += m.vf
      m.tw += m.sp
      if (m.f < 0) m.f = DAYS - 1.01
      if (m.f > DAYS - 1.01) m.f = 0
      let base: { x: number; y: number }
      if (this.mode === 'real' && this.plantK > 0.5) {
        base = this.pointAtReal(m.f)
      } else {
        base = this.ghostPt(Math.floor((m.f / (DAYS - 1)) * (GN - 1)))
      }
      const y = base.y - m.h + Math.sin(m.tw * 1.7) * 6
      if (base.x < -10 || base.x > this.W + 10) continue
      const alpha = 0.18 + Math.abs(Math.sin(m.tw)) * 0.34
      this.glowDot(ctx, base.x, y, m.r, alpha)
    }

    // —— 事件尘光 ——
    this.dust = this.dust.filter((d) => d.life > 0)
    for (const d of this.dust) {
      if (d.delay > 0) { d.delay -= 0.016; continue }
      d.x += d.vx; d.y += d.vy; d.vy += d.g; d.life -= d.decay
      if (d.life <= 0) continue
      this.glowDot(ctx, d.x, d.y, d.r * Math.max(0, d.life), Math.max(0, d.life) * 0.75)
    }

    // —— 彗星 ——
    if (this.comet) {
      const c = this.comet
      c.f = Math.min(DAYS - 1, c.f + c.v)
      c.v *= 1.045
      const p = this.pointAtReal(c.f)
      c.trail.push({ x: p.x, y: p.y, life: 1 })
      if (c.trail.length > 26) c.trail.shift()
      for (const tr of c.trail) {
        tr.life -= 0.045
        if (tr.life <= 0) continue
        ctx.beginPath(); ctx.arc(tr.x, tr.y, 3.2 * tr.life, 0, 7)
        ctx.fillStyle = `rgba(${this.argb},${tr.life * 0.5})`
        ctx.fill()
      }
      this.glowDot(ctx, p.x, p.y, 4.5, 0.9)
      if (c.f >= DAYS - 1) {
        this.comet = null
        this.onCometArrive?.()
        this.onCometArrive = null
      }
    }
  }

  private drawVeil() {
    const { vtx, W, H } = this
    vtx.clearRect(0, 0, W, H)
    if (this.charge <= 0) return
    const r = 30 + this.charge * this.charge * Math.hypot(W, H)
    const g = vtx.createRadialGradient(this.chargeX, this.chargeY, 0, this.chargeX, this.chargeY, r)
    g.addColorStop(0, `rgba(${this.argb},${this.charge > 0.9 ? 0.33 : 0.25})`)
    g.addColorStop(1, `rgba(${this.argb},0)`)
    vtx.fillStyle = g
    vtx.fillRect(0, 0, W, H)
  }
}
