import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FileCheck2,
  Camera,
  Upload,
  Trash2,
  Save,
  AlertTriangle,
  Search,
  Loader2,
  Download,
  CreditCard,
  Car,
  ShieldCheck,
  FileBadge2,
  ScanText,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  RefreshCw,
  Plus,
} from 'lucide-react';
import toast from 'react-hot-toast';
import EntryModal from '../common/EntryModal';
import { inspectionApi } from '../../services/inspectionApi';
import { runDocumentOcr } from '../../utils/documentOcr';
import { extractExifGps } from '../../utils/exifGps';
import { downloadBlobFile, extractApiError } from '../../utils/formatters';

const STATUS_OPTIONS = [
  {
    value: 'VERIFIED',
    label: 'VERIFIED',
    activeClass: 'border-[#166534] bg-[#166534] text-white',
    badgeClass: 'border-[#166534] bg-green-50 text-[#166534]',
    cardBorder: 'border-[#D7C9BA]',
  },
  {
    value: 'PENDING',
    label: 'PENDING',
    activeClass: 'border-[#B45309] bg-[#B45309] text-white',
    badgeClass: 'border-[#B45309] bg-amber-50 text-[#92400E]',
    cardBorder: 'border-[#D7C9BA]',
  },
  {
    value: 'EXPIRED',
    label: 'EXPIRED',
    activeClass: 'border-[#B91C1C] bg-[#B91C1C] text-white',
    badgeClass: 'border-[#B91C1C] bg-red-50 text-[#991B1B]',
    cardBorder: 'border-[#B91C1C] border-2',
    isWarning: true,
  },
  {
    value: 'MISSING',
    label: 'MISSING',
    activeClass: 'border-[#991B1B] bg-[#991B1B] text-white',
    badgeClass: 'border-[#991B1B] bg-red-50 text-[#991B1B]',
    cardBorder: 'border-[#991B1B] border-2',
    isWarning: true,
  },
  {
    value: 'INCONSISTENT',
    label: 'INCONSISTENT',
    activeClass: 'border-[#C2410C] bg-[#C2410C] text-white',
    badgeClass: 'border-[#C2410C] bg-orange-50 text-[#9A3412]',
    cardBorder: 'border-[#C2410C] border-2',
    isWarning: true,
  },
];

const STATUS_MAP = STATUS_OPTIONS.reduce((acc, s) => {
  acc[s.value] = s;
  return acc;
}, {});

const DOC_DEFINITIONS = [
  {
    category: 'DRIVING_LICENCE',
    title: 'Driving Licence Details',
    icon: CreditCard,
    numberLabel: 'Licence Number',
    numberPlaceholder: 'e.g. KA14 20200012345',
    holderLabel: 'Holder Name',
    holderPlaceholder: 'Full name on licence',
    dateLabel: 'Validity / Expiry Date',
  },
  {
    category: 'VEHICLE_RC',
    title: 'Vehicle Registration Certificate (RC)',
    icon: Car,
    numberLabel: 'RC Number',
    numberPlaceholder: 'e.g. KA 14 AB 1234',
    holderLabel: 'Owner Name',
    holderPlaceholder: 'Registered owner name',
    dateLabel: 'Registration Validity',
  },
  {
    category: 'VEHICLE_INSURANCE',
    title: 'Insurance & Fitness Certificate',
    icon: ShieldCheck,
    numberLabel: 'Insurance Policy Number',
    numberPlaceholder: 'e.g. POL-2026-00123',
    holderLabel: 'Fitness Certificate Validity / Insurer',
    holderPlaceholder: 'e.g. FC Valid till 2028-06 / Insurer',
    dateLabel: 'Insurance Expiry Date',
  },
  {
    category: 'PERMIT',
    title: 'Applicable Permit Information',
    icon: FileBadge2,
    numberLabel: 'Permit Type / Number',
    numberPlaceholder: 'e.g. National Permit / KA-PRM-441',
    holderLabel: 'Route / Jurisdiction',
    holderPlaceholder: 'e.g. Karnataka State / Shivamogga-Sagar',
    dateLabel: 'Permit Validity Date',
  },
];

const DOC_TITLE_MAP = DOC_DEFINITIONS.reduce((acc, d) => {
  acc[d.category] = d.title;
  return acc;
}, {});

const createInitialDrafts = () =>
  DOC_DEFINITIONS.reduce((acc, def) => {
    acc[def.category] = {
      documentNumberRef: '',
      holderInfo: '',
      expiryDate: '',
      status: 'PENDING',
      autoStatusLabel: 'Pending Capture',
      autoStatusReason: 'Capture or upload a live photo to auto-verify',
      remarks: '',
      file: null,
      previewUrl: '',
      rotation: 0,
    };
    return acc;
  }, {});

const HIGHLIGHT_INPUT_CLASS =
  'border-2 border-[#B45309] bg-[#FFF8EB] ring-1 ring-[#D97706]/30 focus:border-[#92400E] focus:outline-none focus:ring-1 focus:ring-[#92400E]';

const DEFAULT_INPUT_CLASS =
  'border border-[#C8B29A] bg-white focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]';

