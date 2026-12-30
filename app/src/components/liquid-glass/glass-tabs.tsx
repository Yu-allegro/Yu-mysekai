'use client'

import { useRef, type KeyboardEvent, type ReactNode } from 'react'

import { GlassLens } from './glass-lens'

export type GlassTabOption<T extends string> = { value: T; label: ReactNode; icon?: ReactNode; 'aria-label'?: string }

export type GlassTabsProps<T extends string> = {
  options: readonly GlassTabOption<T>[]
  value: T | null
  onValueChange: (value: T) => void
  'aria-label': string
  /** Side by side (default) or stacked. */
  orientation?: 'horizontal' | 'vertical'
  /** Submits the selected value under this name with the form around it. */
  name?: string
  size?: 'sm' | 'md' | 'lg'
  /** Classes of the selected (resting) pill; its background colour is the lens colour. */
  highlightClassName?: string
  className?: string
}

const sizes = {
  sm: 'h-8 max-sm:min-h-10 px-3 text-xs! gap-1.5 [&_svg]:size-3.5',
  md: 'h-9 max-sm:min-h-11 px-3.5 text-sm! gap-1.5 [&_svg]:size-4',
  lg: 'h-10 max-sm:min-h-11 px-4 text-sm! gap-2 [&_svg]:size-4',
}

const stacked = {
  sm: 'rounded-2xl',
  md: 'rounded-2xl',
  lg: 'rounded-3xl',
}

export function GlassTabs<T extends string>({
  options,
  value,
  onValueChange,
  orientation = 'horizontal',
  name,
  size = 'md',
  highlightClassName = 'bg-white dark:bg-[#363842]',
  className = '',
  ...aria
}: GlassTabsProps<T>) {
  const vertical = orientation === 'vertical'
  const hasDisplay = /(^|\s)(?:[a-z0-9-]+:)*!?(?:inline-)?(?:grid|flex)\b/.test(className)
  const corners = /(^|\s)!?rounded-/.test(className) ? '' : vertical ? stacked[size] : 'rounded-full'
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([])

  const selectedIndex = options.findIndex((o) => o.value === value)
  const activeTabIndex = selectedIndex >= 0 ? selectedIndex : 0

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (options.length === 0) return
    const nextKey = vertical ? 'ArrowDown' : 'ArrowRight'
    const prevKey = vertical ? 'ArrowUp' : 'ArrowLeft'
    let nextIdx = -1
    if (e.key === nextKey) nextIdx = (idx + 1) % options.length
    else if (e.key === prevKey) nextIdx = (idx - 1 + options.length) % options.length
    else if (e.key === 'Home') nextIdx = 0
    else if (e.key === 'End') nextIdx = options.length - 1
    else return

    e.preventDefault()
    const target = options[nextIdx]
    if (target) {
      onValueChange(target.value)
      btnRefs.current[nextIdx]?.focus()
    }
  }

  return (
    <div
      role="radiogroup"
      aria-label={aria['aria-label']}
      aria-orientation={orientation}
      data-orientation={orientation}
      data-glass-host=""
      className={`relative isolate ${hasDisplay ? '' : 'inline-flex'} ${vertical ? 'flex-col items-stretch' : 'items-center'} gap-1 ${corners} bg-[var(--lg-tile)] p-1 ${className}`}
    >
      {name && value !== null && <input type="hidden" name={name} value={value} />}
      <GlassLens value={value} orientation={orientation} />
      {options.map((o, idx) => {
        const selected = o.value === value
        return (
          <button
            key={o.value}
            ref={(el) => {
              btnRefs.current[idx] = el
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={o['aria-label']}
            tabIndex={idx === activeTabIndex ? 0 : -1}
            onClick={() => onValueChange(o.value)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`relative inline-flex cursor-pointer items-center justify-center rounded-full font-semibold! whitespace-nowrap transition-colors duration-200 outline-none [[data-glass-moving]_&]:transition-none select-none focus-visible:ring-2 focus-visible:ring-[var(--lg-accent)] [&_svg]:shrink-0 ${sizes[size]} ${
              selected
                ? 'text-[var(--lg-ink)] [[data-glass-traveling]_&]:text-[var(--lg-titanium)]'
                : 'text-[var(--lg-titanium)] hover:text-[var(--lg-ink)]'
            }`}
          >
            {selected && (
              <span
                aria-hidden
                data-glass-highlight=""
                className={`absolute inset-0 rounded-full [[data-glass-moving]_&]:opacity-0 ${highlightClassName}`}
              />
            )}
            {o.icon && <span className="relative z-20 flex">{o.icon}</span>}
            {o.label !== undefined && o.label !== null && o.label !== '' && <span className="relative z-20">{o.label}</span>}
          </button>
        )
      })}
    </div>
  )
}

export default GlassTabs
