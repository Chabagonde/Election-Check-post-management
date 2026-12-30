import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Banknote,
  Package,
  AlertOctagon,
  ShieldAlert,
  Camera,
  Upload,
  Trash2,
  Save,
  Search,
  Loader2,
  UserCheck,
  CheckCircle2,
  Clock,
  Plus,
} from 'lucide-react';
import toast from 'react-hot-toast';
import EntryModal from '../common/EntryModal';
import VoiceMicButton from '../common/VoiceMicButton';
import { inspectionApi } from '../../services/inspectionApi';
import { useAuth } from '../../hooks/useAuth';
import { extractApiError } from '../../utils/formatters';

const FINDING_CATEGORIES = [
  {
    key: 'CLEAR',
    label: 'CLEAR / NO ISSUE',
    reviewStatus: 'RECORDED',
    activeClass: 'border-[#166534] bg-[#166534] text-white',
    badgeClass: 'border-[#166534] bg-green-50 text-[#166534]',
    isFlagged: false,
  },
  {
    key: 'REQUIRES_VERIFICATION',
    label: 'REQUIRES VERIFICATION',
    reviewStatus: 'FLAGGED_FOR_REVIEW',
    activeClass: 'border-[#B45309] bg-[#B45309] text-white',
    badgeClass: 'border-[#B45309] bg-amber-50 text-[#92400E]',
    isFlagged: true,
  },
  {
    key: 'SUSPECTED_VIOLATION',
    label: 'SUSPECTED VIOLATION',
    reviewStatus: 'ESCALATED',
    activeClass: 'border-[#B91C1C] bg-[#B91C1C] text-white',
    badgeClass: 'border-[#B91C1C] bg-red-50 text-[#991B1B]',
    isFlagged: true,
  },
  {
    key: 'DETAINED_SEIZED',
    label: 'DETAINED / SEIZED',
    reviewStatus: 'ESCALATED',
    activeClass: 'border-[#7F1D1D] bg-[#7F1D1D] text-white',
    badgeClass: 'border-[#7F1D1D] bg-red-100 text-[#7F1D1D]',
    isFlagged: true,
  },
];

const UNIT_OPTIONS = ['boxes', 'kg', 'bags', 'liters', 'units', 'bundles', 'cartons'];

const formatINR = (num) => {
  const n = Number(num);
  if (!Number.isFinite(n)) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(n);
};

