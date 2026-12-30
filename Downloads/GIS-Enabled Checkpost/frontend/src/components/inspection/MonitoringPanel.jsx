import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  RefreshCw,
  Pause,
  Play,
  MapPin,
  Users,
  AlertTriangle,
  AlertOctagon,
  Loader2,
  Send,
} from 'lucide-react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import toast from 'react-hot-toast';
import {
  SHIVAMOGGA_CENTER,
  SHIVAMOGGA_DEFAULT_ZOOM,
  SHIVAMOGGA_MIN_ZOOM,
  SHIVAMOGGA_MAX_BOUNDS,
  CHECKPOST_STATUS_META,
  createCheckPostPinIcon,
  ShivamoggaBoundaryOverlay,
  ResetShivamoggaButton,
} from '../maps/ShivamoggaMapShared';
import { inspectionApi } from '../../services/inspectionApi';
import { useAuth } from '../../hooks/useAuth';
import { ROLES } from '../../utils/constants';
import { extractApiError } from '../../utils/formatters';

const POLL_INTERVAL_MS = 15000;

export default function MonitoringPanel() {
  const { user, hasRole } = useAuth();
  const isSupervisor = hasRole(ROLES.DISTRICT_OFFICER, ROLES.SENIOR_ADMIN);

  const [snapshot, setSnapshot] = useState(null);
  const [liveCheckPosts, setLiveCheckPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [autoPoll, setAutoPoll] = useState(true);
  const [lastUpdated, setLastUpdated] = useState(null);

  // Simple officer coordination note (persisted via notification API for supervisors)
  const [coordNote, setCoordNote] = useState('');
  const [sendingNote, setSendingNote] = useState(false);

  const loadSnapshot = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    setError('');
    try {
      const [data, cpList] = await Promise.all([
        inspectionApi.getMonitoring(20),
        inspectionApi.listCheckPosts().catch(() => []),
      ]);
      setSnapshot(data);
      setLiveCheckPosts(cpList);
      setLastUpdated(new Date());
    } catch (err) {
      setError(extractApiError(err, 'Failed to fetch live monitoring data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSnapshot(true);
  }, [loadSnapshot]);

  useEffect(() => {
    if (!autoPoll) return undefined;
    const t = setInterval(() => loadSnapshot(false), POLL_INTERVAL_MS);
    return () => clearInterval(t);
  }, [autoPoll, loadSnapshot]);

  const handleSendCoordNote = async (e) => {
    e.preventDefault();
    if (!coordNote.trim()) return;
    setSendingNote(true);
    try {
      await inspectionApi.createNotification({
        userId: user.id,
        category: 'SYSTEM_ALERT',
        title: `Coordination Note (${user.fullName || user.username})`,
        message: coordNote.trim(),
        entityType: 'Coordination',
      });
      toast.success('Coordination note logged.');
      setCoordNote('');
      loadSnapshot(false);
    } catch (err) {
      toast.error(extractApiError(err, 'Only supervisory officers can broadcast notes.'));
    } finally {
      setSendingNote(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 py-16 text-xs font-semibold text-[#5D4037]">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        Loading real-time monitoring feed...
      </div>
    );
  }

  if (error && !snapshot) {
    return (
      <div className="rounded-sm border border-[#B91C1C] bg-red-50 p-6 text-center text-xs text-[#991B1B]">
        <p className="font-bold">{error}</p>
        <button
          type="button"
          onClick={() => loadSnapshot(true)}
          className="mt-3 rounded-sm bg-[#4E342E] px-4 py-2 font-bold text-white"
        >
          Retry
        </button>
      </div>
    );
  }

  const summary = snapshot?.summary || {};
  const checkPostActivity = snapshot?.checkPostActivity || [];
  const pendingIncidents = snapshot?.pendingIncidents || [];
  const recentViolations = snapshot?.recentViolations || [];
  const recentInspections = snapshot?.recentInspections || [];
  const activeAssignments = snapshot?.activeAssignments || [];

  const getCheckPostStatusLabel = (cp) => {
    if (cp.operationalStatus !== 'ACTIVE') return { label: 'INACTIVE', cls: 'border-[#6D4C41] bg-[#EFE6D8] text-[#5D4037]' };
    if ((cp._count?.violations || 0) > 0 || (cp._count?.incidents || 0) > 0) {
      return { label: 'ALERT', cls: 'border-[#B91C1C] bg-red-50 text-[#991B1B]' };
    }
    return { label: 'ACTIVE', cls: 'border-[#166534] bg-green-50 text-[#166534]' };
  };

  return (
    <div className="space-y-4">
      {/* Live Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span
            className={`inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1 font-bold uppercase ${
              autoPoll
                ? 'border-[#166534] bg-green-50 text-[#166534]'
                : 'border-[#B45309] bg-amber-50 text-[#92400E]'
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            {autoPoll ? 'Live • Auto-updating (15s)' : 'Polling Paused'}
          </span>
          <span className="font-mono text-[#5D4037]">
            Last update: {lastUpdated ? lastUpdated.toLocaleTimeString('en-IN') : '—'}
          </span>
          <span className="text-[11px] text-[#6D4C41]">(HTTP Polling — WebSocket ready)</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoPoll((p) => !p)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-sm border border-[#5D4037] bg-white px-3 text-xs font-bold text-[#3E2723] hover:bg-[#EFE6D8]"
          >
            {autoPoll ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {autoPoll ? 'Pause' : 'Resume'}
          </button>
          <button
            type="button"
            onClick={() => loadSnapshot(false)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-sm bg-[#4E342E] px-3.5 text-xs font-bold text-white hover:bg-[#3E2723]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh Now
          </button>
        </div>
      </div>

      {/* Alerts Strip */}
      {(pendingIncidents.length > 0 || recentViolations.length > 0) && (
        <div className="rounded-sm border-2 border-[#B91C1C] bg-red-50 px-4 py-3 text-xs text-[#7F1D1D]">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-extrabold uppercase">
              <AlertTriangle className="h-4 w-4" />
              Active Alerts:
            </span>
            <span>
              <strong>{pendingIncidents.length}</strong> Pending Incident(s)
            </span>
            <span>
              <strong>{recentViolations.length}</strong> Recent Violation(s)
            </span>
          </div>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Active Check Posts', value: summary.activeCheckPostCount ?? 0, icon: MapPin },
          { label: "Today's Inspections", value: summary.todayInspectionCount ?? 0, icon: Activity },
          { label: 'Active Officers on Duty', value: summary.activeOfficerAssignmentCount ?? 0, icon: Users },
          { label: 'Pending Incidents', value: summary.pendingIncidentCount ?? 0, icon: AlertOctagon },
        ].map(({ label, value, icon: Icon }) => (
          <div
            key={label}
            className="flex items-center justify-between rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-4 shadow-sm"
          >
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-[#6D4C41]">
                {label}
              </p>
              <p className="mt-1 font-mono text-2xl font-extrabold text-[#3E2723]">{value}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-sm border border-[#D7C9BA] bg-[#EFE6D8] text-[#4E342E]">
              <Icon className="h-5 w-5" />
            </div>
          </div>
        ))}
      </div>

      {/* Live Shivamogga District GIS Map (Locked to District Bounds) */}
      <section className="overflow-hidden rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D7C9BA] bg-[#EFE6D8] px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 font-bold text-[#3E2723]">
            <MapPin className="h-4 w-4 text-[#4E342E]" />
            Live Shivamogga District Check Post Map ({liveCheckPosts.length})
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
          </div>
        </div>
        <div className="relative h-[360px] w-full sm:h-[420px]">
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
            <ShivamoggaBoundaryOverlay />
            <ResetShivamoggaButton />
            {liveCheckPosts.map((cp) => {
              const effectiveStatus =
                cp.operationalStatus === 'INACTIVE' ||
                cp.operationalStatus === 'TEMPORARILY_CLOSED'
                  ? 'INACTIVE'
                  : (cp.pendingViolations || 0) > 0
                  ? 'ALERT'
                  : 'ACTIVE';
              const meta = CHECKPOST_STATUS_META[effectiveStatus];
              const officers = cp.assignments || [];
              return (
                <Marker
                  key={cp.id}
                  position={[cp.latitude, cp.longitude]}
                  icon={createCheckPostPinIcon(cp.checkPostCode, meta.color)}
                >
                  <Popup minWidth={230} maxWidth={290}>
                    <div className="space-y-1.5 text-[#3E2723]">
                      <div className="flex items-start justify-between gap-2 border-b border-[#D7C9BA] pb-1.5">
                        <div>
                          <span className="rounded-sm bg-[#4E342E] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                            {cp.checkPostCode}
                          </span>
                          <p className="mt-1 text-sm font-bold leading-tight">{cp.name}</p>
                        </div>
                        <span
                          className={`shrink-0 rounded-sm border px-1.5 py-0.5 text-[9px] font-bold uppercase ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5D4037]">
                        <strong>Officer(s):</strong>{' '}
                        {officers.length > 0
                          ? officers.map((a) => `${a.officer.fullName} (${a.shiftLabel})`).join(', ')
                          : 'Unassigned'}
                      </p>
                      <div className="grid grid-cols-2 gap-1.5 pt-1 text-center text-[10px]">
                        <div className="rounded-sm border border-[#D7C9BA] bg-[#F5EFE6] p-1.5">
                          <p className="font-mono text-sm font-extrabold text-[#3E2723]">
                            {cp.todaysInspections ?? 0}
                          </p>
                          <p className="font-semibold uppercase text-[#6D4C41]">Today</p>
                        </div>
                        <div className="rounded-sm border border-[#D7C9BA] bg-[#F5EFE6] p-1.5">
                          <p
                            className={`font-mono text-sm font-extrabold ${
                              (cp.pendingViolations || 0) > 0
                                ? 'text-[#B91C1C]'
                                : 'text-[#166534]'
                            }`}
                          >
                            {cp.pendingViolations ?? 0}
                          </p>
                          <p className="font-semibold uppercase text-[#6D4C41]">Pending Alerts</p>
                        </div>
                      </div>
                    </div>
                  </Popup>
                </Marker>
              );
            })}
          </MapContainer>
        </div>
      </section>

      {/* All 6 Check Posts Operational Grid */}
      <section className="rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-4 shadow-sm">
        <h3 className="mb-3 border-b border-[#D7C9BA] pb-2 text-sm font-bold text-[#3E2723]">
          Operational Status — Check Posts ({checkPostActivity.length})
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {checkPostActivity.map((cp) => {
            const st = getCheckPostStatusLabel(cp);
            return (
              <div
                key={cp.id}
                className="rounded-sm border border-[#D7C9BA] bg-white p-3.5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-xs font-extrabold text-[#4E342E]">
                      {cp.checkPostCode}
                    </p>
                    <p className="text-sm font-bold text-[#3E2723]">{cp.name}</p>
                  </div>
                  <span className={`rounded-sm border px-2 py-0.5 text-[10px] font-bold ${st.cls}`}>
                    {st.label}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-4 gap-1.5 border-t border-[#E6DACB] pt-2.5 text-center text-[11px]">
                  <div className="rounded-sm bg-[#F5EFE6] py-1">
                    <p className="font-mono font-extrabold text-[#3E2723]">
                      {cp._count?.inspections ?? 0}
                    </p>
                    <p className="text-[9px] text-[#6D4C41]">Insp</p>
                  </div>
                  <div className="rounded-sm bg-[#F5EFE6] py-1">
                    <p className="font-mono font-extrabold text-[#991B1B]">
                      {cp._count?.violations ?? 0}
                    </p>
                    <p className="text-[9px] text-[#6D4C41]">Viol</p>
                  </div>
                  <div className="rounded-sm bg-[#F5EFE6] py-1">
                    <p className="font-mono font-extrabold text-[#B45309]">
                      {cp._count?.incidents ?? 0}
                    </p>
                    <p className="text-[9px] text-[#6D4C41]">Inc</p>
                  </div>
                  <div className="rounded-sm bg-[#F5EFE6] py-1">
                    <p className="font-mono font-extrabold text-[#166534]">
                      {cp._count?.assignments ?? 0}
                    </p>
                    <p className="text-[9px] text-[#6D4C41]">Off</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Live Field Feed & Violations */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="overflow-hidden rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 shadow-sm">
          <div className="border-b border-[#D7C9BA] bg-[#EFE6D8] px-4 py-2.5">
            <h3 className="text-sm font-bold text-[#3E2723]">Latest Field Updates</h3>
          </div>
          <div className="divide-y divide-[#E6DACB] bg-white">
            {recentInspections.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-[#6D4C41]">
                No inspections recorded yet.
              </p>
            ) : (
              recentInspections.slice(0, 8).map((i) => (
                <div key={i.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs">
                  <div>
                    <p className="font-mono font-bold text-[#3E2723]">
                      {i.referenceNumber} · {i.vehicle?.registrationNumber}
                    </p>
                    <p className="text-[11px] text-[#6D4C41]">
                      {i.checkPost?.checkPostCode} — {i.officer?.fullName}
                    </p>
                  </div>
                  <span className="rounded-sm border border-[#D7C9BA] bg-[#F5EFE6] px-2 py-0.5 text-[10px] font-bold text-[#3E2723]">
                    {i.inspectionStatus}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="overflow-hidden rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 shadow-sm">
          <div className="border-b border-[#D7C9BA] bg-[#EFE6D8] px-4 py-2.5">
            <h3 className="text-sm font-bold text-[#3E2723]">
              Active Officer Coordination ({activeAssignments.length})
            </h3>
          </div>
          <div className="max-h-60 divide-y divide-[#E6DACB] overflow-y-auto bg-white">
            {activeAssignments.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-[#6D4C41]">
                No active assignments found.
              </p>
            ) : (
              activeAssignments.map((a) => (
                <div key={a.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                  <div>
                    <p className="font-bold text-[#3E2723]">{a.officer?.fullName}</p>
                    <p className="text-[11px] text-[#6D4C41]">
                      {a.checkPost?.checkPostCode} — {a.checkPost?.name}
                    </p>
                  </div>
                  <span className="rounded-sm border border-[#166534] bg-green-50 px-2 py-0.5 text-[10px] font-bold text-[#166534]">
                    {a.shiftLabel}
                  </span>
                </div>
              ))
            )}
          </div>

          {isSupervisor && (
            <form
              onSubmit={handleSendCoordNote}
              className="flex gap-2 border-t border-[#D7C9BA] bg-[#FAF7F2] p-3"
            >
              <input
                type="text"
                value={coordNote}
                onChange={(e) => setCoordNote(e.target.value)}
                placeholder="Post coordination status note..."
                className="min-h-[44px] flex-1 rounded-sm border border-[#C8B29A] bg-white px-3 text-xs text-[#3E2723]"
              />
              <button
                type="submit"
                disabled={sendingNote}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-sm bg-[#4E342E] px-3.5 text-xs font-bold text-white"
              >
                <Send className="h-3.5 w-3.5" />
                Log
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
