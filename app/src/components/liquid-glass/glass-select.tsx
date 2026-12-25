import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'

import type { GlassTempo } from './engine'
import { GlassLayer } from './glass-layer'

export type GlassSelectOption = { value: string; label: ReactNode; disabled?: boolean }

export type GlassSelectProps = {
  label: ReactNode
  options: GlassSelectOption[]
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (value: string | null) => void
  placeholder?: string
  disabled?: boolean
  name?: string
  tempo?: GlassTempo
  className?: string
}

export type SelectMenuPosition = {
  placement: 'bottom' | 'top'
  left: number
  width: number
  top?: number
  bottom?: number
  maxHeight: number
}

export function computeSelectMenuPosition(
  triggerRect: { left: number; top: number; bottom: number; width: number },
  viewport: { width: number; height: number },
  opts?: { bottomObstructionTop?: number; topClearance?: number; gap?: number; preferredMaxHeight?: number },
): SelectMenuPosition {
  const gap = opts?.gap ?? 8
  const pad = 8
  const topBound = Math.max(pad, opts?.topClearance ?? 12)
  const bottomBound =
    opts?.bottomObstructionTop !== undefined
      ? Math.min(viewport.height - pad, opts.bottomObstructionTop - gap)
      : viewport.height - 12
  const preferredMax = opts?.preferredMaxHeight ?? 288

  const spaceBelow = Math.max(0, bottomBound - triggerRect.bottom - gap)
  const spaceAbove = Math.max(0, triggerRect.top - topBound - gap)
  const flipUp = spaceBelow < 220 && spaceAbove > spaceBelow

  const width = Math.min(Math.max(triggerRect.width, 140), Math.max(140, viewport.width - pad * 2))
  const left = Math.max(pad, Math.min(triggerRect.left, viewport.width - pad - width))

  if (flipUp) {
    const maxHeight = Math.min(preferredMax, Math.max(120, Math.floor(spaceAbove)))
    return {
      placement: 'top',
      left: Math.round(left),
      width: Math.round(width),
      bottom: Math.round(viewport.height - triggerRect.top + gap),
      maxHeight,
    }
  }
  const maxHeight = Math.min(preferredMax, Math.max(120, Math.floor(spaceBelow)))
  return {
    placement: 'bottom',
    left: Math.round(left),
    width: Math.round(width),
    top: Math.round(triggerRect.bottom + gap),
    maxHeight,
  }
}

