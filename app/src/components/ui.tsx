import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, Eye, EyeOff, Search } from 'lucide-react';
import { Switch } from '@/components/liquid-glass/controls/Switch';
import { STATUS_LABELS, type FixtureOwnershipStatus } from '../lib/progress';

const STATUS_PILL_STYLES: Record<FixtureOwnershipStatus, string> = {
  placed: 'bg-[var(--lg-jade-wash)] text-[var(--lg-jade)]',
  crafted: 'bg-[var(--lg-amber-wash)] text-[var(--lg-amber)]',
  blueprint_only: 'bg-[var(--lg-tile-strong)] text-[var(--lg-ink)]',
  missing: 'bg-[var(--lg-tile)] text-[var(--lg-titanium)]',
};

export function StatusPill({ status }: { status: FixtureOwnershipStatus }) {
  return (
    <span
      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${STATUS_PILL_STYLES[status]}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

export function ProgressHeroCard({
  label,
  badgeText,
  value,
  totalLabel,
  pct,
  children,
}: {
  label: string;
  badgeText: string;
  value: number | string;
  totalLabel: string;
  pct: number;
  children?: ReactNode;
}) {
  const widthPct = `${Math.min(100, pct)}%`;
  return (
    <div className="lg-card rounded-3xl p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--lg-titanium)]">{label}</span>
        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold tabular-nums bg-[var(--lg-accent-soft)] text-[var(--lg-accent-text)]">
          {badgeText}
        </span>
      </div>
      <div className="mt-1.5 flex items-baseline gap-2">
        <span className="text-[40px] sm:text-[44px] font-semibold tracking-tight leading-none tabular-nums text-[var(--lg-ink)]">
          {value}
        </span>
        <span className="text-base font-medium text-[var(--lg-titanium)] tabular-nums">
          {totalLabel}
        </span>
      </div>
      <div className="mt-3.5 h-1.5 rounded-full bg-[var(--lg-tile)] relative overflow-visible">
        <div
          className="h-full rounded-full bg-[var(--lg-accent)] relative transition-[width] duration-300"
          style={{ width: widthPct }}
        >
          {pct > 0 && (
            <span className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[var(--lg-accent)] ring-4 ring-[var(--lg-accent-soft)]" />
          )}
        </div>
      </div>
      {children}
    </div>
  );
}

export function FilterPills<T extends string>({
  value, onValueChange, options, 'aria-label': label,
}: {
  value: T;
  onValueChange: (value: T) => void;
  options: { value: T; label: ReactNode }[];
  'aria-label': string;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onValueChange(option.value)}
          className={`min-h-9 max-sm:min-h-10 px-3 rounded-full text-xs! font-semibold! lg-interactive cursor-pointer ${
            value === option.value
              ? 'bg-[var(--lg-accent-soft)] text-[var(--lg-accent-text)]'
              : 'bg-[var(--lg-tile)] text-[var(--lg-titanium)]'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function SwitchPill({
  checked,
  onChange,
  label,
  className = 'h-12 px-3.5 bg-[var(--lg-surface)] border border-[var(--lg-hair)]',
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  className?: string;
}) {
  return (
    <div className={`inline-flex items-center rounded-full shrink-0 ${className}`}>
      <Switch size="sm" checked={checked} onChange={onChange} label={label} />
    </div>
  );
}

export function SearchPillInput({
  value,
  onChange,
  placeholder,
  id,
  ariaLabel,
  className = 'h-12 pl-10 pr-4 text-sm! bg-[var(--lg-surface)] border border-[var(--lg-hair)] focus:border-[var(--lg-accent)]',
  iconClassName = 'w-4 h-4 left-4',
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
  id?: string;
  ariaLabel?: string;
  className?: string;
  iconClassName?: string;
}) {
  return (
    <div className="relative flex-1 min-w-[180px]">
      <Search
        className={`absolute top-1/2 -translate-y-1/2 text-[var(--lg-titanium-2)] ${iconClassName}`}
      />
      <input
        id={id}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={`w-full min-w-0 rounded-full text-[var(--lg-ink)] placeholder:text-[var(--lg-titanium-2)] ${className}`}
      />
    </div>
  );
}

export function SectionHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="flex items-baseline gap-2.5 pt-1">
      <h2 className="text-xl font-semibold tracking-tight text-[var(--lg-ink)]">
        {title}
      </h2>
      <span className="text-sm font-medium text-[var(--lg-titanium)] tabular-nums">
        {subtitle}
      </span>
    </div>
  );
}

export function LoadMoreButton({
  id,
  visibleCount,
  totalCount,
  onClick,
}: {
  id: string;
  visibleCount: number;
  totalCount: number;
  onClick: () => void;
}) {
  if (totalCount <= visibleCount) return null;
  return (
    <div className="flex items-center justify-center pt-2">
      <button
        type="button"
        id={id}
        onClick={onClick}
        className="inline-flex items-center justify-center h-10 px-5 rounded-full text-sm! font-semibold! tabular-nums lg-btn-primary lg-interactive cursor-pointer"
      >
        加载更多（已显示 {visibleCount} / {totalCount} 条）
      </button>
    </div>
  );
}

export function SecretInput({
  value,
  onChange,
  shown,
  onToggleShown,
  placeholder,
  autoComplete,
  toggleAriaLabel,
  inputClassName,
  iconClassName = 'w-4 h-4',
}: {
  value: string;
  onChange: (next: string) => void;
  shown: boolean;
  onToggleShown: () => void;
  placeholder: string;
  autoComplete?: string;
  toggleAriaLabel: string;
  inputClassName: string;
  iconClassName?: string;
}) {
  return (
    <div className="relative">
      <input
        type={shown ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className={inputClassName}
      />
      <button
        type="button"
        onClick={onToggleShown}
        aria-label={toggleAriaLabel}
        className="absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 max-sm:w-10 max-sm:h-10 max-sm:after:content-[''] max-sm:after:absolute max-sm:after:-inset-0.5 flex items-center justify-center rounded-full text-[var(--lg-titanium)] hover:text-[var(--lg-ink)] cursor-pointer"
      >
        {shown ? <EyeOff className={iconClassName} /> : <Eye className={iconClassName} />}
      </button>
    </div>
  );
}

export function useModalDialog(open: boolean, onClose: () => void) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current!;
    if (!open) {
      if (dialog.open) dialog.close();
      return;
    }

    const active = document.activeElement;
    opener.current = active instanceof HTMLElement ? active : null;
    if (!dialog.open) dialog.showModal();
    if ('closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const outside = ({ clientX, clientY }: PointerEvent) => {
      const { left, right, top, bottom } = dialog.getBoundingClientRect();
      return clientX < left || clientX > right || clientY < top || clientY > bottom;
    };
    const onDown = (event: PointerEvent) => {
      pressedOutside = outside(event);
    };
    const onUp = (event: PointerEvent) => {
      if (pressedOutside && outside(event)) dialog.close();
      pressedOutside = false;
    };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, [open]);

  return {
    ref: dialogRef,
    ...({ closedby: 'any' } as Record<string, string>),
    onClose() {
      if (open) onClose();
      if (document.activeElement === document.body) opener.current?.focus();
    },
  };
}

export function onActivateKey(action: () => void) {
  return (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      action();
    }
  };
}

export function KpiTile({
  label,
  badge,
  value,
  suffix,
  hint,
  onClick,
}: {
  label: string;
  badge?: string | null;
  value: ReactNode;
  suffix?: ReactNode;
  hint: string;
  onClick?: () => void;
}) {
  const inner = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--lg-titanium)]">{label}</span>
        {badge && (
          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--lg-jade-wash)] text-[var(--lg-jade)]">
            {badge}
          </span>
        )}
      </div>
      <div className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-[var(--lg-ink)]">
        {value}
        {suffix}
      </div>
      <div className="text-[11px] text-[var(--lg-titanium-2)] mt-0.5 tabular-nums">{hint}</div>
    </>
  );
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="text-left lg-tile hover:bg-[var(--lg-tile-hover)] rounded-2xl p-3.5 lg-interactive cursor-pointer"
      >
        {inner}
      </button>
    );
  }
  return <div className="lg-tile rounded-2xl p-3.5">{inner}</div>;
}

export function CharacterChip({
  name,
  colorCode,
  dotSize = 'w-2 h-2',
  badge,
  className = 'px-2.5 py-0.5 text-xs font-semibold lg-tile text-[var(--lg-ink)]',
}: {
  name: string;
  colorCode: string;
  dotSize?: string;
  badge?: ReactNode;
  className?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full ${className}`}>
      <span className={`${dotSize} rounded-full shrink-0`} style={{ backgroundColor: colorCode }} />
      <span>{name}</span>
      {badge}
    </span>
  );
}

export function ExpandToggleButton({
  expanded,
  label,
  onClick,
}: {
  expanded: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-auto pt-2.5 border-t border-[var(--lg-hair)] flex items-center justify-between text-xs font-medium text-[var(--lg-ink)] hover:opacity-80 cursor-pointer"
    >
      <span>{label}</span>
      {expanded ? (
        <ChevronUp className="w-4 h-4 text-[var(--lg-titanium)]" />
      ) : (
        <ChevronDown className="w-4 h-4 text-[var(--lg-titanium)]" />
      )}
    </button>
  );
}

export function TokenImportBox({
  tokenInput,
  onTokenInputChange,
  onApplyToken,
  onPickConfigJson,
  placeholder,
  fileLabel,
  compact = false,
}: {
  tokenInput: string;
  onTokenInputChange: (next: string) => void;
  onApplyToken: () => void;
  onPickConfigJson: (file: File) => void;
  placeholder: string;
  fileLabel: string;
  compact?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonCls = `rounded-full font-semibold! cursor-pointer lg-interactive ${compact ? 'h-8 px-3.5 text-xs!' : 'h-10 px-4 text-sm!'}`;
  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onPickConfigJson(file);
    e.target.value = '';
  };
  return (
    <div
      className={
        compact
          ? 'rounded-xl p-2.5 bg-[var(--lg-surface)] border border-[var(--lg-hair)] flex flex-wrap items-center gap-2 text-xs'
          : 'lg-tile rounded-2xl p-3 flex flex-wrap items-center gap-2 text-xs'
      }
    >
      <input
        type="text"
        aria-label="连接口令"
        value={tokenInput}
        onChange={(e) => onTokenInputChange(e.target.value)}
        placeholder={placeholder}
        className={`flex-1 rounded-full text-sm! text-[var(--lg-ink)] border border-[var(--lg-hair)] focus:border-[var(--lg-accent)] ${
          compact ? 'min-w-[180px] h-9 px-3 bg-[var(--lg-tile)]' : 'min-w-[220px] h-10 px-3.5 bg-[var(--lg-surface)]'
        }`}
      />
      <button type="button" onClick={onApplyToken} className={`lg-btn-primary ${buttonCls}`}>
        填入配置
      </button>
      <input ref={inputRef} type="file" accept=".json" onChange={handleFile} className="hidden" />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className={`lg-btn-secondary ${buttonCls}`}
      >
        {fileLabel}
      </button>
    </div>
  );
}

export function ServerAuthInputs({
  serverUrl,
  username,
  password,
  onChange,
  compact = false,
}: {
  serverUrl: string;
  username: string;
  password: string;
  onChange: (patch: { serverUrl?: string; username?: string; password?: string }) => void;
  compact?: boolean;
}) {
  const [showPwd, setShowPwd] = useState(false);
  const baseCls = `w-full rounded-xl text-sm! bg-[var(--lg-tile)] focus:bg-[var(--lg-surface)] border border-[var(--lg-hair)] focus:border-[var(--lg-accent)] text-[var(--lg-ink)] placeholder:text-[var(--lg-titanium-2)] transition-colors ${compact ? 'h-9' : 'h-10'}`;
  const textCls = `${baseCls} ${compact ? 'px-3' : 'px-3.5'}`;
  const pwdCls = `${baseCls} ${compact ? 'pl-3 pr-10' : 'pl-3.5 pr-11'}`;
  const labelCls = compact ? 'font-medium text-[var(--lg-titanium)]' : 'text-xs font-medium text-[var(--lg-titanium)]';
  const gap = compact ? 'mt-1' : 'mt-1.5';
  return (
    <>
      <label className="block sm:col-span-2">
        <span className={labelCls}>服务器地址</span>
        <input
          type="url"
          value={serverUrl}
          onChange={(e) => onChange({ serverUrl: e.target.value })}
          placeholder="例如 http://192.168.1.10:8000"
          className={`${gap} ${textCls}`}
        />
      </label>
      <label className="block">
        <span className={labelCls}>同步账号</span>
        <input
          type="text"
          value={username}
          onChange={(e) => onChange({ username: e.target.value })}
          placeholder="填写服务器访问账号"
          autoComplete="username"
          className={`${gap} ${textCls}`}
        />
      </label>
      <label className="block">
        <span className={labelCls}>同步密码</span>
        <div className={gap}>
          <SecretInput
            value={password}
            onChange={(next) => onChange({ password: next })}
            shown={showPwd}
            onToggleShown={() => setShowPwd((v) => !v)}
            placeholder="填写访问密码（仅保存在本机）"
            autoComplete="current-password"
            toggleAriaLabel={compact ? '切换密码显示' : '显示或隐藏密码'}
            inputClassName={pwdCls}
          />
        </div>
      </label>
    </>
  );
}
