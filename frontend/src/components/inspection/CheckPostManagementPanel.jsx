import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Map,
  Table2,
  MapPin,
  Plus,
  RefreshCw,
  Edit3,
  Power,
  Users,
  X,
  Save,
  Trash2,
  Loader2,
  Search,
  AlertTriangle,
  Crosshair,
  Shield,
} from 'lucide-react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import toast from 'react-hot-toast';
import {
  SHIVAMOGGA_CENTER,
  SHIVAMOGGA_DEFAULT_ZOOM,
  SHIVAMOGGA_MIN_ZOOM,
  SHIVAMOGGA_MAX_BOUNDS,
  CHECKPOST_STATUS_META as STATUS_META,
  createCheckPostPinIcon as createRectPinIcon,
  ShivamoggaBoundaryOverlay,
  ResetShivamoggaButton,
} from '../maps/ShivamoggaMapShared';
import { inspectionApi } from '../../services/inspectionApi';
import { extractApiError } from '../../utils/formatters';

const SHIFT_OPTIONS = ['GENERAL', 'MORNING', 'EVENING', 'NIGHT'];

const STATUS_FILTER_OPTIONS = [
  { key: 'ALL', label: 'All' },
  { key: 'ACTIVE', label: 'Active' },
  { key: 'INACTIVE', label: 'Inactive' },
  { key: 'ALERT', label: 'Alert' },
];

const DEFAULT_POLICE_STATIONS = {
  BH: 'Bhadravati Rural PS',
  SG: 'Sagar Town PS',
  TB: 'Thirthahalli PS',
  CB: 'Shivamogga Traffic West PS',
  HC: 'Honnali Rural PS',
  SR: 'Shikaripura Town PS',
};

const parseLocationAndStation = (locationDescription = '', code = '') => {
  const raw = String(locationDescription || '').trim();
  const match = raw.match(/^PS:\s*([^|]+?)\s*\|\s*(.*)$/i);
  if (match) {
    return {
      policeStation: match[1].trim(),
      description: match[2].trim(),
    };
  }
  return {
    policeStation: DEFAULT_POLICE_STATIONS[code] || 'District Police Jurisdiction',
    description: raw,
  };
};

const composeLocationDescription = (policeStation = '', description = '') => {
  const ps = policeStation.trim();
  const desc = description.trim();
  if (ps && desc) return `PS: ${ps} | ${desc}`;
  if (ps) return `PS: ${ps} | Check post monitoring location`;
  return desc;
};

const getEffectiveStatus = (cp) => {
  if (cp.operationalStatus === 'INACTIVE' || cp.operationalStatus === 'TEMPORARILY_CLOSED') {
    return 'INACTIVE';
  }
  if ((cp.pendingViolations || 0) > 0) {
    return 'ALERT';
  }
  return 'ACTIVE';
};

