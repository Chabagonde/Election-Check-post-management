import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LogOut,
  MapPin,
  BarChart3,
  Activity,
  AlertOctagon,
  Camera,
  Download,
  Printer,
  ChevronDown,
} from 'lucide-react';
import toast from 'react-hot-toast';
import StatePoliceEmblem from '../components/common/StatePoliceEmblem';
import CheckPostManagementPanel from '../components/inspection/CheckPostManagementPanel';
import AnalyticsDashboardPanel from '../components/inspection/AnalyticsDashboardPanel';
import MonitoringPanel from '../components/inspection/MonitoringPanel';
import ViolationIncidentPanel from '../components/inspection/ViolationIncidentPanel';
import EvidencePanel from '../components/inspection/EvidencePanel';
import { useAuth } from '../hooks/useAuth';
import { inspectionApi } from '../services/inspectionApi';
import { downloadBlobFile, extractApiError } from '../utils/formatters';

const TABS = [
  {
    key: 'checkposts',
    label: 'GIS & Check Posts',
    icon: MapPin,
    title: 'GIS-Based Election Check Post Management',
  },
  {
    key: 'analytics',
    label: 'Dashboard & Analytics',
    icon: BarChart3,
    title: 'Centralized Dashboard & Analytics',
  },
  {
    key: 'monitoring',
    label: 'Live Monitoring',
    icon: Activity,
    title: 'Real-Time Check Post Monitoring',
  },
  {
    key: 'violations',
    label: 'Violations & Incidents',
    icon: AlertOctagon,
    title: 'Violation & Incident Management',
  },
  {
    key: 'evidence',
    label: 'Geo-Tagged Evidence',
    icon: Camera,
    title: 'Geo-Tagged Photographic Evidence',
  },
];

