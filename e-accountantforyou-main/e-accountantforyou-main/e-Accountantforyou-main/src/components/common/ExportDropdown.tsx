import React, { useState, useRef, useEffect } from 'react';
import { Download, FileText, Image as ImageIcon, FileSpreadsheet, ChevronDown, Loader2 } from 'lucide-react';
import { ExportFormat } from '../../utils/exportUtils';

interface ExportDropdownProps {
  onExport: (format: ExportFormat) => Promise<void> | void;
  disabled?: boolean;
  buttonLabel?: string;
  className?: string;
}

export const ExportDropdown: React.FC<ExportDropdownProps> = ({
  onExport,
  disabled = false,
  buttonLabel = 'Export',
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isExporting, setIsExporting] = useState<ExportFormat | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleSelectFormat = async (format: ExportFormat) => {
    setIsOpen(false);
    setIsExporting(format);
    try {
      await onExport(format);
    } catch (err) {
      console.error(`Export failed for format ${format}:`, err);
    } finally {
      setIsExporting(null);
    }
  };

  const options: { format: ExportFormat; label: string; desc: string; icon: React.FC<{ className?: string }> }[] = [
    { format: 'csv', label: 'CSV Spreadsheet', desc: 'Standard data file (.csv)', icon: FileSpreadsheet },
    { format: 'pdf', label: 'PDF Document', desc: 'Printable formatted audit report (.pdf)', icon: FileText },
    { format: 'png', label: 'PNG Image', desc: 'Lossless crystal-clear screenshot (.png)', icon: ImageIcon },
    { format: 'jpeg', label: 'JPEG Image', desc: 'Compressed visual snapshot (.jpeg)', icon: ImageIcon },
  ];

  return (
    <div className={`relative inline-block ${className}`} ref={dropdownRef}>
      <button
        type="button"
        disabled={disabled || isExporting !== null}
        onClick={() => setIsOpen(!isOpen)}
        className="inline-flex items-center space-x-2 px-3.5 py-2.5 rounded-2xl liquid-glass text-slate-800 dark:text-slate-100 text-xs font-semibold hover:border-brand-500/50 shadow-sm transition-all bubble-btn disabled:opacity-50"
      >
        {isExporting ? (
          <Loader2 className="w-4 h-4 animate-spin text-brand-500" />
        ) : (
          <Download className="w-4 h-4 text-emerald-500" />
        )}
        <span>{isExporting ? `Exporting ${isExporting.toUpperCase()}…` : buttonLabel}</span>
        <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-2 z-popover w-64 bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl p-2 space-y-1 animate-in fade-in zoom-in-95 duration-150">
          <div className="px-3 py-1.5 text-[10px] uppercase font-bold tracking-wider text-slate-400 border-b border-slate-100 dark:border-slate-800">
            Choose Export Format
          </div>

          {options.map((opt) => {
            const Icon = opt.icon;
            return (
              <button
                key={opt.format}
                type="button"
                onClick={() => handleSelectFormat(opt.format)}
                className="w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-left group"
              >
                <div className="w-8 h-8 rounded-lg bg-brand-50 dark:bg-brand-950/60 border border-brand-200/50 dark:border-brand-800/50 flex items-center justify-center text-brand-600 dark:text-brand-400 group-hover:scale-105 transition-transform">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    {opt.label}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {opt.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