const createMiniPinIcon = () =>
  L.divIcon({
    className: 'ksp-mini-pin',
    html: `<div style="
      width:22px;
      height:22px;
      background:#4E342E;
      color:#FFF;
      border:2px solid #FFF;
      box-shadow:0 2px 8px rgba(0,0,0,0.4);
      display:flex;
      align-items:center;
      justify-content:center;
      font-size:11px;
      font-weight:800;
    ">+</div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });

function MapViewportController({ focusCheckPost }) {
  const map = useMap();

  useEffect(() => {
    if (focusCheckPost) {
      map.flyTo([focusCheckPost.latitude, focusCheckPost.longitude], 12, { duration: 0.5 });
    }
  }, [map, focusCheckPost]);

  return null;
}

function CoordinatePickerEvents({ onPick }) {
  useMapEvents({
    click(e) {
      onPick(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5)));
    },
  });
  return null;
}

function MiniMapCenterSync({ lat, lng }) {
  const map = useMap();
  useEffect(() => {
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      map.panTo([lat, lng], { animate: true, duration: 0.3 });
    }
  }, [map, lat, lng]);
  return null;
}

const createEmptyForm = (defaultDistrictId = '') => ({
  checkPostCode: '',
  name: '',
  districtId: defaultDistrictId,
  policeStation: '',
  locationDescription: '',
  latitude: '13.9299',
  longitude: '75.5681',
  operationalStatus: 'ACTIVE',
});

export default function CheckPostManagementPanel({ canManage = false }) {
  const [subTab, setSubTab] = useState('map'); // 'map' | 'manage'
  const [checkPosts, setCheckPosts] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [availableOfficers, setAvailableOfficers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [districtFilter, setDistrictFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Map focus state
  const [focusCheckPostId, setFocusCheckPostId] = useState('');
  const markerRefs = useRef({});

  // Register / Edit form state
  const [showForm, setShowForm] = useState(false);
  const [editingPost, setEditingPost] = useState(null);
  const [form, setForm] = useState(() => createEmptyForm(''));
  const [savingForm, setSavingForm] = useState(false);
  const [togglingId, setTogglingId] = useState(null);

  // Officer assignment drawer state
  const [assigningPost, setAssigningPost] = useState(null);
  const [selectedOfficerId, setSelectedOfficerId] = useState('');
  const [shiftLabel, setShiftLabel] = useState('GENERAL');
  const [assignRemarks, setAssignRemarks] = useState('');
  const [assignBusy, setAssignBusy] = useState(false);
  const [removingAssignmentId, setRemovingAssignmentId] = useState(null);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [cpList, distList, officersList] = await Promise.all([
        inspectionApi.listCheckPosts(),
        inspectionApi.listDistricts(),
        canManage
          ? inspectionApi
              .listUsers({ role: 'CHECK_POST_OFFICER', isActive: true, limit: 100 })
              .catch(() => [])
          : Promise.resolve([]),
      ]);
      setCheckPosts(cpList);
      setDistricts(distList);
      setAvailableOfficers(officersList);

      setAssigningPost((prev) => {
        if (!prev) return null;
        return cpList.find((c) => c.id === prev.id) || null;
      });
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to load check posts.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [canManage]);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const enrichedPosts = useMemo(
    () =>
      checkPosts.map((cp) => {
        const parsed = parseLocationAndStation(cp.locationDescription, cp.checkPostCode);
        return {
          ...cp,
          policeStation: parsed.policeStation,
          cleanDescription: parsed.description,
          effectiveStatus: getEffectiveStatus(cp),
        };
      }),
    [checkPosts]
  );

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedPosts.filter((cp) => {
      if (districtFilter && cp.districtId !== districtFilter) return false;
      if (statusFilter !== 'ALL' && cp.effectiveStatus !== statusFilter) return false;
      if (q) {
        const hay = `${cp.checkPostCode} ${cp.name} ${cp.policeStation} ${cp.cleanDescription} ${
          cp.district?.name || ''
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enrichedPosts, districtFilter, statusFilter, searchQuery]);

  const statusCounts = useMemo(() => {
    const counts = { total: enrichedPosts.length, ACTIVE: 0, INACTIVE: 0, ALERT: 0 };
    enrichedPosts.forEach((cp) => {
      counts[cp.effectiveStatus] = (counts[cp.effectiveStatus] || 0) + 1;
    });
    return counts;
  }, [enrichedPosts]);

  // Connecting route corridors radiating from CB (Shivamogga City Bypass) hub
  const routeLines = useMemo(() => {
    const hub = enrichedPosts.find((p) => p.checkPostCode === 'CB');
    if (!hub) return [];
    return enrichedPosts
      .filter((p) => p.id !== hub.id)
      .map((p) => ({
        id: `${hub.checkPostCode}-${p.checkPostCode}`,
        positions: [
          [hub.latitude, hub.longitude],
          [p.latitude, p.longitude],
        ],
      }));
  }, [enrichedPosts]);

  const focusCheckPost = useMemo(
    () => filteredPosts.find((p) => p.id === focusCheckPostId) || null,
    [filteredPosts, focusCheckPostId]
  );

  useEffect(() => {
    if (subTab === 'map' && focusCheckPostId && markerRefs.current[focusCheckPostId]) {
      const timer = setTimeout(() => {
        markerRefs.current[focusCheckPostId]?.openPopup();
      }, 450);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [subTab, focusCheckPostId]);

  const openRegisterForm = () => {
    setEditingPost(null);
    setForm(createEmptyForm(districts[0]?.id || ''));
    setShowForm(true);
    setSubTab('manage');
  };

  const openEditForm = (cp) => {
    const parsed = parseLocationAndStation(cp.locationDescription, cp.checkPostCode);
    setEditingPost(cp);
    setForm({
      checkPostCode: cp.checkPostCode,
      name: cp.name,
      districtId: cp.districtId,
      policeStation: parsed.policeStation,
      locationDescription: parsed.description,
      latitude: String(cp.latitude),
      longitude: String(cp.longitude),
      operationalStatus:
        cp.operationalStatus === 'INACTIVE' || cp.operationalStatus === 'TEMPORARILY_CLOSED'
          ? 'INACTIVE'
          : 'ACTIVE',
    });
    setShowForm(true);
    setSubTab('manage');
  };

  const handleSaveForm = async (e) => {
    e.preventDefault();
    const code = form.checkPostCode.trim().toUpperCase();
    const lat = Number.parseFloat(form.latitude);
    const lng = Number.parseFloat(form.longitude);

    if (!editingPost && !/^[A-Z0-9-]{2,30}$/.test(code)) {
      toast.error('Enter a valid 2+ letter uppercase Check Post Code (e.g., BH, SG).');
      return;
    }
    if (!form.name.trim() || form.name.trim().length < 3) {
      toast.error('Enter a check post name (min 3 characters).');
      return;
    }
    if (!form.districtId) {
      toast.error('Please select a district.');
      return;
    }
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      toast.error('Enter a valid latitude (-90 to 90).');
      return;
    }
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      toast.error('Enter a valid longitude (-180 to 180).');
      return;
    }

    const combinedDesc = composeLocationDescription(form.policeStation, form.locationDescription);
    if (combinedDesc.length < 5) {
      toast.error('Provide a police station or location description (min 5 characters).');
      return;
    }

    setSavingForm(true);
    try {
      if (editingPost) {
        await inspectionApi.updateCheckPost(editingPost.id, {
          name: form.name.trim(),
          districtId: form.districtId,
          locationDescription: combinedDesc,
          latitude: lat,
          longitude: lng,
          operationalStatus: form.operationalStatus,
        });
        toast.success(`Updated check post ${editingPost.checkPostCode}. Audit trail logged.`);
      } else {
        await inspectionApi.createCheckPost({
          checkPostCode: code,
          name: form.name.trim(),
          districtId: form.districtId,
          locationDescription: combinedDesc,
          latitude: lat,
          longitude: lng,
          operationalStatus: form.operationalStatus,
        });
        toast.success(`Registered check post ${code}. Audit trail logged.`);
      }
      setShowForm(false);
      setEditingPost(null);
      loadData(true);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to save check post.'));
    } finally {
      setSavingForm(false);
    }
  };

  const handleToggleStatus = async (cp) => {
    const isCurrentlyActive = cp.operationalStatus === 'ACTIVE';
    const nextStatus = isCurrentlyActive ? 'INACTIVE' : 'ACTIVE';
    setTogglingId(cp.id);
    try {
      await inspectionApi.updateCheckPostStatus(cp.id, nextStatus);
      toast.success(`${cp.checkPostCode} marked ${nextStatus}.`);
      loadData(true);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update check post status.'));
    } finally {
      setTogglingId(null);
    }
  };

  const handleViewOnMap = (cp) => {
    setFocusCheckPostId(cp.id);
    setStatusFilter('ALL');
    setDistrictFilter('');
    setSubTab('map');
  };

  const handleAssignOfficer = async (e) => {
    e.preventDefault();
    if (!assigningPost || !selectedOfficerId) {
      toast.error('Select a Check Post Officer to assign.');
      return;
    }
    setAssignBusy(true);
    try {
      await inspectionApi.assignOfficerToCheckPost(assigningPost.id, {
        officerId: selectedOfficerId,
        shiftLabel,
        remarks: assignRemarks.trim() || undefined,
      });
      toast.success(`Officer assigned to ${assigningPost.checkPostCode}.`);
      setSelectedOfficerId('');
      setAssignRemarks('');
      await loadData(true);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to assign officer.'));
    } finally {
      setAssignBusy(false);
    }
  };

  const handleRemoveAssignment = async (assignmentId) => {
    if (!assigningPost) return;
    setRemovingAssignmentId(assignmentId);
    try {
      await inspectionApi.removeOfficerAssignment(assigningPost.id, assignmentId);
      toast.success('Officer assignment removed.');
      await loadData(true);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to remove officer assignment.'));
    } finally {
      setRemovingAssignmentId(null);
    }
  };

  const parsedFormLat = Number.parseFloat(form.latitude);
  const parsedFormLng = Number.parseFloat(form.longitude);
  const miniMapCenter =
    Number.isFinite(parsedFormLat) && Number.isFinite(parsedFormLng)
      ? [parsedFormLat, parsedFormLng]
      : SHIVAMOGGA_CENTER;

  return (
    <div className="space-y-4">
      {/* Module 1 Sub-Tabs: GIS Map View & Check Post Management */}
      <div className="flex flex-col gap-3 rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="grid grid-cols-2 gap-1.5 sm:flex">
          <button
            type="button"
            onClick={() => setSubTab('map')}
            className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-sm border px-4 text-xs font-bold transition-colors ${
              subTab === 'map'
                ? 'border-[#4E342E] bg-[#4E342E] text-white'
                : 'border-[#D7C9BA] bg-white text-[#3E2723] hover:bg-[#EFE6D8]'
            }`}
          >
            <Map className="h-4 w-4" />
            GIS Map View
          </button>
          <button
            type="button"
            onClick={() => setSubTab('manage')}
            className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-sm border px-4 text-xs font-bold transition-colors ${
              subTab === 'manage'
                ? 'border-[#4E342E] bg-[#4E342E] text-white'
                : 'border-[#D7C9BA] bg-white text-[#3E2723] hover:bg-[#EFE6D8]'
            }`}
          >
            <Table2 className="h-4 w-4" />
            Check Post Management
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
          <span className="rounded-sm border border-[#C8B29A] bg-[#F5EFE6] px-2.5 py-1 text-[#3E2723]">
            Total: {statusCounts.total}
          </span>
          <span className="rounded-sm border border-[#166534] bg-green-50 px-2.5 py-1 text-[#166534]">
            Active: {statusCounts.ACTIVE}
          </span>
          <span className="rounded-sm border border-[#B91C1C] bg-red-50 px-2.5 py-1 text-[#991B1B]">
            Alert: {statusCounts.ALERT}
          </span>
          <span className="rounded-sm border border-slate-500 bg-slate-100 px-2.5 py-1 text-slate-700">
            Inactive: {statusCounts.INACTIVE}
          </span>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 py-16 text-xs font-bold text-[#5D4037]">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          Loading Shivamogga check posts &amp; GIS coordinates...
        </div>
      ) : null}

      {/* ===================== SUB-TAB 1: GIS MAP VIEW ===================== */}
      {!loading && subTab === 'map' && (
        <section className="space-y-4">
          {/* Map Filters Bar */}
          <div className="flex flex-col gap-3 rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-3.5 shadow-sm lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
              <select
                value={districtFilter}
                onChange={(e) => setDistrictFilter(e.target.value)}
                aria-label="Filter by District"
                className="min-h-[42px] rounded-sm border border-[#C8B29A] bg-white px-3 text-xs font-semibold text-[#3E2723] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]"
              >
                <option value="">All Districts</option>
                {districts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.code})
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-4 gap-1.5 sm:flex">
                {STATUS_FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      setFocusCheckPostId('');
                      setStatusFilter(opt.key);
                    }}
                    className={`min-h-[42px] rounded-sm border px-3 text-xs font-bold transition-colors ${
                      statusFilter === opt.key
                        ? 'border-[#4E342E] bg-[#4E342E] text-white'
                        : 'border-[#D7C9BA] bg-white text-[#3E2723] hover:bg-[#EFE6D8]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={refreshing}
                onClick={() => {
                  setFocusCheckPostId('');
                  loadData(true);
                }}
                className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-sm border border-[#5D4037] bg-white px-3.5 text-xs font-bold text-[#3E2723] hover:bg-[#EFE6D8] disabled:opacity-60 sm:flex-none"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                Refresh Map
              </button>
              {canManage && (
                <button
                  type="button"
                  onClick={openRegisterForm}
                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-sm bg-[#4E342E] px-3.5 text-xs font-bold text-white hover:bg-[#3E2723] sm:flex-none"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Register Post
                </button>
              )}
            </div>
          </div>

          {/* Interactive Leaflet Map Container */}
          <div className="overflow-hidden rounded-sm border border-[#D7C9BA] bg-[#FFFDF9] shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D7C9BA] bg-[#EFE6D8] px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2 font-bold text-[#3E2723]">
                <MapPin className="h-4 w-4 text-[#4E342E]" />
                Shivamogga District Election Check Posts (Illustrative Demo Coordinates)
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[10px] font-bold uppercase text-[#3E2723]">
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-2.5 w-2.5 bg-[#166534]" /> Active
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-2.5 w-2.5 bg-[#B91C1C]" /> Alert / Violation
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-2.5 w-2.5 bg-slate-500" /> Inactive
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-[#4E342E]" /> District / Routes
                </span>
              </div>
            </div>

            <div className="relative h-[460px] w-full sm:h-[520px]">
              <MapContainer
                center={SHIVAMOGGA_CENTER}
                zoom={SHIVAMOGGA_DEFAULT_ZOOM}
                minZoom={SHIVAMOGGA_MIN_ZOOM}
                maxBounds={SHIVAMOGGA_MAX_BOUNDS}
                maxBoundsViscosity={1.0}
                scrollWheelZoom
                className="h-full w-full"
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />

                {/* Shivamogga District Boundary GeoJSON Overlay */}
                <ShivamoggaBoundaryOverlay />

                {/* Top-Right Crisp Rectangular Reset View Control */}
                <ResetShivamoggaButton onReset={() => setFocusCheckPostId('')} />

                {/* Illustrative Connecting Route Corridors */}
                {routeLines.map((line) => (
                  <Polyline
                    key={line.id}
                    positions={line.positions}
                    pathOptions={{
                      color: '#5D4037',
                      weight: 2,
                      opacity: 0.45,
                      dashArray: '4,6',
                    }}
                  />
                ))}

                <MapViewportController focusCheckPost={focusCheckPost} />

                {filteredPosts.map((cp) => {
                  const meta = STATUS_META[cp.effectiveStatus] || STATUS_META.ACTIVE;
                  const officers = cp.assignments || [];
                  return (
                    <Marker
                      key={cp.id}
                      position={[cp.latitude, cp.longitude]}
                      icon={createRectPinIcon(
                        cp.checkPostCode,
                        meta.color,
                        cp.id === focusCheckPostId
                      )}
                      ref={(el) => {
                        if (el) markerRefs.current[cp.id] = el;
                      }}
                    >
                      <Popup minWidth={250} maxWidth={300}>
                        <div className="space-y-2 text-[#3E2723]">
                          <div className="flex items-start justify-between gap-2 border-b border-[#D7C9BA] pb-2">
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="rounded-sm bg-[#4E342E] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                                  {cp.checkPostCode}
                                </span>
                                <span className="font-mono text-[10px] text-[#6D4C41]">
                                  ID: {cp.id.slice(0, 8)}
                                </span>
                              </div>
                              <h4 className="mt-1 text-sm font-bold leading-tight text-[#3E2723]">
                                {cp.name}
                              </h4>
                            </div>
                            <span
                              className={`shrink-0 rounded-sm border px-1.5 py-0.5 text-[9px] font-bold uppercase ${meta.badgeClass}`}
                            >
                              {meta.label}
                            </span>
                          </div>

                          <p className="text-[11px] leading-snug text-[#5D4037]">
                            {cp.cleanDescription || cp.locationDescription}
                          </p>

                          <div className="grid grid-cols-1 gap-1 rounded-sm border border-[#D7C9BA] bg-[#F5EFE6] p-2 text-[10px]">
                            <p>
                              <strong>Coordinates:</strong>{' '}
                              <span className="font-mono">
                                {cp.latitude.toFixed(4)}, {cp.longitude.toFixed(4)}
                              </span>
                            </p>
                            <p>
                              <strong>Police Station:</strong> {cp.policeStation}
                            </p>
                            <p>
                              <strong>Officers on Duty ({officers.length}):</strong>{' '}
                              {officers.length > 0
                                ? officers
                                    .map((a) => `${a.officer.fullName} (${a.shiftLabel})`)
                                    .join(', ')
                                : 'Unassigned'}
                            </p>
                          </div>

                          <div className="grid grid-cols-2 gap-1.5 text-center text-[10px]">
                            <div className="rounded-sm border border-[#D7C9BA] bg-white p-1.5">
                              <p className="font-mono text-sm font-extrabold text-[#3E2723]">
                                {cp.todaysInspections ?? 0}
                              </p>
                              <p className="font-semibold uppercase text-[#6D4C41]">
                                Today&apos;s Checks
                              </p>
                            </div>
                            <div className="rounded-sm border border-[#D7C9BA] bg-white p-1.5">
                              <p
                                className={`font-mono text-sm font-extrabold ${
                                  (cp.pendingViolations || 0) > 0
                                    ? 'text-[#B91C1C]'
                                    : 'text-[#166534]'
                                }`}
                              >
                                {cp.pendingViolations ?? 0}
                              </p>
                              <p className="font-semibold uppercase text-[#6D4C41]">
                                Pending Alerts
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => openEditForm(cp)}
                            className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-sm bg-[#4E342E] px-3 text-[11px] font-bold text-white hover:bg-[#3E2723]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Manage Check Post
                          </button>
                        </div>
                      </Popup>
                    </Marker>
                  );
                })}
              </MapContainer>
            </div>
          </div>

          {/* Quick-Select Check Post Strip Below Map */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredPosts.map((cp) => {
              const meta = STATUS_META[cp.effectiveStatus] || STATUS_META.ACTIVE;
              return (
                <button
                  key={cp.id}
                  type="button"
                  onClick={() => setFocusCheckPostId(cp.id)}
                  className={`flex flex-col rounded-sm border bg-[#FFFDF9]/95 p-3 text-left shadow-sm transition-colors hover:bg-[#F5EFE6] ${
                    focusCheckPostId === cp.id
                      ? 'border-2 border-[#4E342E]'
                      : 'border-[#D7C9BA]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="rounded-sm px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-white"
                        style={{ backgroundColor: meta.color }}
                      >
                        {cp.checkPostCode}
                      </span>
                      <span className="text-xs font-bold text-[#3E2723]">{cp.name}</span>
                    </span>
                    <span
                      className={`rounded-sm border px-1.5 py-0.5 text-[9px] font-bold uppercase ${meta.badgeClass}`}
                    >
                      {cp.effectiveStatus}
                    </span>
                  </div>
                  <div className="mt-2 flex w-full items-center justify-between text-[10px] text-[#6D4C41]">
                    <span className="font-mono">
                      {cp.latitude.toFixed(4)}, {cp.longitude.toFixed(4)}
                    </span>
                    <span>
                      Today: <strong className="text-[#3E2723]">{cp.todaysInspections ?? 0}</strong>{' '}
                      · Officers: <strong className="text-[#3E2723]">{cp.assignments?.length || 0}</strong>
                    </span>
                  </div>
                </button>
              );
            })}
            {filteredPosts.length === 0 && (
              <div className="col-span-full rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-8 text-center text-xs text-[#6D4C41]">
                No check posts match the selected district/status filter.
              </div>
            )}
          </div>
        </section>
      )}

      {/* ===================== SUB-TAB 2: CHECK POST MANAGEMENT ===================== */}
      {!loading && subTab === 'manage' && (
        <section className="space-y-4">
          {/* Toolbar */}
          <div className="flex flex-col gap-3 rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-3.5 shadow-sm lg:flex-row lg:items-center lg:justify-between">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:flex lg:flex-1">
              <div className="relative lg:max-w-xs lg:flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6D4C41]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search code, name, police station..."
                  className="min-h-[42px] w-full rounded-sm border border-[#C8B29A] bg-white pl-9 pr-3 text-xs text-[#3E2723] placeholder-[#A1887F] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]"
                />
              </div>

              <select
                value={districtFilter}
                onChange={(e) => setDistrictFilter(e.target.value)}
                className="min-h-[42px] rounded-sm border border-[#C8B29A] bg-white px-3 text-xs font-semibold text-[#3E2723] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]"
              >
                <option value="">All Districts</option>
                {districts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="min-h-[42px] rounded-sm border border-[#C8B29A] bg-white px-3 text-xs font-semibold text-[#3E2723] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]"
              >
                {STATUS_FILTER_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    Status: {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={refreshing}
                onClick={() => loadData(true)}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-sm border border-[#5D4037] bg-white px-3 text-xs font-bold text-[#3E2723] hover:bg-[#EFE6D8]"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                Refresh
              </button>
              {canManage && (
                <button
                  type="button"
                  onClick={openRegisterForm}
                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-sm bg-[#4E342E] px-4 text-xs font-bold text-white shadow-sm hover:bg-[#3E2723] sm:flex-none"
                >
                  <Plus className="h-4 w-4" />
                  Register New Check Post
                </button>
              )}
            </div>
          </div>

          {!canManage && (
            <div className="flex items-start gap-2 rounded-sm border border-amber-400 bg-amber-50 px-3.5 py-2.5 text-[11px] text-amber-950">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <p>
                Read-only mode: registering, editing, activating/deactivating, and officer
                assignments are restricted to <strong>SENIOR_ADMIN</strong> and{' '}
                <strong>DISTRICT_OFFICER</strong> accounts.
              </p>
            </div>
          )}

          {/* Register / Edit Check Post Form Card */}
          {showForm && canManage && (
            <form
              onSubmit={handleSaveForm}
              className="rounded-sm border-2 border-[#4E342E] bg-[#FFFDF9] p-4 shadow-md sm:p-5"
            >
              <div className="mb-4 flex items-center justify-between border-b border-[#D7C9BA] pb-2.5">
                <h3 className="flex items-center gap-2 text-sm font-bold text-[#3E2723]">
                  <Shield className="h-4 w-4 text-[#4E342E]" />
                  {editingPost
                    ? `Edit Check Post — ${editingPost.checkPostCode} (${editingPost.name})`
                    : 'Register New Election Check Post'}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setEditingPost(null);
                  }}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-[#D7C9BA] bg-white text-[#3E2723] hover:bg-[#EFE6D8]"
                  aria-label="Close form"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {/* Left Column: Inputs */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#3E2723]">
                      Check Post Code (2+ letters) *
                    </label>
                    <input
                      type="text"
                      disabled={Boolean(editingPost)}
                      value={form.checkPostCode}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          checkPostCode: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''),
                        }))
                      }
                      maxLength={10}
                      placeholder="e.g. BH, SG, KR"
                      className="min-h-[42px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 font-mono text-xs font-bold uppercase text-[#3E2723] placeholder-[#A1887F] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E] disabled:bg-[#EFE6D8]"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#3E2723]">
                      District *
                    </label>
                    <select
                      value={form.districtId}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, districtId: e.target.value }))
                      }
                      className="min-h-[42px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 text-xs font-semibold text-[#3E2723] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]"
                    >
                      <option value="">Select District</option>
                      {districts.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.code})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#3E2723]">
                      Check Post Name *
                    </label>
                    <input
                      type="text"
                      value={form.name}
                      onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                      placeholder="e.g. Kumsi Road Check Post"
                      className="min-h-[42px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 text-xs font-medium text-[#3E2723] placeholder-[#A1887F] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#3E2723]">
                      Police Station / Jurisdiction
                    </label>
                    <input
                      type="text"
                      value={form.policeStation}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, policeStation: e.target.value }))
                      }
                      placeholder="e.g. Kumsi Rural PS"
                      className="min-h-[42px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 text-xs font-medium text-[#3E2723] placeholder-[#A1887F] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#3E2723]">
                      Location Description *
                    </label>
                    <textarea
                      rows={2}
                      value={form.locationDescription}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, locationDescription: e.target.value }))
                      }
                      placeholder="Approach road, landmark, highway junction..."
                      className="w-full rounded-sm border border-[#C8B29A] bg-white px-3 py-2 text-xs text-[#3E2723] placeholder-[#A1887F] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#3E2723]">
                      Latitude *
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={form.latitude}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, latitude: e.target.value }))
                      }
                      className="min-h-[42px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 font-mono text-xs text-[#3E2723] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#3E2723]">
                      Longitude *
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={form.longitude}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, longitude: e.target.value }))
                      }
                      className="min-h-[42px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 font-mono text-xs text-[#3E2723] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-[#3E2723]">
                      Operational Status
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {['ACTIVE', 'INACTIVE'].map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({ ...prev, operationalStatus: st }))
                          }
                          className={`min-h-[40px] rounded-sm border text-xs font-bold ${
                            form.operationalStatus === st
                              ? st === 'ACTIVE'
                                ? 'border-[#166534] bg-[#166534] text-white'
                                : 'border-slate-600 bg-slate-600 text-white'
                              : 'border-[#D7C9BA] bg-white text-[#3E2723] hover:bg-[#EFE6D8]'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Right Column: Interactive Mini Leaflet Coordinate Picker */}
                <div className="flex flex-col">
                  <label className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#3E2723]">
                    <Crosshair className="h-3.5 w-3.5 text-[#4E342E]" />
                    Click Map to Drop Pin &amp; Auto-Fill Coordinates
                  </label>
                  <div className="h-[260px] flex-1 overflow-hidden rounded-sm border border-[#C8B29A] sm:h-[300px]">
                    <MapContainer
                      center={miniMapCenter}
                      zoom={SHIVAMOGGA_DEFAULT_ZOOM}
                      minZoom={SHIVAMOGGA_MIN_ZOOM}
                      maxBounds={SHIVAMOGGA_MAX_BOUNDS}
                      maxBoundsViscosity={1.0}
                      scrollWheelZoom
                      className="h-full w-full"
                    >
                      <TileLayer
                        attribution="&copy; OpenStreetMap"
                        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                      />
                      <ShivamoggaBoundaryOverlay />
                      <MiniMapCenterSync lat={parsedFormLat} lng={parsedFormLng} />
                      <CoordinatePickerEvents
                        onPick={(lat, lng) =>
                          setForm((prev) => ({
                            ...prev,
                            latitude: String(lat),
                            longitude: String(lng),
                          }))
                        }
                      />
                      {Number.isFinite(parsedFormLat) && Number.isFinite(parsedFormLng) && (
                        <Marker
                          position={[parsedFormLat, parsedFormLng]}
                          icon={createMiniPinIcon()}
                        />
                      )}
                    </MapContainer>
                  </div>
                  <p className="mt-1.5 text-[10px] text-[#6D4C41]">
                    Demo/illustrative coordinates around Shivamogga District are recommended for
                    testing. Every change is automatically recorded in the Audit Trail.
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-col justify-end gap-2 border-t border-[#D7C9BA] pt-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setEditingPost(null);
                  }}
                  className="min-h-[42px] rounded-sm border border-[#5D4037] bg-white px-5 text-xs font-bold text-[#3E2723] hover:bg-[#EFE6D8]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingForm}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-sm bg-[#4E342E] px-6 text-xs font-bold text-white hover:bg-[#3E2723] disabled:opacity-60"
                >
                  {savingForm ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Save className="h-3.5 w-3.5" />
                      {editingPost ? 'Update Check Post' : 'Register Check Post'}
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* Check Post Management Table (Desktop) + Stacked Cards (Mobile) */}
          <div className="overflow-hidden rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 shadow-sm">
            <div className="flex items-center justify-between border-b border-[#D7C9BA] bg-[#EFE6D8] px-4 py-3">
              <h3 className="text-sm font-bold text-[#3E2723]">
                Check Post Registry &amp; Deployment Table
              </h3>
              <span className="rounded-sm bg-[#4E342E] px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                {filteredPosts.length}
              </span>
            </div>

            {filteredPosts.length === 0 ? (
              <p className="px-4 py-12 text-center text-xs text-[#6D4C41]">
                No check posts found matching your filters.
              </p>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden overflow-x-auto lg:block">
                  <table className="min-w-full divide-y divide-[#D7C9BA]">
                    <thead className="bg-[#F5EFE6]">
                      <tr>
                        <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                          Check Post
                        </th>
                        <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                          District / Police Station
                        </th>
                        <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                          Assigned Officers
                        </th>
                        <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                          Activity
                        </th>
                        <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                          Status
                        </th>
                        <th className="px-4 py-2.5 text-right text-[11px] font-bold uppercase text-[#3E2723]">
                          Controls
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6DACB] bg-white text-xs">
                      {filteredPosts.map((cp) => {
                        const meta = STATUS_META[cp.effectiveStatus] || STATUS_META.ACTIVE;
                        const isActive = cp.operationalStatus === 'ACTIVE';
                        return (
                          <tr key={cp.id} className="hover:bg-[#F5EFE6]/60">
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <span
                                  className="rounded-sm px-2 py-0.5 font-mono text-[11px] font-extrabold text-white"
                                  style={{ backgroundColor: meta.color }}
                                >
                                  {cp.checkPostCode}
                                </span>
                                <div>
                                  <p className="font-bold text-[#3E2723]">{cp.name}</p>
                                  <p className="font-mono text-[10px] text-[#6D4C41]">
                                    {cp.latitude.toFixed(4)}, {cp.longitude.toFixed(4)}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-semibold text-[#3E2723]">
                                {cp.district?.name || '—'}
                              </p>
                              <p className="text-[11px] text-[#6D4C41]">{cp.policeStation}</p>
                            </td>
                            <td className="px-4 py-3">
                              {cp.assignments?.length > 0 ? (
                                <div className="space-y-1">
                                  {cp.assignments.map((a) => (
                                    <div
                                      key={a.id}
                                      className="flex flex-wrap items-center gap-1 text-[11px]"
                                    >
                                      <span className="font-semibold text-[#3E2723]">
                                        {a.officer.fullName}
                                      </span>
                                      <span className="rounded-sm border border-[#C8B29A] bg-[#F5EFE6] px-1 py-0.5 font-mono text-[9px] font-bold text-[#5D4037]">
                                        {a.shiftLabel}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-[11px] italic text-[#A1887F]">
                                  No officer assigned
                                </span>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-[11px]">
                              <p className="text-[#3E2723]">
                                Today: <strong>{cp.todaysInspections ?? 0}</strong> (Total:{' '}
                                {cp._count?.inspections ?? 0})
                              </p>
                              <p
                                className={
                                  (cp.pendingViolations || 0) > 0
                                    ? 'font-bold text-[#B91C1C]'
                                    : 'text-[#6D4C41]'
                                }
                              >
                                Pending Alerts: {cp.pendingViolations ?? 0}
                              </p>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <span
                                className={`inline-block rounded-sm border px-2 py-0.5 text-[10px] font-bold uppercase ${meta.badgeClass}`}
                              >
                                {meta.label}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex flex-wrap justify-end gap-1.5">
                                {canManage && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={togglingId === cp.id}
                                      onClick={() => handleToggleStatus(cp)}
                                      className={`inline-flex min-h-[32px] items-center gap-1 rounded-sm border px-2 text-[10px] font-bold uppercase ${
                                        isActive
                                          ? 'border-slate-500 bg-slate-50 text-slate-700 hover:bg-slate-200'
                                          : 'border-[#166534] bg-green-50 text-[#166534] hover:bg-green-100'
                                      }`}
                                    >
                                      <Power className="h-3 w-3" />
                                      {isActive ? 'Deactivate' : 'Activate'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openEditForm(cp)}
                                      className="inline-flex min-h-[32px] items-center gap-1 rounded-sm border border-[#5D4037] bg-white px-2 text-[10px] font-bold text-[#3E2723] hover:bg-[#EFE6D8]"
                                    >
                                      <Edit3 className="h-3 w-3" />
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setAssigningPost(cp)}
                                      className="inline-flex min-h-[32px] items-center gap-1 rounded-sm bg-[#4E342E] px-2 text-[10px] font-bold text-white hover:bg-[#3E2723]"
                                    >
                                      <Users className="h-3 w-3" />
                                      Assign Officer
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleViewOnMap(cp)}
                                  className="inline-flex min-h-[32px] items-center gap-1 rounded-sm border border-[#C8B29A] bg-[#F5EFE6] px-2 text-[10px] font-bold text-[#3E2723] hover:bg-[#EFE6D8]"
                                >
                                  <MapPin className="h-3 w-3" />
                                  View on Map
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Stacked Rectangular Cards */}
                <div className="divide-y divide-[#D7C9BA] lg:hidden">
                  {filteredPosts.map((cp) => {
                    const meta = STATUS_META[cp.effectiveStatus] || STATUS_META.ACTIVE;
                    const isActive = cp.operationalStatus === 'ACTIVE';
                    return (
                      <div key={cp.id} className="space-y-2.5 bg-white p-4 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="rounded-sm px-2 py-0.5 font-mono text-[11px] font-extrabold text-white"
                              style={{ backgroundColor: meta.color }}
                            >
                              {cp.checkPostCode}
                            </span>
                            <div>
                              <p className="font-bold text-[#3E2723]">{cp.name}</p>
                              <p className="text-[11px] text-[#6D4C41]">{cp.policeStation}</p>
                            </div>
                          </div>
                          <span
                            className={`rounded-sm border px-1.5 py-0.5 text-[9px] font-bold uppercase ${meta.badgeClass}`}
                          >
                            {cp.effectiveStatus}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 rounded-sm border border-[#E6DACB] bg-[#FAF7F2] p-2 text-[11px]">
                          <p>
                            <strong>Coords:</strong>{' '}
                            <span className="font-mono">
                              {cp.latitude.toFixed(3)}, {cp.longitude.toFixed(3)}
                            </span>
                          </p>
                          <p>
                            <strong>Officers:</strong> {cp.assignments?.length || 0}
                          </p>
                          <p>
                            <strong>Today:</strong> {cp.todaysInspections ?? 0}
                          </p>
                          <p>
                            <strong>Pending Alerts:</strong>{' '}
                            <span
                              className={
                                (cp.pendingViolations || 0) > 0
                                  ? 'font-bold text-[#B91C1C]'
                                  : ''
                              }
                            >
                              {cp.pendingViolations ?? 0}
                            </span>
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          {canManage && (
                            <>
                              <button
                                type="button"
                                disabled={togglingId === cp.id}
                                onClick={() => handleToggleStatus(cp)}
                                className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-sm border border-[#5D4037] bg-white px-2 text-[11px] font-bold text-[#3E2723]"
                              >
                                <Power className="h-3.5 w-3.5" />
                                {isActive ? 'Deactivate' : 'Activate'}
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditForm(cp)}
                                className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-sm border border-[#5D4037] bg-white px-2 text-[11px] font-bold text-[#3E2723]"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setAssigningPost(cp)}
                                className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-sm bg-[#4E342E] px-2 text-[11px] font-bold text-white"
                              >
                                <Users className="h-3.5 w-3.5" />
                                Assign Officer
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => handleViewOnMap(cp)}
                            className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-sm border border-[#C8B29A] bg-[#F5EFE6] px-2 text-[11px] font-bold text-[#3E2723]"
                          >
                            <MapPin className="h-3.5 w-3.5" />
                            View on Map
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {/* ===================== OFFICER ALLOCATION & DEPLOYMENT DRAWER ===================== */}
      {assigningPost && canManage && (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-black/45 p-0 sm:p-4">
          <div className="flex h-full w-full max-w-md flex-col overflow-hidden rounded-sm border-2 border-[#4E342E] bg-[#FFFDF9] shadow-2xl sm:h-auto sm:max-h-[90vh]">
            {/* Drawer Header */}
            <div className="flex items-center justify-between border-b border-[#D7C9BA] bg-[#4E342E] px-4 py-3.5 text-white">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#E6D5C3]">
                  Officer Allocation · {assigningPost.checkPostCode}
                </p>
                <h3 className="text-sm font-bold">{assigningPost.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setAssigningPost(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-[#C8B29A]/60 bg-[#3E2723] text-white hover:bg-[#5D4037]"
                aria-label="Close officer assignment drawer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {/* Current Assignments */}
              <div>
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-[#3E2723]">
                  Currently Assigned Officers ({assigningPost.assignments?.length || 0})
                </h4>
                {assigningPost.assignments?.length > 0 ? (
                  <div className="space-y-2">
                    {assigningPost.assignments.map((a) => (
                      <div
                        key={a.id}
                        className="flex items-start justify-between gap-2 rounded-sm border border-[#D7C9BA] bg-[#F5EFE6] p-3 text-xs"
                      >
                        <div>
                          <p className="font-bold text-[#3E2723]">{a.officer.fullName}</p>
                          <p className="text-[11px] text-[#5D4037]">
                            @{a.officer.username}
                            {a.officer.badgeNumber ? ` · Badge: ${a.officer.badgeNumber}` : ''}
                          </p>
                          <p className="mt-1 inline-block rounded-sm border border-[#C8B29A] bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#4E342E]">
                            Shift: {a.shiftLabel}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={removingAssignmentId === a.id}
                          onClick={() => handleRemoveAssignment(a.id)}
                          className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-sm border border-[#B91C1C] bg-red-50 px-2.5 text-[10px] font-bold text-[#991B1B] hover:bg-red-100 disabled:opacity-60 sm:min-h-[36px]"
                        >
                          <Trash2 className="h-3 w-3" />
                          Remove Assignment
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-sm border border-[#D7C9BA] bg-[#FAF7F2] p-3 text-xs text-[#6D4C41]">
                    No officers are currently assigned to this check post.
                  </p>
                )}
              </div>

              {/* Assign New Officer Form */}
              <form
                onSubmit={handleAssignOfficer}
                className="space-y-3 border-t border-[#D7C9BA] pt-4"
              >
                <h4 className="text-xs font-bold uppercase tracking-wide text-[#3E2723]">
                  Assign Check Post Officer
                </h4>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#3E2723]">
                    Select Officer *
                  </label>
                  <select
                    value={selectedOfficerId}
                    onChange={(e) => setSelectedOfficerId(e.target.value)}
                    className="min-h-[42px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 text-xs font-semibold text-[#3E2723] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]"
                  >
                    <option value="">Choose available officer...</option>
                    {availableOfficers.map((off) => {
                      const alreadyAssigned = assigningPost.assignments?.some(
                        (a) => a.officer?.id === off.id
                      );
                      return (
                        <option key={off.id} value={off.id} disabled={alreadyAssigned}>
                          {off.fullName} (@{off.username})
                          {alreadyAssigned ? ' — Already Assigned' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#3E2723]">
                    Duty Shift
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    {SHIFT_OPTIONS.map((sh) => (
                      <button
                        key={sh}
                        type="button"
                        onClick={() => setShiftLabel(sh)}
                        className={`min-h-[44px] rounded-sm border text-[10px] font-bold sm:min-h-[38px] ${
                          shiftLabel === sh
                            ? 'border-[#4E342E] bg-[#4E342E] text-white'
                            : 'border-[#D7C9BA] bg-white text-[#3E2723] hover:bg-[#EFE6D8]'
                        }`}
                      >
                        {sh}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-[#3E2723]">
                    Deployment Remarks (Optional)
                  </label>
                  <input
                    type="text"
                    value={assignRemarks}
                    onChange={(e) => setAssignRemarks(e.target.value)}
                    placeholder="e.g. Election squad duty"
                    className="min-h-[42px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 text-xs text-[#3E2723] placeholder-[#A1887F] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={assignBusy || !selectedOfficerId}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-sm bg-[#4E342E] px-4 text-xs font-bold text-white hover:bg-[#3E2723] disabled:opacity-60"
                >
                  {assignBusy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Assigning...
                    </>
                  ) : (
                    <>
                      <Users className="h-4 w-4" />
                      Assign Officer
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
