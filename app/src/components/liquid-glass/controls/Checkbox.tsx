'use client'

import { Check } from 'lucide-react'
import { useId, useState } from 'react'
import { pickContrastInk } from '../../../theme/md3'

export type CheckboxProps = {
  checked?: boolean
  onChange?: (checked: boolean) => void
  label?: string
  description?: string
  color?: string
  shape?: 'rounded' | 'circle'
  size?: 'sm' | 'md' | 'lg'
  disabled?: boolean
}

const boxSizes = { sm: 18, md: 22, lg: 28 }

export function Checkbox({
  checked = true,
  onChange,
  label,
  description,
  color,
  shape = 'rounded',
  size = 'md',
  disabled = false,
}: CheckboxProps) {
  const id = useId()
  const [inner, setInner] = useState(checked)
  const on = onChange ? checked : inner
  const box = boxSizes[size]
  const checkInk = color && /^#[0-9a-fA-F]{6}$/.test(color.trim()) ? pickContrastInk(color.trim()) : 'var(--lg-on-accent, #ffffff)'

  const toggle = () => {
    if (disabled) return
    const next = !on
    if (!onChange) setInner(next)
    onChange?.(next)
  }

  return (
    <div className="inline-flex items-start gap-2.5">
      <button
        id={id}
        type="button"
        role="checkbox"
        aria-checked={on}
        disabled={disabled}
        onClick={toggle}
        className="relative after:content-[''] after:absolute after:-inset-2 max-sm:after:-inset-3 max-sm:after:-m-0.5 inline-flex shrink-0 cursor-pointer items-center justify-center transition-[background-color,border-color,box-shadow] duration-150 outline-none focus-visible:ring-2 focus-visible:ring-[var(--lg-accent)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 bg-black/8 dark:bg-white/14 border border-black/10 dark:border-white/15 shadow-[inset_0_1px_2px_rgba(0,0,0,0.08)]"
        style={{
          width: box,
          height: box,
          borderRadius: shape === 'circle' ? box / 2 : box * 0.3,
          backgroundColor: on ? color ?? 'var(--lg-accent)' : undefined,
          borderColor: on ? 'transparent' : undefined,
        }}
      >
        {on && (
          <Check
            className="stroke-[3]"
            color={checkInk}
            style={{ width: box * 0.62, height: box * 0.62, color: checkInk }}
          />
        )}
      </button>
      {label && (
        <label htmlFor={id} className="flex cursor-pointer flex-col justify-center select-none" style={{ minHeight: box }}>
          <span className="text-sm leading-5 font-medium text-[var(--lg-ink)]">{label}</span>
          {description && <span className="text-xs text-[var(--lg-titanium)]">{description}</span>}
        </label>
      )}
    </div>
  )
}

export default Checkbox
