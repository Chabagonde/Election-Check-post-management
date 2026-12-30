import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LogOut,
  ClipboardPlus,
  Search,
  Lock,
  CheckCircle2,
  Package,
  Copy,
  RotateCcw,
  Save,
  X,
  MapPin,
  Car,
  User,
  Calendar,
  Loader2,
  ArrowRight,
  Eye,
  Camera,
  Upload,
  Trash2,
  FileCheck2,
  Banknote,
  AlertOctagon,
  Activity,
  RefreshCw,
  ScanText,
  ChevronDown,
  ChevronUp,
  Crop,
  Crosshair,
  Plus,
} from 'lucide-react';
import toast from 'react-hot-toast';
import StatePoliceEmblem from '../components/common/StatePoliceEmblem';
import EntryModal from '../components/common/EntryModal';
import VoiceMicButton from '../components/common/VoiceMicButton';
import DocumentVerificationPanel from '../components/inspection/DocumentVerificationPanel';
import CashGoodsPanel from '../components/inspection/CashGoodsPanel';
import EvidencePanel from '../components/inspection/EvidencePanel';
import ViolationIncidentPanel from '../components/inspection/ViolationIncidentPanel';
import MonitoringPanel from '../components/inspection/MonitoringPanel';
import PlateCropEditor from '../components/inspection/PlateCropEditor';
import { useAuth } from '../hooks/useAuth';
import { inspectionApi } from '../services/inspectionApi';
import { AUTO_PLATE_CROP, runVehicleOcr } from '../utils/documentOcr';
import { extractApiError } from '../utils/formatters';

const VEHICLE_TYPE_OPTIONS = [
  { value: 'TWO_WHEELER', label: 'Two-Wheeler', code: '2W' },
  { value: 'FOUR_WHEELER', label: 'Four-Wheeler', code: '4W' },
  { value: 'SIX_WHEELER', label: 'Six-Wheeler', code: '6W' },
  { value: 'EIGHT_WHEELER', label: 'Eight-Wheeler', code: '8W' },
  { value: 'TEN_WHEELER', label: 'Ten-Wheeler', code: 'TW' },
];

const VEHICLE_TYPE_LABEL_MAP = VEHICLE_TYPE_OPTIONS.reduce((acc, opt) => {
  acc[opt.value] = `${opt.label} (${opt.code})`;
  return acc;
}, {});

const PURPOSE_OPTIONS = [
  'Personal',
  'Business',
  'Election Duty',
  'Goods Transport',
  'Medical',
  'Other',
];

const formatNowDisplay = (date) =>
  date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });

const formatHHMMSS = (date) => {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  const s = String(date.getSeconds()).padStart(2, '0');
  return `${h}:${m}:${s}`;
};

