import { useCallback, useEffect, useState } from 'react';
import {
  MapPin,
  Car,
  FileWarning,
  Banknote,
  AlertOctagon,
  Download,
  RefreshCw,
  Loader2,
  Search,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import toast from 'react-hot-toast';
import { inspectionApi } from '../../services/inspectionApi';
import { downloadBlobFile, extractApiError } from '../../utils/formatters';

const createPin = (color) =>
  L.divIcon({
    className: 'custom-rect-pin',
    html: `<div style="width:18px;height:18px;background:${color};border:2px solid #FFF;box-shadow:0 2px 6px rgba(0,0,0,0.4);"></div>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });

export default function AnalyticsDashboardPanel() {
  const [summary, setSummary] = useState(null);
  const [districts, setDistricts] = useState([]);
  const [checkPosts, setCheckPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters for reports & CSV export
  const [reportFilters, setReportFilters] = useState({
    districtId: '',
    checkPostId: '',
    startDate: '',
    endDate: '',
  });
  const [exporting, setExporting] = useState(false);

  // Historical paginated records
  const [historySearch, setHistorySearch] = useState('');
  const [historyPage, setHistoryPage] = useState(1);
  const [historyRows, setHistoryRows] = useState([]);
  const [historyPagination, setHistoryPagination] = useState(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sumData, distList, cpList] = await Promise.all([
        inspectionApi.getDashboardSummary(),
        inspectionApi.listDistricts(),
        inspectionApi.listCheckPosts(),
      ]);
      setSummary(sumData);
      setDistricts(distList);
      setCheckPosts(cpList);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load dashboard analytics.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const loadHistory = useCallback(async () => {
    try {
      const data = await inspectionApi.listInspections({
        search: historySearch.trim(),
        page: historyPage,
        limit: 10,
      });
      setHistoryRows(data.inspections || []);
      setHistoryPagination(data.pagination || null);
    } catch {
      // silent secondary failure
    }
  }, [historySearch, historyPage]);

  useEffect(() => {
    const t = setTimeout(() => loadHistory(), 200);
    return () => clearTimeout(t);
  }, [loadHistory]);

  const handleExportCsv = async (reportType) => {
    setExporting(true);
    try {
      const blob = await inspectionApi.exportReportCsv(reportType, reportFilters);
      downloadBlobFile(
        blob,
        `${reportType}-report-${new Date().toISOString().slice(0, 10)}.csv`
      );
      toast.success(`Exported ${reportType} CSV report.`);
    } catch (err) {
      toast.error(extractApiError(err, 'CSV export failed.'));
    } finally {
      setExporting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 py-16 text-xs font-semibold text-[#5D4037]">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        Computing real-time SQLite analytics...
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-sm border border-[#B91C1C] bg-red-50 p-6 text-center text-xs text-[#991B1B]">
        <p className="font-bold">{error}</p>
        <button
          type="button"
          onClick={loadAnalytics}
          className="mt-3 rounded-sm bg-[#4E342E] px-4 py-2 font-bold text-white"
        >
          Retry
        </button>
      </div>
    );
  }

  const totals = summary?.totals || {};
  const checkPostActivity = summary?.checkPostActivity || [];
  const vehicleTypeStats = summary?.vehicleTypeStatistics || [];
  const geoEvidence = summary?.geoEvidence || [];

  const mapCenter =
    checkPostActivity.length > 0
      ? [checkPostActivity[0].latitude, checkPostActivity[0].longitude]
      : [13.9299, 75.5681];

  return (
    <div className="space-y-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 px-4 py-3 shadow-sm">
        <div>
          <h2 className="text-sm font-bold text-[#3E2723]">
            Centralized Dashboard &amp; Analytics (Live SQLite Data)
          </h2>
          <p className="text-[11px] text-[#6D4C41]">
            All KPI counts, charts, and reports are calculated directly from the database.
          </p>
        </div>
        <button
          type="button"
          onClick={loadAnalytics}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-sm bg-[#4E342E] px-3.5 text-xs font-bold text-white hover:bg-[#3E2723]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Stats
        </button>
      </div>

      {/* 1. Top KPI Summary Cards (Rectangular) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: 'Active Check Posts', value: totals.activeCheckPosts ?? 0, icon: MapPin },
          { label: 'Vehicles Inspected', value: totals.totalInspections ?? 0, icon: Car },
          { label: 'Doc Verification Issues', value: totals.documentIssuesCount ?? 0, icon: FileWarning },
          { label: 'Cash & Goods Records', value: totals.cashAndGoodsCount ?? 0, icon: Banknote },
          {
            label: 'Violations / Pending',
            value: `${totals.totalViolations ?? 0} / ${totals.pendingIncidents ?? 0}`,
            icon: AlertOctagon,
          },
        ].map(({ label, value, icon: Icon }) => (
          <div
            key={label}
            className="flex items-start justify-between rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-4 shadow-sm"
          >
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-[#6D4C41]">
                {label}
              </p>
              <p className="mt-1.5 font-mono text-2xl font-extrabold text-[#3E2723]">{value}</p>
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border border-[#D7C9BA] bg-[#EFE6D8] text-[#4E342E]">
              <Icon className="h-4 w-4" />
            </div>
          </div>
        ))}
      </div>

      {/* 2. Interactive Recharts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-4 shadow-sm">
          <h3 className="mb-3 border-b border-[#D7C9BA] pb-2 text-sm font-bold text-[#3E2723]">
            Check Post-Wise Inspection Statistics
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={checkPostActivity}>
                <CartesianGrid strokeDasharray="3 3" stroke="#D7C9BA" />
                <XAxis dataKey="checkPostCode" tick={{ fontSize: 11, fill: '#3E2723' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#3E2723' }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 0,
                    border: '1px solid #C8B29A',
                    backgroundColor: '#FFFDF9',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="inspections" name="Inspections" fill="#4E342E" />
                <Bar dataKey="violations" name="Violations" fill="#B91C1C" />
                <Bar dataKey="incidents" name="Incidents" fill="#B45309" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-4 shadow-sm">
          <h3 className="mb-3 border-b border-[#D7C9BA] pb-2 text-sm font-bold text-[#3E2723]">
            Vehicle Category-Wise Inspections (2W to TW)
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={vehicleTypeStats}>
                <CartesianGrid strokeDasharray="3 3" stroke="#D7C9BA" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#3E2723' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#3E2723' }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 0,
                    border: '1px solid #C8B29A',
                    backgroundColor: '#FFFDF9',
                  }}
                />
                <Bar dataKey="count" name="Vehicles" fill="#6D4C41" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 3. Geo-Tagged Evidence & Check Post Map */}
      <section className="rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-4 shadow-sm">
        <h3 className="mb-3 border-b border-[#D7C9BA] pb-2 text-sm font-bold text-[#3E2723]">
          Shivamogga District Check Posts &amp; Geo-Tagged Evidence Locations
        </h3>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="h-72 overflow-hidden rounded-sm border border-[#D7C9BA] lg:col-span-2">
            <MapContainer center={mapCenter} zoom={9} scrollWheelZoom className="h-full w-full">
              <TileLayer
                attribution="&copy; OpenStreetMap"
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              {checkPostActivity.map((cp) => (
                <Marker
                  key={cp.checkPostId}
                  position={[cp.latitude, cp.longitude]}
                  icon={createPin(cp.violations > 0 ? '#B91C1C' : '#4E342E')}
                >
                  <Popup>
                    <div className="text-xs">
                      <p className="font-bold text-[#3E2723]">
                        {cp.checkPostCode} — {cp.name}
                      </p>
                      <p>Inspections: {cp.inspections}</p>
                      <p>Violations: {cp.violations}</p>
                      <p>Incidents: {cp.incidents}</p>
                    </div>
                  </Popup>
                </Marker>
              ))}
              {geoEvidence
                .filter((e) => e.submittedLatitude !== null && e.submittedLongitude !== null)
                .map((ev) => (
                  <Marker
                    key={ev.id}
                    position={[ev.submittedLatitude, ev.submittedLongitude]}
                    icon={createPin('#B45309')}
                  >
                    <Popup>
                      <div className="text-xs">
                        <p className="font-mono font-bold">{ev.referenceNumber}</p>
                        <p>{ev.description || 'Submitted photo evidence'}</p>
                      </div>
                    </Popup>
                  </Marker>
                ))}
            </MapContainer>
          </div>

          <div className="max-h-72 divide-y divide-[#E6DACB] overflow-y-auto rounded-sm border border-[#D7C9BA] bg-white text-xs">
            <div className="bg-[#EFE6D8] px-3 py-2 font-bold text-[#3E2723]">
              Recent Geo-Tagged Evidence ({geoEvidence.length})
            </div>
            {geoEvidence.length === 0 ? (
              <p className="p-4 text-center text-[#6D4C41]">No evidence photos uploaded yet.</p>
            ) : (
              geoEvidence.map((ev) => (
                <div key={ev.id} className="px-3 py-2">
                  <p className="font-mono font-bold text-[#3E2723]">{ev.referenceNumber}</p>
                  <p className="text-[11px] text-[#6D4C41]">
                    {ev.checkPost?.checkPostCode} · Insp:{' '}
                    {ev.inspection?.referenceNumber || '—'}
                  </p>
                  {ev.submittedLatitude !== null && ev.submittedLongitude !== null && (
                    <p className="font-mono text-[10px] text-[#5D4037]">
                      {Number(ev.submittedLatitude).toFixed(4)},{' '}
                      {Number(ev.submittedLongitude).toFixed(4)}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* 4. Daily & Period-Wise Report Export */}
      <section className="rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-4 shadow-sm">
        <h3 className="mb-3 border-b border-[#D7C9BA] pb-2 text-sm font-bold text-[#3E2723]">
          Daily &amp; Period-Wise Reports (CSV Export)
        </h3>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={reportFilters.districtId}
            onChange={(e) => setReportFilters((f) => ({ ...f, districtId: e.target.value }))}
            className="min-h-[42px] rounded-sm border border-[#C8B29A] bg-white px-3 text-xs text-[#3E2723]"
          >
            <option value="">All Districts</option>
            {districts.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <select
            value={reportFilters.checkPostId}
            onChange={(e) => setReportFilters((f) => ({ ...f, checkPostId: e.target.value }))}
            className="min-h-[42px] rounded-sm border border-[#C8B29A] bg-white px-3 text-xs text-[#3E2723]"
          >
            <option value="">All Check Posts</option>
            {checkPosts.map((cp) => (
              <option key={cp.id} value={cp.id}>
                {cp.checkPostCode} — {cp.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={reportFilters.startDate}
            onChange={(e) => setReportFilters((f) => ({ ...f, startDate: e.target.value }))}
            className="min-h-[42px] rounded-sm border border-[#C8B29A] bg-white px-3 text-xs text-[#3E2723]"
          />
          <input
            type="date"
            value={reportFilters.endDate}
            onChange={(e) => setReportFilters((f) => ({ ...f, endDate: e.target.value }))}
            className="min-h-[42px] rounded-sm border border-[#C8B29A] bg-white px-3 text-xs text-[#3E2723]"
          />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { key: 'inspections', label: 'Inspections CSV' },
            { key: 'violations', label: 'Violations CSV' },
            { key: 'cash-inspections', label: 'Cash Report CSV' },
            { key: 'goods-inspections', label: 'Goods Report CSV' },
          ].map((btn) => (
            <button
              key={btn.key}
              type="button"
              disabled={exporting}
              onClick={() => handleExportCsv(btn.key)}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-sm bg-[#4E342E] px-3 text-xs font-bold text-white hover:bg-[#3E2723] disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              {btn.label}
            </button>
          ))}
        </div>
      </section>

      {/* 5. Historical Election Check Post Records Table */}
      <section className="overflow-hidden rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 shadow-sm">
        <div className="flex flex-col justify-between gap-2 border-b border-[#D7C9BA] bg-[#EFE6D8] px-4 py-3 sm:flex-row sm:items-center">
          <h3 className="text-sm font-bold text-[#3E2723]">
            Historical Election Check Post Records
          </h3>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6D4C41]" />
            <input
              type="text"
              value={historySearch}
              onChange={(e) => {
                setHistorySearch(e.target.value);
                setHistoryPage(1);
              }}
              placeholder="Search vehicle, ref, driver..."
              className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white pl-8 pr-3 text-xs text-[#3E2723]"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-[#D7C9BA] text-xs">
            <thead className="bg-[#F5EFE6]">
              <tr>
                <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                  Reference
                </th>
                <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                  Vehicle
                </th>
                <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                  Check Post
                </th>
                <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                  Driver
                </th>
                <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                  Date &amp; Time
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6DACB] bg-white">
              {historyRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-[#6D4C41]">
                    No historical inspection records found.
                  </td>
                </tr>
              ) : (
                historyRows.map((row) => (
                  <tr key={row.id} className="hover:bg-[#F5EFE6]">
                    <td className="px-4 py-2.5 font-mono font-bold text-[#3E2723]">
                      {row.referenceNumber}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[#5D4037]">
                      {row.vehicle?.registrationNumber}
                    </td>
                    <td className="px-4 py-2.5">{row.checkPost?.checkPostCode}</td>
                    <td className="px-4 py-2.5">{row.driver?.fullName || '—'}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[#5D4037]">
                      {new Date(row.inspectionDate).toLocaleDateString('en-IN')} ·{' '}
                      {row.inspectionTime}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {historyPagination && historyPagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-[#D7C9BA] px-4 py-2.5 text-xs">
            <span className="text-[#5D4037]">
              Page {historyPagination.page} of {historyPagination.totalPages} (
              {historyPagination.total} records)
            </span>
            <div className="flex gap-1.5">
              <button
                type="button"
                disabled={historyPage <= 1}
                onClick={() => setHistoryPage((p) => p - 1)}
                className="inline-flex items-center gap-1 rounded-sm border border-[#5D4037] bg-white px-2.5 py-1 font-bold text-[#3E2723] disabled:opacity-50"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </button>
              <button
                type="button"
                disabled={historyPage >= historyPagination.totalPages}
                onClick={() => setHistoryPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-sm border border-[#5D4037] bg-white px-2.5 py-1 font-bold text-[#3E2723] disabled:opacity-50"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
