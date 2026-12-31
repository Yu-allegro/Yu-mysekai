import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Compass,
  Filter,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import {
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
} from '@/components/liquid-glass/glass-button-group';
import { GlassTabs } from '@/components/liquid-glass/glass-tabs';
import { onActivateKey, SearchPillInput } from '../components/ui';
import { GateSuggestions } from '../components/GateSuggestions';
import { useApp } from '../context/AppContext';
import { assetUrl } from '../lib/platform';
import { useIsNarrow } from '../lib/useIsNarrow';
import {
  BG_CAL,
  CALIB_MARKS,
  colorForMaterial,
  dropQuantity,
  getFixtureType,
  getSiteLayout,
  getSiteLevelId,
  HARVEST_SITES,
  resourceKey,
  SITE_NAMES,
  SITE_THEME,
  summarizeSite,
  TYPE_CN,
  TYPE_EMOJI,
} from '../lib/mapData';
import type { HarvestFixtureNode, HarvestSiteId } from '../types/mysekai';

const FIXTURE_SVG_PATHS: Record<string, React.ReactNode> = {
  wood: (
    <>
      <path d="M12 3v18M6 9l6-6 6 6M4 14l8-8 8 8" />
      <path d="M6 21h12" />
    </>
  ),
  mineral: (
    <>
      <path d="m12 3 7 5-3 11H8L5 8l7-5Z" />
      <path d="m5 8 7 5 7-5M12 13v6" />
    </>
  ),
  plant: (
    <>
      <path d="M12 21V10" />
      <path d="M12 14C7 14 5 11 5 6c5 0 7 3 7 8ZM12 11c0-4 2-7 7-7 0 5-2 8-7 8" />
    </>
  ),
  birthday_plant: (
    <>
      <circle cx="12" cy="9" r="2.5" />
      <path d="M12 6.5a2.5 2.5 0 1 1 2.2-3.7M14.5 9a2.5 2.5 0 1 1 1.7 4M12 11.5a2.5 2.5 0 1 1-4.3 1.2M9.5 9a2.5 2.5 0 1 1-1.7-4" />
      <path d="M12 12v9M9 18c1.5 0 3-1 3-2.5M15 18c-1.5 0-3-1-3-2.5" />
    </>
  ),
  toolbox: <path d="M4 9h16v10H4zM9 9V7h6v2M4 13h16M10 13h4" />,
  treasure_box_transport: <path d="M4 9h16v11H4zM3 6h18v3H3zM12 6v14" />,
  treasure_box_fixed: <path d="M4 9h16v11H4zM3 6h18v3H3zM12 6v14" />,
  driftage: <path d="M3 15c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2M5 18c2 0 2-2 4-2s2 2 4 2 2-2 4-2" />,
  tone: (
    <>
      <path d="M9 18V6l9-2v12" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="15" cy="16" r="3" />
    </>
  ),
};

function FixtureSvgIcon({ type, className = 'w-4 h-4' }: { type: string; className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {FIXTURE_SVG_PATHS[type] ?? (
        <>
          <circle cx="12" cy="12" r="7" />
          <path d="M12 8v4l2 2" />
        </>
      )}
    </svg>
  );
}

