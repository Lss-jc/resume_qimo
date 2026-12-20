<script setup>
// 全局鼠标轨迹 · 雪花粒子（Canvas 贴图方案，性能友好）
// 鼠标移动时在指针路径上洒下雪花，雪花带旋转、下坠与淡出；已适配 DPR 与移动端指针事件
import { ref, onMounted, onBeforeUnmount } from 'vue'

const cv = ref(null)
let canvas, ctx, raf = 0, w = 0, h = 0, dpr = 1
let bigSprite = null, dotSprite = null
let lastX = null, lastY = null, lastSpawn = 0
const flakes = []
const MAX = 150

// 预渲染两种雪花贴图：六出结晶 / 柔光雪尘
function makeSprite(size, crystal) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')
  const cx = size / 2
  const r = size * 0.33
  // 外圈柔光
  const grad = g.createRadialGradient(cx, cx, 0, cx, cx, size / 2)
  grad.addColorStop(0, 'rgba(198, 224, 255, .46)')
  grad.addColorStop(1, 'rgba(198, 224, 255, 0)')
  g.fillStyle = grad
  g.fillRect(0, 0, size, size)

  if (crystal) {
    g.translate(cx, cx)
    g.strokeStyle = 'rgba(248, 251, 255, .98)'
    g.fillStyle = 'rgba(255, 255, 255, .98)'
    g.lineCap = 'round'
    g.lineWidth = Math.max(1, size * 0.028)
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i
      const x = Math.cos(a) * r
      const y = Math.sin(a) * r
      g.beginPath()
      g.moveTo(0, 0)
      g.lineTo(x, y)
      // 每条主枝上两对小分叉
      const bx = Math.cos(a) * r * 0.58
      const by = Math.sin(a) * r * 0.58
      for (const s of [-1, 1]) {
        const ba = a + s * 0.66
        g.moveTo(bx, by)
        g.lineTo(bx + Math.cos(ba) * r * 0.36, by + Math.sin(ba) * r * 0.36)
      }
      g.stroke()
    }
    g.beginPath()
    g.arc(0, 0, r * 0.15, 0, Math.PI * 2)
    g.fill()
  } else {
    g.fillStyle = 'rgba(246, 250, 255, .92)'
    g.beginPath()
    g.arc(cx, cx, size * 0.085, 0, Math.PI * 2)
    g.fill()
  }
  return c
}

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2)
  w = window.innerWidth
  h = window.innerHeight
  canvas.width = Math.round(w * dpr)
  canvas.height = Math.round(h * dpr)
  canvas.style.width = w + 'px'
  canvas.style.height = h + 'px'
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
}

function spawn(x, y, intensity) {
  const n = 1 + Math.floor(Math.random() * 3)
  for (let i = 0; i < n && flakes.length < MAX; i++) {
    const ang = Math.random() * Math.PI * 2
    const dist = 3 + Math.random() * 14
    const r = (2.2 + Math.random() * 5.2) * intensity
    const speed = 0.2 + Math.random() * 0.75
    flakes.push({
      x: x + Math.cos(ang) * dist,
      y: y + Math.sin(ang) * dist,
      vx: Math.cos(ang) * speed * 1.1,
      vy: Math.sin(ang) * speed * 0.5 + 0.35,
      r,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.07,
      life: 0,
      max: 48 + Math.random() * 46,
      seed: Math.random() * 100,
      crystal: r > 4.1,
    })
  }
}

function drawFlake(f) {
  const t = f.life / f.max
  const fadeIn = Math.min(1, f.life / 7)
  const alpha = fadeIn * (1 - t) * (f.crystal ? 0.96 : 0.78)
  if (alpha <= 0.01) return
  const sprite = f.crystal ? bigSprite : dotSprite
  const size = f.r * (f.crystal ? 5.6 : 6.2) * (1 - t * 0.22)
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.translate(f.x, f.y)
  ctx.rotate(f.rot)
  ctx.drawImage(sprite, -size / 2, -size / 2, size, size)
  ctx.restore()
}

function tick() {
  ctx.clearRect(0, 0, w, h)
  ctx.globalCompositeOperation = 'lighter'
  for (let i = flakes.length - 1; i >= 0; i--) {
    const f = flakes[i]
    f.life++
    f.x += f.vx + Math.sin((f.life + f.seed) * 0.07) * 0.5
    f.y += f.vy
    f.vy += 0.011
    f.vx *= 0.986
    f.vy *= 0.994
    f.rot += f.vr
    drawFlake(f)
    if (f.life >= f.max || f.y > h + 30 || f.x < -40 || f.x > w + 40) flakes.splice(i, 1)
  }
  ctx.globalCompositeOperation = 'source-over'
  raf = requestAnimationFrame(tick)
}

function onPointerMove(e) {
  const x = e.clientX
  const y = e.clientY
  const now = performance.now()
  if (lastX === null || now - lastSpawn > 220) {
    lastX = x
    lastY = y
    lastSpawn = now
    spawn(x, y, 1.15)
    return
  }
  const dx = x - lastX
  const dy = y - lastY
  const dist = Math.hypot(dx, dy)
  if (dist < 6) return
  const steps = Math.min(4, Math.max(1, Math.round(dist / 20)))
  for (let i = 1; i <= steps; i++) spawn(lastX + (dx * i) / steps, lastY + (dy * i) / steps, 1)
  lastX = x
  lastY = y
  lastSpawn = now
}

function onPointerDown(e) {
  // 点击时迸出一小簇更大的雪花
  for (let i = 0; i < 5; i++) spawn(e.clientX, e.clientY, 1.45)
}

onMounted(() => {
  canvas = cv.value
  ctx = canvas.getContext('2d')
  bigSprite = makeSprite(96, true)
  dotSprite = makeSprite(48, false)
  resize()
  window.addEventListener('resize', resize)
  window.addEventListener('pointermove', onPointerMove, { passive: true })
  window.addEventListener('pointerdown', onPointerDown, { passive: true })
  raf = requestAnimationFrame(tick)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  window.removeEventListener('resize', resize)
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerdown', onPointerDown)
  flakes.length = 0
})
</script>

<template>
  <canvas ref="cv" class="snow-canvas no-print" aria-hidden="true"></canvas>
</template>
