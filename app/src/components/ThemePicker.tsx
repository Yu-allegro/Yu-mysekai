import { Check, Palette, X } from 'lucide-react';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { GlassTabs } from '@/components/liquid-glass/glass-tabs';
import { THEME_SEEDS, UNIT_META } from '../theme/seeds';
import { useApp } from '../context/AppContext';

export function ThemePicker({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { seedId, setThemeSeed, themeMode, setThemeMode } = useApp();

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-end safe-modal-overlay bg-black/25 backdrop-blur-xs lg-overlay-enter"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="主题色与外观设置"
        className="lg-card-elevated lg-drawer-enter w-full max-w-md rounded-[28px] p-5 max-h-full overflow-y-auto text-[var(--lg-ink)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-[11px] lg-tile flex items-center justify-center text-[var(--lg-ink)]">
              <Palette className="w-[18px] h-[18px]" />
            </span>
            <div>
              <h3 className="text-base font-semibold leading-tight tracking-tight">
                主题色与外观
              </h3>
              <p className="text-xs text-[var(--lg-titanium)] mt-0.5">
                选择角色代表色（微调空气背景光晕与强调色）与浅深外观，点击立即生效
              </p>
            </div>
          </div>
          <GlassButton
            size="sm"
            material="tinted"
            onClick={onClose}
            aria-label="关闭主题设置"
            className="w-8 !px-0 bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-white shrink-0"
          >
            <X />
          </GlassButton>
        </div>

        <div className="mb-4">
          <div className="text-xs font-medium text-[var(--lg-titanium)] mb-2">外观模式</div>
          <GlassTabs
            aria-label="外观模式"
            size="md"
            value={themeMode}
            onValueChange={setThemeMode}
            className="w-full grid grid-cols-3"
            options={[
              { value: 'light', label: '浅色' },
              { value: 'dark', label: '深色' },
              { value: 'system', label: '跟随系统' },
            ]}
          />
        </div>

        <div className="space-y-3">
          {UNIT_META.map((u) => {
            const seeds = THEME_SEEDS.filter((s) => s.unit === u.id);
            if (!seeds.length) return null;
            return (
              <div key={u.id} className="lg-tile rounded-[18px] p-3.5">
                <div className="flex items-center gap-2 mb-2.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: u.color }}
                  />
                  <span className="text-xs font-semibold text-[var(--lg-titanium)]">
                    {u.label}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {seeds.map((s) => {
                    const active = seedId === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setThemeSeed(s.id)}
                        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs lg-interactive cursor-pointer border ${
                          active
                            ? 'bg-[var(--lg-accent-soft)] text-[var(--lg-accent-text)] border-[var(--lg-accent-ring)] font-semibold'
                            : 'bg-[var(--lg-surface)] text-[var(--lg-ink)] border-[var(--lg-hair)] font-medium hover:bg-[var(--lg-tile-hover)]'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full flex items-center justify-center shrink-0 ring-1 ring-black/10"
                          style={{ backgroundColor: s.color }}
                        >
                          {active && <Check className="w-2.5 h-2.5 text-white drop-shadow" />}
                        </span>
                        <span>{s.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
