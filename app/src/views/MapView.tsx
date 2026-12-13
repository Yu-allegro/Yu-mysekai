import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Filter,
  Minus,
  Plus,
  RotateCcw,
  Search,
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
import { useApp } from '../context/AppContext';
import { assetUrl } from '../lib/platform';
import { useIsNarrow } from '../lib/useIsNarrow';
import {
  BG_CAL,
  CALIB_MARKS,
  colorForMaterial,
  dropQuantity,
  getFixtureType,
  getMapForSite,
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

function FixtureSvgIcon({ type, className = 'w-4 h-4' }: { type: string; className?: string }) {
  const props = {
    className,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.9,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
  switch (type) {
    case 'wood':
      return (
        <svg {...props}>
          <path d="M12 3v18M6 9l6-6 6 6M4 14l8-8 8 8" />
          <path d="M6 21h12" />
        </svg>
      );
    case 'mineral':
      return (
        <svg {...props}>
          <path d="m12 3 7 5-3 11H8L5 8l7-5Z" />
          <path d="m5 8 7 5 7-5M12 13v6" />
        </svg>
      );
    case 'plant':
      return (
        <svg {...props}>
          <path d="M12 21V10" />
          <path d="M12 14C7 14 5 11 5 6c5 0 7 3 7 8ZM12 11c0-4 2-7 7-7 0 5-2 8-7 8" />
        </svg>
      );
    case 'birthday_plant':
      return (
        <svg {...props}>
          <circle cx="12" cy="9" r="2.5" />
          <path d="M12 6.5a2.5 2.5 0 1 1 2.2-3.7M14.5 9a2.5 2.5 0 1 1 1.7 4M12 11.5a2.5 2.5 0 1 1-4.3 1.2M9.5 9a2.5 2.5 0 1 1-1.7-4" />
          <path d="M12 12v9M9 18c1.5 0 3-1 3-2.5M15 18c-1.5 0-3-1-3-2.5" />
        </svg>
      );
    case 'toolbox':
      return (
        <svg {...props}>
          <path d="M4 9h16v10H4zM9 9V7h6v2M4 13h16M10 13h4" />
        </svg>
      );
    case 'treasure_box_transport':
    case 'treasure_box_fixed':
      return (
        <svg {...props}>
          <path d="M4 9h16v11H4zM3 6h18v3H3zM12 6v14" />
        </svg>
      );
    case 'driftage':
      return (
        <svg {...props}>
          <path d="M3 15c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2M5 18c2 0 2-2 4-2s2 2 4 2 2-2 4-2" />
        </svg>
      );
    case 'tone':
      return (
        <svg {...props}>
          <path d="M9 18V6l9-2v12" />
          <circle cx="6" cy="18" r="3" />
          <circle cx="15" cy="16" r="3" />
        </svg>
      );
    default:
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="7" />
          <path d="M12 8v4l2 2" />
        </svg>
      );
  }
}

export function MapView() {
  const { master, mysekai, openOnboarding, setNavTab } = useApp();
  const isNarrow = useIsNarrow();
  const [site, setSite] = useState<HarvestSiteId>(5);
  const [selectedMats, setSelectedMats] = useState<string[]>([]);
  const [matSearch, setMatSearch] = useState('');
  const [showCalib, setShowCalib] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 900 : true,
  );
  const [inspectedPoint, setInspectedPoint] = useState<{
    x: number;
    z: number;
    fixture?: HarvestFixtureNode;
  } | null>(null);

  const [background, setBackground] = useState<{ site: HarvestSiteId; w: number; h: number } | null>(null);
  const viewRef = useRef<HTMLDivElement | null>(null);
  const [tf, setTf] = useState({ scale: 1, fitScale: 1, tx: 0, ty: 0 });
  const tfRef = useRef(tf);
  tfRef.current = tf;

  const switchSite = useCallback((nextSite: HarvestSiteId) => {
    setSite(nextSite);
    setInspectedPoint(null);
  }, []);

  const siteMap = useMemo(() => getMapForSite(mysekai, site), [mysekai, site]);
  const fixtures = siteMap?.userMysekaiSiteHarvestFixtures || [];
  const fixturePositions = useMemo(
    () => new Set(fixtures.map(f => `${f.positionX},${f.positionZ}`)),
    [fixtures],
  );
  const drops = siteMap?.userMysekaiSiteHarvestResourceDrops || [];
  const summary = useMemo(
    () => summarizeSite(master, mysekai, site, selectedMats),
    [master, mysekai, site, selectedMats],
  );

  // World dimensions & coordinate mapper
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

  const resetCamera = useCallback(() => {
    const view = viewRef.current;
    if (!view) return;
    const vw = view.clientWidth || 900;
    const vh = view.clientHeight || 600;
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
    const onResize = () => resetCamera();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [resetCamera]);

  // Escape key closes inspector
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInspectedPoint(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Wheel zoom around cursor
  const handleWheel = useCallback((e: React.WheelEvent<HTMLDivElement>) => {
    const view = viewRef.current;
    if (!view) return;
    const rect = view.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const cur = tfRef.current;
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    const ns = Math.max(cur.fitScale * 0.5, Math.min(cur.fitScale * 8, cur.scale * factor));
    const ratio = ns / cur.scale;
    setTf({
      ...cur,
      scale: ns,
      tx: mx - (mx - cur.tx) * ratio,
      ty: my - (my - cur.ty) * ratio,
    });
  }, []);

  const zoomBy = useCallback((factor: number) => {
    const view = viewRef.current;
    if (!view) return;
    const cx = view.clientWidth / 2;
    const cy = view.clientHeight / 2;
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

  // Pointer pan + pinch-to-zoom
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
      setTf((prev) => ({
        ...prev,
        tx: g.tx + (pts[0].x - g.startX),
        ty: g.ty + (pts[0].y - g.startY),
      }));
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
    return summary.presentMaterials.filter((m) => !q || m.name.toLowerCase().includes(q));
  }, [summary.presentMaterials, matSearch]);

  const toggleMaterial = (key: string) => {
    setSelectedMats((prev) =>
      prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key],
    );
  };

  // Point inspector aggregated drops
  const inspectedDrops = useMemo(() => {
    if (!inspectedPoint) return [];
    const same = drops.filter(
      (d) => d.positionX === inspectedPoint.x && d.positionZ === inspectedPoint.z,
    );
    const agg = new Map<
      string,
      { name: string; count: number; icon?: string; key: string }
    >();
    for (const d of same) {
      const k = resourceKey(d);
      const m = summary.materialByKey.get(k);
      const cur = agg.get(k) || {
        key: k,
        name: m?.name || '未知材料',
        count: 0,
        icon: m?.iconAssetbundleName,
      };
      cur.count += dropQuantity(d);
      agg.set(k, cur);
    }
    return [...agg.values()];
  }, [drops, inspectedPoint, summary.materialByKey]);

  const fallbackTheme = SITE_THEME[site];

  return (
    <div className="relative h-full w-full overflow-hidden lg-air-bg">
      {/* Full-bleed Map Canvas */}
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
          style={{
            // Keep markers readable at fit zoom without scaling their map anchors.
            '--pin-size': `${Math.min(42, Math.max(isNarrow ? 24 : 29, 36 * tf.scale)) / tf.scale}px`,
            width: worldGeom.w,
            height: worldGeom.h,
            position: 'absolute',
            transformOrigin: '0 0',
            transform: `translate(${tf.tx}px, ${tf.ty}px) scale(${tf.scale})`,
          } as React.CSSProperties}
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
              style={{
                background: `linear-gradient(135deg, ${fallbackTheme.bg1}, ${fallbackTheme.bg2})`,
              }}
            />
          )}

          {/* Highlighted standalone drop nodes */}
          {Object.entries(summary.highDropsByPos).map(([posKey, info]) => {
            if (fixturePositions.has(posKey)) return null;
            const icn = info.mat?.iconAssetbundleName;
            return (
              <div
                key={`drop-${posKey}`}
                role="button"
                tabIndex={0}
                className="map-node drop high"
                aria-pressed={inspectedPoint?.x === info.x && inspectedPoint.z === info.z}
                style={{ left: worldGeom.mapX(info.x, info.z), top: worldGeom.mapY(info.x, info.z) }}
                aria-label={`${info.mat?.name || '材料'} ×${info.count}，坐标 ${info.x}，${info.z}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setInspectedPoint({ x: info.x, z: info.z });
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setInspectedPoint({ x: info.x, z: info.z });
                  }
                }}
              >
                {icn ? (
                  <img
                    src={assetUrl(`icons/material/${icn}.png`)}
                    alt=""
                    className="object-contain"
                  />
                ) : (
                  <span>{TYPE_EMOJI[info.mat?.mysekaiMaterialType || ''] || '✦'}</span>
                )}
                <span className="lbl">{info.mat?.name || '材料'}</span>
              </div>
            );
          })}

          {/* Harvest Fixture nodes */}
          {fixtures.map((f, idx) => {
            const posKey = `${f.positionX},${f.positionZ}`;
            const highInfo = summary.highDropsByPos[posKey];
            const isHigh = Boolean(highInfo);
            const fType = getFixtureType(master, f);
            const fName = TYPE_CN[fType] || '采集点';
            const highIcon = highInfo?.mat?.iconAssetbundleName;

            return (
              <div
                key={`fix-${f.positionX}-${f.positionZ}-${idx}`}
                role="button"
                tabIndex={0}
                className={`map-node fixture ${isHigh ? 'high' : ''}`}
                data-kind={fType}
                aria-pressed={inspectedPoint?.x === f.positionX && inspectedPoint.z === f.positionZ}
                style={{
                  left: worldGeom.mapX(f.positionX, f.positionZ),
                  top: worldGeom.mapY(f.positionX, f.positionZ),
                }}
                aria-label={`查看${fName}，坐标 ${f.positionX}，${f.positionZ} 的掉落材料${isHigh ? `，${highInfo.mat?.name || '所选材料'}等共 ${highInfo.count} 份` : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setInspectedPoint({ x: f.positionX, z: f.positionZ, fixture: f });
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setInspectedPoint({ x: f.positionX, z: f.positionZ, fixture: f });
                  }
                }}
              >
                {isHigh && highIcon ? (
                  <img
                    src={assetUrl(`icons/material/${highIcon}.png`)}
                    alt=""
                    className="object-contain"
                  />
                ) : (
                  <FixtureSvgIcon type={fType} className="w-5 h-5" />
                )}
                <span className="lbl">{highInfo?.mat?.name || fName}</span>
              </div>
            );
          })}

          {/* Calibration reference markers */}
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

      {/* Top Floating Site Switcher Capsule (sits neatly below floating header) */}
      <div className="absolute map-top-bar left-3 right-3 sm:left-5 sm:right-5 z-10 flex flex-wrap items-center gap-2 pointer-events-none">
        <div className="max-w-full pointer-events-auto">
          <GlassTabs
            aria-label="采集地图切换"
            size={isNarrow ? 'sm' : 'md'}
            value={String(site)}
            onValueChange={(next) => switchSite(Number(next) as HarvestSiteId)}
            className="bg-white/75 dark:bg-neutral-900/75 backdrop-blur-md shadow-sm"
            options={HARVEST_SITES.map((id) => ({
              value: String(id),
              label: <span data-site={id}>{SITE_NAMES[id]}</span>,
            }))}
          />
        </div>

        <div className="flex items-center gap-2 ml-auto pointer-events-auto">
          <GlassButton
            id="calibToggle"
            size="md"
            material="tinted"
            icon={<Compass />}
            iconPosition="start"
            onClick={() => setShowCalib((v) => !v)}
            title="调试用：显示地图坐标对齐参考点"
            className={
              showCalib
                ? 'bg-[var(--lg-amber)] text-white'
                : 'bg-white text-neutral-900 dark:bg-neutral-900 dark:text-white'
            }
          >
            {showCalib ? '隐藏对齐点' : '坐标对齐'}
          </GlassButton>

          {selectedMats.length > 0 && (
            <span
              id="hi"
              className="lg-glass rounded-full px-3.5 h-10 text-xs font-semibold text-[var(--lg-amber)] flex items-center gap-1 whitespace-nowrap tabular-nums"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              高亮 {selectedMats.length} 项
            </span>
          )}

          <GlassButton
            id="drawerToggleBtn"
            size="md"
            material="tinted"
            icon={<Filter />}
            iconPosition="start"
            onClick={() => setDrawerOpen((v) => !v)}
            className={
              drawerOpen
                ? 'bg-[var(--lg-accent)] text-[var(--lg-on-accent)]'
                : 'bg-white text-neutral-900 dark:bg-neutral-900 dark:text-white'
            }
          >
            筛选面板
          </GlassButton>
        </div>
      </div>

      {/* Zoom Controls (bottom-left Liquid Glass button group) */}
      <div
        data-map-zoom="true"
        className="absolute map-zoom-controls left-3 sm:left-5 z-10"
      >
        <GlassButtonGroup
          aria-label="地图缩放控制"
          size="md"
          className="bg-white text-neutral-900 dark:bg-neutral-900 dark:text-white"
        >
          <GlassButtonGroupItem onClick={() => zoomBy(1.25)} aria-label="放大地图" className="px-0">
            <Plus />
          </GlassButtonGroupItem>
          <GlassButtonGroupItem onClick={() => zoomBy(1 / 1.25)} aria-label="缩小地图" className="px-0">
            <Minus />
          </GlassButtonGroupItem>
          <GlassButtonGroupSeparator />
          <GlassButtonGroupItem onClick={resetCamera} aria-label="重置视野" title="重置视野" className="px-0">
            <RotateCcw />
          </GlassButtonGroupItem>
        </GlassButtonGroup>
      </div>

      {/* Elevated Content Layer: Material Filter Drawer */}
      {drawerOpen && (
        <aside
          aria-label="材料筛选与站点统计"
          className="lg-card-elevated absolute z-20 left-3 right-3 map-filter-drawer md:left-auto md:right-5 md:top-[8.25rem] md:bottom-5 md:w-80 rounded-3xl p-4 flex flex-col overflow-hidden text-[var(--lg-ink)]"
        >
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-base font-semibold leading-tight tracking-tight">
                {SITE_NAMES[site]}
              </h2>
              <p className="text-[11px] text-[var(--lg-titanium)] mt-0.5">
                点选材料即可在地图高亮点位
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="收起筛选面板"
              className="w-7 h-7 rounded-full flex items-center justify-center bg-[var(--lg-tile)] hover:bg-[var(--lg-tile-hover)] text-[var(--lg-titanium)] hover:text-[var(--lg-ink)] lg-interactive cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 mb-3">
            <div className="lg-tile rounded-[14px] px-3 py-2">
              <div className="text-lg font-semibold tabular-nums leading-tight">
                {summary.dropsCount}
              </div>
              <div className="text-[11px] text-[var(--lg-titanium)] mt-0.5">掉落项总数</div>
            </div>
            <div className="lg-tile rounded-[14px] px-3 py-2">
              <div className="text-lg font-semibold tabular-nums leading-tight">
                {summary.fixturesCount}
              </div>
              <div className="text-[11px] text-[var(--lg-titanium)] mt-0.5">采集点数量</div>
            </div>
            <div className="lg-tile rounded-[14px] px-3 py-2">
              <div className="text-lg font-semibold tabular-nums leading-tight">
                {summary.uniqueResources}
              </div>
              <div className="text-[11px] text-[var(--lg-titanium)] mt-0.5">材料种类</div>
            </div>
            <div className="lg-tile rounded-[14px] px-3 py-2">
              <div className="text-lg font-semibold tabular-nums leading-tight">
                {summary.uniquePoints}
              </div>
              <div className="text-[11px] text-[var(--lg-titanium)] mt-0.5">含掉落位置</div>
            </div>
          </div>

          {Object.keys(summary.typeCounts).length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-3">
              {Object.entries(summary.typeCounts).map(([t, count]) => (
                <span
                  key={t}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] lg-tile text-[var(--lg-titanium)]"
                >
                  <FixtureSvgIcon type={t} className="w-3 h-3 text-[var(--lg-ink)]" />
                  <span>{TYPE_CN[t] || t}</span>
                  <strong className="text-[var(--lg-ink)] font-semibold tabular-nums">
                    {count}
                  </strong>
                </span>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2 mb-2.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--lg-titanium-2)]" />
              <input
                id="materialSearch"
                type="search"
                value={matSearch}
                onChange={(e) => setMatSearch(e.target.value)}
                placeholder="搜索材料名称…"
                aria-label="搜索材料"
                className="w-full h-8 pl-8 pr-3 rounded-full text-xs lg-tile border border-transparent focus:bg-[var(--lg-surface)] focus:border-[var(--lg-hair)] outline-none transition"
              />
            </div>
            <GlassButton
              id="clearHighlights"
              size="sm"
              material="tinted"
              onClick={() => setSelectedMats([])}
              title="取消地图上的材料高亮"
              aria-label="取消高亮"
              className="bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-white"
            >
              取消高亮
            </GlassButton>
          </div>

          <div id="matList" className="flex-1 overflow-y-auto space-y-1 pr-1">
            {filteredMaterials.length === 0 ? (
              <div className="text-center py-6 px-3 text-xs text-[var(--lg-titanium)] lg-tile rounded-[16px] space-y-2.5">
                {mysekai ? (
                  <div>没有匹配的材料</div>
                ) : (
                  <>
                    <div className="font-semibold text-[var(--lg-ink)]">
                      尚未导入烤森数据
                    </div>
                    <div>完成服务器同步或导入本地数据文件后，即可在此高亮查找采集点</div>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <GlassButton
                        size="sm"
                        material="tinted"
                        onClick={openOnboarding}
                        className="bg-[var(--lg-accent)] text-[var(--lg-on-accent)]"
                      >
                        打开新手引导
                      </GlassButton>
                      <GlassButton
                        size="sm"
                        material="tinted"
                        onClick={() => setNavTab('sync')}
                        className="bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-white"
                      >
                        前往同步页
                      </GlassButton>
                    </div>
                  </>
                )}
              </div>
            ) : (
              filteredMaterials.map((m) => {
                const selected = selectedMats.includes(m.key);
                return (
                  <button
                    key={m.key}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleMaterial(m.key)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[14px] text-left text-xs transition cursor-pointer ${
                      selected
                        ? 'bg-[var(--lg-accent-soft)] text-[var(--lg-accent-text)] ring-1 ring-[var(--lg-accent-ring)] font-semibold'
                        : 'bg-transparent text-[var(--lg-ink)] hover:bg-[var(--lg-tile)]'
                    }`}
                  >
                    {m.iconAssetbundleName ? (
                      <img
                        src={assetUrl(`icons/material/${m.iconAssetbundleName}.png`)}
                        alt=""
                        className={`w-7 h-7 rounded-[9px] object-contain shrink-0 ${
                          selected ? 'bg-white/90 p-0.5' : 'bg-[var(--lg-tile)]'
                        }`}
                      />
                    ) : (
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: colorForMaterial(m) }}
                      />
                    )}
                    <span className="flex-1 truncate">{m.name}</span>
                    <span
                      className={`tabular-nums font-medium ${
                        selected ? 'opacity-90' : 'text-[var(--lg-titanium)]'
                      }`}
                    >
                      ×{m.totalQuantity}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {selectedMats.length > 0 && (
            <div className="mt-2.5 pt-2.5 border-t border-[var(--lg-hair)] max-h-24 overflow-y-auto space-y-1">
              {selectedMats.map((k) => {
                const m = summary.materialByKey.get(k);
                if (!m) return null;
                const pts = [...(summary.selectedPoints.get(k) ?? [])];
                return (
                  <div key={k} className="text-[11px] text-[var(--lg-titanium)] tabular-nums">
                    <span className="font-semibold text-[var(--lg-ink)]">{m.name}</span> ·{' '}
                    {pts.length} 点位：{pts.slice(0, 4).join(' ')}
                    {pts.length > 4 ? '…' : ''}
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      )}

      {/* Elevated Content Dialog: Point Inspector */}
      {inspectedPoint && (
        <section
          role="dialog"
          aria-label="采集点详情"
          className="tip lg-card-elevated fixed z-40 map-inspector-tip left-3 right-3 sm:left-auto sm:right-5 sm:w-80 max-h-[60dvh] overflow-y-auto rounded-3xl p-4 text-[var(--lg-ink)]"
        >
          <div className="flex items-start justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-[12px] lg-tile text-[var(--lg-ink)] flex items-center justify-center shrink-0">
                <FixtureSvgIcon
                  type={
                    inspectedPoint.fixture
                      ? getFixtureType(master, inspectedPoint.fixture)
                      : 'other'
                  }
                  className="w-5 h-5"
                />
              </span>
              <div>
                <h4 className="text-sm font-semibold leading-tight">
                  {inspectedPoint.fixture
                    ? `${TYPE_CN[getFixtureType(master, inspectedPoint.fixture)] || '采集点'}采集点`
                    : '掉落点详情'}
                </h4>
                <div className="text-[11px] text-[var(--lg-titanium)] tabular-nums mt-0.5">
                  坐标 ({inspectedPoint.x}, {inspectedPoint.z})
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setInspectedPoint(null)}
              aria-label="关闭详情"
              className="tip-close w-7 h-7 rounded-full flex items-center justify-center bg-[var(--lg-tile)] hover:bg-[var(--lg-tile-hover)] text-[var(--lg-titanium)] hover:text-[var(--lg-ink)] lg-interactive cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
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
                <div key={d.key} className="flex items-center justify-between text-xs py-1">
                  <span className="flex items-center gap-2 min-w-0">
                    {d.icon && (
                      <img
                        src={assetUrl(`icons/material/${d.icon}.png`)}
                        alt={d.name}
                        className="w-6 h-6 rounded-[8px] object-contain bg-[var(--lg-tile)] shrink-0"
                      />
                    )}
                    <span className="truncate font-medium">{d.name}</span>
                  </span>
                  <b className="tabular-nums font-semibold">×{d.count}</b>
                </div>
              ))
            )}
          </div>
        </section>
      )}
    </div>
  );
}
