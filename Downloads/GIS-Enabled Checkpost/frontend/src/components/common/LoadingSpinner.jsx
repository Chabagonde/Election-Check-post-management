import { Loader2 } from 'lucide-react';

export default function LoadingSpinner({ label = 'Loading data...', fullPage = false }) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 text-slate-500 ${
        fullPage ? 'min-h-[60vh]' : 'py-12'
      }`}
    >
      <Loader2 className="h-7 w-7 animate-spin text-accent" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}
