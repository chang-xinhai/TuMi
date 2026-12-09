import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Layers, Crosshair, LocateFixed, Loader2 } from 'lucide-react';
import type { MapBasemap, PlatformId } from '../types';
import { gcj02ToWgs84, wgs84ToGcj02 } from '../utils/coords';

export interface MapMarkerItem {
  id: string;
  platform: PlatformId;
  lat: number; // GCJ-02
  lon: number; // GCJ-02
  label: string;
  price: number | null;
  priceLabel?: string;
  isCheapest?: boolean;
  sublabel?: string;
  probed: boolean;
}

export interface MapFocusTarget {
  lat: number; // GCJ-02
  lon: number; // GCJ-02
  key: string;
  zoom?: number;
  preserveZoom?: boolean;
  onlyIfNearEdge?: boolean;
}

interface BeijingMapProps {
  markers: MapMarkerItem[];
  origin: { lat: number; lon: number; name?: string; id?: string };
  radiusKm?: number | null;
  activeMarkerId?: string | null;
  hoveredMarkerId?: string | null;
  fitToMarkersKey?: string;
  panToOriginKey?: string;
  focusTarget?: MapFocusTarget | null;
  onSelectMarker?: (marker: MapMarkerItem) => void;
  onHoverMarker?: (markerId: string | null) => void;
  onMapClick?: (gcjLat: number, gcjLon: number) => void;
  onLocateMe?: () => void;
  locating?: boolean;
  hintText?: string;
  fullBleed?: boolean;
  controlsTopOffsetClass?: string;
  legendOffsetLeftClass?: string;
}

const AMAP_URL =
  'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=2&style=8&x={x}&y={y}&z={z}';
const CARTO_URL =
  'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png';