function DocumentCard({
  def,
  draft,
  rcNumber,
  setRcNumber,
  onChange,
  onFilePick,
  onRemoveFile,
  onSaveSingle,
  onRotate,
  onRescan,
  ocrState,
  highlightedFields,
  onUseInModule2,
  savingKey,
}) {
  const cameraRef = useRef(null);
  const uploadRef = useRef(null);
  const [showRawText, setShowRawText] = useState(false);
  const Icon = def.icon;
  const statusMeta = STATUS_MAP[draft.status] || STATUS_MAP.PENDING;
  const isWarning = Boolean(statusMeta.isWarning);
  const isImageFile = Boolean(draft.file && draft.file.type?.startsWith('image/'));
  const isScanning = Boolean(ocrState?.scanning);
  const rotation = draft.rotation || 0;
  const isSideways = rotation === 90 || rotation === 270;

  const getFieldHighlight = (fieldKey) =>
    highlightedFields?.[fieldKey] ? HIGHLIGHT_INPUT_CLASS : DEFAULT_INPUT_CLASS;

  return (
    <div
      className={`rounded-sm bg-[#FFFDF9]/95 p-4 shadow-sm transition-colors sm:p-5 ${
        isWarning ? `${statusMeta.cardBorder}` : 'border border-[#D7C9BA]'
      }`}
    >
      {/* Header */}
      <div className="mb-3.5 flex items-start justify-between gap-2 border-b border-[#D7C9BA] pb-3">
        <div className="flex items-center gap-2.5">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border ${
              isWarning
                ? 'border-[#B91C1C] bg-red-50 text-[#991B1B]'
                : 'border-[#D7C9BA] bg-[#EFE6D8] text-[#4E342E]'
            }`}
          >
            <Icon className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#3E2723]">{def.title}</h3>
            {isWarning && (
              <p className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-bold uppercase text-[#991B1B]">
                <AlertTriangle className="h-3 w-3" />
                Attention: {statusMeta.label}
              </p>
            )}
          </div>
        </div>

        <span
          className={`shrink-0 rounded-sm border px-2 py-0.5 text-[10px] font-bold uppercase ${statusMeta.badgeClass}`}
        >
          {statusMeta.label}
        </span>
      </div>

      {/* 1. UPLOAD FIRST — Photo Capture & Upload at TOP of card */}
      <div className="mb-4">
        <label className="mb-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-[#3E2723]">
          <span>Upload or Capture Photo (Auto-Extracts Immediately)</span>
          {rotation !== 0 && (
            <span className="rounded-sm border border-[#C8B29A] bg-[#EFE6D8] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#4E342E]">
              {rotation}°
            </span>
          )}
        </label>
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => {
            const picked = e.target.files?.[0] || null;
            if (picked) {
              setShowRawText(false);
              onFilePick(def.category, picked);
            }
          }}
          className="hidden"
        />
        <input
          ref={uploadRef}
          type="file"
          accept="image/*,application/pdf"
          onChange={(e) => {
            const picked = e.target.files?.[0] || null;
            if (picked) {
              setShowRawText(false);
              onFilePick(def.category, picked);
            }
          }}
          className="hidden"
        />
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => cameraRef.current?.click()}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-sm bg-[#4E342E] px-3 text-xs font-bold text-white transition-colors hover:bg-[#3E2723]"
          >
            <Camera className="h-3.5 w-3.5" />
            Capture Live Photo
          </button>
          <button
            type="button"
            onClick={() => uploadRef.current?.click()}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-sm border border-[#5D4037] bg-white px-3 text-xs font-bold text-[#3E2723] transition-colors hover:bg-[#EFE6D8]"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload Document Photo
          </button>
        </div>

        {/* Thumbnail Preview + Rotate / Re-Scan / Remove Controls */}
        {draft.file && (
          <div className="mt-2.5 space-y-2">
            <div className="flex flex-col gap-2.5 rounded-sm border border-[#D7C9BA] bg-[#F5EFE6] p-2.5 sm:flex-row sm:items-center">
              {draft.previewUrl ? (
                <div className="flex h-20 w-28 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-[#C8B29A] bg-[#EDE3D5]">
                  <img
                    src={draft.previewUrl}
                    alt={def.title}
                    style={{
                      transform: `rotate(${rotation}deg) ${isSideways ? 'scale(0.72)' : 'scale(1)'}`,
                    }}
                    className="max-h-full max-w-full object-contain transition-transform duration-200"
                  />
                </div>
              ) : (
                <div className="flex h-20 w-28 shrink-0 items-center justify-center rounded-sm border border-[#C8B29A] bg-white text-[10px] font-bold text-[#5D4037]">
                  PDF
                </div>
              )}

              <div className="min-w-0 flex-1 space-y-2">
                <div className="text-[11px]">
                  <p className="truncate font-bold text-[#3E2723]">{draft.file.name}</p>
                  <p className="text-[#6D4C41]">{(draft.file.size / 1024).toFixed(1)} KB</p>
                  {draft.geoTag && (
                    <span className="mt-1 inline-flex items-center gap-1 rounded-sm border border-[#166534] bg-green-50 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#166534]">
                      Geo-Tag: {draft.geoTag.latitude.toFixed(4)}, {draft.geoTag.longitude.toFixed(4)} ({draft.geoTag.source})
                    </span>
                  )}
                </div>

                {/* Rectangular Rotate / Re-Scan / Remove Buttons */}
                <div className="flex flex-wrap gap-1.5">
                  {isImageFile && (
                    <>
                      <button
                        type="button"
                        onClick={() => onRotate(def.category, -90)}
                        title="Rotate Left 90° and Re-Scan"
                        className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-sm border border-[#5D4037] bg-white px-2.5 text-[10px] font-bold text-[#3E2723] hover:bg-[#EFE6D8] sm:min-h-[38px]"
                      >
                        Rotate Left (↺)
                      </button>
                      <button
                        type="button"
                        onClick={() => onRotate(def.category, 90)}
                        title="Rotate Right 90° and Re-Scan"
                        className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-sm border border-[#5D4037] bg-white px-2.5 text-[10px] font-bold text-[#3E2723] hover:bg-[#EFE6D8] sm:min-h-[38px]"
                      >
                        Rotate Right (↻)
                      </button>
                      <button
                        type="button"
                        disabled={isScanning}
                        onClick={() => onRescan(def.category)}
                        title="Re-Scan current photo"
                        className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-sm border border-[#4E342E] bg-[#EFE6D8] px-2.5 text-[10px] font-bold text-[#3E2723] hover:bg-[#4E342E] hover:text-white disabled:opacity-60 sm:min-h-[38px]"
                      >
                        <RefreshCw className={`h-3 w-3 ${isScanning ? 'animate-spin' : ''}`} />
                        Re-Scan
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (cameraRef.current) cameraRef.current.value = '';
                      if (uploadRef.current) uploadRef.current.value = '';
                      setShowRawText(false);
                      onRemoveFile(def.category);
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-sm border border-[#B91C1C] bg-red-50 px-2.5 text-[10px] font-bold text-[#991B1B] hover:bg-red-100 sm:min-h-[38px]"
                  >
                    <Trash2 className="h-3 w-3" />
                    Remove / Retake
                  </button>
                </div>
              </div>
            </div>

            {/* Compact Rectangular OCR Progress Bar */}
            {isImageFile && isScanning && (
              <div className="space-y-1 rounded-sm border border-[#C8B29A] bg-[#FAF7F2] px-3 py-2">
                <div className="flex items-center justify-between text-[11px] font-bold text-[#3E2723]">
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#4E342E]" />
                    Reading document... {ocrState?.progress ?? 0}%
                  </span>
                  <ScanText className="h-3.5 w-3.5 text-[#6D4C41]" />
                </div>
                <div className="h-2 w-full overflow-hidden rounded-sm border border-[#C8B29A] bg-white">
                  <div
                    className="h-full bg-[#4E342E] transition-all duration-200"
                    style={{ width: `${Math.min(100, Math.max(5, ocrState?.progress ?? 5))}%` }}
                  />
                </div>
              </div>
            )}

            {/* Inline Auto-Filled Badge */}
            {isImageFile && !isScanning && ocrState?.autoFilled && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-[#B45309] bg-[#FFF8EB] px-3 py-2 text-[11px] font-bold text-[#92400E]">
                <span>
                  {def.category === 'VEHICLE_RC'
                    ? 'Auto-filled from RC — Please verify'
                    : 'Auto-filled from photo — Please verify'}
                </span>
                {onUseInModule2 &&
                  (ocrState.extracted?.vehicleRegistration || ocrState.extracted?.driverName) && (
                    <button
                      type="button"
                      onClick={() => onUseInModule2(ocrState.extracted)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-sm border border-[#4E342E] bg-[#4E342E] px-2.5 py-1 text-[10px] font-bold text-white hover:bg-[#3E2723]"
                    >
                      Use in Module 2
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  )}
              </div>
            )}

            {/* No-Match Notice */}
            {isImageFile && !isScanning && ocrState?.scanned && !ocrState?.autoFilled && !ocrState?.error && (
              <div className="rounded-sm border border-[#C8B29A] bg-[#F5EFE6] px-3 py-2 text-[11px] text-[#5D4037]">
                No structured details matched clearly. Try rotating with <strong>↺ / ↻</strong> if
                sideways, or type details manually below.
              </div>
            )}

            {/* OCR Error Notice */}
            {isImageFile && !isScanning && ocrState?.error && (
              <div className="rounded-sm border border-[#B91C1C] bg-red-50 px-3 py-2 text-[11px] font-semibold text-[#991B1B]">
                {ocrState.error}
              </div>
            )}

            {/* Collapsible Raw Scanned Text Toggle */}
            {isImageFile && !isScanning && ocrState?.rawText !== undefined && ocrState?.rawText !== null && (
              <div className="rounded-sm border border-[#D7C9BA] bg-white">
                <button
                  type="button"
                  onClick={() => setShowRawText((s) => !s)}
                  className="flex w-full items-center justify-between px-3 py-2 text-[11px] font-bold text-[#3E2723] hover:bg-[#F5EFE6]"
                >
                  <span>View Raw Scanned Text</span>
                  {showRawText ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
                {showRawText && (
                  <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap border-t border-[#D7C9BA] bg-[#FAF7F2] p-3 font-mono text-[10px] leading-relaxed text-[#3E2723]">
                    {ocrState.rawText || '(No readable text detected)'}
                  </pre>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 2. EXTRACTED & EDITABLE DETAILS — Directly Inside Same Card Below Thumbnail */}
      <div className="grid grid-cols-1 gap-3 border-t border-[#E6DACB] pt-3.5 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#3E2723]">
            {def.numberLabel}
          </label>
          <input
            type="text"
            autoCapitalize="characters"
            value={def.category === 'VEHICLE_RC' ? rcNumber : draft.documentNumberRef}
            onChange={(e) => {
              const val =
                def.category === 'VEHICLE_RC'
                  ? e.target.value.toUpperCase()
                  : e.target.value;
              if (def.category === 'VEHICLE_RC') {
                setRcNumber(val);
              }
              onChange(def.category, 'documentNumberRef', val);
            }}
            placeholder={
              def.category === 'VEHICLE_RC' && ocrState?.scanned && !rcNumber
                ? 'Not found — enter manually'
                : def.numberPlaceholder
            }
            className={`min-h-[44px] w-full rounded-sm px-3 text-xs font-medium text-[#3E2723] placeholder-[#A1887F] transition-colors ${getFieldHighlight(
              'documentNumberRef'
            )}`}
          />
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#3E2723]">
            {def.holderLabel}
          </label>
          <input
            type="text"
            value={draft.holderInfo}
            onChange={(e) => onChange(def.category, 'holderInfo', e.target.value)}
            placeholder={def.holderPlaceholder}
            className={`min-h-[44px] w-full rounded-sm px-3 text-xs font-medium text-[#3E2723] placeholder-[#A1887F] transition-colors ${getFieldHighlight(
              'holderInfo'
            )}`}
          />
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#3E2723]">
            {def.dateLabel}
          </label>
          <input
            type="date"
            value={draft.expiryDate}
            onChange={(e) => onChange(def.category, 'expiryDate', e.target.value)}
            className={`min-h-[44px] w-full rounded-sm px-3 text-xs font-medium text-[#3E2723] transition-colors ${getFieldHighlight(
              'expiryDate'
            )}`}
          />
        </div>
      </div>

      {/* Read-Only Auto-Generated Verification Status Badge */}
      <div className="mt-4">
        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-[#3E2723]">
          Verification Status (Auto-Generated from OCR)
        </label>
        <div
          className={`rounded-sm border px-3 py-2.5 ${statusMeta.badgeClass}`}
          aria-live="polite"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide">
              {isWarning && <AlertTriangle className="h-3.5 w-3.5 shrink-0" />}
              {isScanning
                ? 'Scanning...'
                : draft.autoStatusLabel || statusMeta.label}
            </span>
            {typeof ocrState?.confidence === 'number' && !isScanning && (
              <span className="font-mono text-[10px] font-semibold opacity-80">
                OCR Confidence: {Math.round(ocrState.confidence)}%
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] font-medium opacity-90">
            {isScanning
              ? 'Analyzing document keywords, number, and expiry date...'
              : draft.autoStatusReason || 'Capture or upload a live photo to auto-verify'}
          </p>
        </div>
      </div>

      {/* Remarks */}
      <div className="mt-3">
        <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#3E2723]">
          Remarks &amp; Observations
        </label>
        <textarea
          rows={2}
          value={draft.remarks}
          onChange={(e) => onChange(def.category, 'remarks', e.target.value)}
          placeholder="Notes for this document..."
          className="w-full rounded-sm border border-[#C8B29A] bg-white px-3 py-2 text-xs text-[#3E2723] placeholder-[#A1887F] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]"
        />
      </div>

      <button
        type="button"
        disabled={savingKey !== null}
        onClick={() => onSaveSingle(def.category)}
        className="mt-3 inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-sm border border-[#4E342E] bg-[#5D4037] px-3 text-xs font-bold text-white transition-colors hover:bg-[#4E342E] disabled:opacity-60"
      >
        {savingKey === def.category ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Saving...
          </>
        ) : (
          <>
            <Save className="h-3.5 w-3.5" />
            Save {def.title.split(' ')[0]} Verification
          </>
        )}
      </button>
    </div>
  );
}

export default function DocumentVerificationPanel({
  preselectedInspectionId = '',
  onContinueToCashGoods = null,
  onUseInModule2 = null,
  onSyncVehicleReg = null,
}) {
  const [inspections, setInspections] = useState([]);
  const [inspSearch, setInspSearch] = useState('');
  const [selectedInspectionId, setSelectedInspectionId] = useState(preselectedInspectionId);
  const [drafts, setDrafts] = useState(() => createInitialDrafts());
  const [rcNumber, setRcNumber] = useState('');
  const [ocrStates, setOcrStates] = useState({});
  const [highlightedFields, setHighlightedFields] = useState({});
  const [overallNote, setOverallNote] = useState('');
  const [savedDocs, setSavedDocs] = useState([]);
  const [docsLoading, setDocsLoading] = useState(false);
  const [savingKey, setSavingKey] = useState(null); // category | 'ALL' | null
  const [showDocModal, setShowDocModal] = useState(false);

  // Per-category incrementing token so stale OCR runs cannot overwrite newer rotations/uploads
  const scanTokenRef = useRef({});
  const highlightTimerRef = useRef({});

  useEffect(() => {
    const timers = highlightTimerRef.current;
    return () => {
      Object.values(timers).forEach((t) => clearTimeout(t));
    };
  }, []);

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
      toast.error(extractApiError(err, 'Unable to load inspections for document check.'));
    }
  }, [inspSearch, selectedInspectionId]);

  useEffect(() => {
    const t = setTimeout(() => loadInspections(), 200);
    return () => clearTimeout(t);
  }, [loadInspections]);

  const loadSavedDocuments = useCallback(async () => {
    if (!selectedInspectionId) {
      setSavedDocs([]);
      return;
    }
    setDocsLoading(true);
    try {
      const docs = await inspectionApi.listDocuments({
        inspectionId: selectedInspectionId,
        limit: 50,
      });
      setSavedDocs(docs);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load checked documents.'));
    } finally {
      setDocsLoading(false);
    }
  }, [selectedInspectionId]);

  useEffect(() => {
    loadSavedDocuments();
  }, [loadSavedDocuments]);

  const triggerFieldHighlight = (category, filledKeys) => {
    if (!filledKeys.length) return;
    if (highlightTimerRef.current[category]) {
      clearTimeout(highlightTimerRef.current[category]);
    }
    const map = filledKeys.reduce((acc, k) => {
      acc[k] = true;
      return acc;
    }, {});
    setHighlightedFields((prev) => ({
      ...prev,
      [category]: map,
    }));
    highlightTimerRef.current[category] = setTimeout(() => {
      setHighlightedFields((prev) => {
        const next = { ...prev };
        delete next[category];
        return next;
      });
    }, 5500);
  };

  const executeAutoOcr = useCallback(async (category, file, rotation = 0) => {
    if (!file || !file.type?.startsWith('image/')) return;

    const token = (scanTokenRef.current[category] || 0) + 1;
    scanTokenRef.current[category] = token;

    setOcrStates((prev) => ({
      ...prev,
      [category]: {
        scanning: true,
        progress: 5,
        autoFilled: false,
        scanned: false,
        error: '',
        rawText: '',
      },
    }));

    try {
      const activeInsp = inspections.find((i) => i.id === selectedInspectionId);
      const expectedVehicleReg = activeInsp?.vehicle?.registrationNumber || '';

      const result = await runDocumentOcr(file, category, {
        rotation,
        expectedVehicleReg,
        onProgress: ({ progress }) => {
          if (scanTokenRef.current[category] !== token) return;
          setOcrStates((prev) => ({
            ...prev,
            [category]: {
              ...(prev[category] || {}),
              scanning: true,
              progress,
            },
          }));
        },
      });

      // Ignore stale result if a newer upload or rotation started while OCR ran
      if (scanTokenRef.current[category] !== token) return;

      const { fields, rawText, matchedCount, verification, confidence } = result;
      const extractedRc =
        category === 'VEHICLE_RC'
          ? fields.documentNumberRef || fields.vehicleRegistration || ''
          : '';

      if (category === 'VEHICLE_RC') {
        // Debug logs to inspect exact raw OCR output & extracted RC number
        console.log('[RC OCR RAW TEXT]:', rawText);
        console.log('[RC OCR EXTRACTED rcNumber]:', extractedRc || null);
      }

      const filledKeys = [];
      if (extractedRc || fields.documentNumberRef) filledKeys.push('documentNumberRef');
      if (fields.holderInfo) filledKeys.push('holderInfo');
      if (fields.expiryDate) filledKeys.push('expiryDate');

      // Directly force the dedicated controlled RC Number input to update (never wipe with empty)
      if (category === 'VEHICLE_RC' && extractedRc) {
        setRcNumber(extractedRc);
      }

      // Populate non-empty extracted fields AND auto-assign Verification Status from OCR
      setDrafts((prev) => ({
        ...prev,
        [category]: {
          ...prev[category],
          documentNumberRef:
            category === 'VEHICLE_RC'
              ? extractedRc || prev[category].documentNumberRef
              : fields.documentNumberRef || prev[category].documentNumberRef,
          holderInfo: fields.holderInfo || prev[category].holderInfo,
          expiryDate: fields.expiryDate || prev[category].expiryDate,
          status: verification?.backendStatus || prev[category].status,
          autoStatusLabel: verification?.displayLabel || 'Flagged / Needs Review',
          autoStatusReason: verification?.reason || 'OCR scan complete — please review',
        },
      }));

      setOcrStates((prev) => ({
        ...prev,
        [category]: {
          scanning: false,
          progress: 100,
          autoFilled: matchedCount > 0 || Boolean(extractedRc),
          scanned: true,
          error: '',
          rawText,
          confidence,
          verification,
          extracted: fields,
        },
      }));

      if (matchedCount > 0 || extractedRc) {
        triggerFieldHighlight(category, filledKeys);
        if (category === 'VEHICLE_RC' && extractedRc && onSyncVehicleReg) {
          onSyncVehicleReg(extractedRc);
        }
        toast.success(
          category === 'VEHICLE_RC'
            ? extractedRc
              ? `Auto-filled from RC (${extractedRc}) — Please verify.`
              : 'Auto-filled from RC — RC Number not found, enter manually.'
            : `Auto-filled ${matchedCount} field(s) from photo — Please verify.`
        );
      } else {
        toast('Scan finished, no clear fields matched. Rotate (↺/↻) if sideways or type manually.', {
          icon: 'ℹ️',
        });
      }
    } catch (err) {
      if (scanTokenRef.current[category] !== token) return;
      setOcrStates((prev) => ({
        ...prev,
        [category]: {
          scanning: false,
          progress: 0,
          autoFilled: false,
          scanned: true,
          error: err?.message || 'OCR scan failed. Please enter details manually.',
          rawText: '',
        },
      }));
    }
  }, [inspections, selectedInspectionId]);

  const handleFieldChange = (category, field, value) => {
    setDrafts((prev) => ({
      ...prev,
      [category]: {
        ...prev[category],
        [field]: value,
      },
    }));
    // Clear amber highlight on the field once officer manually edits it
    if (highlightedFields[category]?.[field]) {
      setHighlightedFields((prev) => {
        const nextCat = { ...(prev[category] || {}) };
        delete nextCat[field];
        return { ...prev, [category]: nextCat };
      });
    }
  };

  const handleFilePick = async (category, file) => {
    if (!file) return;
    if (!file.type?.startsWith('image/') && file.type !== 'application/pdf') {
      toast.error('Only image files (JPG, PNG, WebP) or PDF files are supported.');
      return;
    }

    let geoTag = null;
    if (file.type?.startsWith('image/')) {
      geoTag = await extractExifGps(file);
    }

    setDrafts((prev) => {
      if (prev[category].previewUrl) URL.revokeObjectURL(prev[category].previewUrl);
      const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : '';
      return {
        ...prev,
        [category]: {
          ...prev[category],
          file,
          previewUrl,
          rotation: 0,
          geoTag,
        },
      };
    });

    if (geoTag) {
      toast.success(`Geo-tag detected from document photo (${geoTag.latitude}, ${geoTag.longitude}).`);
    }

    // Automatically run Tesseract.js OCR immediately for image files (no extra click needed)
    if (file.type.startsWith('image/')) {
      executeAutoOcr(category, file, 0);
    } else {
      setOcrStates((prev) => {
        const next = { ...prev };
        delete next[category];
        return next;
      });
    }
  };

  const handleRotate = (category, delta) => {
    const draft = drafts[category];
    if (!draft?.file || !draft.file.type?.startsWith('image/')) return;
    const nextRotation = (((draft.rotation || 0) + delta) % 360 + 360) % 360;

    setDrafts((prev) => ({
      ...prev,
      [category]: {
        ...prev[category],
        rotation: nextRotation,
      },
    }));

    executeAutoOcr(category, draft.file, nextRotation);
  };

  const handleRescan = (category) => {
    const draft = drafts[category];
    if (!draft?.file || !draft.file.type?.startsWith('image/')) return;
    executeAutoOcr(category, draft.file, draft.rotation || 0);
  };

  const handleRemoveFile = (category) => {
    // Invalidate any in-flight OCR run for this card
    scanTokenRef.current[category] = (scanTokenRef.current[category] || 0) + 1;
    if (highlightTimerRef.current[category]) {
      clearTimeout(highlightTimerRef.current[category]);
    }

    setDrafts((prev) => {
      if (prev[category].previewUrl) URL.revokeObjectURL(prev[category].previewUrl);
      return {
        ...prev,
        [category]: {
          ...prev[category],
          file: null,
          previewUrl: '',
          rotation: 0,
          status: 'PENDING',
          autoStatusLabel: 'Pending Capture',
          autoStatusReason: 'Capture or upload a live photo to auto-verify',
        },
      };
    });
    setOcrStates((prev) => {
      const next = { ...prev };
      delete next[category];
      return next;
    });
    setHighlightedFields((prev) => {
      const next = { ...prev };
      delete next[category];
      return next;
    });
  };

  const submitSingleCategory = async (category) => {
    if (!selectedInspectionId) {
      toast.error('Please select a Vehicle Inspection first.');
      return false;
    }
    const draft = drafts[category];
    const fd = new FormData();
    fd.append('inspectionId', selectedInspectionId);
    fd.append('category', category);
    fd.append('status', draft.status);
    const effectiveNumberRef =
      category === 'VEHICLE_RC'
        ? (rcNumber || draft.documentNumberRef).trim()
        : draft.documentNumberRef.trim();
    if (effectiveNumberRef) {
      fd.append('documentNumberRef', effectiveNumberRef);
    }
    if (draft.holderInfo.trim()) {
      fd.append('issuerName', draft.holderInfo.trim());
    }
    if (draft.expiryDate) {
      fd.append('expiryDate', draft.expiryDate);
    }
    const combinedRemarks = [
      draft.remarks.trim(),
      draft.autoStatusReason && draft.autoStatusLabel !== 'Pending Capture'
        ? `Auto (${draft.autoStatusLabel}): ${draft.autoStatusReason}`
        : '',
      overallNote.trim() ? `Overall: ${overallNote.trim()}` : '',
    ]
      .filter(Boolean)
      .join(' | ');
    if (combinedRemarks) {
      fd.append('verificationRemarks', combinedRemarks);
    }
    if (draft.file) {
      fd.append('file', draft.file);
    }

    await inspectionApi.submitDocument(fd);
    return true;
  };

  const handleSaveSingle = async (category) => {
    setSavingKey(category);
    try {
      await submitSingleCategory(category);
      toast.success(`${DOC_TITLE_MAP[category]} saved.`);
      handleRemoveFile(category);
      loadSavedDocuments();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to save document verification.'));
    } finally {
      setSavingKey(null);
    }
  };

  const handleSaveAll = async () => {
    if (!selectedInspectionId) {
      toast.error('Please select a Vehicle Inspection first.');
      return;
    }
    const toSave = DOC_DEFINITIONS.filter((def) => {
      const d = drafts[def.category];
      const numVal =
        def.category === 'VEHICLE_RC' ? rcNumber || d.documentNumberRef : d.documentNumberRef;
      return Boolean(
        numVal.trim() ||
          d.holderInfo.trim() ||
          d.expiryDate ||
          d.remarks.trim() ||
          d.file ||
          d.status !== 'PENDING'
      );
    });
    if (toSave.length === 0) {
      toast.error('Enter details or select a status for at least one document.');
      return;
    }

    setSavingKey('ALL');
    let savedCount = 0;
    try {
      for (const def of toSave) {
        await submitSingleCategory(def.category);
        savedCount += 1;
      }
      toast.success(`Saved ${savedCount} document verification record(s).`);
      Object.values(drafts).forEach((d) => {
        if (d.previewUrl) URL.revokeObjectURL(d.previewUrl);
      });
      setDrafts(createInitialDrafts());
      setRcNumber('');
      setOcrStates({});
      setHighlightedFields({});
      setOverallNote('');
      setShowDocModal(false);
      loadSavedDocuments();
    } catch (err) {
      toast.error(extractApiError(err, 'Error while saving documents.'));
    } finally {
      setSavingKey(null);
    }
  };

  const handleQuickStatusUpdate = async (docId, newStatus) => {
    try {
      await inspectionApi.verifyDocument(docId, { status: newStatus });
      toast.success(`Updated status to ${newStatus}.`);
      loadSavedDocuments();
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handleDownloadDoc = async (doc) => {
    try {
      const blob = await inspectionApi.fetchDocumentBlob(doc.id);
      downloadBlobFile(blob, doc.originalFilename || `${doc.category}-${doc.id}`);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to download document file.'));
    }
  };

  const selectedInspection = inspections.find((i) => i.id === selectedInspectionId);

  return (
    <div className="space-y-4">
      {/* Link to Vehicle Inspection Box + Add Document Trigger */}
      <section className="rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#D7C9BA] pb-2.5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-[#3E2723]">
            <FileCheck2 className="h-4 w-4 text-[#5D4037]" />
            Link to Vehicle Inspection
          </h2>
          <button
            type="button"
            onClick={() => setShowDocModal(true)}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-sm bg-[#4E342E] px-4 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#3E2723]"
          >
            <Plus className="h-4 w-4" />
            Add Document
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6D4C41]" />
            <input
              type="text"
              value={inspSearch}
              onChange={(e) => setInspSearch(e.target.value)}
              placeholder="Search by Ref (SG6W-2912-001) or Vehicle No..."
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
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-sm border border-[#D7C9BA] bg-[#F5EFE6] px-3 py-2 text-xs text-[#3E2723]">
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
              <strong>Driver:</strong> {selectedInspection.driver?.fullName || '—'}
            </span>
          </div>
        )}
      </section>

      {/* Notice */}
      <div className="flex items-start gap-2 rounded-sm border border-amber-400 bg-amber-50 px-3.5 py-2.5 text-[11px] text-amber-950">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <p>
          <strong>Manual Verification Notice:</strong> Uploaded photos are not automatically
          authenticated against external government registries. OCR only pre-fills text locally in
          your browser; status reflects authorized officer inspection only.
        </p>
      </div>

      {/* Pop-Up Modal Containing Existing 4 Document Cards & Save All */}
      <EntryModal
        open={showDocModal}
        onClose={() => setShowDocModal(false)}
        title="Add / Verify Vehicle Documents"
        subtitle={
          selectedInspection
            ? `${selectedInspection.referenceNumber} · ${selectedInspection.vehicle?.registrationNumber}`
            : 'Select an inspection record to attach documents'
        }
        icon={FileCheck2}
      >
        <div className="space-y-4">
          {/* 4 Crisp Rectangular Document Cards */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {DOC_DEFINITIONS.map((def) => (
              <DocumentCard
                key={def.category}
                def={def}
                draft={drafts[def.category]}
                rcNumber={rcNumber}
                setRcNumber={setRcNumber}
                onChange={handleFieldChange}
                onFilePick={handleFilePick}
                onRemoveFile={handleRemoveFile}
                onSaveSingle={handleSaveSingle}
                onRotate={handleRotate}
                onRescan={handleRescan}
                ocrState={ocrStates[def.category]}
                highlightedFields={highlightedFields[def.category]}
                onUseInModule2={onUseInModule2}
                savingKey={savingKey}
              />
            ))}
          </div>

          {/* Overall Verification Note + Save All */}
          <section className="rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-4 shadow-sm sm:p-5">
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#3E2723]">
              Overall Verification Note
            </label>
            <textarea
              rows={2}
              value={overallNote}
              onChange={(e) => setOverallNote(e.target.value)}
              placeholder="Summary note attached to saved document verification entries..."
              className="w-full rounded-sm border border-[#C8B29A] bg-white px-3.5 py-2 text-xs text-[#3E2723] placeholder-[#A1887F] focus:border-[#4E342E] focus:outline-none focus:ring-1 focus:ring-[#4E342E]"
            />
            <div className="mt-3 flex flex-col justify-end gap-2 sm:flex-row">
              {onContinueToCashGoods && selectedInspectionId && (
                <button
                  type="button"
                  onClick={() => {
                    setShowDocModal(false);
                    onContinueToCashGoods(selectedInspectionId);
                  }}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-sm border border-[#4E342E] bg-white px-5 text-sm font-bold text-[#3E2723] hover:bg-[#EFE6D8] sm:w-auto"
                >
                  Continue to Cash &amp; Goods (Module 4) →
                </button>
              )}
              <button
                type="button"
                disabled={savingKey !== null || !selectedInspectionId}
                onClick={handleSaveAll}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-sm bg-[#4E342E] px-6 text-sm font-bold text-white shadow-md hover:bg-[#3E2723] disabled:opacity-60 sm:w-auto"
              >
                {savingKey === 'ALL' ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving Documents...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    Save All Entered Documents
                  </>
                )}
              </button>
            </div>
          </section>
        </div>
      </EntryModal>

      {/* Documents Checked Summary Table / List */}
      <section className="overflow-hidden rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 shadow-sm">
        <div className="flex items-center justify-between border-b border-[#D7C9BA] bg-[#EFE6D8] px-4 py-3">
          <h3 className="text-sm font-bold text-[#3E2723]">
            Documents Checked {selectedInspection ? `— ${selectedInspection.referenceNumber}` : ''}
          </h3>
          <span className="rounded-sm bg-[#4E342E] px-2 py-0.5 font-mono text-[11px] font-bold text-white">
            {savedDocs.length}
          </span>
        </div>

        {docsLoading ? (
          <div className="flex items-center justify-center py-10 text-xs font-semibold text-[#5D4037]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading checked documents...
          </div>
        ) : savedDocs.length === 0 ? (
          <p className="px-4 py-10 text-center text-xs text-[#6D4C41]">
            No document verification records saved for this inspection yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[#D7C9BA]">
              <thead className="bg-[#F5EFE6]">
                <tr>
                  <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                    Document
                  </th>
                  <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                    Ref / Holder
                  </th>
                  <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                    Validity
                  </th>
                  <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                    Status
                  </th>
                  <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                    Remarks
                  </th>
                  <th className="px-4 py-2.5 text-right text-[11px] font-bold uppercase text-[#3E2723]">
                    File
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6DACB] bg-white text-xs">
                {savedDocs.map((doc) => {
                  const meta = STATUS_MAP[doc.status] || STATUS_MAP.PENDING;
                  return (
                    <tr
                      key={doc.id}
                      className={meta.isWarning ? 'bg-red-50/40' : 'hover:bg-[#F5EFE6]/60'}
                    >
                      <td className="px-4 py-3 font-bold text-[#3E2723]">
                        {DOC_TITLE_MAP[doc.category] || doc.category}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-mono font-semibold text-[#3E2723]">
                          {doc.documentNumberRef || '—'}
                        </p>
                        {doc.issuerName && (
                          <p className="text-[11px] text-[#6D4C41]">{doc.issuerName}</p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[#5D4037]">
                        {doc.expiryDate
                          ? new Date(doc.expiryDate).toLocaleDateString('en-IN')
                          : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-sm border px-2 py-1 text-[10px] font-bold uppercase ${meta.badgeClass}`}
                        >
                          {doc.status === 'VERIFIED'
                            ? 'Auto-Verified'
                            : doc.status === 'INCONSISTENT'
                            ? 'Flagged / Review'
                            : meta.label}
                        </span>
                      </td>
                      <td className="max-w-xs px-4 py-3 text-[11px] text-[#5D4037]">
                        {doc.verificationRemarks || '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {doc.storedFilename ? (
                          <button
                            type="button"
                            onClick={() => handleDownloadDoc(doc)}
                            className="inline-flex items-center gap-1 rounded-sm border border-[#5D4037] bg-white px-2.5 py-1 text-[11px] font-bold text-[#3E2723] hover:bg-[#EFE6D8]"
                          >
                            <Download className="h-3.5 w-3.5" />
                            File
                          </button>
                        ) : (
                          <span className="text-[#A1887F]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
