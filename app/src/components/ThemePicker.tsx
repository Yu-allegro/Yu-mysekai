import { Check, Palette, X } from 'lucide-react';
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
      className="fixed inset-0 z-50 flex items-start justify-end safe-modal-overlay bg-black/30 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="主题色与外观设置"
        className="glass-thick w-full max-w-md rounded-3xl p-5 max-h-full overflow-y-auto text-[var(--md-on-surface)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-2xl flex items-center justify-center bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]">
              <Palette className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-base font-bold leading-tight">MD3 动态主题</h3>
              <p className="text-xs text-[var(--md-on-surface-variant)]">
                参考 Moesekai 角色主题色与明暗模式
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭主题设置"
            className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--md-surface-container-high)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mb-4">
          <div className="text-xs font-semibold text-[var(--md-on-surface-variant)] mb-2">
            外观模式
          </div>
          <div className="grid grid-cols-3 gap-2 p-1 rounded-2xl bg-[var(--md-surface-container)]">
            {([
              ['light', '浅色'],
              ['dark', '深色'],
              ['system', '跟随系统'],
            ] as const).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => setThemeMode(m)}
                className={`py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  themeMode === m
                    ? 'bg-[var(--md-primary)] text-[var(--md-on-primary)] shadow-xs'
                    : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {UNIT_META.map((u) => {
            const seeds = THEME_SEEDS.filter((s) => s.unit === u.id);
            if (!seeds.length) return null;
            return (
              <div
                key={u.id}
                className="rounded-2xl p-3 bg-[var(--md-surface-container-low)] border border-[var(--md-outline-variant)]"
              >
                <div className="flex items-center gap-2 mb-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: u.color }}
                  />
                  <span className="text-xs font-bold text-[var(--md-on-surface-variant)]">
                    {u.label}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {seeds.map((s) => {
                    const active = seedId === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setThemeSeed(s.id)}
                        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer border ${
                          active
                            ? 'bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] border-[var(--md-primary)] font-bold'
                            : 'bg-[var(--md-surface-container-lowest)] text-[var(--md-on-surface)] border-[var(--md-outline-variant)] hover:border-[var(--md-outline)]'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full flex items-center justify-center shrink-0 border border-black/10"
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