const formatDDMM = (date) => {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${d}${m}`;
};

const VEHICLE_HIGHLIGHT_INPUT_CLASS =
  'border-2 border-[#B45309] bg-[#FFF8EB] ring-1 ring-[#D97706]/30 focus:border-[#92400E] focus:outline-none focus:ring-1 focus:ring-[#92400E]';

const createEmptyForm = (defaultCheckPostId = '') => ({
  checkPostId: defaultCheckPostId,
  registrationNumber: '',
  vehicleType: 'FOUR_WHEELER',
  makeModel: '',
  color: '',
  driverName: '',
  driverContact: '',
  passengerCount: '0',
  passengerDetails: '',
  purposeOfTravel: 'Personal',
  customPurpose: '',
  destinationPlace: '',
  isGoodsVehicle: false,
  goodsDescription: '',
  goodsQuantity: '',
  remarks: '',
});

function AuthorizedEvidencePreview({ evidenceId, alt }) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objUrl = '';
    setFailed(false);
    inspectionApi
      .fetchEvidenceBlob(evidenceId)
      .then((blob) => {
        if (!active) return;
        objUrl = URL.createObjectURL(blob);
        setUrl(objUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [evidenceId]);

  if (failed) {
    return (
      <div className="flex h-28 items-center justify-center rounded-sm border border-[#D7C9BA] bg-[#F5EFE6] text-[11px] text-[#6D4C41]">
        Preview unavailable
      </div>
    );
  }
  if (!url) {
    return (
      <div className="flex h-28 items-center justify-center rounded-sm border border-[#D7C9BA] bg-[#F5EFE6]">
        <Loader2 className="h-4 w-4 animate-spin text-[#5D4037]" />
      </div>
    );
  }
  return (
    <img
      src={url}
      alt={alt}
      className="h-36 w-full rounded-sm border border-[#D7C9BA] object-cover"
    />
  );
}

export default function VehicleInspectionModule() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const regInputRef = useRef(null);
  const driverInputRef = useRef(null);
  const goodsInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const uploadInputRef = useRef(null);
  const vehicleCameraRef = useRef(null);
  const vehicleUploadRef = useRef(null);
  const vehicleScanTokenRef = useRef(0);
  const vehicleHighlightTimerRef = useRef(null);

  const [tab, setTab] = useState('new'); // 'new' | 'documents' | 'history'
  const [docInspectionId, setDocInspectionId] = useState('');
  const [checkPosts, setCheckPosts] = useState([]);
  const [form, setForm] = useState(() => createEmptyForm(''));
  const [vehiclePhoto, setVehiclePhoto] = useState(null);
  const [vehiclePhotoPreview, setVehiclePhotoPreview] = useState('');
  const [vehiclePhotoRotation, setVehiclePhotoRotation] = useState(0);
  const [plateCropRect, setPlateCropRect] = useState(AUTO_PLATE_CROP);
  const [showPlateCropper, setShowPlateCropper] = useState(false);
  const [platePreviewUrl, setPlatePreviewUrl] = useState('');
  const [vehicleOcrState, setVehicleOcrState] = useState(null);
  const [detectedColorMeta, setDetectedColorMeta] = useState(null);
  const [vehicleHighlightedFields, setVehicleHighlightedFields] = useState({});
  const [showVehicleRawText, setShowVehicleRawText] = useState(false);
  const [goodsPhoto, setGoodsPhoto] = useState(null);
  const [goodsPhotoPreview, setGoodsPhotoPreview] = useState('');
  const [capturedAt, setCapturedAt] = useState(() => new Date());
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [savedRecord, setSavedRecord] = useState(null);
  const [showNewInspectionModal, setShowNewInspectionModal] = useState(false);

  // History & Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [filterVehicleType, setFilterVehicleType] = useState('');
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Load authorized check posts on mount
  useEffect(() => {
    inspectionApi
      .listCheckPosts()
      .then((posts) => {
        setCheckPosts(posts);
        if (posts.length > 0) {
          setForm((prev) => ({
            ...prev,
            checkPostId: prev.checkPostId || posts[0].id,
          }));
        }
      })
      .catch((err) => {
        toast.error(extractApiError(err, 'Unable to load check posts.'));
      });
  }, []);

  // Build preview URL for selected/captured goods photo
  useEffect(() => {
    if (!goodsPhoto) {
      setGoodsPhotoPreview('');
      return undefined;
    }
    const objUrl = URL.createObjectURL(goodsPhoto);
    setGoodsPhotoPreview(objUrl);
    return () => URL.revokeObjectURL(objUrl);
  }, [goodsPhoto]);

  // Build preview URL for selected/captured vehicle photo
  useEffect(() => {
    if (!vehiclePhoto) {
      setVehiclePhotoPreview('');
      return undefined;
    }
    const objUrl = URL.createObjectURL(vehiclePhoto);
    setVehiclePhotoPreview(objUrl);
    return () => URL.revokeObjectURL(objUrl);
  }, [vehiclePhoto]);

  useEffect(() => {
    return () => {
      if (vehicleHighlightTimerRef.current) {
        clearTimeout(vehicleHighlightTimerRef.current);
      }
    };
  }, []);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError('');
    try {
      const data = await inspectionApi.listInspections({
        search: searchQuery.trim(),
        date: filterDate,
        vehicleType: filterVehicleType,
        limit: 40,
      });
      setHistory(data.inspections || []);
    } catch (err) {
      setHistoryError(extractApiError(err, 'Failed to load inspection history.'));
    } finally {
      setHistoryLoading(false);
    }
  }, [searchQuery, filterDate, filterVehicleType]);

  useEffect(() => {
    if (tab !== 'history' && tab !== 'new') return undefined;
    const timer = setTimeout(() => {
      loadHistory();
    }, 250);
    return () => clearTimeout(timer);
  }, [tab, loadHistory]);

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
    if (vehicleHighlightedFields[key]) {
      setVehicleHighlightedFields((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const triggerVehicleHighlights = (keys) => {
    if (!keys.length) return;
    if (vehicleHighlightTimerRef.current) {
      clearTimeout(vehicleHighlightTimerRef.current);
    }
    const map = keys.reduce((acc, k) => {
      acc[k] = true;
      return acc;
    }, {});
    setVehicleHighlightedFields(map);
    vehicleHighlightTimerRef.current = setTimeout(() => {
      setVehicleHighlightedFields({});
    }, 5500);
  };

  const executeVehicleOcr = useCallback(async (file, rotation = 0, options = {}) => {
    if (!file || !file.type?.startsWith('image/')) return;

    const cropRect = options.cropRect || AUTO_PLATE_CROP;
    const useFullPhoto = Boolean(options.useFullPhoto);
    const autoOpenCropOnMiss = Boolean(options.autoOpenCropOnMiss);
    const allowFullFallback = options.allowFullFallback !== false;

    const token = vehicleScanTokenRef.current + 1;
    vehicleScanTokenRef.current = token;

    setVehicleOcrState({
      scanning: true,
      progress: 5,
      autoFilled: false,
      scanned: false,
      error: '',
      rawText: '',
      suggestedCommercial: false,
      usedFullPhoto: useFullPhoto,
      usedFullFallback: false,
      detected: null,
    });

    try {
      const result = await runVehicleOcr(file, {
        rotation,
        cropRect,
        useFullPhoto,
        allowFullFallback,
        onProgress: ({ progress }) => {
          if (vehicleScanTokenRef.current !== token) return;
          setVehicleOcrState((prev) => ({
            ...(prev || {}),
            scanning: true,
            progress,
          }));
        },
      });

      if (vehicleScanTokenRef.current !== token) return;

      if (result.platePreviewUrl) {
        setPlatePreviewUrl(result.platePreviewUrl);
      } else if (useFullPhoto) {
        setPlatePreviewUrl('');
      }

      const { fields, rawText, matchedCount, ocrError } = result;
      console.log('[MODULE 2 VEHICLE/RC OCR RAW TEXT]:', rawText);
      console.log('[MODULE 2 VEHICLE/RC EXTRACTED rcNumber]:', fields.registrationNumber || null);
      const filledKeys = [];
      if (fields.registrationNumber) filledKeys.push('registrationNumber');
      if (fields.color) filledKeys.push('color');
      if (fields.makeModel) filledKeys.push('makeModel');
      if (fields.vehicleType) filledKeys.push('vehicleType');

      if (fields.colorMeta) {
        setDetectedColorMeta(fields.colorMeta);
      }

      setForm((prev) => ({
        ...prev,
        ...(fields.registrationNumber ? { registrationNumber: fields.registrationNumber } : {}),
        ...(fields.color ? { color: fields.color } : {}),
        ...(fields.makeModel ? { makeModel: fields.makeModel } : {}),
        ...(fields.vehicleType ? { vehicleType: fields.vehicleType } : {}),
      }));

      if (filledKeys.length > 0) {
        setFieldErrors((prev) => {
          const next = { ...prev };
          filledKeys.forEach((k) => delete next[k]);
          return next;
        });
      }

      const isSixWheelerSuggestion =
        fields.vehicleType === 'SIX_WHEELER' &&
        /\b(TATA[\s-]+ACE|DOST|CANTER|MINI[\s-]+TRUCK)\b/i.test(fields.makeModel || '');

      const detectedSnapshot = {
        registrationNumber: fields.registrationNumber || '',
        color: fields.color || '',
        colorMeta: fields.colorMeta || null,
        vehicleType: fields.vehicleType || '',
        makeModel: fields.makeModel || '',
      };

      setVehicleOcrState({
        scanning: false,
        progress: 100,
        autoFilled: matchedCount > 0,
        scanned: true,
        error: ocrError || '',
        rawText,
        suggestedCommercial: isSixWheelerSuggestion,
        usedFullPhoto: useFullPhoto,
        usedFullFallback: Boolean(result.usedFullFallback),
        detected: detectedSnapshot,
      });

      if (filledKeys.length > 0) {
        triggerVehicleHighlights(filledKeys);
      }

      // If auto-crop missed the number plate, open the drag-crop box right away for one-drag correction
      if (!fields.registrationNumber && autoOpenCropOnMiss && !useFullPhoto) {
        setShowPlateCropper(true);
        toast('Auto-crop missed the plate — drag the box tightly around the number plate.', {
          icon: 'ℹ️',
        });
      } else if (matchedCount > 0) {
        const summaryParts = [];
        if (fields.registrationNumber) summaryParts.push(fields.registrationNumber);
        if (fields.color) summaryParts.push(fields.color);
        toast.success(
          `Auto-detected from photo${
            summaryParts.length ? ` (${summaryParts.join(' · ')})` : ''
          } — Please verify.`
        );
      } else {
        toast('No clear plate matched. Tap "Crop Plate Area" to box just the number plate.', {
          icon: 'ℹ️',
        });
      }
    } catch (err) {
      if (vehicleScanTokenRef.current !== token) return;
      setVehicleOcrState({
        scanning: false,
        progress: 0,
        autoFilled: false,
        scanned: true,
        error: err?.message || 'Vehicle OCR scan failed. Please enter details manually.',
        rawText: '',
        suggestedCommercial: false,
        usedFullPhoto: useFullPhoto,
        detected: null,
      });
    }
  }, []);

  const handleVehiclePhotoPick = (file) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error('Please select a JPG, PNG, or WebP vehicle photo.');
      return;
    }
    setShowVehicleRawText(false);
    setShowPlateCropper(false);
    setPlateCropRect(AUTO_PLATE_CROP);
    setPlatePreviewUrl('');
    setVehiclePhoto(file);
    setVehiclePhotoRotation(0);
    // Color runs on full-car photo; OCR runs on lower-center plate crop (auto-opens crop box if plate missed)
    executeVehicleOcr(file, 0, {
      cropRect: AUTO_PLATE_CROP,
      useFullPhoto: false,
      autoOpenCropOnMiss: true,
    });
  };

  const handleRotateVehiclePhoto = (delta) => {
    if (!vehiclePhoto) return;
    const nextRotation = (((vehiclePhotoRotation + delta) % 360) + 360) % 360;
    setVehiclePhotoRotation(nextRotation);
    executeVehicleOcr(vehiclePhoto, nextRotation, { cropRect: plateCropRect, useFullPhoto: false });
  };

  const handleRescanVehiclePhoto = () => {
    if (!vehiclePhoto) return;
    executeVehicleOcr(vehiclePhoto, vehiclePhotoRotation, {
      cropRect: plateCropRect,
      useFullPhoto: false,
    });
  };

  const handleAutoCropLowerCenter = () => {
    if (!vehiclePhoto) return;
    setShowPlateCropper(false);
    setPlateCropRect(AUTO_PLATE_CROP);
    executeVehicleOcr(vehiclePhoto, vehiclePhotoRotation, {
      cropRect: AUTO_PLATE_CROP,
      useFullPhoto: false,
      autoOpenCropOnMiss: true,
    });
  };

  const handleApplyPlateCrop = (cropRect) => {
    if (!vehiclePhoto) return;
    setShowPlateCropper(false);
    setPlateCropRect(cropRect);
    executeVehicleOcr(vehiclePhoto, vehiclePhotoRotation, {
      cropRect,
      useFullPhoto: false,
      allowFullFallback: false,
    });
  };

  const removeVehiclePhoto = () => {
    vehicleScanTokenRef.current += 1;
    if (vehicleHighlightTimerRef.current) {
      clearTimeout(vehicleHighlightTimerRef.current);
    }
    setVehiclePhoto(null);
    setVehiclePhotoRotation(0);
    setPlateCropRect(AUTO_PLATE_CROP);
    setShowPlateCropper(false);
    setPlatePreviewUrl('');
    setVehicleOcrState(null);
    setDetectedColorMeta(null);
    setVehicleHighlightedFields({});
    setShowVehicleRawText(false);
    if (vehicleCameraRef.current) vehicleCameraRef.current.value = '';
    if (vehicleUploadRef.current) vehicleUploadRef.current.value = '';
  };

  const resetForm = (focusFirst = true) => {
    const defaultCp = form.checkPostId || checkPosts[0]?.id || '';
    setForm(createEmptyForm(defaultCp));
    removeVehiclePhoto();
    setGoodsPhoto(null);
    setCapturedAt(new Date());
    setFieldErrors({});
    if (cameraInputRef.current) cameraInputRef.current.value = '';
    if (uploadInputRef.current) uploadInputRef.current.value = '';
    if (focusFirst) {
      setTimeout(() => regInputRef.current?.focus(), 60);
    }
  };

  const setGoodsVehicleChoice = (isGoods) => {
    setForm((prev) => ({
      ...prev,
      isGoodsVehicle: isGoods,
      ...(isGoods ? {} : { goodsDescription: '', goodsQuantity: '' }),
    }));
    if (!isGoods) {
      setGoodsPhoto(null);
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      if (uploadInputRef.current) uploadInputRef.current.value = '';
    } else {
      setTimeout(() => goodsInputRef.current?.focus(), 80);
    }
    if (fieldErrors.goodsDescription) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next.goodsDescription;
        return next;
      });
    }
  };

  const handlePhotoSelected = (e) => {
    const picked = e.target.files?.[0];
    if (!picked) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(picked.type)) {
      toast.error('Please select a JPG, PNG, or WebP image file.');
      return;
    }
    setGoodsPhoto(picked);
    toast.success('Goods photo attached.');
  };

  const removeGoodsPhoto = () => {
    setGoodsPhoto(null);
    if (cameraInputRef.current) cameraInputRef.current.value = '';
    if (uploadInputRef.current) uploadInputRef.current.value = '';
  };

  const validateForm = () => {
    const errors = {};
    if (!form.checkPostId) {
      errors.checkPostId = 'Please select your check post.';
    }
    const cleanReg = form.registrationNumber.replace(/\s+/g, '').toUpperCase();
    if (!cleanReg || cleanReg.length < 4) {
      errors.registrationNumber = 'Enter a valid vehicle registration number (min 4 chars).';
    }
    if (!form.vehicleType) {
      errors.vehicleType = 'Please select a vehicle type.';
    }
    if (!form.driverName.trim() || form.driverName.trim().length < 2) {
      errors.driverName = 'Enter the driver name.';
    }
    if (form.isGoodsVehicle && !form.goodsDescription.trim()) {
      errors.goodsDescription = 'Please describe what goods/items the vehicle is containing.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) {
      toast.error('Please fix the highlighted fields.');
      return;
    }

    const submitTime = new Date();
    setCapturedAt(submitTime);
    setSaving(true);

    const resolvedPurpose =
      form.purposeOfTravel === 'Other' && form.customPurpose.trim()
        ? form.customPurpose.trim()
        : form.customPurpose.trim() || form.purposeOfTravel;

    const payload = {
      checkPostId: form.checkPostId,
      vehicle: {
        registrationNumber: form.registrationNumber.trim().toUpperCase(),
        vehicleType: form.vehicleType,
        vehicleCategory: form.isGoodsVehicle ? 'GOODS' : 'PASSENGER',
        makeModel: form.makeModel.trim() || null,
        color: form.color.trim() || null,
      },
      driver: {
        fullName: form.driverName.trim(),
        contactNumber: form.driverContact.trim() || null,
      },
      passengerCount: Number.parseInt(form.passengerCount, 10) || 0,
      passengerDetails: form.passengerDetails.trim() || null,
      purposeOfTravel: resolvedPurpose || null,
      destinationPlace: form.destinationPlace.trim() || null,
      isGoodsVehicle: Boolean(form.isGoodsVehicle),
      goodsDescription: form.isGoodsVehicle ? form.goodsDescription.trim() : null,
      goodsQuantity: form.isGoodsVehicle ? form.goodsQuantity.trim() || null : null,
      remarks: form.remarks.trim() || null,
      inspectionDate: submitTime.toISOString(),
      inspectionTime: formatHHMMSS(submitTime),
      inspectionStatus: 'COMPLETED',
    };

    try {
      const created = await inspectionApi.createInspection(payload);
      let uploadedEvidence = null;

      if (form.isGoodsVehicle && goodsPhoto) {
        try {
          uploadedEvidence = await inspectionApi.uploadGoodsPhoto({
            file: goodsPhoto,
            inspectionId: created.id,
            checkPostId: created.checkPostId,
            description: `Goods vehicle photo: ${form.goodsDescription.trim().slice(0, 150)}`,
          });
        } catch (uploadErr) {
          toast.error(
            `Inspection saved (${created.referenceNumber}), but photo upload failed: ${extractApiError(
              uploadErr
            )}`
          );
        }
      }

      setSavedRecord({
        ...created,
        uploadedEvidenceRef: uploadedEvidence?.referenceNumber || null,
      });
      setShowNewInspectionModal(false);
      loadHistory();
      toast.success(`Saved! Ref: ${created.referenceNumber}`);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to save vehicle inspection.'));
    } finally {
      setSaving(false);
    }
  };

  const openRecordDetail = async (item) => {
    setSelectedRecord(item);
    setDetailLoading(true);
    try {
      const full = await inspectionApi.getInspectionById(item.id);
      setSelectedRecord(full);
    } catch {
      // keep summary item if detail fetch fails
    } finally {
      setDetailLoading(false);
    }
  };

  const handleStartNext = () => {
    setSavedRecord(null);
    resetForm(true);
    setShowNewInspectionModal(true);
  };

  const handleCopyRef = async (ref) => {
    try {
      await navigator.clipboard.writeText(ref);
      toast.success('Reference number copied.');
    } catch {
      toast.error('Unable to copy automatically.');
    }
  };

  const handleLogout = async () => {
    await logout();
    toast.success('Logged out successfully.');
    navigate('/login', { replace: true });
  };

  const activeCheckPost = checkPosts.find((cp) => cp.id === form.checkPostId);
  const activeVehicleCode =
    VEHICLE_TYPE_OPTIONS.find((opt) => opt.value === form.vehicleType)?.code || '4W';
  const refPreview = `${activeCheckPost?.checkPostCode || 'CP'}${activeVehicleCode}-${formatDDMM(
    capturedAt
  )}-XXX`;
  const isVehiclePhotoSideways = vehiclePhotoRotation === 90 || vehiclePhotoRotation === 270;
  const isVehicleScanning = Boolean(vehicleOcrState?.scanning);

  return (
    <div
      className="relative min-h-screen overflow-x-hidden text-[#3E2723]"
      style={{
        background: 'linear-gradient(180deg, #F5EFE6 0%, #EFE6D8 55%, #E6D8C3 100%)',
      }}
    >
      {/* Fixed Centered Karnataka State Police Background Watermark */}
      <div className="pointer-events-none fixed inset-0 z-0 flex items-center justify-center overflow-hidden">
        <StatePoliceEmblem
          watermark
          className="h-[340px] w-[340px] opacity-[0.16] sm:h-[450px] sm:w-[450px] lg:h-[540px] lg:w-[540px]"
        />
      </div>

      {/* Slim Dark Brown Top Header Bar */}
      <header className="sticky top-0 z-30 border-b border-[#A67C52]/50 bg-[#4E342E] text-white shadow-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-[#D7C9BA] bg-white p-0.5">
              <img
                src="/ksp-crest.png"
                alt="Karnataka State Police Emblem"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0 leading-tight">
              <h1 className="truncate text-sm font-bold tracking-wide text-white sm:text-base">
                {tab === 'documents'
                  ? 'Vehicle Document Verification'
                  : tab === 'cashgoods'
                  ? 'Cash & Goods Inspection Management'
                  : tab === 'evidence'
                  ? 'Geo-Tagged Photographic Evidence'
                  : tab === 'violations'
                  ? 'Violation & Incident Management'
                  : tab === 'monitoring'
                  ? 'Real-Time Check Post Monitoring'
                  : 'Digital Vehicle Inspection & Recording'}
              </h1>
              <p className="truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-[#E6D5C3]">
                {user?.fullName || user?.username}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-sm border border-[#C8B29A]/60 bg-[#3E2723] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#5D4037]"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="relative z-10 mx-auto max-w-5xl overflow-x-hidden px-3 pb-28 pt-4 sm:px-6 sm:pb-12 sm:pt-6">
        {/* Swipeable Mobile Module Carousel with Desktop << / >> Arrows */}
        <div className="mb-5 flex items-center gap-1.5 rounded-sm border border-[#D7C9BA] bg-[#FAF7F2]/95 p-1.5 shadow-sm">
          <button
            type="button"
            onClick={() =>
              document.getElementById('officer-module-carousel')?.scrollBy({ left: -220, behavior: 'smooth' })
            }
            aria-label="Scroll modules left"
            className="hidden min-h-[44px] w-9 shrink-0 items-center justify-center rounded-sm border border-[#D7C9BA] bg-white font-mono text-xs font-bold text-[#3E2723] hover:bg-[#EFE6D8] md:inline-flex lg:hidden"
          >
            &laquo;
          </button>
          <div
            id="officer-module-carousel"
            role="tablist"
            aria-label="Check post officer modules"
            className="no-scrollbar flex flex-1 flex-nowrap gap-1.5 overflow-x-auto lg:grid lg:grid-cols-7 lg:overflow-visible"
          >
            {[
              { key: 'new', label: 'Inspection', icon: ClipboardPlus },
              { key: 'documents', label: 'Documents', icon: FileCheck2 },
              { key: 'cashgoods', label: 'Cash & Goods', icon: Banknote },
              { key: 'evidence', label: 'Evidence', icon: Camera },
              { key: 'violations', label: 'Violations', icon: AlertOctagon },
              { key: 'monitoring', label: 'Live Monitor', icon: Activity },
              { key: 'history', label: 'History', icon: Search },
            ].map(({ key, label, icon: Icon }) => {
              const isActive = tab === key;
              return (
                <button
                  key={key}
                  id={`officer-tab-${key}`}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setTab(key);
                  }}
                  className={`relative z-10 flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-sm px-3 text-[11px] font-bold transition-colors lg:shrink lg:px-2 ${
                    isActive
                      ? 'bg-[#4E342E] text-white shadow-sm'
                      : 'border border-transparent bg-transparent text-[#3E2723] hover:bg-[#EFE6D8]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() =>
              document.getElementById('officer-module-carousel')?.scrollBy({ left: 220, behavior: 'smooth' })
            }
            aria-label="Scroll modules right"
            className="hidden min-h-[44px] w-9 shrink-0 items-center justify-center rounded-sm border border-[#D7C9BA] bg-white font-mono text-xs font-bold text-[#3E2723] hover:bg-[#EFE6D8] md:inline-flex lg:hidden"
          >
            &raquo;
          </button>
        </div>

        {/* ===================== TAB: MODULE 3 DOCUMENT VERIFICATION ===================== */}
        {tab === 'documents' && (
          <DocumentVerificationPanel
            preselectedInspectionId={docInspectionId}
            onContinueToCashGoods={(inspId) => {
              setDocInspectionId(inspId);
              setTab('cashgoods');
            }}
            onSyncVehicleReg={(rcNumber) => {
              setForm((prev) =>
                prev.registrationNumber.trim()
                  ? prev
                  : { ...prev, registrationNumber: rcNumber }
              );
            }}
            onUseInModule2={({ vehicleRegistration, driverName }) => {
              setForm((prev) => ({
                ...prev,
                ...(vehicleRegistration ? { registrationNumber: vehicleRegistration } : {}),
                ...(driverName ? { driverName } : {}),
              }));
              setTab('new');
              setShowNewInspectionModal(true);
              toast.success('OCR details pre-filled in New Inspection — please verify.');
            }}
          />
        )}

        {/* ===================== TAB: MODULE 4 CASH & GOODS INSPECTION ===================== */}
        {tab === 'cashgoods' && (
          <CashGoodsPanel preselectedInspectionId={docInspectionId} />
        )}

        {/* ===================== TAB: MODULE 5 GEO-TAGGED EVIDENCE ===================== */}
        {tab === 'evidence' && (
          <EvidencePanel preselectedInspectionId={docInspectionId} />
        )}

        {/* ===================== TAB: MODULE 6 VIOLATIONS & INCIDENTS ===================== */}
        {tab === 'violations' && (
          <ViolationIncidentPanel preselectedInspectionId={docInspectionId} />
        )}

        {/* ===================== TAB: MODULE 7 REAL-TIME MONITORING ===================== */}
        {tab === 'monitoring' && <MonitoringPanel />}

        {/* ===================== TAB 1: NEW INSPECTION ===================== */}
        {tab === 'new' && (
          <div className="space-y-4">
            {/* Top Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 px-4 py-3 shadow-sm">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-[#3E2723]">
                  <Car className="h-4 w-4 text-[#5D4037]" />
                  Digital Vehicle Inspection &amp; Recording
                </h2>
                <p className="text-[11px] text-[#6D4C41]">
                  Click &ldquo;+ New Inspection&rdquo; to record a vehicle, photo OCR, driver, and goods details.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCapturedAt(new Date());
                  setShowNewInspectionModal(true);
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-sm bg-[#4E342E] px-4 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#3E2723]"
              >
                <Plus className="h-4 w-4" />
                New Inspection
              </button>
            </div>

            {/* Clean Recent Inspections List (Default View — No Long Vertical Form) */}
            <section className="overflow-hidden rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 shadow-sm">
              <div className="flex items-center justify-between border-b border-[#D7C9BA] bg-[#EFE6D8] px-4 py-3">
                <h3 className="text-sm font-bold text-[#3E2723]">
                  Recent Inspections ({history.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setTab('history')}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-sm border border-[#5D4037] bg-white px-3 text-[11px] font-bold text-[#3E2723] hover:bg-[#F5EFE6]"
                >
                  <Search className="h-3.5 w-3.5" />
                  Search &amp; Filter All
                </button>
              </div>
              {historyLoading ? (
                <div className="flex items-center justify-center py-10 text-xs font-semibold text-[#5D4037]">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Loading recent inspections...
                </div>
              ) : history.length === 0 ? (
                <div className="px-4 py-10 text-center text-xs text-[#6D4C41]">
                  No vehicle inspections recorded yet. Click <strong>+ New Inspection</strong> above to begin.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-[#D7C9BA] text-xs">
                    <thead className="bg-[#F5EFE6]">
                      <tr>
                        <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                          Ref No
                        </th>
                        <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                          Vehicle
                        </th>
                        <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                          Driver
                        </th>
                        <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                          Check Post
                        </th>
                        <th className="px-4 py-2.5 text-left text-[11px] font-bold uppercase text-[#3E2723]">
                          Date / Time
                        </th>
                        <th className="px-4 py-2.5 text-right text-[11px] font-bold uppercase text-[#3E2723]">
                          View
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6DACB] bg-white">
                      {history.slice(0, 12).map((item) => (
                        <tr key={item.id} className="hover:bg-[#F5EFE6]/60">
                          <td className="whitespace-nowrap px-4 py-3 font-mono font-bold text-[#4E342E]">
                            {item.referenceNumber}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-mono font-bold text-[#3E2723]">
                              {item.vehicle?.registrationNumber || '—'}
                            </p>
                            <p className="text-[10px] text-[#6D4C41]">
                              {VEHICLE_TYPE_LABEL_MAP[item.vehicle?.vehicleType] ||
                                item.vehicle?.vehicleType}
                              {item.vehicle?.color ? ` · ${item.vehicle.color}` : ''}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-[#3E2723]">
                            {item.driver?.fullName || '—'}
                          </td>
                          <td className="px-4 py-3 text-[#5D4037]">
                            <span className="font-mono font-bold">
                              {item.checkPost?.checkPostCode}
                            </span>{' '}
                            {item.checkPost?.name}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-[#5D4037]">
                            {new Date(item.inspectionDate).toLocaleDateString('en-IN')}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => openRecordDetail(item)}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-sm border border-[#5D4037] bg-[#F5EFE6] px-2.5 text-[11px] font-bold text-[#3E2723] hover:bg-[#EFE6D8]"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Details
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Pop-Up Modal Containing Existing Vehicle Inspection Form */}
            <EntryModal
              open={showNewInspectionModal}
              onClose={() => setShowNewInspectionModal(false)}
              title="New Vehicle Inspection"
              subtitle={`Next Ref Format: ${refPreview}`}
              icon={ClipboardPlus}
            >
              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {/* Auto-Captured Locked Timestamp Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 px-4 py-3 text-xs shadow-sm">
              <div className="flex flex-wrap items-center gap-2 font-semibold text-[#3E2723]">
                <Lock className="h-4 w-4 text-[#5D4037]" />
                <span>Auto-Captured Date &amp; Time:</span>
                <span className="font-mono text-[#5D4037]">
                  {formatNowDisplay(capturedAt)}
                </span>
              </div>
              {activeCheckPost && (
                <span className="inline-flex items-center gap-1 rounded-sm bg-[#4E342E] px-2.5 py-1 font-mono text-[11px] font-bold text-white">
                  <MapPin className="h-3 w-3" />
                  {activeCheckPost.checkPostCode} · {activeCheckPost.name}
                </span>
              )}
            </div>

            {/* Section 1: Check Post & Vehicle Details */}
            <section className="rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-4 shadow-sm sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#D7C9BA] pb-2.5">
                <h2 className="flex items-center gap-2 text-sm font-bold text-[#3E2723]">
                  <Car className="h-4 w-4 text-[#5D4037]" />
                  Vehicle &amp; Check Post Details
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-sm border border-[#C8B29A] bg-[#EFE6D8] px-2.5 py-1 font-mono text-[11px] font-bold text-[#3E2723]">
                  Next Ref: <span className="text-[#4E342E]">{refPreview}</span>
                </span>
              </div>

              {/* 1. UPLOAD / LIVE CAMERA FIRST (Auto-OCR & Auto-Fill Directly Inside Card) */}
              <div className="mb-5 rounded-sm border border-[#D7C9BA] bg-[#FAF7F2] p-3.5">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[11px] font-bold uppercase tracking-wide text-[#3E2723]">
                    Vehicle / RC Photo (Auto-Extracts Immediately)
                  </label>
                  {vehiclePhotoRotation !== 0 && (
                    <span className="rounded-sm border border-[#C8B29A] bg-[#EFE6D8] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#4E342E]">
                      {vehiclePhotoRotation}°
                    </span>
                  )}
                </div>

                <input
                  ref={vehicleCameraRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => handleVehiclePhotoPick(e.target.files?.[0] || null)}
                  className="hidden"
                />
                <input
                  ref={vehicleUploadRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => handleVehiclePhotoPick(e.target.files?.[0] || null)}
                  className="hidden"
                />

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => vehicleCameraRef.current?.click()}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-sm bg-[#4E342E] px-3 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#3E2723]"
                  >
                    <Camera className="h-4 w-4" />
                    Capture Live Vehicle Photo
                  </button>
                  <button
                    type="button"
                    onClick={() => vehicleUploadRef.current?.click()}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-sm border border-[#5D4037] bg-white px-3 text-xs font-bold text-[#3E2723] transition-colors hover:bg-[#EFE6D8]"
                  >
                    <Upload className="h-4 w-4" />
                    Upload Vehicle Photo
                  </button>
                </div>

                {vehiclePhoto && (
                  <div className="mt-3 space-y-2">
                    <div className="flex flex-col gap-2.5 rounded-sm border border-[#D7C9BA] bg-white p-2.5 sm:flex-row sm:items-center">
                      {vehiclePhotoPreview && (
                        <div className="flex h-20 w-28 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-[#C8B29A] bg-[#EDE3D5]">
                          <img
                            src={vehiclePhotoPreview}
                            alt="Vehicle photo preview"
                            style={{
                              transform: `rotate(${vehiclePhotoRotation}deg) ${
                                isVehiclePhotoSideways ? 'scale(0.72)' : 'scale(1)'
                              }`,
                            }}
                            className="max-h-full max-w-full object-contain transition-transform duration-200"
                          />
                        </div>
                      )}

                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="text-[11px]">
                          <p className="truncate font-bold text-[#3E2723]">{vehiclePhoto.name}</p>
                          <p className="text-[#6D4C41]">
                            {(vehiclePhoto.size / 1024).toFixed(1)} KB
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => setShowPlateCropper((s) => !s)}
                            title="Drag a tight box around just the number plate"
                            className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded-sm border px-2.5 text-[10px] font-bold ${
                              showPlateCropper
                                ? 'border-[#4E342E] bg-[#4E342E] text-white'
                                : 'border-[#4E342E] bg-[#FFF8EB] text-[#3E2723] hover:bg-[#4E342E] hover:text-white'
                            }`}
                          >
                            <Crop className="h-3 w-3" />
                            Crop Plate Area
                          </button>
                          <button
                            type="button"
                            disabled={isVehicleScanning}
                            onClick={handleAutoCropLowerCenter}
                            title="Auto-crop bottom-center 45% × 25% plate zone and scan"
                            className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-sm border border-[#5D4037] bg-[#F5EFE6] px-2.5 text-[10px] font-bold text-[#3E2723] hover:bg-[#EFE6D8] disabled:opacity-60"
                          >
                            <Crosshair className="h-3 w-3" />
                            Auto-Crop Lower Center (Plate)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRotateVehiclePhoto(-90)}
                            title="Rotate Left 90° and Re-Scan"
                            className="inline-flex min-h-[34px] items-center justify-center rounded-sm border border-[#5D4037] bg-white px-2.5 text-[10px] font-bold text-[#3E2723] hover:bg-[#EFE6D8]"
                          >
                            Rotate Left (↺)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRotateVehiclePhoto(90)}
                            title="Rotate Right 90° and Re-Scan"
                            className="inline-flex min-h-[34px] items-center justify-center rounded-sm border border-[#5D4037] bg-white px-2.5 text-[10px] font-bold text-[#3E2723] hover:bg-[#EFE6D8]"
                          >
                            Rotate Right (↻)
                          </button>
                          <button
                            type="button"
                            disabled={isVehicleScanning}
                            onClick={handleRescanVehiclePhoto}
                            title="Re-Scan cropped plate area"
                            className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-sm border border-[#4E342E] bg-[#EFE6D8] px-2.5 text-[10px] font-bold text-[#3E2723] hover:bg-[#4E342E] hover:text-white disabled:opacity-60"
                          >
                            <RefreshCw
                              className={`h-3 w-3 ${isVehicleScanning ? 'animate-spin' : ''}`}
                            />
                            Re-Scan
                          </button>
                          <button
                            type="button"
                            onClick={removeVehiclePhoto}
                            className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-sm border border-[#B91C1C] bg-red-50 px-2.5 text-[10px] font-bold text-[#991B1B] hover:bg-red-100"
                          >
                            <Trash2 className="h-3 w-3" />
                            Remove / Retake
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Interactive Rectangular Plate Drag-Crop Editor */}
                    {showPlateCropper && (
                      <PlateCropEditor
                        file={vehiclePhoto}
                        rotation={vehiclePhotoRotation}
                        initialCrop={plateCropRect}
                        onApplyCrop={handleApplyPlateCrop}
                        onCancel={() => setShowPlateCropper(false)}
                      />
                    )}

                    {/* Thresholded Cropped Plate Preview (what Tesseract scanned) */}
                    {platePreviewUrl && !showPlateCropper && (
                      <div className="flex flex-wrap items-center gap-3 rounded-sm border border-[#D7C9BA] bg-white px-3 py-2">
                        <img
                          src={platePreviewUrl}
                          alt="Cropped thresholded number plate"
                          className="h-12 max-w-[220px] rounded-sm border border-[#4E342E] bg-white object-contain"
                        />
                        <div className="min-w-0 flex-1 text-[10px] text-[#5D4037]">
                          <p className="font-bold uppercase text-[#3E2723]">
                            Plate Scan Crop (Soft Adaptive Grayscale · PSM 7)
                            {vehicleOcrState?.usedFullFallback ? ' + Full-Image Fallback' : ''}
                          </p>
                          <p>
                            OCR scanned <strong>this cropped plate</strong>
                            {vehicleOcrState?.usedFullFallback
                              ? ' and ran a quick full-image fallback (PSM 3)'
                              : ''}
                            ; color was detected from the <strong>full vehicle photo</strong>.
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Compact Rectangular Progress Bar */}
                    {isVehicleScanning && (
                      <div className="space-y-1 rounded-sm border border-[#C8B29A] bg-white px-3 py-2">
                        <div className="flex items-center justify-between text-[11px] font-bold text-[#3E2723]">
                          <span className="inline-flex items-center gap-1.5">
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#4E342E]" />
                            Scanning vehicle photo... {vehicleOcrState?.progress ?? 0}%
                          </span>
                          <ScanText className="h-3.5 w-3.5 text-[#6D4C41]" />
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-sm border border-[#C8B29A] bg-[#FAF7F2]">
                          <div
                            className="h-full bg-[#4E342E] transition-all duration-200"
                            style={{
                              width: `${Math.min(100, Math.max(5, vehicleOcrState?.progress ?? 5))}%`,
                            }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Auto-Detected Badge + Color Swatch */}
                    {!isVehicleScanning && vehicleOcrState?.autoFilled && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-[#B45309] bg-[#FFF8EB] px-3 py-2 text-[11px] font-bold text-[#92400E]">
                        <span>Auto-detected from photo — Please verify</span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {detectedColorMeta && (
                            <span className="inline-flex items-center gap-1.5 rounded-sm border border-[#C8B29A] bg-white px-2 py-0.5 text-[10px] font-bold text-[#3E2723]">
                              <span
                                className="inline-block h-3 w-3 shrink-0 border border-[#3E2723]/60"
                                style={{ backgroundColor: detectedColorMeta.swatchHex }}
                                aria-hidden="true"
                              />
                              {detectedColorMeta.name}
                              {detectedColorMeta.shade ? ` (${detectedColorMeta.shade})` : ''}
                            </span>
                          )}
                          {vehicleOcrState.suggestedCommercial && (
                            <span className="rounded-sm border border-[#B45309] bg-white px-2 py-0.5 text-[10px] text-[#78350F]">
                              Six-Wheeler suggested — confirm below
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {/* No-Match Notice */}
                    {!isVehicleScanning &&
                      vehicleOcrState?.scanned &&
                      !vehicleOcrState?.autoFilled &&
                      !vehicleOcrState?.error && (
                        <div className="rounded-sm border border-[#C8B29A] bg-[#F5EFE6] px-3 py-2 text-[11px] text-[#5D4037]">
                          No vehicle plate or make/model matched clearly. Try rotating with{' '}
                          <strong>↺ / ↻</strong> if sideways, or type details manually below.
                        </div>
                      )}

                    {/* Error Notice */}
                    {!isVehicleScanning && vehicleOcrState?.error && (
                      <div className="rounded-sm border border-[#B91C1C] bg-red-50 px-3 py-2 text-[11px] font-semibold text-[#991B1B]">
                        {vehicleOcrState.error}
                      </div>
                    )}

                    {/* Collapsible View Raw Scanned Text */}
                    {!isVehicleScanning &&
                      vehicleOcrState?.rawText !== undefined &&
                      vehicleOcrState?.rawText !== null && (
                        <div className="rounded-sm border border-[#D7C9BA] bg-white">
                          <button
                            type="button"
                            onClick={() => setShowVehicleRawText((s) => !s)}
                            className="flex w-full items-center justify-between px-3 py-2 text-[11px] font-bold text-[#3E2723] hover:bg-[#F5EFE6]"
                          >
                            <span>View Raw Scanned Text</span>
                            {showVehicleRawText ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>
                          {showVehicleRawText && (
                            <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap border-t border-[#D7C9BA] bg-[#FAF7F2] p-3 font-mono text-[10px] leading-relaxed text-[#3E2723]">
                              {vehicleOcrState.rawText || '(No readable text detected)'}
                            </pre>
                          )}
                        </div>
                      )}
                  </div>
                )}
              </div>

              {/* 2. DETECTED SUMMARY STRIP (Immediately Below Photo Upload Box) */}
              {vehiclePhoto && vehicleOcrState?.scanned && !isVehicleScanning && (
                <div className="mb-4 rounded-sm border border-[#B45309] bg-[#FFF8EB] p-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-[#92400E]">
                      Detected Summary — Please Verify Below
                    </span>
                    {!vehicleOcrState.detected?.registrationNumber && (
                      <button
                        type="button"
                        onClick={() => setShowPlateCropper(true)}
                        className="inline-flex items-center gap-1 rounded-sm bg-[#4E342E] px-2 py-0.5 text-[10px] font-bold text-white hover:bg-[#3E2723]"
                      >
                        <Crop className="h-3 w-3" />
                        Crop Plate Manually
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {/* Detected Plate */}
                    <div
                      className={`rounded-sm border p-2 ${
                        vehicleOcrState.detected?.registrationNumber
                          ? 'border-[#B45309] bg-white'
                          : 'border-[#D7C9BA] bg-[#FAF7F2]'
                      }`}
                    >
                      <p className="text-[9px] font-bold uppercase text-[#6D4C41]">
                        Detected Plate
                      </p>
                      <p
                        className={`mt-0.5 font-mono text-xs font-extrabold ${
                          vehicleOcrState.detected?.registrationNumber
                            ? 'text-[#3E2723]'
                            : 'text-[#9E8B7A]'
                        }`}
                      >
                        {vehicleOcrState.detected?.registrationNumber ||
                          'Not detected — type manually'}
                      </p>
                    </div>

                    {/* Detected Color with Swatch */}
                    <div
                      className={`rounded-sm border p-2 ${
                        vehicleOcrState.detected?.color
                          ? 'border-[#B45309] bg-white'
                          : 'border-[#D7C9BA] bg-[#FAF7F2]'
                      }`}
                    >
                      <p className="text-[9px] font-bold uppercase text-[#6D4C41]">
                        Detected Color
                      </p>
                      {vehicleOcrState.detected?.color ? (
                        <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#3E2723]">
                          <span
                            className="inline-block h-3 w-3 shrink-0 border border-[#3E2723]/70"
                            style={{
                              backgroundColor:
                                vehicleOcrState.detected.colorMeta?.swatchHex || '#FFFFFF',
                            }}
                            aria-hidden="true"
                          />
                          <span className="truncate">
                            {vehicleOcrState.detected.color}
                            {vehicleOcrState.detected.colorMeta?.shade
                              ? ` (${vehicleOcrState.detected.colorMeta.shade})`
                              : ''}
                          </span>
                        </p>
                      ) : (
                        <p className="mt-0.5 text-[11px] font-medium text-[#9E8B7A]">
                          Not detected — type manually
                        </p>
                      )}
                    </div>

                    {/* Detected Type */}
                    <div
                      className={`rounded-sm border p-2 ${
                        vehicleOcrState.detected?.vehicleType
                          ? 'border-[#B45309] bg-white'
                          : 'border-[#D7C9BA] bg-[#FAF7F2]'
                      }`}
                    >
                      <p className="text-[9px] font-bold uppercase text-[#6D4C41]">
                        Detected Type
                      </p>
                      <p
                        className={`mt-0.5 text-xs font-bold ${
                          vehicleOcrState.detected?.vehicleType
                            ? 'text-[#3E2723]'
                            : 'text-[#9E8B7A]'
                        }`}
                      >
                        {vehicleOcrState.detected?.vehicleType
                          ? VEHICLE_TYPE_LABEL_MAP[vehicleOcrState.detected.vehicleType]
                          : 'Not detected — select below'}
                      </p>
                    </div>

                    {/* Detected Make/Model */}
                    <div
                      className={`rounded-sm border p-2 ${
                        vehicleOcrState.detected?.makeModel
                          ? 'border-[#B45309] bg-white'
                          : 'border-[#D7C9BA] bg-[#FAF7F2]'
                      }`}
                    >
                      <p className="text-[9px] font-bold uppercase text-[#6D4C41]">
                        Detected Make/Model
                      </p>
                      <p
                        className={`mt-0.5 truncate text-xs font-bold ${
                          vehicleOcrState.detected?.makeModel
                            ? 'text-[#3E2723]'
                            : 'text-[#9E8B7A]'
                        }`}
                      >
                        {vehicleOcrState.detected?.makeModel || 'Not detected — type manually'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* 3. VEHICLE FIELDS RIGHT BELOW PHOTO & SUMMARY STRIP (No Check Post in Between!) */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {/* Vehicle Registration Number */}
                <div className="sm:col-span-2">
                  <label
                    htmlFor="regNo"
                    className="mb-1.5 flex items-center justify-between text-xs font-bold uppercase tracking-wide text-[#3E2723]"
                  >
                    <span>
                      Vehicle Registration Number <span className="text-[#B91C1C]">*</span>
                    </span>
                    {vehicleHighlightedFields.registrationNumber && (
                      <span className="rounded-sm border border-[#B45309] bg-[#FFF8EB] px-1.5 py-0.5 text-[9px] font-bold text-[#92400E]">
                        Auto-filled
                      </span>
                    )}
                  </label>
                  <input
                    ref={regInputRef}
                    id="regNo"
                    type="text"
                    autoCapitalize="characters"
                    autoComplete="off"
                    value={form.registrationNumber}
                    onChange={(e) =>
                      updateField('registrationNumber', e.target.value.toUpperCase())
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        driverInputRef.current?.focus();
                      }
                    }}
                    placeholder="Enter plate (e.g. KA 14 AB 1234)"
                    className={`min-h-[48px] w-full rounded-sm px-4 font-mono text-base font-bold uppercase tracking-wider text-[#3E2723] placeholder:font-normal placeholder:tracking-normal placeholder:text-[#C8B8A6] shadow-sm transition-colors ${
                      vehicleHighlightedFields.registrationNumber
                        ? VEHICLE_HIGHLIGHT_INPUT_CLASS
                        : 'border border-[#C8B29A] bg-white focus:border-[#4E342E] focus:outline-none focus:ring-2 focus:ring-[#4E342E]/20'
                    }`}
                  />
                  {fieldErrors.registrationNumber && (
                    <p className="mt-1 text-xs font-medium text-[#B91C1C]">
                      {fieldErrors.registrationNumber}
                    </p>
                  )}
                </div>

                {/* Vehicle Type Rectangular Buttons */}
                <div className="sm:col-span-2">
                  <label className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs font-bold uppercase tracking-wide text-[#3E2723]">
                    <span>
                      Vehicle Type <span className="text-[#B91C1C]">*</span>
                    </span>
                    <span className="font-mono text-[10px] font-bold text-[#5D4037]">
                      Ref Code: {activeVehicleCode}
                    </span>
                  </label>
                  <div
                    className={`grid grid-cols-2 gap-2 sm:grid-cols-5 ${
                      vehicleHighlightedFields.vehicleType
                        ? 'rounded-sm border-2 border-[#B45309] bg-[#FFF8EB] p-1.5'
                        : ''
                    }`}
                  >
                    {VEHICLE_TYPE_OPTIONS.map((opt) => {
                      const active = form.vehicleType === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => updateField('vehicleType', opt.value)}
                          className={`flex min-h-[48px] flex-col items-center justify-center rounded-sm border px-2 py-2 text-center transition-colors ${
                            active
                              ? 'border-[#4E342E] bg-[#4E342E] text-white shadow-sm'
                              : 'border-[#D7C9BA] bg-white text-[#3E2723] hover:border-[#5D4037] hover:bg-[#F5EFE6]'
                          }`}
                        >
                          <span className="text-xs font-bold leading-tight">{opt.label}</span>
                          <span
                            className={`mt-0.5 font-mono text-[10px] font-bold ${
                              active ? 'text-[#E6D5C3]' : 'text-[#6D4C41]'
                            }`}
                          >
                            {opt.code}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="makeModel"
                    className="mb-1.5 flex items-center justify-between text-xs font-bold uppercase tracking-wide text-[#3E2723]"
                  >
                    <span>Vehicle Make / Model</span>
                    {vehicleHighlightedFields.makeModel && (
                      <span className="rounded-sm border border-[#B45309] bg-[#FFF8EB] px-1.5 py-0.5 text-[9px] font-bold text-[#92400E]">
                        Auto-filled
                      </span>
                    )}
                  </label>
                  <input
                    id="makeModel"
                    type="text"
                    value={form.makeModel}
                    onChange={(e) => updateField('makeModel', e.target.value)}
                    placeholder="e.g. Bolero, Innova, Activa"
                    className={`min-h-[44px] w-full rounded-sm px-3.5 text-sm font-semibold text-[#3E2723] placeholder:font-normal placeholder:text-[#C8B8A6] transition-colors ${
                      vehicleHighlightedFields.makeModel
                        ? VEHICLE_HIGHLIGHT_INPUT_CLASS
                        : 'border border-[#C8B29A] bg-white focus:border-[#4E342E] focus:outline-none focus:ring-2 focus:ring-[#4E342E]/20'
                    }`}
                  />
                </div>

                <div>
                  <label
                    htmlFor="color"
                    className="mb-1.5 flex items-center justify-between text-xs font-bold uppercase tracking-wide text-[#3E2723]"
                  >
                    <span>Vehicle Color</span>
                    {detectedColorMeta && (
                      <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold normal-case text-[#5D4037]">
                        <span
                          className="inline-block h-3 w-3 shrink-0 border border-[#3E2723]/70"
                          style={{ backgroundColor: detectedColorMeta.swatchHex }}
                          aria-hidden="true"
                        />
                        {detectedColorMeta.name}
                      </span>
                    )}
                  </label>
                  <div className="relative flex items-center">
                    {detectedColorMeta && (
                      <span
                        title={`Detected: ${detectedColorMeta.name} (${detectedColorMeta.shade})`}
                        className="pointer-events-none absolute left-3 inline-block h-4 w-4 border border-[#3E2723]/70"
                        style={{ backgroundColor: detectedColorMeta.swatchHex }}
                      />
                    )}
                    <input
                      id="color"
                      type="text"
                      value={form.color}
                      onChange={(e) => updateField('color', e.target.value)}
                      placeholder="e.g. White, Silver, Red"
                      className={`min-h-[44px] w-full rounded-sm pr-3.5 text-sm font-semibold text-[#3E2723] placeholder:font-normal placeholder:text-[#C8B8A6] transition-colors ${
                        detectedColorMeta ? 'pl-9' : 'px-3.5'
                      } ${
                        vehicleHighlightedFields.color
                          ? VEHICLE_HIGHLIGHT_INPUT_CLASS
                          : 'border border-[#C8B29A] bg-white focus:border-[#4E342E] focus:outline-none focus:ring-2 focus:ring-[#4E342E]/20'
                      }`}
                    />
                  </div>
                </div>
              </div>

              {/* 4. CHECK POST SELECTOR (Moved Below Vehicle Details) */}
              <div className="mt-5 border-t border-[#D7C9BA] pt-4">
                <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-[#3E2723]">
                  Check Post <span className="text-[#B91C1C]">*</span>
                </label>
                {checkPosts.length === 0 ? (
                  <p className="rounded-sm border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                    No active check posts are assigned to your account yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {checkPosts.map((cp) => {
                      const active = form.checkPostId === cp.id;
                      return (
                        <button
                          key={cp.id}
                          type="button"
                          onClick={() => updateField('checkPostId', cp.id)}
                          className={`flex min-h-[46px] items-center gap-2 rounded-sm border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                            active
                              ? 'border-[#4E342E] bg-[#4E342E] text-white shadow-sm'
                              : 'border-[#D7C9BA] bg-white text-[#3E2723] hover:border-[#5D4037] hover:bg-[#F5EFE6]'
                          }`}
                        >
                          <span
                            className={`inline-flex shrink-0 rounded-sm px-1.5 py-0.5 font-mono text-[10px] font-extrabold ${
                              active
                                ? 'bg-[#D7C9BA] text-[#3E2723]'
                                : 'bg-[#EFE6D8] text-[#3E2723]'
                            }`}
                          >
                            {cp.checkPostCode}
                          </span>
                          <span className="truncate">{cp.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                {fieldErrors.checkPostId && (
                  <p className="mt-1 text-xs font-medium text-[#B91C1C]">
                    {fieldErrors.checkPostId}
                  </p>
                )}
              </div>
            </section>

            {/* Section 2: Driver, Passenger & Travel Details (NO Driving Licence Reference field) */}
            <section className="rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-4 shadow-sm sm:p-6">
              <h2 className="mb-4 flex items-center gap-2 border-b border-[#D7C9BA] pb-2.5 text-sm font-bold text-[#3E2723]">
                <User className="h-4 w-4 text-[#5D4037]" />
                Driver, Passenger &amp; Travel Details
              </h2>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="driverName"
                    className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#3E2723]"
                  >
                    Driver Name <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    ref={driverInputRef}
                    id="driverName"
                    type="text"
                    autoCapitalize="words"
                    value={form.driverName}
                    onChange={(e) => updateField('driverName', e.target.value)}
                    placeholder="Full name of driver"
                    className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white px-3.5 text-sm text-[#3E2723] placeholder-[#A1887F] focus:border-[#4E342E] focus:outline-none focus:ring-2 focus:ring-[#4E342E]/20"
                  />
                  {fieldErrors.driverName && (
                    <p className="mt-1 text-xs font-medium text-[#B91C1C]">
                      {fieldErrors.driverName}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="driverContact"
                    className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#3E2723]"
                  >
                    Driver Contact Number
                  </label>
                  <input
                    id="driverContact"
                    type="tel"
                    inputMode="tel"
                    value={form.driverContact}
                    onChange={(e) => updateField('driverContact', e.target.value)}
                    placeholder="10-digit mobile number"
                    className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white px-3.5 text-sm text-[#3E2723] placeholder-[#A1887F] focus:border-[#4E342E] focus:outline-none focus:ring-2 focus:ring-[#4E342E]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="passengerCount"
                    className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#3E2723]"
                  >
                    Number of Passengers
                  </label>
                  <input
                    id="passengerCount"
                    type="text"
                    inputMode="numeric"
                    value={form.passengerCount}
                    onChange={(e) =>
                      updateField('passengerCount', e.target.value.replace(/[^0-9]/g, ''))
                    }
                    placeholder="0"
                    className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white px-3.5 text-sm font-semibold text-[#3E2723] placeholder-[#A1887F] focus:border-[#4E342E] focus:outline-none focus:ring-2 focus:ring-[#4E342E]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="passengerDetails"
                    className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#3E2723]"
                  >
                    Passenger Details (Optional)
                  </label>
                  <input
                    id="passengerDetails"
                    type="text"
                    value={form.passengerDetails}
                    onChange={(e) => updateField('passengerDetails', e.target.value)}
                    placeholder="Names / relevant co-passenger notes"
                    className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white px-3.5 text-sm text-[#3E2723] placeholder-[#A1887F] focus:border-[#4E342E] focus:outline-none focus:ring-2 focus:ring-[#4E342E]/20"
                  />
                </div>

                {/* Purpose of Travel rectangular chips */}
                <div className="sm:col-span-2">
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-[#3E2723]">
                    Purpose of Travel
                  </label>
                  <div className="mb-2.5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                    {PURPOSE_OPTIONS.map((purpose) => {
                      const active = form.purposeOfTravel === purpose;
                      return (
                        <button
                          key={purpose}
                          type="button"
                          onClick={() => {
                            updateField('purposeOfTravel', purpose);
                            if (purpose !== 'Other') updateField('customPurpose', '');
                          }}
                          className={`min-h-[44px] rounded-sm border px-4 text-xs font-semibold transition-colors ${
                            active
                              ? 'border-[#4E342E] bg-[#4E342E] text-white shadow-sm'
                              : 'border-[#D7C9BA] bg-white text-[#3E2723] hover:border-[#5D4037] hover:bg-[#F5EFE6]'
                          }`}
                        >
                          {purpose}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    type="text"
                    value={form.customPurpose}
                    onChange={(e) => updateField('customPurpose', e.target.value)}
                    placeholder="Or type custom travel purpose..."
                    className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white px-3.5 text-sm text-[#3E2723] placeholder-[#A1887F] focus:border-[#4E342E] focus:outline-none focus:ring-2 focus:ring-[#4E342E]/20"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="destination"
                    className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#3E2723]"
                  >
                    Destination Place
                  </label>
                  <input
                    id="destination"
                    type="text"
                    value={form.destinationPlace}
                    onChange={(e) => updateField('destinationPlace', e.target.value)}
                    placeholder="e.g. Sagar Town, Bhadravati, Shivamogga"
                    className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white px-3.5 text-sm text-[#3E2723] placeholder-[#A1887F] focus:border-[#4E342E] focus:outline-none focus:ring-2 focus:ring-[#4E342E]/20"
                  />
                </div>
              </div>
            </section>

            {/* Section 3: Goods Vehicle Yes/No + Live Camera / Upload Photo */}
            <section className="rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-4 shadow-sm sm:p-6">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="flex items-center gap-2.5">
                  <Package className="h-5 w-5 text-[#5D4037]" />
                  <div>
                    <p className="text-sm font-bold text-[#3E2723]">Is this a goods vehicle?</p>
                    <p className="text-[11px] text-[#6D4C41]">
                      Select Yes to record goods details and attach a photograph
                    </p>
                  </div>
                </div>

                {/* Two Clear Rectangular Buttons: Yes / No */}
                <div className="grid grid-cols-2 gap-2 sm:w-52">
                  <button
                    type="button"
                    onClick={() => setGoodsVehicleChoice(true)}
                    className={`min-h-[44px] rounded-sm border text-sm font-bold transition-colors ${
                      form.isGoodsVehicle
                        ? 'border-[#4E342E] bg-[#4E342E] text-white shadow-sm'
                        : 'border-[#D7C9BA] bg-white text-[#3E2723] hover:bg-[#F5EFE6]'
                    }`}
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    onClick={() => setGoodsVehicleChoice(false)}
                    className={`min-h-[44px] rounded-sm border text-sm font-bold transition-colors ${
                      !form.isGoodsVehicle
                        ? 'border-[#4E342E] bg-[#4E342E] text-white shadow-sm'
                        : 'border-[#D7C9BA] bg-white text-[#3E2723] hover:bg-[#F5EFE6]'
                    }`}
                  >
                    No
                  </button>
                </div>
              </div>

              {form.isGoodsVehicle && (
                <div className="mt-4 space-y-4 rounded-sm border border-[#D7C9BA] bg-[#F5EFE6]/70 p-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="goodsDescription"
                          className="block text-xs font-bold uppercase tracking-wide text-[#3E2723]"
                        >
                          What goods/items is it containing?{' '}
                          <span className="text-[#B91C1C]">*</span>
                        </label>
                        <VoiceMicButton
                          onTranscript={(text) =>
                            updateField(
                              'goodsDescription',
                              form.goodsDescription.trim()
                                ? `${form.goodsDescription.trim()} ${text}`
                                : text
                            )
                          }
                        />
                      </div>
                      <textarea
                        ref={goodsInputRef}
                        id="goodsDescription"
                        rows={3}
                        value={form.goodsDescription}
                        onChange={(e) => updateField('goodsDescription', e.target.value)}
                        placeholder="Describe items/goods carried in the vehicle..."
                        className="w-full rounded-sm border border-[#C8B29A] bg-white px-3.5 py-2.5 text-sm text-[#3E2723] placeholder-[#A1887F] focus:border-[#4E342E] focus:outline-none focus:ring-2 focus:ring-[#4E342E]/20"
                      />
                      {fieldErrors.goodsDescription && (
                        <p className="mt-1 text-xs font-medium text-[#B91C1C]">
                          {fieldErrors.goodsDescription}
                        </p>
                      )}
                    </div>
                    <div>
                      <label
                        htmlFor="goodsQuantity"
                        className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#3E2723]"
                      >
                        Quantity / Weight (Opt.)
                      </label>
                      <input
                        id="goodsQuantity"
                        type="text"
                        inputMode="numeric"
                        value={form.goodsQuantity}
                        onChange={(e) => updateField('goodsQuantity', e.target.value)}
                        placeholder="e.g. 20 boxes, 2 tons"
                        className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white px-3.5 text-sm text-[#3E2723] placeholder-[#A1887F] focus:border-[#4E342E] focus:outline-none focus:ring-2 focus:ring-[#4E342E]/20"
                      />
                    </div>
                  </div>

                  {/* Two Rectangular Photo Buttons: Capture Live Photo / Upload Goods Photo */}
                  <div>
                    <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[#3E2723]">
                      Goods Photograph (Optional)
                    </p>
                    <input
                      ref={cameraInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handlePhotoSelected}
                      className="hidden"
                    />
                    <input
                      ref={uploadInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoSelected}
                      className="hidden"
                    />
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => cameraInputRef.current?.click()}
                        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-sm bg-[#4E342E] px-4 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#3E2723]"
                      >
                        <Camera className="h-4 w-4" />
                        Capture Live Photo
                      </button>
                      <button
                        type="button"
                        onClick={() => uploadInputRef.current?.click()}
                        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-sm border border-[#5D4037] bg-white px-4 text-xs font-bold text-[#3E2723] transition-colors hover:bg-[#EFE6D8]"
                      >
                        <Upload className="h-4 w-4" />
                        Upload Goods Photo
                      </button>
                    </div>

                    {/* Preview Thumbnail + Rectangular Remove Button */}
                    {goodsPhotoPreview && (
                      <div className="mt-3 flex flex-col gap-3 rounded-sm border border-[#D7C9BA] bg-white p-3 sm:flex-row sm:items-center">
                        <img
                          src={goodsPhotoPreview}
                          alt="Goods preview"
                          className="h-24 w-32 rounded-sm border border-[#D7C9BA] object-cover"
                        />
                        <div className="min-w-0 flex-1 text-xs">
                          <p className="truncate font-bold text-[#3E2723]">{goodsPhoto?.name}</p>
                          <p className="mt-0.5 text-[#6D4C41]">
                            {goodsPhoto ? `${(goodsPhoto.size / 1024).toFixed(1)} KB` : ''} · Ready
                            to upload with inspection
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={removeGoodsPhoto}
                          className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-sm border border-red-300 bg-red-50 px-3 text-xs font-bold text-[#B91C1C] hover:bg-red-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="mt-4">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="remarks"
                    className="block text-xs font-bold uppercase tracking-wide text-[#3E2723]"
                  >
                    Additional Remarks (Optional)
                  </label>
                  <VoiceMicButton
                    onTranscript={(text) =>
                      updateField(
                        'remarks',
                        form.remarks.trim() ? `${form.remarks.trim()} ${text}` : text
                      )
                    }
                  />
                </div>
                <textarea
                  id="remarks"
                  rows={2}
                  value={form.remarks}
                  onChange={(e) => updateField('remarks', e.target.value)}
                  placeholder="Any check post observations or notes..."
                  className="w-full rounded-sm border border-[#C8B29A] bg-white px-3.5 py-2.5 text-sm text-[#3E2723] placeholder-[#A1887F] focus:border-[#4E342E] focus:outline-none focus:ring-2 focus:ring-[#4E342E]/20"
                />
              </div>
            </section>

            {/* Desktop Rectangular Action Buttons */}
            <div className="hidden items-center justify-end gap-3 pt-1 sm:flex">
              <button
                type="button"
                onClick={() => resetForm(true)}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-sm border border-[#5D4037] bg-white px-5 text-sm font-semibold text-[#3E2723] hover:bg-[#F5EFE6]"
              >
                <RotateCcw className="h-4 w-4" />
                Reset
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-sm bg-[#4E342E] px-7 text-sm font-bold text-white shadow-md transition-colors hover:bg-[#3E2723] disabled:opacity-60"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    Save Inspection
                  </>
                )}
              </button>
            </div>

            {/* Sticky Bottom Rectangular Action Bar on Mobile */}
            <div className="sticky bottom-0 z-20 -mx-3 flex items-center gap-2.5 border-t border-[#D7C9BA] bg-[#FAF7F2]/95 px-3 py-3 shadow-[0_-6px_20px_rgba(62,39,35,0.14)] backdrop-blur-md sm:hidden">
              <button
                type="button"
                onClick={() => resetForm(true)}
                className="inline-flex min-h-[46px] flex-none items-center justify-center gap-1.5 rounded-sm border border-[#5D4037] bg-white px-4 text-sm font-semibold text-[#3E2723]"
              >
                <RotateCcw className="h-4 w-4" />
                Reset
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-sm bg-[#4E342E] px-4 text-sm font-bold text-white shadow-md disabled:opacity-60"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    Save Inspection
                  </>
                )}
              </button>
            </div>
              </form>
            </EntryModal>
          </div>
        )}

        {/* ===================== TAB 2: SEARCH & HISTORY ===================== */}
        {tab === 'history' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-4 shadow-sm sm:grid-cols-4">
              <div className="relative sm:col-span-2">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6D4C41]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search vehicle no, ref no, or driver name..."
                  className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white pl-10 pr-3.5 text-sm text-[#3E2723] placeholder-[#A1887F] focus:border-[#4E342E] focus:outline-none focus:ring-2 focus:ring-[#4E342E]/20"
                />
              </div>

              <div className="relative">
                <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6D4C41]" />
                <input
                  type="date"
                  value={filterDate}
                  onChange={(e) => setFilterDate(e.target.value)}
                  aria-label="Filter by date"
                  className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white pl-9 pr-2.5 text-xs text-[#3E2723] focus:border-[#4E342E] focus:outline-none focus:ring-2 focus:ring-[#4E342E]/20"
                />
              </div>

              <select
                value={filterVehicleType}
                onChange={(e) => setFilterVehicleType(e.target.value)}
                aria-label="Filter by vehicle type"
                className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 text-xs font-medium text-[#3E2723] focus:border-[#4E342E] focus:outline-none focus:ring-2 focus:ring-[#4E342E]/20"
              >
                <option value="">All Vehicle Types</option>
                {VEHICLE_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label} ({opt.code})
                  </option>
                ))}
              </select>
            </div>

            {historyLoading ? (
              <div className="flex flex-col items-center justify-center rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 py-14 text-[#5D4037]">
                <Loader2 className="mb-2 h-6 w-6 animate-spin" />
                <p className="text-xs font-semibold">Loading inspection records...</p>
              </div>
            ) : historyError ? (
              <div className="rounded-sm border border-red-300 bg-red-50 p-6 text-center text-xs text-[#B91C1C]">
                {historyError}
              </div>
            ) : history.length === 0 ? (
              <div className="rounded-sm border border-dashed border-[#C8B29A] bg-[#FFFDF9]/95 px-6 py-12 text-center">
                <Car className="mx-auto mb-2 h-8 w-8 text-[#8D6E63]" />
                <p className="text-sm font-bold text-[#3E2723]">No inspection records found</p>
                <p className="mt-1 text-xs text-[#6D4C41]">
                  Try clearing your search or record your first vehicle inspection.
                </p>
              </div>
            ) : (
              <>
                {/* Mobile Stacked Cards */}
                <div className="space-y-3 md:hidden">
                  {history.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openRecordDetail(item)}
                      className="w-full rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-4 text-left shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono text-sm font-extrabold text-[#3E2723]">
                            {item.referenceNumber}
                          </p>
                          <p className="mt-0.5 font-mono text-xs font-bold text-[#5D4037]">
                            {item.vehicle?.registrationNumber}
                          </p>
                        </div>
                        <span className="rounded-sm bg-[#4E342E] px-2 py-1 text-[10px] font-bold text-white">
                          {VEHICLE_TYPE_LABEL_MAP[item.vehicle?.vehicleType] ||
                            item.vehicle?.vehicleType}
                        </span>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[#D7C9BA] pt-2.5 text-xs text-[#5D4037]">
                        <div>
                          <span className="text-[10px] uppercase text-[#8D6E63]">Driver</span>
                          <p className="truncate font-semibold text-[#3E2723]">
                            {item.driver?.fullName || '—'}
                          </p>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase text-[#8D6E63]">Destination</span>
                          <p className="truncate font-semibold text-[#3E2723]">
                            {item.destinationPlace || '—'}
                          </p>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase text-[#8D6E63]">Date / Time</span>
                          <p className="font-mono text-[11px]">
                            {new Date(item.inspectionDate).toLocaleDateString('en-IN')} ·{' '}
                            {item.inspectionTime}
                          </p>
                        </div>
                        {item.isGoodsVehicle && (
                          <div>
                            <span className="text-[10px] uppercase text-[#8D6E63]">Goods</span>
                            <p className="truncate font-semibold text-[#3E2723]">
                              {item.goodsDescription}
                            </p>
                          </div>
                        )}
                      </div>
                    </button>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden overflow-hidden rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 shadow-sm md:block">
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-[#D7C9BA]">
                      <thead className="bg-[#EFE6D8]">
                        <tr>
                          <th className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-[#3E2723]">
                            Ref Number
                          </th>
                          <th className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-[#3E2723]">
                            Vehicle
                          </th>
                          <th className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-[#3E2723]">
                            Type
                          </th>
                          <th className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-[#3E2723]">
                            Driver
                          </th>
                          <th className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-[#3E2723]">
                            Destination
                          </th>
                          <th className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-[#3E2723]">
                            Date &amp; Time
                          </th>
                          <th className="px-4 py-3 text-right text-[11px] font-bold uppercase tracking-wider text-[#3E2723]">
                            Details
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E6DACB] bg-white">
                        {history.map((item) => (
                          <tr
                            key={item.id}
                            onClick={() => openRecordDetail(item)}
                            className="cursor-pointer transition-colors hover:bg-[#F5EFE6]"
                          >
                            <td className="px-4 py-3 font-mono text-xs font-extrabold text-[#3E2723]">
                              {item.referenceNumber}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs font-semibold text-[#5D4037]">
                              {item.vehicle?.registrationNumber}
                            </td>
                            <td className="px-4 py-3 text-xs text-[#3E2723]">
                              {VEHICLE_TYPE_LABEL_MAP[item.vehicle?.vehicleType] ||
                                item.vehicle?.vehicleType}
                            </td>
                            <td className="px-4 py-3 text-xs text-[#3E2723]">
                              {item.driver?.fullName || '—'}
                            </td>
                            <td className="px-4 py-3 text-xs text-[#5D4037]">
                              {item.destinationPlace || '—'}
                              {item.isGoodsVehicle && (
                                <span className="ml-1.5 inline-flex items-center rounded-sm bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                                  Goods
                                </span>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-[#5D4037]">
                              {new Date(item.inspectionDate).toLocaleDateString('en-IN')} ·{' '}
                              {item.inspectionTime}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <span className="inline-flex items-center gap-1 rounded-sm border border-[#5D4037] px-2.5 py-1 text-xs font-semibold text-[#3E2723]">
                                <Eye className="h-3.5 w-3.5" />
                                View
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </main>

      {/* ===================== CONFIRMATION POPUP CARD ===================== */}
      {savedRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B180D]/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md overflow-hidden rounded-sm border border-[#C8B29A] bg-[#FFFDF9] shadow-2xl">
            <div className="bg-[#4E342E] px-6 py-5 text-center text-white">
              <CheckCircle2 className="mx-auto mb-2 h-11 w-11 text-green-400" />
              <h2 className="text-lg font-bold">Inspection Recorded!</h2>
              <p className="mt-0.5 text-xs text-[#E6D5C3]">
                Saved securely to SQLite database
              </p>
            </div>

            <div className="space-y-4 p-6 text-center">
              <div className="rounded-sm border-2 border-dashed border-[#C8B29A] bg-[#F5EFE6] px-4 py-3">
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#6D4C41]">
                  Unique Inspection Reference Number
                </p>
                <p className="mt-1 font-mono text-2xl font-extrabold tracking-wider text-[#3E2723]">
                  {savedRecord.referenceNumber}
                </p>
                <button
                  type="button"
                  onClick={() => handleCopyRef(savedRecord.referenceNumber)}
                  className="mt-2 inline-flex min-h-[34px] items-center gap-1 rounded-sm border border-[#5D4037] bg-white px-3 py-1 text-xs font-semibold text-[#3E2723] hover:bg-[#EFE6D8]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy Reference
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-sm border border-[#D7C9BA] bg-white p-3 text-left text-xs">
                <div>
                  <span className="text-[10px] uppercase text-[#8D6E63]">Vehicle</span>
                  <p className="font-mono font-bold text-[#3E2723]">
                    {savedRecord.vehicle?.registrationNumber}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-[#8D6E63]">Check Post</span>
                  <p className="font-bold text-[#3E2723]">
                    {savedRecord.checkPost?.checkPostCode} — {savedRecord.checkPost?.name}
                  </p>
                </div>
                <div className="col-span-2">
                  <span className="text-[10px] uppercase text-[#8D6E63]">Date &amp; Time</span>
                  <p className="font-mono font-semibold text-[#3E2723]">
                    {new Date(savedRecord.inspectionDate).toLocaleDateString('en-IN')} ·{' '}
                    {savedRecord.inspectionTime}
                  </p>
                </div>
                {savedRecord.uploadedEvidenceRef && (
                  <div className="col-span-2">
                    <span className="text-[10px] uppercase text-green-700">Goods Photo Ref</span>
                    <p className="font-mono font-bold text-green-800">
                      {savedRecord.uploadedEvidenceRef}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDocInspectionId(savedRecord.id);
                      setSavedRecord(null);
                      setTab('documents');
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-sm bg-[#5D4037] px-3 text-xs font-bold text-white hover:bg-[#4E342E]"
                  >
                    <FileCheck2 className="h-4 w-4" />
                    Documents (Mod 3)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDocInspectionId(savedRecord.id);
                      setSavedRecord(null);
                      setTab('cashgoods');
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-sm bg-[#6D4C41] px-3 text-xs font-bold text-white hover:bg-[#4E342E]"
                  >
                    <Banknote className="h-4 w-4" />
                    Cash &amp; Goods (Mod 4)
                  </button>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => {
                      setSavedRecord(null);
                      setTab('history');
                    }}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-sm border border-[#5D4037] bg-white px-4 text-xs font-bold text-[#3E2723] hover:bg-[#F5EFE6]"
                  >
                    <Search className="h-4 w-4" />
                    View History
                  </button>
                  <button
                    type="button"
                    onClick={handleStartNext}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-sm bg-[#4E342E] px-4 text-xs font-bold text-white hover:bg-[#3E2723]"
                  >
                    Start Next Inspection
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================== FULL RECORD DETAIL MODAL ===================== */}
      {selectedRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2B180D]/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedRecord(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-sm border border-[#C8B29A] bg-[#FFFDF9] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 flex items-center justify-between bg-[#4E342E] px-5 py-3.5 text-white">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#E6D5C3]">
                  Inspection Record
                </p>
                <h3 className="font-mono text-base font-extrabold">
                  {selectedRecord.referenceNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="rounded-sm p-1.5 hover:bg-white/15"
                aria-label="Close detail"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 p-5 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-sm border border-[#D7C9BA] bg-white p-3.5">
                <div>
                  <span className="text-[10px] uppercase text-[#8D6E63]">Vehicle No</span>
                  <p className="font-mono text-sm font-bold text-[#3E2723]">
                    {selectedRecord.vehicle?.registrationNumber}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-[#8D6E63]">Type</span>
                  <p className="font-bold text-[#3E2723]">
                    {VEHICLE_TYPE_LABEL_MAP[selectedRecord.vehicle?.vehicleType] ||
                      selectedRecord.vehicle?.vehicleType}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-[#8D6E63]">Make / Model</span>
                  <p className="font-semibold text-[#3E2723]">
                    {selectedRecord.vehicle?.makeModel || '—'}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-[#8D6E63]">Color</span>
                  <p className="font-semibold text-[#3E2723]">
                    {selectedRecord.vehicle?.color || '—'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-sm border border-[#D7C9BA] bg-white p-3.5">
                <div>
                  <span className="text-[10px] uppercase text-[#8D6E63]">Driver Name</span>
                  <p className="font-bold text-[#3E2723]">
                    {selectedRecord.driver?.fullName || '—'}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-[#8D6E63]">Contact</span>
                  <p className="font-mono text-[#3E2723]">
                    {selectedRecord.driver?.contactNumber || '—'}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-[#8D6E63]">Passengers</span>
                  <p className="font-bold text-[#3E2723]">
                    {selectedRecord.passengerCount ?? 0}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-[#8D6E63]">Purpose</span>
                  <p className="font-semibold text-[#3E2723]">
                    {selectedRecord.purposeOfTravel || '—'}
                  </p>
                </div>
                {selectedRecord.passengerDetails && (
                  <div className="col-span-2">
                    <span className="text-[10px] uppercase text-[#8D6E63]">Passenger Details</span>
                    <p className="text-[#3E2723]">{selectedRecord.passengerDetails}</p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-sm border border-[#D7C9BA] bg-white p-3.5">
                <div>
                  <span className="text-[10px] uppercase text-[#8D6E63]">Destination</span>
                  <p className="font-semibold text-[#3E2723]">
                    {selectedRecord.destinationPlace || '—'}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-[#8D6E63]">Check Post</span>
                  <p className="font-semibold text-[#3E2723]">
                    {selectedRecord.checkPost?.checkPostCode} — {selectedRecord.checkPost?.name}
                  </p>
                </div>
                <div className="col-span-2">
                  <span className="text-[10px] uppercase text-[#8D6E63]">Date &amp; Time</span>
                  <p className="font-mono text-[#3E2723]">
                    {new Date(selectedRecord.inspectionDate).toLocaleDateString('en-IN')} ·{' '}
                    {selectedRecord.inspectionTime}
                  </p>
                </div>
              </div>

              {selectedRecord.isGoodsVehicle && (
                <div className="rounded-sm border border-amber-300 bg-amber-50 p-3.5">
                  <span className="text-[10px] font-bold uppercase text-amber-800">
                    Goods Vehicle Contents
                  </span>
                  <p className="mt-1 font-semibold text-[#3E2723]">
                    {selectedRecord.goodsDescription}
                  </p>
                  {selectedRecord.goodsQuantity && (
                    <p className="mt-0.5 text-[#5D4037]">
                      Qty/Weight: {selectedRecord.goodsQuantity}
                    </p>
                  )}
                </div>
              )}

              {detailLoading ? (
                <div className="flex items-center justify-center py-4 text-[#5D4037]">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Loading attached photos...
                </div>
              ) : (
                selectedRecord.evidence?.length > 0 && (
                  <div className="rounded-sm border border-[#D7C9BA] bg-white p-3.5">
                    <span className="mb-2 block text-[10px] font-bold uppercase text-[#6D4C41]">
                      Attached Goods Photos ({selectedRecord.evidence.length})
                    </span>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {selectedRecord.evidence.map((ev) => (
                        <div key={ev.id} className="space-y-1">
                          <AuthorizedEvidencePreview
                            evidenceId={ev.id}
                            alt={ev.referenceNumber}
                          />
                          <p className="font-mono text-[10px] text-[#6D4C41]">
                            {ev.referenceNumber}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              )}

              {selectedRecord.remarks && (
                <div className="rounded-sm border border-[#D7C9BA] bg-white p-3.5">
                  <span className="text-[10px] uppercase text-[#8D6E63]">Remarks</span>
                  <p className="mt-0.5 text-[#3E2723]">{selectedRecord.remarks}</p>
                </div>
              )}

              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-sm bg-[#4E342E] text-xs font-bold text-white hover:bg-[#3E2723]"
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
