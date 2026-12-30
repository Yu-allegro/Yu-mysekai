import { useId, useState } from 'react'

export type SwitchProps = {
  id?: string
  checked?: boolean
  onChange?: (checked: boolean) => void
  label?: string
  size?: 'sm' | 'md' | 'lg'
  labelSide?: 'left' | 'right'
  disabled?: boolean
}

const dims = {
  sm: { w: 38, h: 22, knobW: 20, knobH: 18, pad: 2 },
  md: { w: 48, h: 28, knobW: 26, knobH: 24, pad: 2 },
  lg: { w: 62, h: 36, knobW: 34, knobH: 30, pad: 3 },
}

export function Switch({
  id: controlId,
  checked = false,
  onChange,
  label,
  size = 'md',
  labelSide = 'right',
  disabled = false,
}: SwitchProps) {
  const generatedId = useId()
  const id = controlId ?? generatedId
  const [inner, setInner] = useState(checked)
  const on = onChange ? checked : inner
  const d = dims[size]
  const travel = d.w - d.knobW - d.pad * 2

  const toggle = () => {
    if (disabled) return
    const next = !on
    if (!onChange) setInner(next)
    onChange?.(next)
  }

  const control = (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={toggle}
      className="relative after:content-[''] after:absolute after:-inset-y-1.5 after:-inset-x-1 max-sm:after:-inset-y-3 inline-flex shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-[var(--lg-accent)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 bg-black/12 dark:bg-white/18"
      style={{
        width: d.w,
        height: d.h,
        backgroundColor: on ? 'var(--lg-accent)' : undefined,
      }}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none block rounded-full shadow-[0_1px_3px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.45)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{
          width: d.knobW,
          height: d.knobH,
          backgroundColor: on ? 'var(--lg-on-accent, #ffffff)' : '#ffffff',
          transform: `translateX(${d.pad + (on ? travel : 0)}px)`,
        }}
      />
    </button>
  )

  if (!label) return <span className="inline-flex">{control}</span>

  return (
    <div className={`inline-flex items-center gap-2.5 ${labelSide === 'left' ? 'flex-row-reverse' : ''}`}>
      {control}
      <label htmlFor={id} className="relative inline-flex items-center cursor-pointer text-sm font-medium text-[var(--lg-ink)] select-none">
        {label}
      </label>
    </div>
  )
}

export default Switch
