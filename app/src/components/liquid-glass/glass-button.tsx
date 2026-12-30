import type { ButtonHTMLAttributes, ReactNode } from 'react'

import type { GlassTempo } from './engine'
import { GlassLayer, GlassSwap, type GlassMaterial } from './glass-layer'

export type GlassButtonSize = 'sm' | 'md' | 'lg' | 'xl'

export type GlassButtonProps = {
  children?: ReactNode
  /** Glass look. Default `clear`. */
  material?: GlassMaterial
  size?: GlassButtonSize
  /** An icon element. */
  icon?: ReactNode
  iconPosition?: 'start' | 'end'
  /** Clear glass: how much tint covers the backdrop (0–1). */
  tint?: number
  /** Hold and drag: the button follows the pointer a little way, stretches along the pull and swings back when let go. Default `true`. */
  pull?: boolean
  /** `quick`: a label or an icon that changes comes in over 250 ms instead of about 400. */
  tempo?: GlassTempo
  className?: string
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'className'>

const sizes: Record<GlassButtonSize, string> = {
  sm: 'h-8 gap-1.5 px-3.5 text-xs! [&_svg]:size-3.5',
  md: 'h-10 gap-2 px-4 text-sm! [&_svg]:size-4',
  lg: 'h-11 gap-2 px-5 text-sm! [&_svg]:size-[18px]',
  xl: 'h-12 gap-2 px-6 text-base! [&_svg]:size-5',
}

// The look before the glass draws (first paint, and the permanent look without WebGL2).
const fallback: Record<GlassMaterial, string> = {
  clear:
    'border border-[var(--lg-hair)] bg-white/60 text-[var(--lg-ink)] shadow-sm backdrop-blur-md dark:bg-white/10',
  tinted: '',
}

export function GlassButton({
  children,
  material = 'clear',
  size = 'md',
  icon,
  iconPosition = 'end',
  tint,
  pull = true,
  tempo,
  className = '',
  type = 'button',
  ...rest
}: GlassButtonProps) {
  const corners = /(^|\s)!?rounded-/.test(className) ? '' : 'rounded-full'
  const classes = `inline-flex shrink-0 cursor-pointer items-center justify-center ${corners} font-semibold! whitespace-nowrap select-none outline-none focus-visible:ring-2 focus-visible:ring-[var(--lg-accent)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 aria-disabled:opacity-40 [&_svg]:shrink-0 ${sizes[size]} ${fallback[material]}`
  return (
    <button
      data-glass-host=""
      data-glass-tempo={tempo}
      type={type}
      className={`${classes} ${className}`}
      {...rest}
    >
      <GlassLayer material={material} tint={tint} pull={pull} />
      {icon && iconPosition === 'start' && <GlassSwap>{icon}</GlassSwap>}
      <GlassSwap>{children}</GlassSwap>
      {icon && iconPosition === 'end' && <GlassSwap>{icon}</GlassSwap>}
    </button>
  )
}

export default GlassButton
