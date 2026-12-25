import { Children, cloneElement, type ButtonHTMLAttributes, type ReactElement, type ReactNode } from 'react'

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
  /** Render the glass on the single child element instead of a `<button>`. */
  asChild?: boolean
  /** `quick`: a label or an icon that changes comes in over 250 ms instead of about 400. */
  tempo?: GlassTempo
  className?: string
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'className'>

const sizes: Record<GlassButtonSize, string> = {
  sm: 'h-8 gap-1.5 px-4 text-[13px] [&_svg]:size-3.5',
  md: 'h-10 gap-2 px-5 text-sm [&_svg]:size-4',
  lg: 'h-12 gap-2 px-6 text-[15px] [&_svg]:size-[18px]',
  xl: 'h-16 gap-2.5 px-8 text-lg [&_svg]:size-5',
}

// The look before the glass draws (first paint, and the permanent look without WebGL2).
const fallback: Record<GlassMaterial, string> = {
  clear:
    'border border-black/10 bg-white/60 text-neutral-900 shadow-sm backdrop-blur-md dark:border-white/15 dark:bg-white/10 dark:text-white data-[glass-tone=dark]:text-white data-[glass-tone=light]:text-neutral-900',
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
  asChild = false,
  tempo,
  className = '',
  type = 'button',
  ...rest
}: GlassButtonProps) {
  const own = asChild
    ? `${(Children.only(children) as ReactElement<{ className?: string }>).props.className ?? ''} ${className}`
    : className
  const corners = /(^|\s)!?rounded-/.test(own) ? '' : 'rounded-full'
  const classes = `inline-flex shrink-0 cursor-pointer items-center justify-center ${corners} font-semibold whitespace-nowrap select-none outline-none focus-visible:ring-2 focus-visible:ring-[#3291FF] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 aria-disabled:opacity-40 [&_svg]:shrink-0 ${sizes[size]} ${fallback[material]}`
  const content = (label: ReactNode) => (
    <>
      <GlassLayer material={material} tint={tint} pull={pull} />
      {icon && iconPosition === 'start' && <GlassSwap>{icon}</GlassSwap>}
      <GlassSwap>{label}</GlassSwap>
      {icon && iconPosition === 'end' && <GlassSwap>{icon}</GlassSwap>}
    </>
  )
  if (asChild) {
    const child = Children.only(children) as ReactElement<{ className?: string; children?: ReactNode }>
    return cloneElement(
      child,
      {
        ...rest,
        'data-glass-host': '',
        'data-glass-tempo': tempo,
        className: `${classes} ${child.props.className ?? ''} ${className}`,
      } as Record<string, unknown>,
      content(child.props.children),
    )
  }
  return (
    <button
      data-glass-host=""
      data-glass-tempo={tempo}
      type={type}
      className={`${classes} ${className}`}
      {...rest}
    >
      {content(children)}
    </button>
  )
}

export default GlassButton
