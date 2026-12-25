import {
  Children,
  cloneElement,
  createContext,
  isValidElement,
  useContext,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
} from 'react'

import type { GlassTempo } from './engine'
import { GlassLayer, GlassSwap, type GlassMaterial } from './glass-layer'

export type GlassButtonGroupSize = 'sm' | 'md' | 'lg'
export type GlassButtonGroupOrientation = 'horizontal' | 'vertical'

export type GlassButtonGroupProps = {
  children?: ReactNode
  orientation?: GlassButtonGroupOrientation
  size?: GlassButtonGroupSize
  material?: GlassMaterial
  tint?: number
  disabled?: boolean
  loop?: boolean
  tempo?: GlassTempo
  className?: string
} & Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'className'>

export type GlassButtonGroupItemProps = {
  children?: ReactNode
  asChild?: boolean
  className?: string
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'className'>

type Group = { size: GlassButtonGroupSize; vertical: boolean; disabled?: boolean }

const GroupContext = createContext<Group>({ size: 'md', vertical: false })
const Bar = createContext(false)

type FrameProps = Pick<GlassButtonGroupProps, 'children' | 'orientation' | 'disabled' | 'className'> &
  Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'className'>

function Frame({ children, orientation, disabled, ...rest }: FrameProps) {
  const nested = useContext(Bar)
  if (nested) {
    return (
      <div role="group" aria-disabled={disabled || undefined} {...rest}>
        {children}
      </div>
    )
  }
  return (
    <div role="toolbar" aria-orientation={orientation} aria-disabled={disabled || undefined} {...rest}>
      <Bar.Provider value>{children}</Bar.Provider>
    </div>
  )
}

const bodies: Record<GlassButtonGroupSize, { pad: string; stacked: string }> = {
  sm: { pad: 'p-0.5', stacked: 'rounded-[16px]' },
  md: { pad: 'p-1', stacked: 'rounded-[20px]' },
  lg: { pad: 'p-1', stacked: 'rounded-[24px]' },
}

const rules: Record<GlassButtonGroupSize, string> = { sm: 'h-3.5', md: 'h-4', lg: 'h-5' }

const items: Record<GlassButtonGroupSize, string> = {
  sm: 'h-7 min-w-7 gap-1.5 px-3 text-[13px] [&_svg]:size-3.5',
  md: 'h-8 min-w-8 gap-2 px-3.5 text-sm [&_svg]:size-4',
  lg: 'h-10 min-w-10 gap-2 px-4.5 text-[15px] [&_svg]:size-[18px]',
}

const STACKED = { shadowOffset: 0.35, shadowSoftness: 0.35 }
const WHITE = 'bg-white text-neutral-900'

export function GlassButtonGroup({
  children,
  orientation = 'horizontal',
  size = 'md',
  material = 'tinted',
  tint,
  disabled,
  loop: _loop,
  tempo,
  className = '',
  ...rest
}: GlassButtonGroupProps) {
  const vertical = orientation === 'vertical'
  if (Children.toArray(children).some((child) => isValidElement(child) && child.type === GlassButtonGroup)) {
    return (
      <Frame
        orientation={orientation}
        disabled={disabled}
        data-glass-tempo={tempo}
        className={`inline-flex shrink-0 gap-2 ${vertical ? 'flex-col items-stretch' : 'items-center'} ${className}`}
        {...rest}
      >
        {children}
      </Frame>
    )
  }
  const white = material === 'tinted' && !/(^|\s)!?bg-/.test(className) ? WHITE : ''
  const corners = /(^|\s)!?rounded-/.test(className) ? '' : vertical ? bodies[size].stacked : 'rounded-full'
  return (
    <Frame
      orientation={orientation}
      disabled={disabled}
      data-glass-host=""
      data-glass-tempo={tempo}
      className={`inline-flex shrink-0 ${vertical ? 'flex-col items-stretch' : 'items-center'} ${corners} ${bodies[size].pad} font-semibold whitespace-nowrap select-none ${white} ${className}`}
      {...rest}
    >
      <GlassLayer material={material} tint={tint} optics={vertical ? STACKED : undefined} />
      <GroupContext.Provider value={{ size, vertical, disabled }}>{children}</GroupContext.Provider>
    </Frame>
  )
}

export function GlassButtonGroupItem({
  children,
  asChild = false,
  className = '',
  type = 'button',
  disabled,
  ...rest
}: GlassButtonGroupItemProps) {
  const { size, disabled: groupDisabled } = useContext(GroupContext)
  const isDisabled = Boolean(disabled || groupDisabled)
  const classes = `inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full ${items[size]} outline-none focus-visible:ring-2 focus-visible:ring-[#3291FF] disabled:pointer-events-none disabled:opacity-40 aria-disabled:pointer-events-none aria-disabled:opacity-40 [&_svg]:shrink-0`
  const face = <GlassSwap>{children}</GlassSwap>
  if (asChild) {
    const child = Children.only(children) as ReactElement<{ className?: string }>
    return cloneElement(child, {
      ...rest,
      disabled: isDisabled,
      className: `${classes} ${child.props.className ?? ''} ${className}`,
    } as Record<string, unknown>)
  }
  return (
    <button type={type} disabled={isDisabled} className={`${classes} ${className}`} {...rest}>
      {face}
    </button>
  )
}

export function GlassButtonGroupSeparator({ className = '' }: { className?: string }) {
  const { size, vertical } = useContext(GroupContext)
  return (
    <span
      role="separator"
      aria-orientation={vertical ? 'horizontal' : 'vertical'}
      className={`shrink-0 bg-current opacity-20 ${vertical ? 'mx-2.5 my-0.5 h-px' : `mx-0.5 ${rules[size]} w-px`} ${className}`}
    />
  )
}

export default GlassButtonGroup
