import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { isRare, type GatePlan, type PlannedMaterial } from '../lib/gatePlan';
import { HARVEST_SITES, SITE_NAMES } from '../lib/mapData';
import { assetUrl } from '../lib/platform';
import { planMessage } from './GateSuggestions';

function MaterialPlan({ m, hasSyncedSites }: { m: PlannedMaterial; hasSyncedSites: boolean }) {
  const sites = HARVEST_SITES.filter(site => m.sites.get(site)?.Q);
  return (
    <li data-plan-material={m.id} className="lg-tile rounded-2xl p-3 sm:p-4 text-xs leading-relaxed space-y-2">
      <div className="flex items-center gap-2">
        {m.icon && <img className="size-9 shrink-0 object-contain" src={assetUrl(`icons/material/${m.icon}.png`)} alt="" />}
        <div className="flex-1 min-w-0">
          <h4 className="text-sm font-semibold">{m.name}</h4>
          <span className="text-[var(--lg-titanium)]">
            {m.A ? '下一级急需' : m.D ? '长期储备' : '已备齐'}{isRare(m) && ' · 稀有'}
          </span>
        </div>
        <span className="font-semibold shrink-0 whitespace-nowrap">库存 {m.stock}</span>
      </div>
      <div className="grid grid-cols-3 gap-1 py-2 border-y border-[var(--lg-hair)]">
        <span>下一级</span><span>需 {m.next}</span><strong>缺 {m.A}</strong>
        <span>到满级</span><span>需 {m.total}</span><strong>缺 {m.D}</strong>
      </div>
      {m.K != null && m.K > 1 && <p>各门同步推进，第 {m.K} 次升级时出现缺口</p>}
      <div>
        {m.M == null && <p>来源未知</p>}
        {sites.map(site => {
          const supply = m.sites.get(site)!;
          return (
            <div key={site}>
              <span className="font-semibold">{SITE_NAMES[site]}</span>　{supply.Q} 个 · {supply.points} 处
              {supply.unlockNames.length > 0 && (
                <p className="text-[var(--lg-accent-text)]">
                  采后可{supply.unlockNames.length > 1 ? '任选一扇' : ''}升级：{supply.unlockNames.join('、')}
                </p>
              )}
            </div>
          );
        })}
        {!sites.length && m.M != null && <p>{hasSyncedSites ? '已同步地图暂无可采点位' : '尚未同步地图掉落'}</p>}
      </div>
      <p className="text-[var(--lg-titanium)]">相关大门：{m.gateNames.join('、')}</p>
    </li>
  );
}

export function GateMaterialPlan({ plan, initialOpen }: { plan: GatePlan; initialOpen: boolean }) {
  const [open, setOpen] = useState(initialOpen);
  const section = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const target = section.current;
    const scroller = target?.closest<HTMLElement>('[data-fixture-scroll]');
    if (initialOpen && target && scroller) {
      const header = document.querySelector('header');
      const padTop = parseFloat(getComputedStyle(scroller).paddingTop) || 0;
      const topEdge = header ? Math.max(header.getBoundingClientRect().bottom + 8, scroller.getBoundingClientRect().top + padTop) : scroller.getBoundingClientRect().top + padTop;
      scroller.scrollTop += target.getBoundingClientRect().top - topEdge;
      target.querySelector('button')?.focus({ preventScroll: true });
    }
  }, [initialOpen]);
  const urgent = plan.materials.filter(m => m.A > 0).length;
  const absent = HARVEST_SITES.filter(site => !plan.sites.has(site));
  const message = planMessage(plan);
  return (
    <section ref={section} id="gatePlan" aria-label="完整材料规划"
      className="lg-card rounded-3xl px-4 py-3 sm:px-5 tabular-nums text-[var(--lg-ink)]">
      <h3>
        <button type="button" disabled={!plan.materials.length} aria-expanded={open && plan.materials.length > 0}
          className="flex min-h-12 items-center gap-2 w-full text-left enabled:cursor-pointer"
          onClick={() => setOpen(!open)}>
          <span className="font-semibold text-base">完整材料规划</span>
          {!!plan.materials.length && <>
            <span className="text-xs text-[var(--lg-titanium)] ml-auto">下一级缺 {urgent} 种</span>
            <ChevronDown className={open ? 'rotate-180' : ''} size={18} />
          </>}
        </button>
      </h3>
      {message && <p className="text-sm pb-2">{message}</p>}
      {open && !!plan.materials.length && <>
        <p className="text-xs leading-relaxed text-[var(--lg-titanium)]">
          每次推进，所有未满级大门各升一级。满级需求包含下一级，共享库存只扣一次。各图仅列出可采点位。
          {absent.length > 0 && '尚未同步：' + absent.map(site => SITE_NAMES[site]).join('、') + '。'}
        </p>
        <ul className="grid gap-3 mt-3 md:grid-cols-2 xl:grid-cols-3">
          {plan.materials.map(m => <MaterialPlan key={m.id} m={m} hasSyncedSites={plan.sites.size > 0} />)}
        </ul>
      </>}
    </section>
  );
}
