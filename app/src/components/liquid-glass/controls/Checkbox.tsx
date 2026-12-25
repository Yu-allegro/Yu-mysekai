'use client'

import { Check } from 'lucide-react'
import { useId, useState } from 'react'
import { pickContrastInk } from '../../../theme/md3'

export type CheckboxProps = {
  checked?: boolean
  onChange?: (checked: boolean) => void
  label?: string
  description?: string
  theme?: 'light' | 'dark'
  color?: string
  shape?: 'rounded' | 'circle'
  size?: 'sm' | 'md' | 'lg'
  disabled?: boolean
  name?: string
}

const boxSizes = { sm: 18, md: 22, lg: 28 }

export function Checkbox({
  checked = true,
  onChange,
  label = 'Remember this device',
  description,
  theme,
  color,
  shape = 'rounded',
  size = 'md',
  disabled = false,
  name,
}: CheckboxProps) {
  const id = useId()
  const [inner, setInner] = useState(checked)
  const on = onChange ? checked : inner
  const box = boxSizes[size]
  const checkInk = color && /^#[0-9a-fA-F]{6}$/.test(color.trim()) ? pickContrastInk(color.trim()) : '#ffffff'

  const toggle = () => {
    if (disabled) return
    const next = !on
    if (!onChange) setInner(next)
    onChange?.(next)
  }

  return (
    <div data-theme={theme} className="inline-flex items-start gap-2.5">
      <button
        id={id}
        type="button"
        role="checkbox"
        aria-checked={on}
        disabled={disabled}
        onClick={toggle}
        className="relative inline-flex shrink-0 cursor-pointer items-center justify-center transition-[background-color,border-color,box-shadow] duration-150 outline-none focus-visible:ring-2 focus-visible:ring-[#3291FF] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 bg-black/8 dark:bg-white/14 border border-black/10 dark:border-white/15 shadow-[inset_0_1px_2px_rgba(0,0,0,0.08)]"
        style={{
          width: box,
          height: box,
          borderRadius: shape === 'circle' ? box / 2 : box * 0.3,
          backgroundColor: on ? color ?? 'var(--lg-accent, #007aff)' : undefined,
          borderColor: on ? 'transparent' : undefined,
        }}
      >
        {name && <input type="hidden" name={name} value={on ? 'on' : ''} />}
        {on && (
          <Check
            className="stroke-[3]"
            color={checkInk}
            style={{ width: box * 0.62, height: box * 0.62, color: checkInk }}
          />
        )}
      </button>
      {label && (
        <label htmlFor={id} className="relative flex cursor-pointer flex-col justify-center select-none" style={{ minHeight: box }}>
          <span className="text-[13px] leading-5 font-medium text-neutral-900 dark:text-white">{label}</span>
          {description && <span className="text-[12px] text-neutral-500">{description}</span>}
        </label>
      )}
    </div>
  )
}

export default Checkbox
