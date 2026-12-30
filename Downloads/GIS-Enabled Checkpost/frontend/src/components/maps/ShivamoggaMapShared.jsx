import L from 'leaflet';
import { GeoJSON, useMap } from 'react-leaflet';
import { Crosshair } from 'lucide-react';
import shivamoggaBoundary from '../../data/shivamoggaBoundary.json';

export const SHIVAMOGGA_CENTER = [13.9299, 75.5681];
export const SHIVAMOGGA_DEFAULT_ZOOM = 10;
export const SHIVAMOGGA_MIN_ZOOM = 9;
export const SHIVAMOGGA_MAX_BOUNDS = [
  [13.4, 74.6],
  [14.65, 76.0],
];

export const SHIVAMOGGA_GEOJSON_STYLE = {
  color: '#4E342E',
  weight: 3,
  fillColor: '#F5EFE6',
  fillOpacity: 0.15,
};

export const CHECKPOST_STATUS_META = {
  ACTIVE: {
    label: 'ACTIVE',
    color: '#166534',
    badgeClass: 'border-[#166534] bg-green-50 text-[#166534]',
  },
  INACTIVE: {
    label: 'INACTIVE',
    color: '#64748B',
    badgeClass: 'border-slate-500 bg-slate-100 text-slate-700',
  },
  ALERT: {
    label: 'ALERT / VIOLATION',
    color: '#B91C1C',
    badgeClass: 'border-[#B91C1C] bg-red-50 text-[#991B1B]',
  },
};

export const createCheckPostPinIcon = (code, color, isFocused = false) =>
  L.divIcon({
    className: 'ksp-rect-marker',
    html: `<div style="
      min-width:34px;
      height:26px;
      padding:0 5px;
      background:${color};
      color:#FFFFFF;
      border:${isFocused ? '3px solid #3E2723' : '2px solid #FFFFFF'};
      box-shadow:0 3px 10px rgba(62,39,35,0.45);
      display:flex;
      align-items:center;
      justify-content:center;
      font-family:monospace;
      font-size:11px;
      font-weight:800;
      letter-spacing:0.05em;
    ">${String(code || 'CP').slice(0, 4)}</div>`,
    iconSize: [34, 26],
    iconAnchor: [17, 13],
    popupAnchor: [0, -14],
  });

export function ShivamoggaBoundaryOverlay() {
  return <GeoJSON data={shivamoggaBoundary} style={() => SHIVAMOGGA_GEOJSON_STYLE} />;
}

export function ResetShivamoggaButton({ onReset }) {
  const map = useMap();

  const handleReset = (e) => {
    e.preventDefault();
    e.stopPropagation();
    map.setView(SHIVAMOGGA_CENTER, SHIVAMOGGA_DEFAULT_ZOOM, { animate: true });
    if (onReset) onReset();
  };

  return (
    <button
      type="button"
      onClick={handleReset}
      className="absolute right-2.5 top-2.5 z-[400] inline-flex min-h-[38px] items-center gap-1.5 rounded-sm border border-[#4E342E] bg-[#FFFDF9] px-3 py-1.5 text-[11px] font-bold text-[#3E2723] shadow-md transition-colors hover:bg-[#4E342E] hover:text-white"
      title="Reset map center to Shivamogga District"
    >
      <Crosshair className="h-3.5 w-3.5 shrink-0" />
      Reset to Shivamogga View
    </button>
  );
}