export default function SeniorOfficerWorkspace() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState('checkposts');
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const activeTab = TABS.find((t) => t.key === tab) || TABS[0];
  const canManageCheckPosts =
    user?.role === 'SENIOR_ADMIN' || user?.role === 'DISTRICT_OFFICER';

  const handleDownloadCsv = async (reportType, label) => {
    setDownloadMenuOpen(false);
    setDownloading(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      if (reportType === 'evidence') {
        const items = await inspectionApi.listEvidence({ limit: 100 });
        const headers = [
          'EvidenceRef',
          'InspectionRef',
          'CheckPost',
          'CategoryAndDescription',
          'SubmittedLatitude',
          'SubmittedLongitude',
          'FileType',
          'FileSizeKB',
          'UploadedBy',
          'UploadTimestamp',
        ];
        const escapeCell = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
        const rows = items.map((e) =>
          [
            e.referenceNumber,
            e.inspection?.referenceNumber || '',
            e.checkPost?.checkPostCode || '',
            e.description || '',
            e.submittedLatitude ?? '',
            e.submittedLongitude ?? '',
            e.fileType || '',
            e.fileSize ? (e.fileSize / 1024).toFixed(1) : '',
            e.uploadedBy?.fullName || e.uploadedBy?.username || '',
            e.uploadTimestamp ? new Date(e.uploadTimestamp).toISOString() : '',
          ]
            .map(escapeCell)
            .join(',')
        );
        const csv = [headers.join(','), ...rows].join('\n');
        downloadBlobFile(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), `evidence-report-${today}.csv`);
      } else {
        const blob = await inspectionApi.exportReportCsv(reportType, {});
        downloadBlobFile(blob, `${reportType}-report-${today}.csv`);
      }
      toast.success(`Downloaded ${label}.`);
    } catch (err) {
      toast.error(extractApiError(err, `Failed to download ${label}.`));
    } finally {
      setDownloading(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    toast.success('Logged out successfully.');
    navigate('/login', { replace: true });
  };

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
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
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
                {activeTab.title}
              </h1>
              <p className="truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-[#E6D5C3]">
                {user?.fullName || user?.username} · SENIOR OFFICER
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Download Report Menu */}
            <div className="relative">
              <button
                type="button"
                disabled={downloading}
                onClick={(e) => {
                  e.stopPropagation();
                  setDownloadMenuOpen((prev) => !prev);
                }}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-sm border border-[#D7C9BA] bg-[#FFFDF9] px-3 py-1.5 text-xs font-bold text-[#3E2723] transition-colors hover:bg-[#EFE6D8] disabled:opacity-60"
              >
                <Download className="h-4 w-4" />
                <span className="hidden sm:inline">
                  {downloading ? 'Exporting...' : 'Download Report'}
                </span>
                <ChevronDown className="h-3.5 w-3.5" />
              </button>

              {downloadMenuOpen && (
                <div
                  className="absolute right-0 top-12 z-50 w-56 overflow-hidden rounded-sm border border-[#4E342E] bg-[#FFFDF9] shadow-xl"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => handleDownloadCsv('inspections', 'Inspections Report (CSV)')}
                    className="flex min-h-[40px] w-full items-center gap-2 border-b border-[#E6DACB] px-3 text-left text-xs font-bold text-[#3E2723] hover:bg-[#F5EFE6]"
                  >
                    <Download className="h-3.5 w-3.5 text-[#4E342E]" />
                    Inspections Report (CSV)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadCsv('violations', 'Violations Report (CSV)')}
                    className="flex min-h-[40px] w-full items-center gap-2 border-b border-[#E6DACB] px-3 text-left text-xs font-bold text-[#3E2723] hover:bg-[#F5EFE6]"
                  >
                    <Download className="h-3.5 w-3.5 text-[#4E342E]" />
                    Violations Report (CSV)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadCsv('cash-inspections', 'Cash Logs (CSV)')}
                    className="flex min-h-[40px] w-full items-center gap-2 border-b border-[#E6DACB] px-3 text-left text-xs font-bold text-[#3E2723] hover:bg-[#F5EFE6]"
                  >
                    <Download className="h-3.5 w-3.5 text-[#4E342E]" />
                    Cash Logs (CSV)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadCsv('goods-inspections', 'Goods Logs (CSV)')}
                    className="flex min-h-[40px] w-full items-center gap-2 border-b border-[#E6DACB] px-3 text-left text-xs font-bold text-[#3E2723] hover:bg-[#F5EFE6]"
                  >
                    <Download className="h-3.5 w-3.5 text-[#4E342E]" />
                    Goods Logs (CSV)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadCsv('evidence', 'Evidence Report (CSV)')}
                    className="flex min-h-[40px] w-full items-center gap-2 border-b border-[#E6DACB] px-3 text-left text-xs font-bold text-[#3E2723] hover:bg-[#F5EFE6]"
                  >
                    <Download className="h-3.5 w-3.5 text-[#4E342E]" />
                    Evidence Report (CSV)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDownloadMenuOpen(false);
                      window.print();
                    }}
                    className="flex min-h-[40px] w-full items-center gap-2 bg-[#F5EFE6] px-3 text-left text-xs font-bold text-[#3E2723] hover:bg-[#EFE6D8]"
                  >
                    <Printer className="h-3.5 w-3.5 text-[#4E342E]" />
                    Print / Save as PDF
                  </button>
                </div>
              )}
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
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl overflow-x-hidden px-3 pb-12 pt-4 sm:px-6 sm:pt-6">
        {/* Swipeable Mobile Module Carousel with Desktop << / >> Arrows */}
        <div className="mb-5 flex items-center gap-1.5 rounded-sm border border-[#D7C9BA] bg-[#FAF7F2]/95 p-1.5 shadow-sm">
          <button
            type="button"
            onClick={() =>
              document.getElementById('senior-module-carousel')?.scrollBy({ left: -240, behavior: 'smooth' })
            }
            aria-label="Scroll modules left"
            className="hidden min-h-[44px] w-9 shrink-0 items-center justify-center rounded-sm border border-[#D7C9BA] bg-white font-mono text-xs font-bold text-[#3E2723] hover:bg-[#EFE6D8] md:inline-flex lg:hidden"
          >
            &laquo;
          </button>
          <div
            id="senior-module-carousel"
            role="tablist"
            aria-label="Senior officer modules"
            className="no-scrollbar flex flex-1 flex-nowrap gap-1.5 overflow-x-auto lg:grid lg:grid-cols-5 lg:overflow-visible"
          >
            {TABS.map(({ key, label, icon: Icon }) => {
              const isActive = tab === key;
              return (
                <button
                  key={key}
                  id={`senior-tab-${key}`}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setDownloadMenuOpen(false);
                    setTab(key);
                  }}
                  className={`relative z-10 flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-sm px-3 text-xs font-bold transition-colors lg:shrink lg:px-2.5 ${
                    isActive
                      ? 'bg-[#4E342E] text-white shadow-sm'
                      : 'border border-transparent text-[#3E2723] hover:bg-[#EFE6D8]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() =>
              document.getElementById('senior-module-carousel')?.scrollBy({ left: 240, behavior: 'smooth' })
            }
            aria-label="Scroll modules right"
            className="hidden min-h-[44px] w-9 shrink-0 items-center justify-center rounded-sm border border-[#D7C9BA] bg-white font-mono text-xs font-bold text-[#3E2723] hover:bg-[#EFE6D8] md:inline-flex lg:hidden"
          >
            &raquo;
          </button>
        </div>

        {tab === 'checkposts' && (
          <CheckPostManagementPanel canManage={canManageCheckPosts} />
        )}
        {tab === 'analytics' && <AnalyticsDashboardPanel />}
        {tab === 'monitoring' && <MonitoringPanel />}
        {tab === 'violations' && <ViolationIncidentPanel />}
        {tab === 'evidence' && <EvidencePanel />}
      </main>
    </div>
  );
}
