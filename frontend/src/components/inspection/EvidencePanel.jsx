import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  MapPin,
  Trash2,
  ShieldCheck,
  Loader2,
  Download,
  Clock,
  Lock,
  Search,
  Info,
  Plus,
} from 'lucide-react';
import toast from 'react-hot-toast';
import EntryModal from '../common/EntryModal';
import VoiceMicButton from '../common/VoiceMicButton';
import { inspectionApi } from '../../services/inspectionApi';
import { extractExifGps } from '../../utils/exifGps';
import { downloadBlobFile, extractApiError } from '../../utils/formatters';

const CATEGORIES = ['Vehicle', 'Document', 'Goods', 'Finding'];

function SecureEvidenceThumb({ evidenceId, alt }) {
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
      <div className="flex h-40 w-full items-center justify-center border-b border-[#D7C9BA] bg-[#EFE6D8] text-[11px] font-semibold text-[#6D4C41]">
        Preview unavailable
      </div>
    );
  }
  if (!url) {
    return (
      <div className="flex h-40 w-full items-center justify-center border-b border-[#D7C9BA] bg-[#EFE6D8]">
        <Loader2 className="h-5 w-5 animate-spin text-[#5D4037]" />
      </div>
    );
  }
  return (
    <img
      src={url}
      alt={alt}
      className="h-40 w-full border-b border-[#D7C9BA] object-cover"
    />
  );
}