export function GlassSelect({
  label,
  options,
  value,
  defaultValue = null,
  onValueChange,
  placeholder,
  disabled = false,
  name,
  tempo,
  className = '',
}: GlassSelectProps) {
  const labelId = useId()
  const listboxId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const optionRefs = useRef<Array<HTMLDivElement | null>>([])
  const [innerValue, setInnerValue] = useState<string | null>(defaultValue)
  const [open, setOpen] = useState(false)
  const [highlightedIdx, setHighlightedIdx] = useState(-1)
  const [menuPos, setMenuPos] = useState<SelectMenuPosition | null>(null)

  const currentValue = value !== undefined ? value : innerValue
  const selectedIdx = options.findIndex((o) => o.value === currentValue)
  const selectedOption = selectedIdx >= 0 ? options[selectedIdx] : null

  const commitValue = (next: string) => {
    if (value === undefined) setInnerValue(next)
    onValueChange?.(next)
    setOpen(false)
    triggerRef.current?.focus()
  }

  const findNextEnabled = (start: number, step: 1 | -1): number => {
    if (options.length === 0) return -1
    for (let i = 0; i < options.length; i++) {
      const idx = (start + step * i + options.length) % options.length
      if (!options[idx].disabled) return idx
    }
    return -1
  }

  useLayoutEffect(() => {
    if (!open) {
      setMenuPos(null)
      return
    }
    const updatePosition = () => {
      const trigger = triggerRef.current
      if (!trigger) return
      const rect = trigger.getBoundingClientRect()
      if (rect.width === 0 && rect.height === 0) {
        setOpen(false)
        return
      }
      const mobileNav = document.querySelector<HTMLElement>('nav[aria-label="移动端底部导航"]')
      const mobileNavRect = mobileNav ? mobileNav.getBoundingClientRect() : null
      const bottomObstructionTop =
        mobileNavRect && mobileNavRect.height > 0 && mobileNavRect.top < window.innerHeight
          ? mobileNavRect.top
          : undefined
      setMenuPos(
        computeSelectMenuPosition(rect, { width: window.innerWidth, height: window.innerHeight }, {
          bottomObstructionTop,
        }),
      )
    }
    updatePosition()
    const onScroll = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) return
      updatePosition()
    }
    window.addEventListener('resize', updatePosition, { passive: true })
    window.addEventListener('scroll', onScroll, { passive: true, capture: true })
    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', onScroll, { capture: true })
    }
  }, [open])

  useEffect(() => {
    if (!open || highlightedIdx < 0) return
    optionRefs.current[highlightedIdx]?.scrollIntoView?.({ block: 'nearest' })
  }, [open, highlightedIdx])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null
      const inRoot = Boolean(rootRef.current && target && rootRef.current.contains(target))
      const inMenu = Boolean(menuRef.current && target && menuRef.current.contains(target))
      if (!inRoot && !inMenu) {
        setOpen(false)
      }
    }
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open])

  const openMenu = (initialIdx?: number) => {
    if (disabled) return
    const fallbackIdx =
      initialIdx !== undefined
        ? initialIdx
        : selectedIdx >= 0 && !options[selectedIdx]?.disabled
          ? selectedIdx
          : findNextEnabled(0, 1)
    setHighlightedIdx(fallbackIdx)
    setOpen(true)
  }

  const handleTriggerKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        openMenu()
      }
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlightedIdx((cur) => findNextEnabled((cur + 1) % Math.max(options.length, 1), 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlightedIdx((cur) =>
        findNextEnabled((cur - 1 + Math.max(options.length, 1)) % Math.max(options.length, 1), -1),
      )
    } else if (e.key === 'Home') {
      e.preventDefault()
      setHighlightedIdx(findNextEnabled(0, 1))
    } else if (e.key === 'End') {
      e.preventDefault()
      setHighlightedIdx(findNextEnabled(options.length - 1, -1))
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      const opt = options[highlightedIdx]
      if (opt && !opt.disabled) commitValue(opt.value)
    } else if (e.key === 'Tab') {
      setOpen(false)
    }
  }

  const activeDescendantId = open && highlightedIdx >= 0 ? `${listboxId}-opt-${highlightedIdx}` : undefined
  const menuStyle: CSSProperties | undefined = menuPos
    ? {
        position: 'fixed',
        left: menuPos.left,
        width: menuPos.width,
        ...(menuPos.placement === 'top' ? { bottom: menuPos.bottom } : { top: menuPos.top }),
      }
    : undefined

  const menuContent =
    open && menuPos ? (
      <div
        ref={menuRef}
        id={listboxId}
        role="listbox"
        aria-labelledby={labelId}
        data-placement={menuPos.placement}
        style={menuStyle}
        className="z-[60] rounded-3xl p-1.5 text-[15px] text-neutral-900 dark:text-white outline-none lg-card-elevated"
      >
        <div
          className="overflow-y-auto rounded-[18px] outline-none"
          style={{ maxHeight: menuPos.maxHeight }}
        >
          {options.map((o, idx) => {
            const selected = o.value === currentValue
            const highlighted = idx === highlightedIdx
            return (
              <div
                key={o.value}
                id={`${listboxId}-opt-${idx}`}
                ref={(el) => {
                  optionRefs.current[idx] = el
                }}
                role="option"
                aria-selected={selected}
                aria-disabled={o.disabled || undefined}
                data-selected={selected ? '' : undefined}
                data-highlighted={highlighted ? '' : undefined}
                data-disabled={o.disabled ? '' : undefined}
                onMouseEnter={() => {
                  if (!o.disabled) setHighlightedIdx(idx)
                }}
                onMouseDown={(e) => {
                  e.preventDefault()
                }}
                onClick={() => {
                  if (!o.disabled) commitValue(o.value)
                }}
                className="relative flex h-10 cursor-pointer items-center rounded-2xl px-3.5 font-medium outline-none select-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-40 data-[highlighted]:bg-black/8 data-[selected]:font-semibold dark:data-[highlighted]:bg-white/12"
              >
                <span className="truncate">{o.label}</span>
              </div>
            )
          })}
        </div>
      </div>
    ) : null

  return (
    <div ref={rootRef} className={`relative flex w-64 flex-col gap-2 ${className}`}>
      {name && <input type="hidden" name={name} value={currentValue ?? ''} />}
      <span id={labelId} className="text-sm font-medium text-neutral-900 dark:text-white">
        {label}
      </span>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-labelledby={labelId}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={activeDescendantId}
        disabled={disabled}
        data-glass-host=""
        data-glass-tempo={tempo}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={handleTriggerKeyDown}
        className="flex h-12 w-full cursor-pointer items-center justify-between rounded-full border border-black/10 bg-white/85 pr-4 pl-5 text-[15px] font-medium text-neutral-900 outline-none select-none focus-visible:ring-2 focus-visible:ring-[#3291FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--lg-air)] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/15 dark:bg-neutral-900/85 dark:text-white"
      >
        <GlassLayer material="tinted" />
        <span className="truncate">{selectedOption ? selectedOption.label : placeholder ?? ''}</span>
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`size-4 shrink-0 opacity-60 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {menuContent && typeof document !== 'undefined' ? createPortal(menuContent, document.body) : menuContent}
    </div>
  )
}

export default GlassSelect
