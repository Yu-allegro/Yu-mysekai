import { Fragment } from 'react';
import { ChevronRight } from 'lucide-react';
import { Switch } from '@/components/liquid-glass/controls/Switch';
import { useApp } from '../context/AppContext';
import type { GatePlan, Recommendation } from '../lib/gatePlan';
import { assetUrl } from '../lib/platform';
import type { HarvestSiteId } from '../types/mysekai';

export function planMessage(plan: GatePlan): string {
  switch (plan.status) {
    case 'unsynced': return '尚未同步，导入或同步游戏数据后即可查看。';
    case 'incomplete': return '暂缺' + plan.missing.join('、') + '，无法计算完整需求。';
    case 'maxed': return '所有大门均已满级。';
    case 'stocked': return '升至满级所需的材料已备齐。';
    case 'ready': return '';
  }
}

function reasonText(reason: Recommendation['reasons'][number]) {
  switch (reason.kind) {
    case 'unlock': return reason.names.length === 1 ? '采后可升级一扇门' : '采后可任选一扇升级（共 ' + reason.names.length + ' 扇）';
    case 'urgent': return '下一级缺 ' + reason.missing + ' 个';
    case 'rare': return '稀有材料';
    case 'reserve': return '后续第 ' + reason.layer + ' 级将缺料';
  }
}

export function GateSuggestions({ plan, site }: { plan: GatePlan; site: HarvestSiteId }) {
  const { harvest, openGatePlan } = useApp();
  const { manualBySite, automatic, setAuto, setSiteManual } = harvest;
  const manual = manualBySite[site] ?? null;
  const picks = plan.sites.get(site);
  return (
    <section id="gateSuggestions" aria-label="大门升级推荐" className="mb-2 text-xs tabular-nums">
      <div className="flex items-center justify-between gap-2 [&_label]:min-h-12 [&_label]:justify-center">
        <Switch id="gateAuto" size="sm" label="推荐大门材料" checked={automatic} onChange={setAuto} />
        <button id="openGatePlan" type="button" onClick={openGatePlan}
          className="lg-interactive min-h-12 inline-flex items-center gap-1 cursor-pointer font-semibold text-[var(--lg-accent-text)]">
          完整规划 <ChevronRight size={16} />
        </button>
      </div>
      {automatic && manual !== null ? (
        <button id="restoreGateAuto" type="button" onClick={() => setSiteManual(site, null)}
          className="lg-interactive w-full min-h-12 rounded-xl cursor-pointer font-semibold bg-[var(--lg-accent-soft)] text-[var(--lg-accent-text)]">
          手动筛选中 · 恢复智能推荐
        </button>
      ) : automatic && (
        picks?.length ? (
          <ol className="space-y-1.5">
            {picks.map((m, i) => (
              <li key={m.id} data-recommendation={m.id} className="lg-tile flex items-center gap-2 rounded-xl p-2">
                <span className="font-semibold text-[var(--lg-titanium)]">{i + 1}</span>
                {m.icon && <img src={assetUrl(`icons/material/${m.icon}.png`)} alt="" className="size-8 shrink-0 object-contain" />}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap justify-between items-baseline gap-x-1 font-semibold">
                    <span className="text-sm">{m.name}</span>
                    <span>本图 {m.Q} 个</span>
                  </div>
                  <div className="leading-relaxed text-[var(--lg-titanium)]">
                    满级还缺 {m.D} 个
                    {m.reasons.map(reason => (
                      <Fragment key={reason.kind}>
                        {' '}<span className="inline-block">· {reasonText(reason)}</span>
                      </Fragment>
                    ))}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        ) : <p className="leading-relaxed text-[var(--lg-titanium)]">
          {planMessage(plan) || (picks ? '本图暂无需要采集的升级材料。' : '尚未同步本图掉落。')}
        </p>
      )}
    </section>
  );
}