export default function EvidencePanel({ preselectedInspectionId = '' }) {
  const cameraRef = useRef(null);
  const uploadRef = useRef(null);

  const [inspections, setInspections] = useState([]);
  const [inspSearch, setInspSearch] = useState('');
  const [selectedInspectionId, setSelectedInspectionId] = useState(preselectedInspectionId);

  const [category, setCategory] = useState('Vehicle');
  const [description, setDescription] = useState('');
  const [remarks, setRemarks] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [captureTimestamp, setCaptureTimestamp] = useState(() =>
    new Date().toISOString().slice(0, 16)
  );
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoMsg, setGeoMsg] = useState('');
  const [geoSource, setGeoSource] = useState('');
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [lastRef, setLastRef] = useState('');

  const [evidenceList, setEvidenceList] = useState([]);
  const [galleryLoading, setGalleryLoading] = useState(false);
  const [filterInspId, setFilterInspId] = useState('');
  const [showEvidenceModal, setShowEvidenceModal] = useState(false);

  useEffect(() => {
    if (preselectedInspectionId) {
      setSelectedInspectionId(preselectedInspectionId);
    }
  }, [preselectedInspectionId]);

  useEffect(() => {
    if (!file) {
      setPreviewUrl('');
      return undefined;
    }
    const u = URL.createObjectURL(file);
    setPreviewUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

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

  const loadEvidence = useCallback(async () => {
    setGalleryLoading(true);
    try {
      const items = await inspectionApi.listEvidence({
        inspectionId: filterInspId || undefined,
        limit: 50,
      });
      setEvidenceList(items);
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to load evidence records.'));
    } finally {
      setGalleryLoading(false);
    }
  }, [filterInspId]);

  useEffect(() => {
    loadEvidence();
  }, [loadEvidence]);

  const handleCaptureLocation = () => {
    setGeoMsg('');
    if (!navigator.geolocation) {
      setGeoMsg('Geolocation is not supported by this browser.');
      return;
    }
    setGeoLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
        setGeoSource('Browser GPS');
        setGeoMsg('Coordinates captured from device GPS (submitted metadata).');
        setGeoLoading(false);
      },
      (err) => {
        setGeoMsg(`Location denied or unavailable (${err.message}).`);
        setGeoLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleFilePick = async (e) => {
    const picked = e.target.files?.[0];
    if (!picked) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(picked.type)) {
      toast.error('Only JPG, JPEG, PNG, or WebP images are accepted.');
      return;
    }
    setFile(picked);
    setCaptureTimestamp(new Date().toISOString().slice(0, 16));

    // 1. Read EXIF GPS coordinates embedded in uploaded geo-tagged photo
    const exif = await extractExifGps(picked);
    if (exif) {
      setLatitude(String(exif.latitude));
      setLongitude(String(exif.longitude));
      setGeoSource('EXIF GPS');
      setGeoMsg(`EXIF GPS detected from photo: ${exif.latitude}, ${exif.longitude}`);
      toast.success(`Geo-tag read from photo (EXIF: ${exif.latitude}, ${exif.longitude})`);
      return;
    }

    // 2. Fall back to browser geolocation or selected check post coordinates
    const activeInsp = inspections.find((i) => i.id === selectedInspectionId);
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLatitude(pos.coords.latitude.toFixed(6));
          setLongitude(pos.coords.longitude.toFixed(6));
          setGeoSource('Browser GPS');
          setGeoMsg('No EXIF GPS in photo — attached current device GPS coordinates.');
        },
        () => {
          if (activeInsp?.checkPost?.latitude && activeInsp?.checkPost?.longitude) {
            setLatitude(Number(activeInsp.checkPost.latitude).toFixed(6));
            setLongitude(Number(activeInsp.checkPost.longitude).toFixed(6));
            setGeoSource('Check Post Ref');
            setGeoMsg('No EXIF/device GPS — attached selected check post coordinates.');
          }
        },
        { enableHighAccuracy: false, timeout: 6000 }
      );
    } else if (activeInsp?.checkPost?.latitude && activeInsp?.checkPost?.longitude) {
      setLatitude(Number(activeInsp.checkPost.latitude).toFixed(6));
      setLongitude(Number(activeInsp.checkPost.longitude).toFixed(6));
      setGeoSource('Check Post Ref');
      setGeoMsg('No EXIF GPS in photo — attached selected check post coordinates.');
    }
  };

  const selectedInspection = inspections.find((i) => i.id === selectedInspectionId);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!selectedInspectionId || !selectedInspection) {
      toast.error('Select a Vehicle Inspection to link this photograph.');
      return;
    }
    if (!file) {
      toast.error('Capture or upload a photograph first.');
      return;
    }

    setUploading(true);
    try {
      const fullDesc = [
        `[${category}]`,
        description.trim(),
        remarks.trim() ? `Remarks: ${remarks.trim()}` : '',
      ]
        .filter(Boolean)
        .join(' ');

      const saved = await inspectionApi.uploadGoodsPhoto({
        file,
        inspectionId: selectedInspectionId,
        checkPostId: selectedInspection.checkPostId,
        latitude: latitude !== '' ? Number(latitude) : undefined,
        longitude: longitude !== '' ? Number(longitude) : undefined,
        captureTimestamp: captureTimestamp
          ? new Date(captureTimestamp).toISOString()
          : new Date().toISOString(),
        description: fullDesc.slice(0, 480),
      });

      setLastRef(saved.referenceNumber);
      toast.success(`Evidence uploaded: ${saved.referenceNumber}`);
      setFile(null);
      setDescription('');
      setRemarks('');
      if (cameraRef.current) cameraRef.current.value = '';
      if (uploadRef.current) uploadRef.current.value = '';
      setShowEvidenceModal(false);
      loadEvidence();
    } catch (err) {
      toast.error(extractApiError(err, 'Evidence upload failed.'));
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (item) => {
    try {
      const blob = await inspectionApi.fetchEvidenceBlob(item.id);
      downloadBlobFile(blob, item.originalFilename || `${item.referenceNumber}.jpg`);
      toast.success(`Accessed ${item.referenceNumber} (audit logged).`);
    } catch (err) {
      toast.error(extractApiError(err, 'Download denied or failed.'));
    }
  };

  return (
    <div className="space-y-4">
      {/* Protection & Metadata Notice */}
      <div className="flex items-start gap-2.5 rounded-sm border border-[#A67C52] bg-[#FAF7F2] px-4 py-3 text-xs text-[#3E2723]">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#4E342E]" />
        <p>
          <strong>Evidence Protection &amp; Audit Trail:</strong> Uploaded photos cannot be edited
          or deleted by normal officer accounts. Every upload and retrieval is logged in the
          audit trail. Submitted coordinates and timestamps are labeled as{' '}
          <span className="font-mono font-bold">CLIENT_SUBMITTED_UNVERIFIED</span>.
        </p>
      </div>

      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 px-4 py-3 shadow-sm">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-bold text-[#3E2723]">
            <Camera className="h-4 w-4 text-[#5D4037]" />
            Geo-Tagged Photographic Evidence
          </h2>
          <p className="text-[11px] text-[#6D4C41]">
            Capture or upload photographs with GPS &amp; timestamp metadata linked to inspections.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowEvidenceModal(true)}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-sm bg-[#4E342E] px-4 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#3E2723]"
        >
          <Plus className="h-4 w-4" />
          Add Evidence
        </button>
      </div>

      {/* Pop-Up Modal Containing Existing Upload Form */}
      <EntryModal
        open={showEvidenceModal}
        onClose={() => setShowEvidenceModal(false)}
        title="Add Geo-Tagged Photographic Evidence"
        subtitle="Capture / Upload Photo & Metadata"
        icon={Camera}
      >
      <form
        onSubmit={handleUpload}
        className="rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 p-4 shadow-sm sm:p-5"
      >
        <h2 className="mb-4 flex items-center gap-2 border-b border-[#D7C9BA] pb-2.5 text-sm font-bold text-[#3E2723]">
          <Camera className="h-4 w-4 text-[#5D4037]" />
          Capture / Upload Geo-Tagged Photographic Evidence
        </h2>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Left: Camera/File + Preview */}
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6D4C41]" />
                <input
                  type="text"
                  value={inspSearch}
                  onChange={(e) => setInspSearch(e.target.value)}
                  placeholder="Search Ref or Vehicle No..."
                  className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white pl-9 pr-3 text-xs text-[#3E2723] placeholder-[#A1887F] focus:border-[#4E342E] focus:outline-none"
                />
              </div>
              <select
                value={selectedInspectionId}
                onChange={(e) => setSelectedInspectionId(e.target.value)}
                className="min-h-[44px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 text-xs font-semibold text-[#3E2723] focus:border-[#4E342E] focus:outline-none"
              >
                <option value="">Link Inspection Reference *</option>
                {inspections.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.referenceNumber} — {i.vehicle?.registrationNumber}
                  </option>
                ))}
              </select>
            </div>

            {selectedInspection && (
              <div className="rounded-sm border border-[#D7C9BA] bg-[#F5EFE6] px-3 py-2 text-xs text-[#3E2723]">
                Linked: <strong className="font-mono">{selectedInspection.referenceNumber}</strong>{' '}
                · Vehicle:{' '}
                <strong className="font-mono">
                  {selectedInspection.vehicle?.registrationNumber}
                </strong>{' '}
                · Check Post: <strong>{selectedInspection.checkPost?.checkPostCode}</strong>
              </div>
            )}

            <input
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFilePick}
              className="hidden"
            />
            <input
              ref={uploadRef}
              type="file"
              accept="image/*"
              onChange={handleFilePick}
              className="hidden"
            />

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => cameraRef.current?.click()}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-sm bg-[#4E342E] px-4 text-xs font-bold text-white hover:bg-[#3E2723]"
              >
                <Camera className="h-4 w-4" />
                Capture Live Photo
              </button>
              <button
                type="button"
                onClick={() => uploadRef.current?.click()}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-sm border border-[#5D4037] bg-white px-4 text-xs font-bold text-[#3E2723] hover:bg-[#EFE6D8]"
              >
                <Upload className="h-4 w-4" />
                Upload Photo
              </button>
            </div>

            {previewUrl ? (
              <div className="space-y-2 rounded-sm border border-[#D7C9BA] bg-white p-2.5">
                <img
                  src={previewUrl}
                  alt="Evidence preview"
                  className="h-48 w-full rounded-sm border border-[#D7C9BA] object-contain bg-[#F5EFE6]"
                />
                {latitude && longitude && (
                  <div className="inline-flex items-center gap-1.5 rounded-sm border border-[#166534] bg-green-50 px-2 py-1 font-mono text-[10px] font-bold text-[#166534]">
                    <MapPin className="h-3 w-3 shrink-0" />
                    Geo-Tagged: {Number(latitude).toFixed(4)}, {Number(longitude).toFixed(4)}
                    {geoSource ? ` · ${geoSource}` : ''}
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-semibold text-[#3E2723]">{file?.name}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setFile(null);
                      setGeoSource('');
                      setGeoMsg('');
                      if (cameraRef.current) cameraRef.current.value = '';
                      if (uploadRef.current) uploadRef.current.value = '';
                    }}
                    className="inline-flex items-center gap-1 rounded-sm border border-[#B91C1C] bg-red-50 px-2.5 py-1 text-[11px] font-bold text-[#991B1B]"
                  >
                    <Trash2 className="h-3 w-3" />
                    Remove
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex h-40 flex-col items-center justify-center rounded-sm border border-dashed border-[#C8B29A] bg-[#F5EFE6]/70 text-xs text-[#6D4C41]">
                <Camera className="mb-1.5 h-7 w-7 text-[#8D6E63]" />
                <span>No photo selected yet</span>
              </div>
            )}
          </div>

          {/* Right: Metadata, Category, Remarks */}
          <div className="space-y-3">
            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase text-[#3E2723]">
                Evidence Category
              </label>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`min-h-[40px] rounded-sm border text-xs font-bold transition-colors ${
                      category === cat
                        ? 'border-[#4E342E] bg-[#4E342E] text-white'
                        : 'border-[#D7C9BA] bg-white text-[#3E2723] hover:bg-[#EFE6D8]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase text-[#3E2723]">
                  Submitted Latitude
                </label>
                <input
                  type="number"
                  step="any"
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  placeholder="13.9299"
                  className="min-h-[42px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 font-mono text-xs text-[#3E2723]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold uppercase text-[#3E2723]">
                  Submitted Longitude
                </label>
                <input
                  type="number"
                  step="any"
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  placeholder="75.5681"
                  className="min-h-[42px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 font-mono text-xs text-[#3E2723]"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleCaptureLocation}
              disabled={geoLoading}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-sm border border-[#5D4037] bg-[#F5EFE6] px-3 text-xs font-bold text-[#3E2723] hover:bg-[#EFE6D8]"
            >
              <MapPin className="h-3.5 w-3.5" />
              {geoLoading ? 'Requesting Location Permission...' : 'Capture Browser GPS Coordinates'}
            </button>

            {geoMsg && (
              <p className="flex items-center gap-1.5 text-[11px] text-[#5D4037]">
                <Info className="h-3.5 w-3.5 shrink-0" />
                {geoMsg}
              </p>
            )}

            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-[#3E2723]">
                Submitted Date &amp; Time
              </label>
              <input
                type="datetime-local"
                value={captureTimestamp}
                onChange={(e) => setCaptureTimestamp(e.target.value)}
                className="min-h-[42px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 font-mono text-xs text-[#3E2723]"
              />
            </div>

            <div>
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <label className="block text-[11px] font-bold uppercase text-[#3E2723]">
                  Evidence Description
                </label>
                <VoiceMicButton
                  onTranscript={(text) =>
                    setDescription((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text))
                  }
                />
              </div>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What this photograph documents..."
                className="min-h-[42px] w-full rounded-sm border border-[#C8B29A] bg-white px-3 text-xs text-[#3E2723]"
              />
            </div>

            <div>
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <label className="block text-[11px] font-bold uppercase text-[#3E2723]">
                  Officer Remarks
                </label>
                <VoiceMicButton
                  onTranscript={(text) =>
                    setRemarks((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text))
                  }
                />
              </div>
              <textarea
                rows={2}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Additional inspection remarks..."
                className="w-full rounded-sm border border-[#C8B29A] bg-white px-3 py-2 text-xs text-[#3E2723]"
              />
            </div>

            <button
              type="submit"
              disabled={uploading || !selectedInspectionId}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-sm bg-[#4E342E] px-5 text-sm font-bold text-white shadow-md hover:bg-[#3E2723] disabled:opacity-60"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Uploading Evidence...
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  Upload &amp; Generate Evidence Ref
                </>
              )}
            </button>

            {lastRef && (
              <div className="rounded-sm border border-[#166534] bg-green-50 px-3 py-2 text-xs font-bold text-[#166534]">
                Last Uploaded Ref: <span className="font-mono">{lastRef}</span>
              </div>
            )}
          </div>
        </div>
      </form>
      </EntryModal>

      {/* Chronological Evidence History Grid */}
      <section className="rounded-sm border border-[#D7C9BA] bg-[#FFFDF9]/95 shadow-sm">
        <div className="flex flex-col justify-between gap-2 border-b border-[#D7C9BA] bg-[#EFE6D8] px-4 py-3 sm:flex-row sm:items-center">
          <h3 className="text-sm font-bold text-[#3E2723]">
            Chronological Evidence Repository ({evidenceList.length})
          </h3>
          <select
            value={filterInspId}
            onChange={(e) => setFilterInspId(e.target.value)}
            className="min-h-[44px] rounded-sm border border-[#C8B29A] bg-white px-3 text-xs font-semibold text-[#3E2723]"
          >
            <option value="">All Authorized Inspections</option>
            {inspections.map((i) => (
              <option key={i.id} value={i.id}>
                {i.referenceNumber} ({i.vehicle?.registrationNumber})
              </option>
            ))}
          </select>
        </div>

        <div className="p-4">
          {galleryLoading ? (
            <div className="flex items-center justify-center py-10 text-xs font-semibold text-[#5D4037]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading evidence gallery...
            </div>
          ) : evidenceList.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#6D4C41]">
              No geo-tagged photographic evidence uploaded yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {evidenceList.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col overflow-hidden rounded-sm border border-[#D7C9BA] bg-white shadow-sm"
                >
                  <SecureEvidenceThumb evidenceId={item.id} alt={item.referenceNumber} />
                  <div className="flex flex-1 flex-col space-y-1.5 p-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-xs font-extrabold text-[#3E2723]">
                        {item.referenceNumber}
                      </span>
                      <span className="rounded-sm border border-[#D7C9BA] bg-[#EFE6D8] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#4E342E]">
                        {item.checkPost?.checkPostCode}
                      </span>
                    </div>
                    {item.description && (
                      <p className="line-clamp-2 text-[11px] text-[#5D4037]">{item.description}</p>
                    )}
                    <p className="font-mono text-[10px] text-[#6D4C41]">
                      Insp: <strong>{item.inspection?.referenceNumber || '—'}</strong> · Veh:{' '}
                      <strong>{item.inspection?.vehicle?.registrationNumber || '—'}</strong>
                    </p>
                    <p className="flex items-center gap-1 font-mono text-[10px] text-[#6D4C41]">
                      <Clock className="h-3 w-3" />
                      {new Date(item.uploadTimestamp).toLocaleString('en-IN')}
                    </p>
                    {item.submittedLatitude !== null && item.submittedLongitude !== null && (
                      <p className="inline-flex w-fit items-center gap-1 rounded-sm border border-[#166534] bg-green-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#166534]">
                        <MapPin className="h-3 w-3 shrink-0" />
                        Geo-Tagged: {Number(item.submittedLatitude).toFixed(4)},{' '}
                        {Number(item.submittedLongitude).toFixed(4)}
                      </p>
                    )}
                    <div className="mt-auto pt-2">
                      <button
                        type="button"
                        onClick={() => handleDownload(item)}
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-sm border border-[#5D4037] bg-[#F5EFE6] text-[11px] font-bold text-[#3E2723] hover:bg-[#EFE6D8]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Retrieve / Download
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