export function MapView() {
  const { region, master, mysekai, progress, harvest, openOnboarding, setNavTab } = useApp();
  const isNarrow = useIsNarrow();
  const [site, setSite] = useState<HarvestSiteId>(5);
  const plan = progress?.gateUpgrade.plan;
  const { automatic, manualBySite, setSiteManual } = harvest;
  const manual = manualBySite[site] ?? null;
  const smart = automatic && manual === null;
  const selectedMats = useMemo(() => {
    if (manual !== null) return manual;
    const picks = automatic && plan?.sites.get(site);
    return picks ? picks.map(m => resourceKey({ resourceId: m.id })) : [];
  }, [manual, automatic, plan, site]);
  const [matSearch, setMatSearch] = useState('');
  const [showCalib, setShowCalib] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1200 : true,
  );
  const [inspectedPoint, setInspectedPoint] = useState<{
    x: number;
    z: number;
    fixture?: HarvestFixtureNode;
  } | null>(null);

  const [background, setBackground] = useState<{ site: HarvestSiteId; w: number; h: number } | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const topBarRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<HTMLDivElement | null>(null);
  const [viewSize, setViewSize] = useState({ w: 1280, h: 900 });
  const [tf, setTf] = useState({ scale: 1, fitScale: 1, tx: 0, ty: 0 });
  const tfRef = useRef(tf);
  tfRef.current = tf;

  const switchSite = useCallback((nextSite: HarvestSiteId) => {
    setSite(nextSite);
    setInspectedPoint(null);
  }, []);

  useEffect(() => { setInspectedPoint(null); }, [mysekai, region]);
  const selectedMatSet = useMemo(() => new Set(selectedMats), [selectedMats]);
  const summary = useMemo(
    () => summarizeSite(master, mysekai, site, selectedMats, region),
    [master, mysekai, site, selectedMats, region],
  );

  const { fixtures, dropsByPos } = summary;
  const highlighted = selectedMats.filter(key => summary.selectedPoints.get(key)?.size);
  const fixturePositions = useMemo(
    () => new Set(fixtures.map(f => `${f.positionX},${f.positionZ}`)), [fixtures],
  );

  const worldGeom = useMemo(() => {
    if (background?.site === site && background.w > 0) {
      const cal = BG_CAL[site];
      return {
        w: background.w,
        h: background.h,
        hasBg: true,
        mapX: (x: number, z: number) => cal.a * x + cal.b * z + cal.c,
        mapY: (x: number, z: number) => cal.d * x + cal.e * z + cal.f,
      };
    }
    const lvl = getSiteLevelId(master, site);
    const layout = getSiteLayout(master, lvl);
    const w = (layout?.width || 60) * 10;
    const h = (layout?.depth || 60) * 10;
    return {
      w,
      h,
      hasBg: false,
      mapX: (x: number) => (x + (layout?.width || 60) / 2) * 10,
      mapY: (_x: number, z: number) => (z + (layout?.depth || 60) / 2) * 10,
    };
  }, [background, master, site]);

  const indexedFixtures = useMemo(
    () =>
      fixtures.map((f, idx) => {
        const fType = getFixtureType(master, f);
        return {
          key: `fix-${f.positionX}-${f.positionZ}-${idx}`,
          f,
          posKey: `${f.positionX},${f.positionZ}`,
          wx: worldGeom.mapX(f.positionX, f.positionZ),
          wy: worldGeom.mapY(f.positionX, f.positionZ),
          fType,
          fName: TYPE_CN[fType] || '采集点',
        };
      }),
    [fixtures, master, worldGeom],
  );

  const resetCamera = useCallback(() => {
    const view = viewRef.current;
    if (!view) return;
    const vw = view.clientWidth || 900;
    const vh = view.clientHeight || 600;
    setViewSize({ w: vw, h: vh });
    const fit = Math.min(vw / worldGeom.w, vh / worldGeom.h) * 0.92;
    setTf({
      scale: fit,
      fitScale: fit,
      tx: (vw - worldGeom.w * fit) / 2,
      ty: (vh - worldGeom.h * fit) / 2,
    });
  }, [worldGeom.w, worldGeom.h]);

  useEffect(() => {
    resetCamera();
  }, [resetCamera]);

  useEffect(() => {
    window.addEventListener('resize', resetCamera);
    return () => window.removeEventListener('resize', resetCamera);
  }, [resetCamera]);

  useEffect(() => {
    const root = rootRef.current;
    const topBar = topBarRef.current;
    if (!root || !topBar) return;
    const updateTop = () => {
      const next = Math.ceil(topBar.offsetTop + topBar.offsetHeight + 12);
      root.style.setProperty('--map-drawer-top', `${next}px`);
    };
    updateTop();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateTop) : null;
    ro?.observe(topBar);
    window.addEventListener('resize', updateTop);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateTop);
    };
  }, []);

  const inspectorRef = useRef<HTMLDialogElement>(null);
  const inspectedNode = useRef<HTMLDivElement>(null);
  const closeInspector = useCallback(() => {
    if (inspectorRef.current?.contains(document.activeElement) && inspectedNode.current?.isConnected) {
      inspectedNode.current.focus();
    }
    setInspectedPoint(null);
  }, []);

  useEffect(() => {
    if (inspectedPoint === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog:modal')) return;
      closeInspector();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inspectedPoint, closeInspector]);

  const zoomAt = useCallback((factor: number, ax?: number, ay?: number) => {
    const view = viewRef.current;
    if (!view) return;
    const cx = ax ?? view.clientWidth / 2;
    const cy = ay ?? view.clientHeight / 2;
    const cur = tfRef.current;
    const ns = Math.max(cur.fitScale * 0.5, Math.min(cur.fitScale * 8, cur.scale * factor));
    const ratio = ns / cur.scale;
    setTf({
      ...cur,
      scale: ns,
      tx: cx - (cx - cur.tx) * ratio,
      ty: cy - (cy - cur.ty) * ratio,
    });
  }, []);

  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      const view = viewRef.current;
      if (!view) return;
      const rect = view.getBoundingClientRect();
      zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - rect.left, e.clientY - rect.top);
    },
    [zoomAt],
  );

  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const gestureRef = useRef<{
    tx: number;
    ty: number;
    scale: number;
    startX: number;
    startY: number;
    pinchDist?: number;
    pinchCx?: number;
    pinchCy?: number;
  } | null>(null);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('.map-node')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointersRef.current.values()];
    if (pts.length === 1) {
      gestureRef.current = {
        tx: tfRef.current.tx,
        ty: tfRef.current.ty,
        scale: tfRef.current.scale,
        startX: pts[0].x,
        startY: pts[0].y,
      };
    } else if (pts.length === 2) {
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const rect = viewRef.current?.getBoundingClientRect();
      gestureRef.current = {
        tx: tfRef.current.tx,
        ty: tfRef.current.ty,
        scale: tfRef.current.scale,
        startX: 0,
        startY: 0,
        pinchDist: dist,
        pinchCx: (pts[0].x + pts[1].x) / 2 - (rect?.left || 0),
        pinchCy: (pts[0].y + pts[1].y) / 2 - (rect?.top || 0),
      };
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointersRef.current.values()];
    const g = gestureRef.current;
    if (!g) return;

    if (pts.length === 1 && !g.pinchDist) {
      setTf((prev) => ({ ...prev, tx: g.tx + (pts[0].x - g.startX), ty: g.ty + (pts[0].y - g.startY) }));
    } else if (pts.length === 2 && g.pinchDist && g.pinchCx != null && g.pinchCy != null) {
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const ns = Math.max(
        tfRef.current.fitScale * 0.5,
        Math.min(tfRef.current.fitScale * 8, g.scale * (dist / g.pinchDist)),
      );
      const ratio = ns / g.scale;
      setTf((prev) => ({
        ...prev,
        scale: ns,
        tx: g.pinchCx! - (g.pinchCx! - g.tx) * ratio,
        ty: g.pinchCy! - (g.pinchCy! - g.ty) * ratio,
      }));
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size === 0) {
      gestureRef.current = null;
    } else if (pointersRef.current.size === 1) {
      const pt = [...pointersRef.current.values()][0];
      gestureRef.current = {
        tx: tfRef.current.tx,
        ty: tfRef.current.ty,
        scale: tfRef.current.scale,
        startX: pt.x,
        startY: pt.y,
      };
    }
  };

  const filteredMaterials = useMemo(() => {
    const q = matSearch.trim().toLowerCase();
    return summary.presentMaterials.filter((m) =>
      !q || m.name.toLowerCase().includes(q) || m.nameJp?.toLowerCase().includes(q),
    );
  }, [summary.presentMaterials, matSearch]);

  const toggleMaterial = (key: string) => {
    setSiteManual(site, selectedMatSet.has(key) ? selectedMats.filter(x => x !== key) : [...selectedMats, key]);
  };

  const inspectedDrops = useMemo(() => {
    if (!inspectedPoint) return [];
    const same = dropsByPos.get(`${inspectedPoint.x},${inspectedPoint.z}`) || [];
    const agg = new Map<string, { name: string; count: number; icon?: string; key: string }>();
    for (let i = 0; i < same.length; i++) {
      const d = same[i];
      const k = resourceKey(d);
      const m = summary.materialByKey.get(k);
      let cur = agg.get(k);
      if (!cur) {
        cur = { key: k, name: m?.name || '未知材料', count: 0, icon: m?.iconAssetbundleName };
        agg.set(k, cur);
      }
      cur.count += dropQuantity(d);
    }
    return [...agg.values()];
  }, [dropsByPos, inspectedPoint, summary.materialByKey]);

  const typeName = inspectedPoint?.fixture && TYPE_CN[getFixtureType(master, inspectedPoint.fixture)];
  const fallbackTheme = SITE_THEME[site];
  const pinWorldSize = Math.min(42, Math.max(isNarrow ? 24 : 29, 36 * tf.scale)) / tf.scale;
  const invScale = 1 / Math.max(tf.scale, 1e-4);
  const cullPad = pinWorldSize * 2;
  const visMinX = -tf.tx * invScale - cullPad;
  const visMaxX = (viewSize.w - tf.tx) * invScale + cullPad;
  const visMinY = -tf.ty * invScale - cullPad;
  const visMaxY = (viewSize.h - tf.ty) * invScale + cullPad;

  const mapNodes: React.ReactNode[] = [];
  const pushPin = (
    key: string,
    cls: string,
    x: number,
    z: number,
    wx: number,
    wy: number,
    ariaLabel: string,
    label: string,
    icon: React.ReactNode,
    fixture?: HarvestFixtureNode,
    dataKind?: string,
  ) => {
    const open = () => setInspectedPoint(fixture ? { x, z, fixture } : { x, z });
    mapNodes.push(
      <div
        key={key}
        role="button"
        tabIndex={0}
        className={cls}
        data-kind={dataKind}
        data-position={`${x},${z}`}
        aria-pressed={inspectedPoint?.x === x && inspectedPoint.z === z}
        style={{ left: wx, top: wy }}
        aria-label={ariaLabel}
        onClick={(e) => {
          e.stopPropagation();
          inspectedNode.current = e.currentTarget;
          open();
        }}
        onKeyDown={(e) => onActivateKey(() => e.currentTarget.click())(e)}
      >
        {icon}
        <span className="lbl">{label}</span>
      </div>,
    );
  };
  for (const [posKey, info] of Object.entries(summary.highDropsByPos)) {
    if (fixturePositions.has(posKey)) continue;
    const wx = worldGeom.mapX(info.x, info.z);
    const wy = worldGeom.mapY(info.x, info.z);
    if (wx < visMinX || wx > visMaxX || wy < visMinY || wy > visMaxY) continue;
    const icn = info.mat?.iconAssetbundleName;
    pushPin(
      `drop-${posKey}`,
      'map-node drop high',
      info.x,
      info.z,
      wx,
      wy,
      `${info.mat?.name || '材料'}等共 ${info.count} 份，坐标 ${info.x}，${info.z}`,
      info.mat?.name || '材料',
      icn ? (
        <img src={assetUrl(`icons/material/${icn}.png`)} alt="" className="object-contain" />
      ) : (
        <span>{TYPE_EMOJI[info.mat?.mysekaiMaterialType || ''] || '✦'}</span>
      ),
    );
  }
  for (let i = 0; i < indexedFixtures.length; i++) {
    const { key, f, posKey, wx, wy, fType, fName } = indexedFixtures[i];
    if (wx < visMinX || wx > visMaxX || wy < visMinY || wy > visMaxY) continue;
    const highInfo = summary.highDropsByPos[posKey];
    const isHigh = Boolean(highInfo);
    const highIcon = highInfo?.mat?.iconAssetbundleName;
    pushPin(
      key,
      `map-node fixture ${isHigh ? 'high' : ''}`,
      f.positionX,
      f.positionZ,
      wx,
      wy,
      `查看${fName}，坐标 ${f.positionX}，${f.positionZ} 的掉落材料${isHigh ? `，${highInfo.mat?.name || '所选材料'}等共 ${highInfo.count} 份` : ''}`,
      highInfo?.mat?.name || fName,
      isHigh && highIcon ? (
        <img src={assetUrl(`icons/material/${highIcon}.png`)} alt="" className="object-contain" />
      ) : (
        <FixtureSvgIcon type={fType} className="w-5 h-5" />
      ),
      f,
      fType,
    );
  }

  return (
    <div ref={rootRef} className="relative h-full w-full overflow-hidden lg-air-bg">
      <div
        ref={viewRef}
        id="view"
        onWheel={handleWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className="absolute inset-0 touch-none cursor-grab active:cursor-grabbing select-none"
      >
        <div
          id="world"
          style={
            {
              '--pin-size': `${pinWorldSize}px`,
              width: worldGeom.w,
              height: worldGeom.h,
              position: 'absolute',
              transformOrigin: '0 0',
              transform: `translate(${tf.tx}px, ${tf.ty}px) scale(${tf.scale})`,
            } as React.CSSProperties
          }
        >
          <img
            key={site}
            src={assetUrl(`bg/${site}.png`)}
            alt={SITE_NAMES[site]}
            hidden={!worldGeom.hasBg}
            onLoad={({ currentTarget }) => {
              setBackground({ site, w: currentTarget.naturalWidth, h: currentTarget.naturalHeight });
            }}
            onError={() => setBackground(null)}
            className="absolute inset-0 w-full h-full object-fill pointer-events-none select-none rounded-xl shadow-2xl"
            draggable={false}
          />
          {!worldGeom.hasBg && (
            <div
              className="absolute inset-0 rounded-xl"
              style={{ background: `linear-gradient(135deg, ${fallbackTheme.bg1}, ${fallbackTheme.bg2})` }}
            />
          )}

          {mapNodes}

          {worldGeom.hasBg &&
            showCalib &&
            (CALIB_MARKS[site] || []).map(([color, gx, gz]) => (
              <div
                key={`calib-${site}-${gx}-${gz}`}
                id={`calib-${color.replace('#', '')}-${gx}-${gz}`}
                className="calib-marker"
                style={{
                  left: worldGeom.mapX(gx, gz),
                  top: worldGeom.mapY(gx, gz),
                  borderColor: color,
                  background: `radial-gradient(circle, ${color}44 0%, ${color}cc 60%, ${color} 100%)`,
                  boxShadow: `0 0 20px 5px ${color}99, 0 0 10px rgba(0,0,0,.9)`,
                }}
              >
                <span className="cm-lbl">
                  ({gx},{gz})
                </span>
              </div>
            ))}
        </div>
      </div>

      <div ref={topBarRef} className="absolute map-top-bar pr-2 left-3 right-3 sm:left-5 sm:right-5 z-10 flex flex-wrap items-center gap-2 pointer-events-none">
        <div className="max-w-full pointer-events-auto max-sm:w-full max-sm:[&>div]:w-full max-sm:[&_button]:flex-1 max-sm:[&_button]:!px-0">
          <GlassTabs
            aria-label="采集地图切换"
            size={isNarrow ? 'sm' : 'md'}
            value={String(site)}
            onValueChange={(next) => switchSite(Number(next) as HarvestSiteId)}
            className="!bg-[var(--lg-surface)] backdrop-blur-md shadow-sm ring-1 ring-black/5 dark:ring-white/15"
            options={HARVEST_SITES.map((id) => ({
              value: String(id),
              label: <span data-site={id}>{SITE_NAMES[id]}</span>,
            }))}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 ml-auto pointer-events-auto max-sm:[&_button]:min-h-12">
          <GlassButton
            id="calibToggle"
            size="md"
            material="tinted"
            icon={<Compass />}
            aria-label={showCalib ? '隐藏坐标对齐点' : '显示坐标对齐点'}
            onClick={() => setShowCalib((v) => !v)}
            title="调试用：显示地图坐标对齐参考点"
            className={`w-10 max-sm:w-12 !px-0 ${showCalib
              ? 'bg-[var(--lg-amber)] text-white'
              : 'bg-[var(--lg-surface-elevated)] text-[var(--lg-ink)]'
            }`}
          />

          {highlighted.length > 0 && (
            <button
              type="button"
              id="hi"
              onClick={() => setDrawerOpen(true)}
              className="bg-[var(--lg-surface-elevated)] border border-[var(--lg-hair)] rounded-full px-3 h-10 text-xs! font-semibold! text-[var(--lg-ink)] flex items-center gap-1 whitespace-nowrap tabular-nums lg-interactive cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              {smart ? '智能高亮' : '高亮'} {highlighted.length} 项
            </button>
          )}

          <GlassButton
            id="drawerToggleBtn"
            aria-expanded={drawerOpen}
            size="md"
            material="tinted"
            icon={<Filter />}
            iconPosition="start"
            onClick={() => setDrawerOpen((v) => !v)}
            className={
              drawerOpen
                ? 'bg-[var(--lg-accent)] text-[var(--lg-on-accent)]'
                : 'bg-[var(--lg-surface-elevated)] text-[var(--lg-ink)]'
            }
          >
            {isNarrow ? '筛选' : '筛选面板'}
          </GlassButton>
        </div>
      </div>

      <div
        data-map-zoom="true"
        className={`absolute map-zoom-controls left-3 sm:left-5 z-10 transition-opacity duration-150 ${
          isNarrow && inspectedPoint ? 'opacity-0 pointer-events-none' : ''
        }`}
      >
        <GlassButtonGroup
          aria-label="地图缩放控制"
          size="md"
          className="bg-[var(--lg-surface-elevated)] text-[var(--lg-ink)]"
        >
          <GlassButtonGroupItem onClick={() => zoomAt(1.25)} aria-label="放大地图" className="px-0">
            <Plus />
          </GlassButtonGroupItem>
          <GlassButtonGroupItem onClick={() => zoomAt(1 / 1.25)} aria-label="缩小地图" className="px-0">
            <Minus />
          </GlassButtonGroupItem>
          <GlassButtonGroupSeparator />
          <GlassButtonGroupItem onClick={resetCamera} aria-label="重置视野" title="重置视野" className="px-0">
            <RotateCcw />
          </GlassButtonGroupItem>
        </GlassButtonGroup>
      </div>

      {drawerOpen && (
        <aside
          aria-label="材料筛选与站点统计"
          className="lg-card-elevated lg-drawer-enter absolute z-20 left-3 right-3 map-filter-drawer md:left-auto md:right-5 md:top-[var(--map-drawer-top,8.25rem)] md:bottom-5 md:w-80 rounded-3xl p-4 flex flex-col overflow-hidden text-[var(--lg-ink)]"
        >
          <div className="flex items-center justify-between shrink-0">
            <div>
              <h2 className="text-base font-semibold leading-tight tracking-tight">{SITE_NAMES[site]}</h2>
              <p className="text-[11px] text-[var(--lg-titanium)] mt-0.5">点选材料即可在地图高亮点位</p>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="收起筛选面板"
              className="w-11 h-11 -mr-2 -mt-2 flex items-center justify-center rounded-full cursor-pointer shrink-0 group"
            >
              <span className="w-7 h-7 rounded-full flex items-center justify-center bg-[var(--lg-tile)] group-hover:bg-[var(--lg-tile-hover)] text-[var(--lg-titanium)] group-hover:text-[var(--lg-ink)] lg-interactive">
                <X className="w-3.5 h-3.5" />
              </span>
            </button>
          </div>

          <div className="min-h-0 overflow-y-auto overscroll-contain px-1 -mx-1">
            {plan && <GateSuggestions plan={plan} site={site} />}
            <div className="flex items-center gap-2 mb-2.5 [&>div]:min-w-0">
              <SearchPillInput
                id="materialSearch"
                value={matSearch}
                onChange={setMatSearch}
                placeholder={region === 'jp' ? '搜索材料（支持中日文）…' : '搜索材料名称…'}
                ariaLabel="搜索材料"
                className="h-10 max-sm:min-h-12 pl-8 pr-3 text-sm! lg-tile placeholder:!text-[var(--lg-titanium)] border border-transparent focus:bg-[var(--lg-surface)] focus:border-[var(--lg-accent)] transition"
                iconClassName="w-3.5 h-3.5 left-3"
              />
              <button
                type="button"
                id="clearHighlights"
                onClick={() => setSiteManual(site, [])}
                title="取消地图上的材料高亮"
                aria-label="取消高亮"
                className="lg-btn-secondary lg-interactive rounded-full text-xs! font-semibold! whitespace-nowrap cursor-pointer inline-flex items-center justify-center gap-1.5 shrink-0 h-10 max-sm:min-h-12 px-3"
              >
                取消高亮
              </button>
            </div>

            <div id="matList" className="space-y-1">
              {filteredMaterials.length === 0 ? (
                <div className="text-center py-6 px-3 text-xs text-[var(--lg-titanium)] lg-tile rounded-2xl space-y-2.5">
                  {mysekai ? (
                    <div>没有匹配的材料</div>
                  ) : (
                    <>
                      <div className="font-semibold text-[var(--lg-ink)]">尚未导入烤森数据</div>
                      <div>完成服务器同步或导入本地数据文件后，即可在此高亮查找采集点</div>
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={openOnboarding}
                          className="lg-btn-primary lg-interactive rounded-full text-sm! font-semibold! cursor-pointer inline-flex items-center justify-center gap-1.5 min-h-9 max-sm:min-h-10 px-3"
                        >
                          打开新手引导
                        </button>
                        <button
                          type="button"
                          onClick={() => setNavTab('sync')}
                          className="lg-btn-secondary lg-interactive rounded-full text-sm! font-semibold! cursor-pointer inline-flex items-center justify-center gap-1.5 min-h-9 max-sm:min-h-10 px-3"
                        >
                          前往同步页
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                filteredMaterials.map((m) => {
                  const selected = selectedMatSet.has(m.key);
                  return (
                    <button
                      key={m.key}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleMaterial(m.key)}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 max-sm:min-h-12 rounded-xl text-left text-xs transition cursor-pointer ${
                        selected
                          ? 'bg-[var(--lg-accent-soft)] text-[var(--lg-accent-text)] ring-1 ring-[var(--lg-accent-ring)] font-semibold'
                          : 'bg-transparent text-[var(--lg-ink)] hover:bg-[var(--lg-tile)]'
                      }`}
                    >
                      {m.iconAssetbundleName ? (
                        <img
                          src={assetUrl(`icons/material/${m.iconAssetbundleName}.png`)}
                          alt=""
                          className={`w-7 h-7 rounded-lg object-contain shrink-0 ${
                            selected ? 'bg-white/90 p-0.5' : 'bg-[var(--lg-tile)]'
                          }`}
                        />
                      ) : (
                        <span
                          className="w-3.5 h-3.5 rounded-full shrink-0"
                          style={{ backgroundColor: colorForMaterial(m) }}
                        />
                      )}
                      <span className="flex-1 min-w-0">{m.name}</span>
                      {selected && <Check aria-hidden="true" className="size-4 shrink-0" />}
                      <span
                        className={`tabular-nums font-medium ${
                          selected ? '' : 'text-[var(--lg-titanium)]'
                        }`}
                      >
                        ×{m.totalQuantity}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            {!smart && highlighted.length > 0 && (
              <div className="mt-2.5 pt-2.5 border-t border-[var(--lg-hair)] space-y-1">
                {highlighted.map((k) => {
                  const m = summary.materialByKey.get(k);
                  if (!m) return null;
                  const pts = [...(summary.selectedPoints.get(k) ?? [])];
                  return (
                    <div key={k} className="text-[11px] text-[var(--lg-titanium)] tabular-nums">
                      <span className="font-semibold text-[var(--lg-ink)]">{m.name}</span> · {pts.length}{' '}
                      点位：{pts.slice(0, 4).join(' ')}
                      {pts.length > 4 ? '…' : ''}
                    </div>
                  );
                })}
              </div>
            )}
            <details className="mt-2 text-xs">
              <summary className="cursor-pointer py-3 font-semibold">本图统计 · {summary.fixturesCount} 个采集点</summary>
              <div className="grid grid-cols-2 gap-2 mb-3">
                {[
                  ['采集点总数', summary.fixturesCount],
                  ['材料种类', summary.uniqueResources],
                  ['掉落项总数', summary.dropsCount],
                  ['含掉落位置', summary.uniquePoints],
                ].map(([label, val]) => (
                  <div key={String(label)} className="lg-tile rounded-xl px-3 py-2">
                    <div className="text-xl font-semibold tabular-nums leading-tight">{val}</div>
                    <div className="text-[11px] text-[var(--lg-titanium)] mt-0.5">{label}</div>
                  </div>
                ))}
              </div>

              {Object.keys(summary.typeCounts).length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {Object.entries(summary.typeCounts).map(([t, count]) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] lg-tile text-[var(--lg-titanium)]"
                    >
                      <FixtureSvgIcon type={t} className="w-3.5 h-3.5 text-[var(--lg-ink)]" />
                      <span>{TYPE_CN[t] || '其他'}</span>
                      <strong className="text-[var(--lg-ink)] font-semibold tabular-nums">{count}</strong>
                    </span>
                  ))}
                </div>
              )}
            </details>
          </div>
        </aside>
      )}

      {inspectedPoint && (
        <dialog
          ref={inspectorRef}
          open
          aria-labelledby="mapInspectorTitle"
          aria-modal="false"
          className="tip m-0 w-auto border-0 lg-card-elevated lg-sheet-enter fixed z-40 map-inspector-tip left-3 right-3 sm:left-auto sm:right-5 sm:w-80 max-h-[60dvh] overflow-y-auto rounded-3xl p-4 text-[var(--lg-ink)]"
        >
          <div className="flex items-start justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl lg-tile text-[var(--lg-ink)] flex items-center justify-center shrink-0">
                <FixtureSvgIcon
                  type={
                    inspectedPoint.fixture ? getFixtureType(master, inspectedPoint.fixture) : 'other'
                  }
                  className="w-5 h-5"
                />
              </span>
              <div>
                <h3 id="mapInspectorTitle" className="text-base font-semibold leading-tight">
                  {inspectedPoint.fixture
                    ? (typeName ? `${typeName}采集点` : '采集点')
                    : '掉落点详情'}
                </h3>
                <div className="text-[11px] text-[var(--lg-titanium)] tabular-nums mt-0.5">
                  坐标 ({inspectedPoint.x}, {inspectedPoint.z})
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={closeInspector}
              aria-label="关闭详情"
              className="tip-close w-11 h-11 -mr-2 -mt-2 flex items-center justify-center rounded-full cursor-pointer shrink-0 group"
            >
              <span className="w-7 h-7 rounded-full flex items-center justify-center bg-[var(--lg-tile)] group-hover:bg-[var(--lg-tile-hover)] text-[var(--lg-titanium)] group-hover:text-[var(--lg-ink)] lg-interactive">
                <X className="w-3.5 h-3.5" />
              </span>
            </button>
          </div>

          {inspectedPoint.fixture?.userMysekaiSiteHarvestFixtureStatus && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium lg-tile text-[var(--lg-titanium)] mb-2">
              状态：
              {({
                spawned: '可采集',
                harvested: '已采集',
                destroyed: '已采集',
              } as Record<string, string>)[
                inspectedPoint.fixture.userMysekaiSiteHarvestFixtureStatus
              ] || '当前可见'}
            </div>
          )}

          <div className="space-y-1.5 mt-2 pt-2.5 border-t border-[var(--lg-hair)]">
            {inspectedDrops.length === 0 ? (
              <div className="text-xs text-[var(--lg-titanium)]">暂无可掉落材料</div>
            ) : (
              inspectedDrops.map((d) => (
                <div key={d.key} className="flex items-center justify-between gap-2 text-xs py-1">
                  <span className="flex items-center gap-2 min-w-0">
                    {d.icon && (
                      <img
                        src={assetUrl(`icons/material/${d.icon}.png`)}
                        alt=""
                        className="w-6 h-6 rounded-lg object-contain bg-[var(--lg-tile)] shrink-0"
                      />
                    )}
                    <span className="truncate font-medium">{d.name}</span>
                  </span>
                  <b className="tabular-nums font-semibold shrink-0 whitespace-nowrap">×{d.count}</b>
                </div>
              ))
            )}
          </div>
        </dialog>
      )}
    </div>
  );
}
