import { useCallback, useEffect, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Printer,
  Send,
  Loader2,
  X,
  Clock,
  UserCheck,
  Search,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { inspectionApi } from '../../services/inspectionApi';
import { useAuth } from '../../hooks/useAuth';
import { ROLES } from '../../utils/constants';
import { extractApiError } from '../../utils/formatters';

const VIOLATION_CATS = [
  { value: 'UNDECLARED_CASH', label: 'Unaccounted Cash' },
  { value: 'PROHIBITED_GOODS', label: 'Prohibited Goods / Liquor' },
  { value: 'DOCUMENT_FAILURE', label: 'Missing / Expired Documents' },
  { value: 'MCC_SUSPECTED_VIOLATION', label: 'Unauthorized Campaign Material' },
  { value: 'OTHER', label: 'Other' },
];

const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

const INCIDENT_STATUS_BUTTONS = [
  { value: 'REPORTED', label: 'REPORTED' },
  { value: 'UNDER_REVIEW', label: 'UNDER_REVIEW' },
  { value: 'RESOLVED', label: 'RESOLVED' },
  { value: 'CLOSED', label: 'CLOSED' },
];

const SEVERITY_BADGE = {
  LOW: 'border-[#166534] bg-green-50 text-[#166534]',
  MEDIUM: 'border-[#B45309] bg-amber-50 text-[#92400E]',
  HIGH: 'border-[#C2410C] bg-orange-50 text-[#9A3412]',
  CRITICAL: 'border-[#991B1B] bg-red-100 text-[#991B1B]',
};

export default function ViolationIncidentPanel({ preselectedInspectionId = '' }) {
  const { user, hasRole } = useAuth();
  const isSupervisor = hasRole(ROLES.DISTRICT_OFFICER, ROLES.SENIOR_ADMIN);

  const [subTab, setSubTab] = useState('violations'); // 'violations' | 'incidents'
  const [inspections, setInspections] = useState([]);
  const [checkPosts, setCheckPosts] = useState([]);
  const [evidenceList, setEvidenceList] = useState([]);
  const [supervisors, setSupervisors] = useState([]);
  const [violations, setViolations] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Violation form
  const [vioForm, setVioForm] = useState({
    inspectionId: preselectedInspectionId || '',
    category: 'UNDECLARED_CASH',
    severity: 'HIGH',
    description: '',
    evidenceIds: [],
  });

  // Incident form
  const [incForm, setIncForm] = useState({
    checkPostId: '',
    inspectionId: preselectedInspectionId || '',
    title: '',
    severity: 'HIGH',
    description: '',
    evidenceIds: [],
  });

  const [search, setSearch] = useState('');
  const [reportItem, setReportItem] = useState(null); // Incident or Violation report modal
  const [assignModal, setAssignModal] = useState(null);
  const [assignUserId, setAssignUserId] = useState('');
  const [assignRemarks, setAssignRemarks] = useState('');

  useEffect(() => {
    if (preselectedInspectionId) {
      setVioForm((f) => ({ ...f, inspectionId: preselectedInspectionId }));
      setIncForm((f) => ({ ...f, inspectionId: preselectedInspectionId }));
    }
  }, [preselectedInspectionId]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [inspRes, cpRes, evRes, vioRes, incRes] = await Promise.all([
        inspectionApi.listInspections({ limit: 50 }),
        inspectionApi.listCheckPosts(),
        inspectionApi.listEvidence({ limit: 40 }),
        inspectionApi.listViolations({ limit: 50 }),
        inspectionApi.listIncidents({ limit: 50 }),
      ]);
      const inspList = inspRes.inspections || [];
      setInspections(inspList);
      setCheckPosts(cpRes);
      setEvidenceList(evRes);
      setViolations(vioRes);
      setIncidents(incRes);

      if (!vioForm.inspectionId && inspList[0]) {
        setVioForm((f) => ({ ...f, inspectionId: inspList[0].id }));
      }
      if (!incForm.checkPostId && cpRes[0]) {
        setIncForm((f) => ({ ...f, checkPostId: cpRes[0].id }));
      }

      if (isSupervisor) {
        const users = await inspectionApi.listUsers({ limit: 50 });
        setSupervisors(
          users.filter(
            (u) => u.role === ROLES.DISTRICT_OFFICER || u.role === ROLES.SENIOR_ADMIN
          )
        );
      }
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load violations & incidents.'));
    } finally {
      setLoading(false);
    }
  }, [isSupervisor]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const toggleEvidenceId = (setter, id) => {
    setter((prev) => ({
      ...prev,
      evidenceIds: prev.evidenceIds.includes(id)
        ? prev.evidenceIds.filter((x) => x !== id)
        : [...prev.evidenceIds, id],
    }));
  };

  const handleSubmitViolation = async (e) => {
    e.preventDefault();
    if (!vioForm.inspectionId || vioForm.description.trim().length < 5) {
      toast.error('Select an inspection and provide a description (min 5 chars).');
      return;
    }
    setSaving(true);
    try {
      const saved = await inspectionApi.createViolation({
        inspectionId: vioForm.inspectionId,
        category: vioForm.category,
        severity: vioForm.severity,
        description: vioForm.description.trim(),
        evidenceIds: vioForm.evidenceIds,
      });
      toast.success(
        `Violation ${saved.referenceNumber} reported. Supervisory alert triggered.`
      );
      setVioForm((f) => ({ ...f, description: '', evidenceIds: [] }));
      loadAll();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitIncident = async (e) => {
    e.preventDefault();
    if (!incForm.checkPostId || incForm.title.trim().length < 4 || incForm.description.trim().length < 5) {
      toast.error('Check post, title, and description are required.');
      return;
    }
    setSaving(true);
    try {
      const saved = await inspectionApi.createIncident({
        checkPostId: incForm.checkPostId,
        inspectionId: incForm.inspectionId || null,
        title: incForm.title.trim(),
        severity: incForm.severity,
        description: incForm.description.trim(),
        evidenceIds: incForm.evidenceIds,
      });
      toast.success(`Incident ${saved.referenceNumber} logged. In-app alert generated.`);
      setIncForm((f) => ({ ...f, title: '', description: '', evidenceIds: [] }));
      loadAll();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateIncidentStatus = async (id, status) => {
    try {
      await inspectionApi.updateIncidentStatus(id, {
        status,
        resolutionRemarks: `Updated to ${status} by ${user?.fullName || user?.username}`,
      });
      toast.success(`Incident updated to ${status}.`);
      loadAll();
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    if (!assignUserId) {
      toast.error('Select a supervisory officer.');
      return;
    }
    try {
      await inspectionApi.assignIncident(assignModal.id, {
        assignedToId: assignUserId,
        remarks: assignRemarks.trim() || undefined,
      });
      toast.success('Incident forwarded & assigned successfully.');
      setAssignModal(null);
      setAssignUserId('');
      setAssignRemarks('');
      loadAll();
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const q = search.trim().toUpperCase();
  const filteredViolations = violations.filter(
    (v) =>
      !q ||
      v.referenceNumber.toUpperCase().includes(q) ||
      v.vehicleRegistration.toUpperCase().includes(q) ||
      v.description.toUpperCase().includes(q)
  );
  const filteredIncidents = incidents.filter(
    (inc) =>
      !q ||
      inc.referenceNumber.toUpperCase().includes(q) ||
      inc.title.toUpperCase().includes(q) ||
      inc.description.toUpperCase().includes(q)
  );

  return (
    <div className="space-y-4">
      {/* Sub-tabs */}
      <div className="grid grid-cols-2 gap-2 rounded-sm border border-[#D7C9BA] bg-[#FAF7F2]/95 p-1.5 shadow-sm">
        <button
          type="button"
          onClick={() => setSubTab('violations')}
          className={`flex min-h-[42px] items-center justify-center gap-2 rounded-sm text-xs font-bold ${
            subTab === 'violations'
              ? 'bg-[#4E342E] text-white'
              : 'text-[#3E2723] hover:bg-[#EFE6D8]'
          }`}
        >
          <AlertOctagon className="h-4 w-4" />
          Violations ({violations.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('incidents')}
          className={`flex min-h-[42px] items-center justify-center gap-2 rounded-sm text-xs font-bold ${
            subTab === 'incidents'
              ? 'bg-[#4E342E] text-white'
              : 'text-[#3E2723] hover:bg-[#EFE6D8]'
          }`}
        >
          <AlertTriangle className="h-4 w-4" />
          Incidents &amp; Forwarding ({incidents.length})
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 py-12 text-xs font-semibold text-[#5D4037]">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading violations &amp; incidents...
        </div>
      ) : subTab === 'violations' ? (
        <div className="space-y-4">
          {/* Violation Form */}
          <form
            onSubmit={handleSubmitViolation}
            className="rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-4 shadow-sm sm:p-5"
          >
            <h3 className="mb-3 flex items-center gap-2 border-b border-[#D7C9BA] pb-2 text-sm font-bold text-[#3E2723]">
              <AlertOctagon className="h-4 w-4 text-[#B91C1C]" />
              Record Suspected Violation
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-bold uppercase text-[#3E2723]">
                  Linked Vehicle Inspection *
                </label>
                <select
                  value={vioForm.inspectionId}
                  onChange={(e) => setVioForm({ ...vioForm, inspectionId: e.target.value })}
                  className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 text-xs font-semibold text-[#3E2723]"
                >
                  <option value="">Select Inspection Reference</option>
                  {inspections.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.referenceNumber} — {i.vehicle?.registrationNumber} ({i.driver?.fullName || 'No driver'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-[11px] font-bold uppercase text-[#3E2723]">
                  Violation Category
                </label>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3 lg:grid-cols-5">
                  {VIOLATION_CATS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => setVioForm({ ...vioForm, category: c.value })}
                      className={`min-h-[40px] rounded-sm border px-2 text-[11px] font-bold ${
                        vioForm.category === c.value
                          ? 'border-[#4E342E] bg-[#4E342E] text-white'
                          : 'border-[#D7C9BA] bg-white text-[#3E2723] hover:bg-[#EFE6D8]'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-[11px] font-bold uppercase text-[#3E2723]">
                  Severity
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {SEVERITIES.map((sev) => (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => setVioForm({ ...vioForm, severity: sev })}
                      className={`min-h-[44px] rounded-sm border text-[11px] font-bold ${
                        vioForm.severity === sev
                          ? 'border-[#991B1B] bg-[#991B1B] text-white'
                          : 'border-[#D7C9BA] bg-white text-[#3E2723] hover:bg-[#EFE6D8]'
                      }`}
                    >
                      {sev}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-bold uppercase text-[#3E2723]">
                  Description &amp; Observations *
                </label>
                <textarea
                  rows={2}
                  value={vioForm.description}
                  onChange={(e) => setVioForm({ ...vioForm, description: e.target.value })}
                  placeholder="Describe suspected violation details..."
                  className="w-full rounded-sm border border-[#C8B29A] bg-white px-3 py-2 text-xs text-[#3E2723]"
                />
              </div>

              {evidenceList.length > 0 && (
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-[11px] font-bold uppercase text-[#3E2723]">
                    Attach Evidence from Module 5 (Optional)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {evidenceList.slice(0, 12).map((ev) => {
                      const picked = vioForm.evidenceIds.includes(ev.id);
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => toggleEvidenceId(setVioForm, ev.id)}
                          className={`rounded-sm border px-2.5 py-1.5 font-mono text-[10px] font-bold ${
                            picked
                              ? 'border-[#4E342E] bg-[#4E342E] text-white'
                              : 'border-[#D7C9BA] bg-white text-[#3E2723]'
                          }`}
                        >
                          {ev.referenceNumber}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-sm bg-[#991B1B] px-5 text-xs font-bold text-white hover:bg-[#7F1D1D] sm:w-auto"
            >
              <Send className="h-4 w-4" />
              {saving ? 'Reporting...' : 'Report Violation & Alert Supervisors'}
            </button>
          </form>

          {/* Violations Table */}
          <div className="overflow-hidden rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 shadow-sm">
            <div className="flex flex-col justify-between gap-2 border-b border-[#D7C9BA] bg-[#EFE6D8] px-4 py-3 sm:flex-row sm:items-center">
              <h3 className="text-sm font-bold text-[#3E2723]">Recorded Violations</h3>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6D4C41]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search ref or vehicle..."
                  className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white pl-8 pr-3 text-xs text-[#3E2723]"
                />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-[#D7C9BA] text-xs">
                <thead className="bg-[#F5EFE6]">
                  <tr>
                    <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                      Ref / Vehicle
                    </th>
                    <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                      Category
                    </th>
                    <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                      Severity
                    </th>
                    <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                      Status
                    </th>
                    <th className="px-4 py-2.5 text-right text-[11px] font-bold uppercase text-[#3E2723]">
                      Report
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6DACB] bg-white">
                  {filteredViolations.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-[#6D4C41]">
                        No violations recorded yet.
                      </td>
                    </tr>
                  ) : (
                    filteredViolations.map((v) => (
                      <tr key={v.id} className="hover:bg-[#F5EFE6]">
                        <td className="px-4 py-3">
                          <p className="font-mono font-bold text-[#3E2723]">{v.referenceNumber}</p>
                          <p className="font-mono text-[11px] text-[#6D4C41]">
                            {v.vehicleRegistration}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#3E2723]">
                            {v.category.replace(/_/g, ' ')}
                          </p>
                          <p className="line-clamp-1 text-[11px] text-[#6D4C41]">{v.description}</p>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-sm border px-2 py-0.5 text-[10px] font-bold ${
                              SEVERITY_BADGE[v.severity] || SEVERITY_BADGE.MEDIUM
                            }`}
                          >
                            {v.severity}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-bold text-[#3E2723]">{v.status}</td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setReportItem({ kind: 'VIOLATION', data: v })}
                            className="inline-flex items-center gap-1 rounded-sm border border-[#5D4037] bg-white px-2.5 py-1 text-[11px] font-bold text-[#3E2723] hover:bg-[#EFE6D8]"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            View / Print
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Incident Form */}
          <form
            onSubmit={handleSubmitIncident}
            className="rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-4 shadow-sm sm:p-5"
          >
            <h3 className="mb-3 flex items-center gap-2 border-b border-[#D7C9BA] pb-2 text-sm font-bold text-[#3E2723]">
              <AlertTriangle className="h-4 w-4 text-[#B45309]" />
              Register Incident &amp; Trigger Supervisory Alert
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <select
                value={incForm.checkPostId}
                onChange={(e) => setIncForm({ ...incForm, checkPostId: e.target.value })}
                className="min-h-[44px] rounded-sm border border-[#C8B29A] bg-white px-3 text-xs font-semibold text-[#3E2723]"
              >
                <option value="">Select Check Post *</option>
                {checkPosts.map((cp) => (
                  <option key={cp.id} value={cp.id}>
                    {cp.checkPostCode} — {cp.name}
                  </option>
                ))}
              </select>

              <select
                value={incForm.inspectionId}
                onChange={(e) => setIncForm({ ...incForm, inspectionId: e.target.value })}
                className="min-h-[44px] rounded-sm border border-[#C8B29A] bg-white px-3 text-xs font-semibold text-[#3E2723]"
              >
                <option value="">Link Inspection (Optional)</option>
                {inspections.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.referenceNumber} — {i.vehicle?.registrationNumber}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={incForm.title}
                onChange={(e) => setIncForm({ ...incForm, title: e.target.value })}
                placeholder="Incident Title *"
                className="min-h-[44px] rounded-sm border border-[#C8B29A] bg-white px-3 text-xs text-[#3E2723]"
              />

              <div className="grid grid-cols-4 gap-1.5">
                {SEVERITIES.map((sev) => (
                  <button
                    key={sev}
                    type="button"
                    onClick={() => setIncForm({ ...incForm, severity: sev })}
                    className={`min-h-[44px] rounded-sm border text-[10px] font-bold ${
                      incForm.severity === sev
                        ? 'border-[#4E342E] bg-[#4E342E] text-white'
                        : 'border-[#D7C9BA] bg-white text-[#3E2723]'
                    }`}
                  >
                    {sev}
                  </button>
                ))}
              </div>

              <textarea
                rows={2}
                value={incForm.description}
                onChange={(e) => setIncForm({ ...incForm, description: e.target.value })}
                placeholder="Detailed incident description *"
                className="rounded-sm border border-[#C8B29A] bg-white px-3 py-2 text-xs text-[#3E2723] sm:col-span-2"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-sm bg-[#4E342E] px-5 text-xs font-bold text-white hover:bg-[#3E2723] sm:w-auto"
            >
              <Send className="h-4 w-4" />
              Register Incident
            </button>
          </form>

          {/* Incident Cards with Workflow Status & Action Timeline */}
          <div className="space-y-3">
            {filteredIncidents.length === 0 ? (
              <p className="rounded-sm border border-dashed border-[#C8B29A] bg-[#FFFDF9]/95 py-10 text-center text-xs text-[#6D4C41]">
                No incidents recorded yet.
              </p>
            ) : (
              filteredIncidents.map((inc) => (
                <div
                  key={inc.id}
                  className="rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-4 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#D7C9BA] pb-2.5">
                    <div>
                      <p className="font-mono text-xs font-extrabold text-[#3E2723]">
                        {inc.referenceNumber} · {inc.checkPost?.checkPostCode}
                      </p>
                      <h4 className="text-sm font-bold text-[#3E2723]">{inc.title}</h4>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`rounded-sm border px-2 py-0.5 text-[10px] font-bold ${
                          SEVERITY_BADGE[inc.severity] || SEVERITY_BADGE.MEDIUM
                        }`}
                      >
                        {inc.severity}
                      </span>
                      <button
                        type="button"
                        onClick={() => setReportItem({ kind: 'INCIDENT', data: inc })}
                        className="inline-flex items-center gap-1 rounded-sm border border-[#5D4037] bg-white px-2.5 py-1 text-[11px] font-bold text-[#3E2723] hover:bg-[#EFE6D8]"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Report
                      </button>
                    </div>
                  </div>

                  <p className="mt-2 text-xs text-[#5D4037]">{inc.description}</p>

                  {/* Chronological Action Metadata */}
                  <div className="mt-3 flex flex-wrap items-center gap-3 bg-[#F5EFE6] px-3 py-2 text-[11px] text-[#5D4037]">
                    <span className="flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {new Date(inc.occurredAt).toLocaleString('en-IN')}
                    </span>
                    <span>
                      Reported by: <strong>{inc.reportedBy?.fullName}</strong>
                    </span>
                    <span>
                      Assigned to:{' '}
                      <strong>{inc.assignedTo?.fullName || 'Unassigned'}</strong>
                    </span>
                  </div>

                  {isSupervisor && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <div className="grid flex-1 grid-cols-2 gap-1.5 sm:grid-cols-4">
                        {INCIDENT_STATUS_BUTTONS.map((st) => (
                          <button
                            key={st.value}
                            type="button"
                            onClick={() => handleUpdateIncidentStatus(inc.id, st.value)}
                            className={`min-h-[44px] rounded-sm border text-[10px] font-bold sm:min-h-[38px] ${
                              inc.status === st.value
                                ? 'border-[#4E342E] bg-[#4E342E] text-white'
                                : 'border-[#D7C9BA] bg-white text-[#3E2723] hover:bg-[#EFE6D8]'
                            }`}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => setAssignModal(inc)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-sm border border-[#4E342E] bg-[#5D4037] px-3 text-[11px] font-bold text-white hover:bg-[#4E342E] sm:min-h-[38px]"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        Assign
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Assign Modal */}
      {assignModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B180D]/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAssignSubmit}
            className="w-full max-w-md space-y-3 rounded-sm border border-[#C8B29A] bg-[#FFFDF9] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#D7C9BA] pb-2">
              <h3 className="text-sm font-bold text-[#3E2723]">
                Forward &amp; Assign — {assignModal.referenceNumber}
              </h3>
              <button type="button" onClick={() => setAssignModal(null)}>
                <X className="h-4 w-4 text-[#5D4037]" />
              </button>
            </div>
            <select
              value={assignUserId}
              onChange={(e) => setAssignUserId(e.target.value)}
              className="min-h-[42px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 text-xs font-semibold text-[#3E2723]"
              required
            >
              <option value="">Select Supervisory Officer</option>
              {supervisors.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName} ({u.role})
                </option>
              ))}
            </select>
            <textarea
              rows={2}
              value={assignRemarks}
              onChange={(e) => setAssignRemarks(e.target.value)}
              placeholder="Instructions / remarks..."
              className="w-full rounded-sm border border-[#C8B29A] bg-white px-3 py-2 text-xs text-[#3E2723]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAssignModal(null)}
                className="rounded-sm border border-[#5D4037] bg-white px-4 py-2 text-xs font-bold text-[#3E2723]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-sm bg-[#4E342E] px-4 py-2 text-xs font-bold text-white"
              >
                Confirm Assign
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Printable Report Modal */}
      {reportItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B180D]/60 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setReportItem(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-sm border border-[#C8B29A] bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between border-b-2 border-[#4E342E] pb-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#6D4C41]">
                  Shivamogga District Police · Digital Report
                </p>
                <h2 className="font-mono text-lg font-extrabold text-[#3E2723]">
                  {reportItem.data.referenceNumber}
                </h2>
              </div>
              <button type="button" onClick={() => setReportItem(null)} className="print:hidden">
                <X className="h-5 w-5 text-[#5D4037]" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs text-[#3E2723]">
              <p>
                <strong>Type:</strong> {reportItem.kind}
              </p>
              <p>
                <strong>Severity:</strong> {reportItem.data.severity}
              </p>
              <p>
                <strong>Status:</strong> {reportItem.data.status}
              </p>
              <p>
                <strong>Check Post:</strong> {reportItem.data.checkPost?.checkPostCode} —{' '}
                {reportItem.data.checkPost?.name}
              </p>
              <p>
                <strong>Date / Time:</strong>{' '}
                {new Date(reportItem.data.occurredAt).toLocaleString('en-IN')}
              </p>
              {reportItem.data.vehicleRegistration && (
                <p>
                  <strong>Vehicle Reg:</strong>{' '}
                  <span className="font-mono font-bold">
                    {reportItem.data.vehicleRegistration}
                  </span>
                </p>
              )}
              <div className="rounded-sm border border-[#D7C9BA] bg-[#F5EFE6] p-3">
                <strong>Description:</strong>
                <p className="mt-1">{reportItem.data.description}</p>
              </div>
              <p>
                <strong>Evidence Attached:</strong>{' '}
                {reportItem.data.evidence?.length
                  ? reportItem.data.evidence.map((e) => e.referenceNumber).join(', ')
                  : 'None'}
              </p>
            </div>

            <div className="mt-5 flex justify-end gap-2 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-sm bg-[#4E342E] px-4 py-2 text-xs font-bold text-white"
              >
                <Printer className="h-4 w-4" />
                Print Report
              </button>
              <button
                type="button"
                onClick={() => setReportItem(null)}
                className="rounded-sm border border-[#5D4037] bg-white px-4 py-2 text-xs font-bold text-[#3E2723]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