function PhotoPickerRow({ label, file, onSelect, onRemove }) {
  const camRef = useRef(null);
  const upRef = useRef(null);
  const [preview, setPreview] = useState('');

  useEffect(() => {
    if (!file) {
      setPreview('');
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const handleChange = (e) => {
    const picked = e.target.files?.[0];
    if (!picked) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(picked.type)) {
      toast.error('Please pick a JPG, PNG, or WebP photo.');
      return;
    }
    onSelect(picked);
  };

  return (
    <div>
      <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-[#3E2723]">
        {label}
      </p>
      <input
        ref={camRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleChange}
        className="hidden"
      />
      <input
        ref={upRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleChange}
        className="hidden"
      />
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => camRef.current?.click()}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-sm bg-[#4E342E] px-3 text-xs font-bold text-white hover:bg-[#3E2723]"
        >
          <Camera className="h-4 w-4" />
          Capture Live Photo
        </button>
        <button
          type="button"
          onClick={() => upRef.current?.click()}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-sm border border-[#5D4037] bg-white px-3 text-xs font-bold text-[#3E2723] hover:bg-[#EFE6D8]"
        >
          <Upload className="h-4 w-4" />
          Upload Photo
        </button>
      </div>

      {file && (
        <div className="mt-2.5 flex flex-col gap-2 rounded-sm border border-[#D7C9BA] bg-white p-2.5 sm:flex-row sm:items-center">
          {preview && (
            <img
              src={preview}
              alt={label}
              className="h-16 w-24 shrink-0 rounded-sm border border-[#C8B29A] object-cover"
            />
          )}
          <div className="min-w-0 flex-1 text-[11px]">
            <p className="truncate font-bold text-[#3E2723]">{file.name}</p>
            <p className="text-[#6D4C41]">{(file.size / 1024).toFixed(1)} KB</p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (camRef.current) camRef.current.value = '';
              if (upRef.current) upRef.current.value = '';
              onRemove();
            }}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-sm border border-[#B91C1C] bg-red-50 px-2.5 text-[11px] font-bold text-[#991B1B] hover:bg-red-100"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Remove
          </button>
        </div>
      )}
    </div>
  );
}

const createEmptyState = () => ({
  cashFound: false,
  declaredCash: '',
  actualCash: '',
  cashPurpose: '',
  cashDocs: '',
  goodsDescription: '',
  goodsQty: '',
  goodsUnit: 'boxes',
  goodsEstimatedValue: '',
  goodsPurpose: '',
  goodsDocs: '',
  findingCategory: 'CLEAR',
  hasSuspectedViolation: false,
  violationItemType: '',
  violationDescription: '',
  hasSeizedItems: false,
  seizedDescription: '',
  seizedQuantity: '',
  seizedReference: '',
  supervisoryName: '',
  supervisoryRemarks: '',
});

export default function CashGoodsPanel({ preselectedInspectionId = '' }) {
  const { user } = useAuth();

  const [inspections, setInspections] = useState([]);
  const [inspSearch, setInspSearch] = useState('');
  const [selectedInspectionId, setSelectedInspectionId] = useState(preselectedInspectionId);
  const [state, setState] = useState(() => createEmptyState());

  const [cashPhoto, setCashPhoto] = useState(null);
  const [goodsPhoto, setGoodsPhoto] = useState(null);
  const [seizedPhoto, setSeizedPhoto] = useState(null);

  const [saving, setSaving] = useState(false);
  const [recordTimestamp, setRecordTimestamp] = useState(() => new Date());

  // Summary table state
  const [summarySearch, setSummarySearch] = useState('');
  const [cashHistory, setCashHistory] = useState([]);
  const [goodsHistory, setGoodsHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [showEntryModal, setShowEntryModal] = useState(false);

  useEffect(() => {
    if (preselectedInspectionId) {
      setSelectedInspectionId(preselectedInspectionId);
    }
  }, [preselectedInspectionId]);

  const loadInspections = useCallback(async () => {
    try {
      const data = await inspectionApi.listInspections({
        search: inspSearch.trim(),
        limit: 40,
      });
      const list = data.inspections || [];
      setInspections(list);
      if (!selectedInspectionId && list.length > 0) {
        setSelectedInspectionId(list[0].id);
      }
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to load inspections.'));
    }
  }, [inspSearch, selectedInspectionId]);

  useEffect(() => {
    const t = setTimeout(() => loadInspections(), 200);
    return () => clearTimeout(t);
  }, [loadInspections]);

  const loadSummaryHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const [cashList, goodsList] = await Promise.all([
        inspectionApi.listCashInspections({ limit: 40 }),
        inspectionApi.listGoodsInspections({ limit: 40 }),
      ]);
      setCashHistory(cashList);
      setGoodsHistory(goodsList);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load cash & goods summary.'));
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSummaryHistory();
  }, [loadSummaryHistory]);

  const selectedInspection = inspections.find((i) => i.id === selectedInspectionId);
  const activeFinding =
    FINDING_CATEGORIES.find((f) => f.key === state.findingCategory) || FINDING_CATEGORIES[0];

  const update = (key, value) => setState((prev) => ({ ...prev, [key]: value }));

  const cashDiscrepancy = useMemo(() => {
    if (!state.cashFound) return 0;
    const dec = Number(state.declaredCash) || 0;
    const act = Number(state.actualCash) || 0;
    return Number((act - dec).toFixed(2));
  }, [state.cashFound, state.declaredCash, state.actualCash]);

  const handleSaveAll = async (e) => {
    e.preventDefault();
    if (!selectedInspectionId || !selectedInspection) {
      toast.error('Please select a linked Vehicle Inspection first.');
      return;
    }

    const hasGoodsInput = state.goodsDescription.trim().length >= 3;
    if (!state.cashFound && !hasGoodsInput && !state.hasSuspectedViolation && !state.hasSeizedItems) {
      toast.error(
        'Record cash found, goods/materials description, suspected violation, or seized items before saving.'
      );
      return;
    }

    if (state.cashFound && (state.declaredCash === '' || state.actualCash === '')) {
      toast.error('Enter both Declared and Actual Cash amounts.');
      return;
    }

    if (state.hasSuspectedViolation && !state.violationDescription.trim()) {
      toast.error('Describe the suspected violation involving prohibited/restricted materials.');
      return;
    }

    if (state.hasSeizedItems && !state.seizedDescription.trim()) {
      toast.error('Enter detailed descriptions for the detained/seized items.');
      return;
    }

    setSaving(true);
    const savedParts = [];
    const nowTime = new Date();
    setRecordTimestamp(nowTime);

    const commonMetaLines = [
      `Finding: ${activeFinding.label}`,
      `Inspecting Officer: ${user?.fullName || user?.username} (${user?.badgeNumber || user?.username})`,
      state.supervisoryName.trim() ? `Supervisory Officer: ${state.supervisoryName.trim()}` : '',
      state.supervisoryRemarks.trim()
        ? `Supervisory Remarks: ${state.supervisoryRemarks.trim()}`
        : '',
      state.hasSeizedItems
        ? `SEIZED/DETAINED: ${state.seizedDescription.trim()} | Qty: ${
            state.seizedQuantity.trim() || 'N/A'
          } | Ref: ${state.seizedReference.trim() || 'N/A'}`
        : '',
    ]
      .filter(Boolean)
      .join(' | ');

    try {
      // 1. Optional Suspected Violation record
      let createdViolation = null;
      if (state.hasSuspectedViolation) {
        const desc = [
          state.violationItemType.trim() ? `[${state.violationItemType.trim()}]` : '',
          state.violationDescription.trim(),
          state.hasSeizedItems
            ? `Seized Ref: ${state.seizedReference.trim() || 'N/A'}`
            : '',
        ]
          .filter(Boolean)
          .join(' ');
        const cat = state.violationItemType.toLowerCase().includes('cash')
          ? 'UNDECLARED_CASH'
          : state.violationItemType.toLowerCase().includes('liquor') ||
            state.violationItemType.toLowerCase().includes('ban') ||
            state.violationItemType.toLowerCase().includes('prohibit')
          ? 'PROHIBITED_GOODS'
          : 'MCC_SUSPECTED_VIOLATION';
        createdViolation = await inspectionApi.createViolation({
          inspectionId: selectedInspectionId,
          category: cat,
          severity: state.hasSeizedItems ? 'CRITICAL' : 'HIGH',
          description: desc.slice(0, 950),
        });
        savedParts.push(`Violation ${createdViolation.referenceNumber}`);
      }

      // 2. Cash Inspection record
      if (state.cashFound) {
        const cashRemarks = [
          state.cashPurpose.trim() ? `Purpose/Source: ${state.cashPurpose.trim()}` : '',
          state.cashDocs.trim() ? `Docs: ${state.cashDocs.trim()}` : '',
          commonMetaLines,
        ]
          .filter(Boolean)
          .join(' | ');

        const cashRec = await inspectionApi.createCashInspection({
          inspectionId: selectedInspectionId,
          declaredAmount: Number(state.declaredCash) || 0,
          inspectedAmount: Number(state.actualCash) || 0,
          currency: 'INR',
          inspectedAt: nowTime.toISOString(),
          reviewStatus: activeFinding.reviewStatus,
          remarks: cashRemarks.slice(0, 990),
        });
        savedParts.push(`Cash ${cashRec.referenceNumber}`);

        if (cashPhoto) {
          await inspectionApi.uploadGoodsPhoto({
            file: cashPhoto,
            inspectionId: selectedInspectionId,
            checkPostId: selectedInspection.checkPostId,
            description: `Cash receipt/proof (${cashRec.referenceNumber})`,
          });
          savedParts.push('Cash photo');
        }
      }

      // 3. Goods & Materials Inspection record
      if (hasGoodsInput) {
        const goodsRemarks = [
          state.goodsPurpose.trim() ? `Purpose: ${state.goodsPurpose.trim()}` : '',
          state.goodsDocs.trim() ? `Docs: ${state.goodsDocs.trim()}` : '',
          commonMetaLines,
        ]
          .filter(Boolean)
          .join(' | ');

        const goodsRec = await inspectionApi.createGoodsInspection({
          inspectionId: selectedInspectionId,
          goodsDescription: state.goodsDescription.trim(),
          quantity: Number(state.goodsQty) > 0 ? Number(state.goodsQty) : 1,
          unit: state.goodsUnit || 'units',
          estimatedValue: Number(state.goodsEstimatedValue) || 0,
          hasDiscrepancy: activeFinding.isFlagged,
          reviewStatus: activeFinding.reviewStatus,
          remarks: goodsRemarks.slice(0, 990),
        });
        savedParts.push(`Goods ${goodsRec.referenceNumber}`);

        if (goodsPhoto) {
          await inspectionApi.uploadGoodsPhoto({
            file: goodsPhoto,
            inspectionId: selectedInspectionId,
            checkPostId: selectedInspection.checkPostId,
            description: `Goods & bill photo (${goodsRec.referenceNumber})`,
          });
          savedParts.push('Goods photo');
        }
      }

      // 4. Seized items photo (even if only seizure toggle used)
      if (state.hasSeizedItems && seizedPhoto) {
        await inspectionApi.uploadGoodsPhoto({
          file: seizedPhoto,
          inspectionId: selectedInspectionId,
          checkPostId: selectedInspection.checkPostId,
          description: `Seized/detained item: ${state.seizedDescription.trim().slice(0, 120)}`,
        });
        savedParts.push('Seized item photo');
      }

      toast.success(`Saved: ${savedParts.join(', ')}`);
      setState(createEmptyState());
      setCashPhoto(null);
      setGoodsPhoto(null);
      setSeizedPhoto(null);
      loadSummaryHistory();
      setShowEntryModal(false);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to save cash & goods inspection.'));
    } finally {
      setSaving(false);
    }
  };

  // Combine Cash & Goods history for unified search
  const combinedSummary = useMemo(() => {
    const q = summarySearch.trim().toUpperCase();
    const cashRows = cashHistory.map((r) => ({
      id: `cash-${r.id}`,
      type: 'CASH',
      ref: r.referenceNumber,
      inspectionRef: r.inspection?.referenceNumber || '—',
      vehicleReg: r.inspection?.vehicle?.registrationNumber || '—',
      summary: `Declared ${formatINR(r.declaredAmount)} / Actual ${formatINR(r.inspectedAmount)}`,
      status: r.reviewStatus,
      flagged: r.hasDiscrepancy,
      officer: r.officer?.fullName || '—',
      date: r.inspectedAt,
      remarks: r.remarks || '',
    }));

    const goodsRows = goodsHistory.map((r) => ({
      id: `goods-${r.id}`,
      type: 'GOODS',
      ref: r.referenceNumber,
      inspectionRef: r.inspection?.referenceNumber || '—',
      vehicleReg: r.vehicle?.registrationNumber || '—',
      summary: `${r.goodsDescription} (${r.quantity} ${r.unit}, Est. ${formatINR(r.estimatedValue)})`,
      status: r.reviewStatus,
      flagged: r.hasDiscrepancy,
      officer: r.officer?.fullName || '—',
      date: r.createdAt,
      remarks: r.remarks || '',
    }));

    return [...cashRows, ...goodsRows]
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .filter((row) => {
        if (!q) return true;
        return (
          row.inspectionRef.toUpperCase().includes(q) ||
          row.vehicleReg.toUpperCase().includes(q) ||
          row.ref.toUpperCase().includes(q) ||
          row.summary.toUpperCase().includes(q)
        );
      });
  }, [cashHistory, goodsHistory, summarySearch]);

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 px-4 py-3 shadow-sm">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-bold text-[#3E2723]">
            <Banknote className="h-4 w-4 text-[#5D4037]" />
            Cash &amp; Goods Inspection Management
          </h2>
          <p className="text-[11px] text-[#6D4C41]">
            Log declared/inspected cash, goods, suspected violations, or detained/seized items.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowEntryModal(true)}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-sm bg-[#4E342E] px-4 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#3E2723]"
        >
          <Plus className="h-4 w-4" />
          Log Cash / Goods
        </button>
      </div>

      {/* Pop-Up Modal Containing Existing Cash & Goods Form */}
      <EntryModal
        open={showEntryModal}
        onClose={() => setShowEntryModal(false)}
        title="Log Cash & Goods Inspection"
        subtitle="Cash, Goods, Violations & Seizure Details"
        icon={Banknote}
      >
        <form onSubmit={handleSaveAll} className="space-y-4" noValidate>
        {/* 1. Link to Vehicle Inspection */}
        <section className="rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-4 shadow-sm sm:p-5">
          <h2 className="mb-3 flex items-center gap-2 border-b border-[#D7C9BA] pb-2.5 text-sm font-bold text-[#3E2723]">
            <Banknote className="h-4 w-4 text-[#5D4037]" />
            Link to Vehicle Inspection (Module 4)
          </h2>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6D4C41]" />
              <input
                type="text"
                value={inspSearch}
                onChange={(e) => setInspSearch(e.target.value)}
                placeholder="Search Ref (SG6W-2912-001) or Vehicle No..."
                className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white pl-9 pr-3 text-xs text-[#3E2723] placeholder-[#A1887F] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]"
              />
            </div>

            <select
              value={selectedInspectionId}
              onChange={(e) => setSelectedInspectionId(e.target.value)}
              className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 text-xs font-semibold text-[#3E2723] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]"
            >
              <option value="">Select Inspection Record</option>
              {inspections.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.referenceNumber} — {i.vehicle?.registrationNumber} ({i.checkPost?.checkPostCode})
                </option>
              ))}
            </select>
          </div>

          {selectedInspection && (
            <div className="mt-3 flex flex-wrap items-center gap-4 rounded-sm border border-[#D7C9BA] bg-[#F5EFE6] px-3 py-2 text-xs text-[#3E2723]">
              <span>
                <strong>Ref:</strong>{' '}
                <span className="font-mono font-bold">{selectedInspection.referenceNumber}</span>
              </span>
              <span>
                <strong>Vehicle:</strong>{' '}
                <span className="font-mono font-bold">
                  {selectedInspection.vehicle?.registrationNumber}
                </span>
              </span>
              <span>
                <strong>Check Post:</strong> {selectedInspection.checkPost?.checkPostCode} —{' '}
                {selectedInspection.checkPost?.name}
              </span>
            </div>
          )}
        </section>

        {/* 2. Cash Inspection Details */}
        <section className="rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-4 shadow-sm sm:p-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border border-[#D7C9BA] bg-[#EFE6D8] text-[#4E342E]">
                <Banknote className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#3E2723]">Cash Found?</h3>
                <p className="text-[11px] text-[#6D4C41]">
                  Select Yes to record declared vs actual cash amounts and proof receipts
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:w-48">
              <button
                type="button"
                onClick={() => update('cashFound', true)}
                className={`min-h-[44px] rounded-sm border text-sm font-bold transition-colors ${
                  state.cashFound
                    ? 'border-[#4E342E] bg-[#4E342E] text-white'
                    : 'border-[#D7C9BA] bg-white text-[#3E2723] hover:bg-[#EFE6D8]'
                }`}
              >
                Yes
              </button>
              <button
                type="button"
                onClick={() => {
                  update('cashFound', false);
                  setCashPhoto(null);
                }}
                className={`min-h-[44px] rounded-sm border text-sm font-bold transition-colors ${
                  !state.cashFound
                    ? 'border-[#4E342E] bg-[#4E342E] text-white'
                    : 'border-[#D7C9BA] bg-white text-[#3E2723] hover:bg-[#EFE6D8]'
                }`}
              >
                No
              </button>
            </div>
          </div>

          {state.cashFound && (
            <div className="mt-4 space-y-4 rounded-sm border border-[#D7C9BA] bg-[#F5EFE6]/70 p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase text-[#3E2723]">
                    Declared Cash Amount (INR) <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    value={state.declaredCash}
                    onChange={(e) => update('declaredCash', e.target.value)}
                    placeholder="0.00"
                    className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 text-sm font-semibold text-[#3E2723] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase text-[#3E2723]">
                    Actual / Identified Cash (INR) <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    value={state.actualCash}
                    onChange={(e) => update('actualCash', e.target.value)}
                    placeholder="0.00"
                    className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 text-sm font-semibold text-[#3E2723] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase text-[#3E2723]">
                    Calculated Discrepancy
                  </label>
                  <div
                    className={`flex min-h-[44px] items-center rounded-sm border px-3 font-mono text-sm font-bold ${
                      Math.abs(cashDiscrepancy) > 0.009
                        ? 'border-[#B91C1C] bg-red-50 text-[#991B1B]'
                        : 'border-[#166534] bg-green-50 text-[#166534]'
                    }`}
                  >
                    {formatINR(cashDiscrepancy)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase text-[#3E2723]">
                    Purpose / Source of Cash
                  </label>
                  <input
                    type="text"
                    value={state.cashPurpose}
                    onChange={(e) => update('cashPurpose', e.target.value)}
                    placeholder="Declared purpose or source..."
                    className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 text-xs text-[#3E2723] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase text-[#3E2723]">
                    Supporting Documentation Details
                  </label>
                  <input
                    type="text"
                    value={state.cashDocs}
                    onChange={(e) => update('cashDocs', e.target.value)}
                    placeholder="Bank withdrawal slip, invoice, receipt..."
                    className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 text-xs text-[#3E2723] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]"
                  />
                </div>
              </div>

              <PhotoPickerRow
                label="Receipts / Cash Proof Photo"
                file={cashPhoto}
                onSelect={setCashPhoto}
                onRemove={() => setCashPhoto(null)}
              />
            </div>
          )}
        </section>

        {/* 3. Goods & Materials Inspection Details */}
        <section className="rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center gap-2.5 border-b border-[#D7C9BA] pb-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border border-[#D7C9BA] bg-[#EFE6D8] text-[#4E342E]">
              <Package className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#3E2723]">
                Goods &amp; Materials Inspection Details
              </h3>
              <p className="text-[11px] text-[#6D4C41]">
                Record carried goods, quantity, estimated value, and bills/challans
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <label className="block text-[11px] font-bold uppercase text-[#3E2723]">
                  Goods / Materials Description
                </label>
                <VoiceMicButton
                  onTranscript={(text) =>
                    setState((prev) => ({
                      ...prev,
                      goodsDescription: prev.goodsDescription.trim()
                        ? `${prev.goodsDescription.trim()} ${text}`
                        : text,
                    }))
                  }
                />
              </div>
              <textarea
                rows={2}
                value={state.goodsDescription}
                onChange={(e) => update('goodsDescription', e.target.value)}
                placeholder="Describe goods or materials being transported..."
                className="w-full rounded-sm border border-[#C8B29A] bg-white px-3 py-2 text-xs text-[#3E2723] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase text-[#3E2723]">
                  Quantity
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  inputMode="decimal"
                  value={state.goodsQty}
                  onChange={(e) => update('goodsQty', e.target.value)}
                  placeholder="e.g. 25"
                  className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 text-xs text-[#3E2723] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase text-[#3E2723]">
                  Unit
                </label>
                <select
                  value={state.goodsUnit}
                  onChange={(e) => update('goodsUnit', e.target.value)}
                  className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white px-2.5 text-xs font-medium text-[#3E2723] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]"
                >
                  {UNIT_OPTIONS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-[#3E2723]">
                Estimated Value (INR)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={state.goodsEstimatedValue}
                onChange={(e) => update('goodsEstimatedValue', e.target.value)}
                placeholder="0.00"
                className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 text-xs font-semibold text-[#3E2723] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-[#3E2723]">
                Declared Purpose of Transport
              </label>
              <input
                type="text"
                value={state.goodsPurpose}
                onChange={(e) => update('goodsPurpose', e.target.value)}
                placeholder="Wholesale supply, retail delivery..."
                className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 text-xs text-[#3E2723] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-[#3E2723]">
                Supporting Documentation
              </label>
              <input
                type="text"
                value={state.goodsDocs}
                onChange={(e) => update('goodsDocs', e.target.value)}
                placeholder="Bill, e-way bill, delivery challan..."
                className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 text-xs text-[#3E2723] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]"
              />
            </div>

            <div className="sm:col-span-2">
              <PhotoPickerRow
                label="Goods & Bills Photograph"
                file={goodsPhoto}
                onSelect={setGoodsPhoto}
                onRemove={() => setGoodsPhoto(null)}
              />
            </div>
          </div>
        </section>

        {/* 4. Categorise Inspection Findings */}
        <section className="rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-4 shadow-sm sm:p-5">
          <h3 className="mb-3 border-b border-[#D7C9BA] pb-2 text-sm font-bold text-[#3E2723]">
            Categorise Inspection Findings
          </h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {FINDING_CATEGORIES.map((cat) => {
              const active = state.findingCategory === cat.key;
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => update('findingCategory', cat.key)}
                  className={`min-h-[46px] rounded-sm border px-3 py-2 text-xs font-bold uppercase tracking-wide transition-colors ${
                    active
                      ? cat.activeClass
                      : 'border-[#D7C9BA] bg-white text-[#3E2723] hover:bg-[#EFE6D8]'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* 5. Suspected Violations */}
        <section
          className={`rounded-sm bg-[#FFFDF9]/95 p-4 shadow-sm sm:p-5 ${
            state.hasSuspectedViolation
              ? 'border-2 border-[#B91C1C]'
              : 'border border-[#D7C9BA]'
          }`}
        >
          <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={state.hasSuspectedViolation}
              onChange={(e) => {
                update('hasSuspectedViolation', e.target.checked);
                if (e.target.checked && state.findingCategory === 'CLEAR') {
                  update('findingCategory', 'SUSPECTED_VIOLATION');
                }
              }}
              className="h-5 w-5 rounded-none border-[#C8B29A] text-[#B91C1C] focus:ring-[#B91C1C]"
            />
            <span className="flex items-center gap-2 text-sm font-bold text-[#3E2723]">
              <AlertOctagon className="h-4 w-4 text-[#B91C1C]" />
              Suspected violation involving prohibited or restricted materials?
            </span>
          </label>

          {state.hasSuspectedViolation && (
            <div className="mt-4 grid grid-cols-1 gap-3 rounded-sm border border-[#B91C1C]/40 bg-red-50/60 p-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-bold uppercase text-[#991B1B]">
                  Type of Restricted / Prohibited Item
                </label>
                <input
                  type="text"
                  value={state.violationItemType}
                  onChange={(e) => update('violationItemType', e.target.value)}
                  placeholder="e.g. Illicit liquor, unaccounted cash above threshold, unauthorized campaign material..."
                  className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 text-xs text-[#3E2723] focus:border-[#B91C1C] focus:outline-none focus:ring-1 focus:ring-[#B91C1C]"
                />
              </div>
              <div className="sm:col-span-2">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-[11px] font-bold uppercase text-[#991B1B]">
                    Violation Description &amp; Remarks <span className="text-[#B91C1C]">*</span>
                  </label>
                  <VoiceMicButton
                    onTranscript={(text) =>
                      setState((prev) => ({
                        ...prev,
                        violationDescription: prev.violationDescription.trim()
                          ? `${prev.violationDescription.trim()} ${text}`
                          : text,
                      }))
                    }
                  />
                </div>
                <textarea
                  rows={2}
                  value={state.violationDescription}
                  onChange={(e) => update('violationDescription', e.target.value)}
                  placeholder="Provide factual observations regarding the suspected violation..."
                  className="w-full rounded-sm border border-[#C8B29A] bg-white px-3 py-2 text-xs text-[#3E2723] focus:border-[#B91C1C] focus:outline-none focus:ring-1 focus:ring-[#B91C1C]"
                />
              </div>
            </div>
          )}
        </section>

        {/* 6. Detained or Seized Items Record */}
        <section
          className={`rounded-sm bg-[#FFFDF9]/95 p-4 shadow-sm sm:p-5 ${
            state.hasSeizedItems ? 'border-2 border-[#7F1D1D]' : 'border border-[#D7C9BA]'
          }`}
        >
          <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={state.hasSeizedItems}
              onChange={(e) => {
                update('hasSeizedItems', e.target.checked);
                if (e.target.checked) update('findingCategory', 'DETAINED_SEIZED');
                else setSeizedPhoto(null);
              }}
              className="h-5 w-5 rounded-none border-[#C8B29A] text-[#7F1D1D] focus:ring-[#7F1D1D]"
            />
            <span className="flex items-center gap-2 text-sm font-bold text-[#3E2723]">
              <ShieldAlert className="h-4 w-4 text-[#7F1D1D]" />
              Items detained or seized? (Where legally applicable)
            </span>
          </label>

          {state.hasSeizedItems && (
            <div className="mt-4 space-y-3 rounded-sm border border-[#7F1D1D]/40 bg-red-50/70 p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-3">
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                    <label className="block text-[11px] font-bold uppercase text-[#7F1D1D]">
                      Detailed Item Descriptions <span className="text-[#B91C1C]">*</span>
                    </label>
                    <VoiceMicButton
                      onTranscript={(text) =>
                        setState((prev) => ({
                          ...prev,
                          seizedDescription: prev.seizedDescription.trim()
                            ? `${prev.seizedDescription.trim()} ${text}`
                            : text,
                        }))
                      }
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={state.seizedDescription}
                    onChange={(e) => update('seizedDescription', e.target.value)}
                    placeholder="Detailed description of detained/seized items..."
                    className="w-full rounded-sm border border-[#C8B29A] bg-white px-3 py-2 text-xs text-[#3E2723] focus:border-[#7F1D1D] focus:outline-none focus:ring-1 focus:ring-[#7F1D1D]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase text-[#7F1D1D]">
                    Exact Quantities
                  </label>
                  <input
                    type="text"
                    value={state.seizedQuantity}
                    onChange={(e) => update('seizedQuantity', e.target.value)}
                    placeholder="e.g. 12 sealed cartons"
                    className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 text-xs text-[#3E2723] focus:border-[#7F1D1D] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-bold uppercase text-[#7F1D1D]">
                    Supporting Record / Seizure Reference Details
                  </label>
                  <input
                    type="text"
                    value={state.seizedReference}
                    onChange={(e) => update('seizedReference', e.target.value)}
                    placeholder="Panchanama / seizure memo reference..."
                    className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 text-xs text-[#3E2723] focus:border-[#7F1D1D] focus:outline-none"
                  />
                </div>
              </div>

              <PhotoPickerRow
                label="Seized / Detained Items Photograph"
                file={seizedPhoto}
                onSelect={setSeizedPhoto}
                onRemove={() => setSeizedPhoto(null)}
              />
            </div>
          )}
        </section>

        {/* 7. Inspecting Officer & Supervisory Details */}
        <section className="rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-4 shadow-sm sm:p-5">
          <h3 className="mb-3 flex items-center gap-2 border-b border-[#D7C9BA] pb-2 text-sm font-bold text-[#3E2723]">
            <UserCheck className="h-4 w-4 text-[#5D4037]" />
            Inspecting Officer &amp; Supervisory Details
          </h3>

          <div className="mb-4 grid grid-cols-1 gap-3 rounded-sm border border-[#D7C9BA] bg-[#F5EFE6] p-3 text-xs sm:grid-cols-3">
            <div>
              <span className="text-[10px] font-bold uppercase text-[#6D4C41]">
                Inspecting Officer
              </span>
              <p className="font-bold text-[#3E2723]">{user?.fullName || user?.username}</p>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-[#6D4C41]">
                Officer ID / Badge
              </span>
              <p className="font-mono font-bold text-[#3E2723]">
                {user?.badgeNumber || user?.username}
              </p>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-[#6D4C41]">
                Check Post &amp; Timestamp
              </span>
              <p className="flex items-center gap-1 font-mono text-[11px] font-bold text-[#3E2723]">
                <Clock className="h-3 w-3" />
                {selectedInspection?.checkPost?.checkPostCode || '—'} ·{' '}
                {recordTimestamp.toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-[#3E2723]">
                Supervisory Officer Name
              </label>
              <input
                type="text"
                value={state.supervisoryName}
                onChange={(e) => update('supervisoryName', e.target.value)}
                placeholder="Reviewing / supervisory officer name"
                className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 text-xs text-[#3E2723] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]"
              />
            </div>
            <div>
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <label className="block text-[11px] font-bold uppercase text-[#3E2723]">
                  Supervisory Remarks
                </label>
                <VoiceMicButton
                  onTranscript={(text) =>
                    setState((prev) => ({
                      ...prev,
                      supervisoryRemarks: prev.supervisoryRemarks.trim()
                        ? `${prev.supervisoryRemarks.trim()} ${text}`
                        : text,
                    }))
                  }
                />
              </div>
              <input
                type="text"
                value={state.supervisoryRemarks}
                onChange={(e) => update('supervisoryRemarks', e.target.value)}
                placeholder="Review notes / sign-off comments..."
                className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 text-xs text-[#3E2723] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]"
              />
            </div>
          </div>

          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={saving || !selectedInspectionId}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-sm bg-[#4E342E] px-7 text-sm font-bold text-white shadow-md hover:bg-[#3E2723] disabled:opacity-60 sm:w-auto"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving Inspection...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  Save Cash &amp; Goods Inspection
                </>
              )}
            </button>
          </div>
        </section>
      </form>
      </EntryModal>

      {/* 8. Cash & Goods Inspection Summary List/Table */}
      <section className="overflow-hidden rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 shadow-sm">
        <div className="flex flex-col justify-between gap-2 border-b border-[#D7C9BA] bg-[#EFE6D8] px-4 py-3 sm:flex-row sm:items-center">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#3E2723]">
            <CheckCircle2 className="h-4 w-4 text-[#4E342E]" />
            Cash &amp; Goods Inspection Summary
          </h3>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6D4C41]" />
            <input
              type="text"
              value={summarySearch}
              onChange={(e) => setSummarySearch(e.target.value)}
              placeholder="Search ref or vehicle no..."
              className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white pl-8 pr-3 text-xs text-[#3E2723] placeholder-[#A1887F] focus:border-[#4E342E] focus:outline-none"
            />
          </div>
        </div>

        {historyLoading ? (
          <div className="flex items-center justify-center py-10 text-xs font-semibold text-[#5D4037]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading summary...
          </div>
        ) : combinedSummary.length === 0 ? (
          <p className="px-4 py-10 text-center text-xs text-[#6D4C41]">
            No cash or goods inspection records found.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[#D7C9BA]">
              <thead className="bg-[#F5EFE6]">
                <tr>
                  <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                    Type / Ref
                  </th>
                  <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                    Inspection / Vehicle
                  </th>
                  <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                    Findings Summary
                  </th>
                  <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                    Status
                  </th>
                  <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                    Date
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6DACB] bg-white text-xs">
                {combinedSummary.map((row) => (
                  <tr
                    key={row.id}
                    className={row.flagged ? 'bg-red-50/40' : 'hover:bg-[#F5EFE6]/60'}
                  >
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-sm border px-1.5 py-0.5 text-[10px] font-bold ${
                          row.type === 'CASH'
                            ? 'border-[#4E342E] bg-[#EFE6D8] text-[#3E2723]'
                            : 'border-[#5D4037] bg-[#F5EFE6] text-[#4E342E]'
                        }`}
                      >
                        {row.type}
                      </span>
                      <p className="mt-0.5 font-mono text-[11px] font-bold text-[#3E2723]">
                        {row.ref}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-mono font-bold text-[#3E2723]">{row.inspectionRef}</p>
                      <p className="font-mono text-[11px] text-[#6D4C41]">{row.vehicleReg}</p>
                    </td>
                    <td className="max-w-sm px-4 py-3">
                      <p className="font-semibold text-[#3E2723]">{row.summary}</p>
                      {row.remarks && (
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-[#6D4C41]">
                          {row.remarks}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-sm border px-2 py-0.5 text-[10px] font-bold uppercase ${
                          row.status === 'ESCALATED'
                            ? 'border-[#991B1B] bg-red-50 text-[#991B1B]'
                            : row.status === 'FLAGGED_FOR_REVIEW'
                            ? 'border-[#B45309] bg-amber-50 text-[#92400E]'
                            : 'border-[#166534] bg-green-50 text-[#166534]'
                        }`}
                      >
                        {row.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-[#5D4037]">
                      {new Date(row.date).toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
