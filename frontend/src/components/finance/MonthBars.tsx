import { useEffect, useRef, useState } from 'react'

/**
 * Barras por mês, em SVG (o fechamento, F595). Uma série só — o título do
 * cartão diz o que é, então não tem legenda. Com `signed`, a barra acima de
 * zero é azul e a abaixo é vermelha (o par divergente), crescendo da linha
 * do zero; sem, tudo azul.
 *
 * Passar o mouse (ou o foco do teclado) numa barra mostra o mês e o valor; a
 * tabela embaixo do gráfico tem os mesmos números.
 */

const BLUE = '#2a78d6'
const RED = '#e34948'
const GRID = '#e1e0d9'
const BASELINE = '#c3c2b7'
const MUTED = '#898781'

export type MonthBar = {
  key: string
  label: string
  value: number
  /** O que o tooltip mostra: o valor formatado e linhas de apoio. */
  title: string
  lines: string[]
}

/** Uma barra com a ponta de dados arredondada (4px) e a base reta. */
const barPath = (x: number, width: number, base: number, end: number): string => {
  const height = Math.abs(end - base)
  const r = Math.min(4, height, width / 2)
  if (height === 0) return ''
  if (end < base) {
    // Para cima.
    return `M${x},${base} L${x},${end + r} Q${x},${end} ${x + r},${end} L${x + width - r},${end} Q${x + width},${end} ${x + width},${end + r} L${x + width},${base} Z`
  }
  return `M${x},${base} L${x},${end - r} Q${x},${end} ${x + r},${end} L${x + width - r},${end} Q${x + width},${end} ${x + width},${end - r} L${x + width},${base} Z`
}

/** Um passo redondo para o eixo: 1, 2, 2,5 ou 5 × 10ⁿ. */
const niceStep = (value: number): number => {
  if (value <= 0) return 1
  const power = 10 ** Math.floor(Math.log10(value))
  const step = [1, 2, 2.5, 5, 10].find((candidate) => candidate * power >= value) ?? 10
  return step * power
}

export const MonthBars = ({
  bars,
  signed = false,
  formatTick,
  height = 200,
  onPick,
}: {
  bars: readonly MonthBar[]
  signed?: boolean
  formatTick: (value: number) => string
  height?: number
  onPick?: (key: string) => void
}) => {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(720)
  const [hover, setHover] = useState<number | null>(null)

  useEffect(() => {
    const element = box.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(280, Math.round(entry.contentRect.width)))
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const left = 64
  const right = 8
  const top = 10
  const bottom = 24
  const plotWidth = width - left - right
  const plotHeight = height - top - bottom
  // Um passo só para os dois lados do zero: as marcas não se encavalam.
  const top0 = Math.max(0, ...bars.map((bar) => bar.value))
  const bottom0 = signed ? Math.min(0, ...bars.map((bar) => bar.value)) : 0
  const step = niceStep((top0 - bottom0) / 4)
  const max = Math.max(step, Math.ceil(top0 / step) * step)
  const lowest = Math.floor(bottom0 / step) * step
  const span = max - lowest
  const y = (value: number) => top + ((max - value) / span) * plotHeight
  const zero = y(0)
  const slot = bars.length === 0 ? plotWidth : plotWidth / bars.length
  const barWidth = Math.max(2, Math.min(24, slot - 2))
  const ticks = Array.from({ length: Math.round(span / step) + 1 }, (_, index) => lowest + index * step)
  // Rótulos do eixo X sem encavalar: um a cada `every` meses.
  const every = Math.max(1, Math.ceil(bars.length / Math.max(1, Math.floor(plotWidth / 44))))
  const hovered = hover === null ? null : bars[hover]

  return (
    <div ref={box} className="relative w-full min-w-0 select-none">
      <svg width="100%" height={height} viewBox={`0 0 ${String(width)} ${String(height)}`} role="img" aria-label="Gráfico por mês; os números estão na tabela abaixo" className="block">
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={left} x2={width - right} y1={y(tick)} y2={y(tick)} stroke={tick === 0 ? BASELINE : GRID} strokeWidth={1} />
            <text x={left - 6} y={y(tick)} dy="0.32em" textAnchor="end" fontSize={11} fill={MUTED} style={{ fontVariantNumeric: 'tabular-nums' }}>
              {formatTick(tick)}
            </text>
          </g>
        ))}
        {bars.map((bar, index) => {
          const x = left + index * slot + (slot - barWidth) / 2
          const negative = bar.value < 0
          return (
            <g key={bar.key}>
              <path d={barPath(x, barWidth, zero, y(bar.value))} fill={negative ? RED : BLUE} opacity={hover === null || hover === index ? 1 : 0.55} />
              {/* A área de toque é a coluna inteira, não só a tinta. */}
              <rect
                x={left + index * slot}
                y={top}
                width={slot}
                height={plotHeight}
                fill="transparent"
                tabIndex={0}
                role="button"
                aria-label={`${bar.label}: ${bar.title}`}
                className="cursor-pointer outline-none focus-visible:stroke-ink"
                onPointerEnter={() => setHover(index)}
                onPointerLeave={() => setHover(null)}
                onFocus={() => setHover(index)}
                onBlur={() => setHover(null)}
                onClick={() => onPick?.(bar.key)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') onPick?.(bar.key)
                }}
              />
              {index % every === 0 && (
                <text x={left + index * slot + slot / 2} y={height - 6} textAnchor="middle" fontSize={11} fill={MUTED}>
                  {bar.label}
                </text>
              )}
            </g>
          )
        })}
      </svg>
      {hovered && hover !== null && (
        <div
          className="pointer-events-none absolute z-10 min-w-40 rounded-xl border border-line bg-white px-3 py-2 text-xs shadow-lg"
          style={{
            left: Math.min(width - 180, Math.max(0, left + hover * slot + slot / 2 - 80)),
            top: 0,
          }}
        >
          <p className="text-sm font-extrabold">{hovered.title}</p>
          <p className="font-bold text-muted">{hovered.label}</p>
          {hovered.lines.map((line) => (
            <p key={line} className="text-muted">
              {line}
            </p>
          ))}
        </div>
      )}
    </div>
  )
}