export function BeijingMap({
  markers,
  origin,
  radiusKm = null,
  activeMarkerId = null,
  hoveredMarkerId = null,
  fitToMarkersKey,
  panToOriginKey,
  focusTarget = null,
  onSelectMarker,
  onHoverMarker,
  onMapClick,
  onLocateMe,
  locating = false,
  hintText,
  fullBleed = false,
  controlsTopOffsetClass = 'top-3 right-3',
  legendOffsetLeftClass = 'left-3',
}: BeijingMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const markerEntriesRef = useRef<Map<string, { marker: L.Marker; item: MapMarkerItem }>>(new Map());
  const originLayerRef = useRef<L.LayerGroup | null>(null);
  const lastSelectTsRef = useRef<{ id: string; ts: number }>({ id: '', ts: 0 });
  const [basemap, setBasemap] = useState<MapBasemap>('amap');

  const onSelectRef = useRef(onSelectMarker);
  const onHoverRef = useRef(onHoverMarker);
  const onMapClickRef = useRef(onMapClick);
  const basemapRef = useRef(basemap);
  onSelectRef.current = onSelectMarker;
  onHoverRef.current = onHoverMarker;
  onMapClickRef.current = onMapClick;
  basemapRef.current = basemap;

  const toMapCoord = (lat: number, lon: number, bm: MapBasemap): [number, number] => {
    return bm === 'amap' ? [lat, lon] : gcj02ToWgs84(lat, lon);
  };

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [origin.lat, origin.lon],
      zoom: 10,
      minZoom: 5,
      maxZoom: 18,
      zoomControl: false,
      preferCanvas: true,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);
    markerLayerRef.current = L.layerGroup().addTo(map);
    originLayerRef.current = L.layerGroup().addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (!onMapClickRef.current) return;
      const { lat, lng } = e.latlng;
      const [gcjLat, gcjLon] =
        basemapRef.current === 'amap' ? [lat, lng] : wgs84ToGcj02(lat, lng);
      onMapClickRef.current(gcjLat, gcjLon);
    });

    mapRef.current = map;

    const ro = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const layer =
      basemap === 'amap'
        ? L.tileLayer(AMAP_URL, {
            subdomains: ['1', '2', '3', '4'],
            maxZoom: 18,
            attribution: '© 高德地图',
          })
        : L.tileLayer(CARTO_URL, {
            subdomains: ['a', 'b', 'c', 'd'],
            maxZoom: 19,
            attribution: '© OpenStreetMap · CARTO',
          });

    layer.addTo(map);
    tileLayerRef.current = layer;
  }, [basemap]);

  useEffect(() => {
    const group = originLayerRef.current;
    if (!group) return;
    group.clearLayers();

    const [lat, lon] = toMapCoord(origin.lat, origin.lon, basemap);

    if (radiusKm && radiusKm > 0 && radiusKm < 500) {
      L.circle([lat, lon], {
        radius: radiusKm * 1000,
        color: '#0071E3',
        weight: 1.5,
        dashArray: '5 6',
        fillColor: '#0071E3',
        fillOpacity: 0.06,
        interactive: false,
      }).addTo(group);
    }

    const originIcon = L.divIcon({
      className: 'radar-marker-wrapper',
      html: `<div class="radar-origin-pin" title="出发点：${origin.name || '已选位置'}"></div>`,
      iconSize: [0, 0],
    });

    L.marker([lat, lon], { icon: originIcon, zIndexOffset: 900, interactive: false }).addTo(group);
  }, [origin.lat, origin.lon, origin.name, radiusKm, basemap]);

  const activeMarkerIdRef = useRef(activeMarkerId);
  const hoveredMarkerIdRef = useRef(hoveredMarkerId);
  activeMarkerIdRef.current = activeMarkerId;
  hoveredMarkerIdRef.current = hoveredMarkerId;

  // Effect A: Create/sync markers ONLY when markers list or basemap changes.
  // NEVER destroy markers on hover/active changes (destroying DOM nodes mid-click drops clicks in Safari!).
  useEffect(() => {
    const group = markerLayerRef.current;
    if (!group) return;
    group.clearLayers();
    markerEntriesRef.current.clear();

    const fireSelect = (item: MapMarkerItem) => {
      const now = Date.now();
      if (lastSelectTsRef.current.id === item.id && now - lastSelectTsRef.current.ts < 250) return;
      lastSelectTsRef.current = { id: item.id, ts: now };
      onSelectRef.current?.(item);
    };

    const calcZIndex = (item: MapMarkerItem, isActive: boolean, isHovered: boolean) => {
      if (isActive) return item.probed ? 1250 : 1100;
      if (isHovered) return item.probed ? 1000 : 800;
      if (item.probed && item.isCheapest) return 500;
      return item.probed ? 200 : 50;
    };

    for (const item of markers) {
      const [lat, lon] = toMapCoord(item.lat, item.lon, basemap);
      const isActive = item.id === activeMarkerIdRef.current;
      const isHovered = item.id === hoveredMarkerIdRef.current;

      let html: string;
      const zIndex = calcZIndex(item, isActive, isHovered);

      if (item.probed && item.price !== null) {
        const pillClasses = [
          'radar-price-pill',
          item.platform === 'ehi' ? 'platform-ehi' : 'platform-zuche',
          item.isCheapest ? 'is-cheapest' : '',
          isHovered ? 'is-hovered' : '',
          isActive ? 'is-active' : '',
        ]
          .filter(Boolean)
          .join(' ');
        const text = item.priceLabel || `¥${item.price}`;
        html = `<div class="${pillClasses}" title="${item.label}"><span class="dot"></span><span>${text}</span></div>`;
      } else {
        const unprobedClasses = [
          'radar-price-pill',
          'is-unprobed',
          isHovered ? 'is-hovered' : '',
          isActive ? 'is-active' : '',
        ]
          .filter(Boolean)
          .join(' ');
        html = `<div class="${unprobedClasses}" title="${item.label}">•</div>`;
      }

      const icon = L.divIcon({
        className: 'radar-marker-wrapper',
        html,
        iconSize: [0, 0],
      });

      const marker = L.marker([lat, lon], { icon, zIndexOffset: zIndex });
      marker.addTo(group);

      // Instant, zero-drop interaction directly on the pill element:
      // 1. Stop mousedown/pointerdown from entering Leaflet's map-drag state (which swallows 1-3px trackpad clicks!).
      // 2. Fire selection immediately on primary pointerdown (0ms latency, 100% single-click success in Safari/Chrome).
      // 3. Handle map-pin hover z-index purely in DOM without triggering expensive full-drawer React re-renders!
      const el = marker.getElement();
      const pill = el?.querySelector('.radar-price-pill') as HTMLElement | null;
      if (el) {
        L.DomEvent.disableClickPropagation(el);
      }
      if (pill) {
        pill.addEventListener('pointerdown', (ev) => {
          if (ev.button !== 0) return;
          ev.stopPropagation();
          fireSelect(item);
        });
        pill.addEventListener('mousedown', (ev) => {
          if (ev.button !== 0) return;
          ev.stopPropagation();
        });
        pill.addEventListener('click', (ev) => {
          ev.stopPropagation();
          fireSelect(item);
        });
        pill.addEventListener('pointerenter', () => {
          const active = item.id === activeMarkerIdRef.current;
          if (!active) {
            pill.classList.add('is-hovered');
            marker.setZIndexOffset(calcZIndex(item, false, true));
          }
        });
        pill.addEventListener('pointerleave', () => {
          const active = item.id === activeMarkerIdRef.current;
          const externalHover = item.id === hoveredMarkerIdRef.current;
          pill.classList.toggle('is-hovered', externalHover && !active);
          marker.setZIndexOffset(calcZIndex(item, active, externalHover));
        });
      }

      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        fireSelect(item);
      });

      markerEntriesRef.current.set(item.id, { marker, item });
    }
  }, [markers, basemap]);

  // Effect B: Fast in-place highlight & z-index update without recreating marker DOM nodes!
  useEffect(() => {
    for (const [id, { marker, item }] of markerEntriesRef.current.entries()) {
      const isActive = id === activeMarkerId;
      const isHovered = id === hoveredMarkerId;
      const pill = marker.getElement()?.querySelector('.radar-price-pill');
      if (pill) {
        pill.classList.toggle('is-active', isActive);
        pill.classList.toggle('is-hovered', isHovered && !isActive);
      }
      let zIndex = item.probed ? 200 : 50;
      if (item.probed && item.isCheapest) zIndex = 500;
      if (isHovered) zIndex = item.probed ? 1000 : 800;
      if (isActive) zIndex = item.probed ? 1250 : 1100;
      marker.setZIndexOffset(zIndex);
    }
  }, [activeMarkerId, hoveredMarkerId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !fitToMarkersKey) return;
    const probed = markers.filter((m) => m.probed);
    const list = probed.length ? probed : markers;
    if (!list.length) return;

    const coords = list.map((m) => toMapCoord(m.lat, m.lon, basemap));
    const bounds = L.latLngBounds(coords);
    map.fitBounds(bounds, {
      paddingTopLeft: fullBleed ? [440, 100] : [46, 46],
      paddingBottomRight: [46, 46],
      maxZoom: 12,
      animate: true,
    });
  }, [fitToMarkersKey]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !panToOriginKey) return;
    const [lat, lon] = toMapCoord(origin.lat, origin.lon, basemap);
    map.flyTo([lat, lon], Math.max(map.getZoom(), 11), { duration: 0.55, easeLinearity: 0.25 });
  }, [panToOriginKey]);

  // Silky bidirectional card <-> pin focus animation
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusTarget) return;
    const [lat, lon] = toMapCoord(focusTarget.lat, focusTarget.lon, basemap);
    const currentZoom = map.getZoom();
    const targetZoom = focusTarget.preserveZoom
      ? currentZoom
      : (focusTarget.zoom ?? 9);

    // When clicking a pin that is already comfortably visible inside the map canvas,
    // keep the map completely steady so browsing multiple pins feels effortless!
    if (focusTarget.onlyIfNearEdge) {
      const bounds = map.getBounds();
      const innerBounds = bounds.pad(-0.14);
      if (innerBounds.contains([lat, lon])) return;
    }

    if (fullBleed) {
      // Account for the 400px left frosted sidebar so the pin lands squarely in the visible map canvas
      const projected = map.project([lat, lon], targetZoom);
      const offsetPoint = L.point(projected.x - 190, projected.y);
      const adjusted = map.unproject(offsetPoint, targetZoom);
      if (focusTarget.preserveZoom) {
        map.panTo(adjusted, { animate: true, duration: 0.4 });
      } else {
        map.flyTo(adjusted, targetZoom, { duration: 0.5, easeLinearity: 0.25 });
      }
    } else if (focusTarget.preserveZoom) {
      map.panTo([lat, lon], { animate: true, duration: 0.4 });
    } else {
      map.flyTo([lat, lon], targetZoom, { duration: 0.5, easeLinearity: 0.25 });
    }
  }, [focusTarget?.key]);

  const handleRecenter = () => {
    const map = mapRef.current;
    if (!map) return;
    const [lat, lon] = toMapCoord(origin.lat, origin.lon, basemap);
    map.setView([lat, lon], 11, { animate: true });
  };

  return (
    <div
      className={`relative isolate z-0 h-full w-full overflow-hidden bg-[#E5E9F0] ${
        fullBleed ? '' : 'rounded-[22px] ring-1 ring-black/[0.06]'
      }`}
    >
      <div ref={containerRef} className="h-full w-full" />

      {/* Top-right floating Dual-Theme map controls */}
      <div
        className={`pointer-events-none absolute z-[450] flex items-center gap-2 ${controlsTopOffsetClass}`}
      >
        <div className="gt-theme-glass pointer-events-auto inline-flex items-center rounded-full p-1">
          <button
            type="button"
            onClick={() => setBasemap('amap')}
            className={`apple-press inline-flex items-center gap-1 rounded-full px-3 py-1 text-[12px] font-medium transition ${
              basemap === 'amap'
                ? 'bg-[var(--ivory)] text-[var(--canvas)]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            <Layers className="h-3 w-3" />
            高德中文
          </button>
          <button
            type="button"
            onClick={() => setBasemap('carto')}
            className={`apple-press rounded-full px-3 py-1 text-[12px] font-medium transition ${
              basemap === 'carto'
                ? 'bg-[var(--ivory)] text-[var(--canvas)]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            极简浅色
          </button>
        </div>

        {onLocateMe && (
          <button
            type="button"
            disabled={locating}
            onClick={onLocateMe}
            title="智能定位我的位置"
            className="apple-press gt-theme-glass pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full text-[var(--champagne-ink)] disabled:opacity-60"
          >
            {locating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LocateFixed className="h-4 w-4" />
            )}
          </button>
        )}

        <button
          type="button"
          onClick={handleRecenter}
          title="回到当前出发点"
          className="apple-press gt-theme-glass pointer-events-auto flex h-9 w-9 items-center justify-center rounded-full text-[var(--ink)]"
        >
          <Crosshair className="h-4 w-4" />
        </button>
      </div>

      {/* Bottom-left Legend */}
      <div
        className={`pointer-events-none absolute bottom-3 z-[450] flex flex-col gap-1.5 ${legendOffsetLeftClass}`}
      >
        <div className="gt-theme-glass pointer-events-auto inline-flex items-center gap-3 self-start rounded-full px-3.5 py-1.5 text-[11px] font-medium text-[var(--ink)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#C27B24]" />
            神州
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#4E84A8]" />
            一嗨
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#C8AD82]" />
            最低/出发点
          </span>
        </div>
        {hintText && (
          <div className="gt-theme-glass pointer-events-auto self-start rounded-full px-3.5 py-1 text-[11px] text-[var(--ink-secondary)]">
            {hintText}
          </div>
        )}
      </div>
    </div>
  );
}
