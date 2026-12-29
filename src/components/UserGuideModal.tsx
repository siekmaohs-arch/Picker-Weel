import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ShieldCheck,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { AppLanguage, ToolId } from '../types/wheel';
import { GuideMode, TOOL_GUIDES, ToolGuideItem } from '../data/toolGuides';

interface UserGuideModalProps {
  open: boolean;
  language: AppLanguage;
  onClose: () => void;
  onSelectTool: (toolId: ToolId) => void;
  onOpenAccess: () => void;
}

const MODE_META: Record<
  GuideMode,
  { labelKm: string; labelEn: string; cls: string; icon: 'offline' | 'online' | 'hybrid' }
> = {
  offline: {
    labelKm: 'Offline ១០០%',
    labelEn: '100% Offline',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: 'offline',
  },
  hybrid: {
    labelKm: 'Offline + Online Link',
    labelEn: 'Offline + Online Link',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: 'hybrid',
  },
  online: {
    labelKm: 'Online (អ៊ីនធឺណិត)',
    labelEn: 'Online Only',
    cls: 'bg-blue-50 text-blue-700 border-blue-200',
    icon: 'online',
  },
};

export const UserGuideModal: React.FC<UserGuideModalProps> = ({
  open,
  language,
  onClose,
  onSelectTool,
  onOpenAccess,
}) => {
  const isKm = language === 'km';
  const [filter, setFilter] = useState<'all' | GuideMode>('all');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return TOOL_GUIDES.filter((item) => {
      if (filter !== 'all' && item.mode !== filter) return false;
      if (!q) return true;
      return (
        item.titleKm.toLowerCase().includes(q) ||
        item.titleEn.toLowerCase().includes(q) ||
        item.stepsKm.some((s) => s.toLowerCase().includes(q)) ||
        item.stepsEn.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [filter, search]);

  if (!open) return null;

  const handleOpenItem = (item: ToolGuideItem) => {
    onClose();
    if (item.id === 'access') {
      onOpenAccess();
      return;
    }
    onSelectTool(item.id);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={isKm ? 'ការណែនាំរបៀបប្រើប្រាស់ SmartClass KH' : 'SmartClass KH User Guide'}
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[92dvh] sm:max-h-[90vh] bg-white border border-[#C6D1BD] rounded-t-2xl sm:rounded-lg shadow-2xl flex flex-col overflow-hidden pb-safe sm:pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#245308] text-white px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-md bg-white/15 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base sm:text-lg leading-tight truncate">
                {isKm
                  ? 'មគ្គុទ្ទេសក៍ប្រើប្រាស់ • SmartClass KH'
                  : 'User Guide • SmartClass KH'}
              </h2>
              <p className="text-xs text-[#DCEFD0] truncate">
                {isKm
                  ? 'ការណែនាំខ្លីៗ និងច្បាស់លាស់សម្រាប់កម្មវិធីនីមួយៗ (Offline & Online)'
                  : 'Quick step-by-step instructions for every classroom tool'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-white/15 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter bar */}
        <div className="px-4 sm:px-5 py-3 bg-[#F6F8F4] border-b border-[#DCE2D6] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'offline', 'hybrid', 'online'] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-3 py-1.5 rounded text-xs font-bold border cursor-pointer transition-colors ${
                  filter === key
                    ? 'bg-[#245308] text-white border-[#245308]'
                    : 'bg-white text-[#2B3326] border-[#C6D1BD] hover:bg-[#EEF3EA]'
                }`}
              >
                {key === 'all'
                  ? isKm
                    ? 'ទាំងអស់'
                    : 'All Tools'
                  : isKm
                    ? MODE_META[key].labelKm
                    : MODE_META[key].labelEn}
              </button>
            ))}
          </div>

          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isKm ? 'ស្វែងរកកម្មវិធី...' : 'Search tool guide...'}
            className="px-3 py-1.5 text-xs border border-[#C6D1BD] rounded bg-white w-full sm:w-56 focus:outline-none focus:border-[#245308]"
          />
        </div>

        {/* Cards grid */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-[#EEF2EA]">
          {filtered.length === 0 ? (
            <div className="bg-white border border-[#D4DCD0] rounded-lg p-8 text-center text-sm text-[#596452]">
              {isKm ? 'រកមិនឃើញការណែនាំដែលត្រូវនឹងពាក្យស្វែងរកទេ' : 'No matching guides found.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filtered.map((item) => {
                const modeInfo = MODE_META[item.mode];
                const steps = isKm ? item.stepsKm : item.stepsEn;
                const isAccess = item.id === 'access';
                return (
                  <div
                    key={item.id}
                    className={`bg-white border rounded-lg p-4 flex flex-col justify-between gap-3 shadow-sm ${
                      isAccess ? 'border-[#245308]/45 bg-[#FAFCF8]' : 'border-[#D4DCD0]'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-display font-bold text-sm sm:text-base text-[#181C16] flex items-center gap-1.5">
                            {isAccess && <ShieldCheck className="w-4 h-4 text-[#245308] shrink-0" />}
                            <span className="truncate">
                              {isKm ? item.titleKm : item.titleEn}
                            </span>
                          </h3>
                        </div>
                        <span
                          className={`shrink-0 inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded border ${modeInfo.cls}`}
                        >
                          {modeInfo.icon === 'offline' ? (
                            <WifiOff className="w-3 h-3" />
                          ) : (
                            <Wifi className="w-3 h-3" />
                          )}
                          <span>{isKm ? modeInfo.labelKm : modeInfo.labelEn}</span>
                        </span>
                      </div>

                      <ol className="space-y-1.5 text-xs text-[#2E3729] leading-relaxed">
                        {steps.map((step, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="w-4 h-4 rounded-full bg-[#245308] text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                              {idx + 1}
                            </span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ol>

                      <p className="text-[11px] font-medium text-[#3F4A37] bg-[#F2F6EE] border border-[#DCE5D5] rounded px-2.5 py-1.5 flex items-start gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#245308] shrink-0 mt-0.5" />
                        <span>{isKm ? item.tipKm : item.tipEn}</span>
                      </p>
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => handleOpenItem(item)}
                        className="px-3 py-1.5 rounded bg-[#245308] hover:bg-[#1B3F06] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <span>
                          {isAccess
                            ? isKm
                              ? 'បើកផ្ទាំងគណនី'
                              : 'Open Account'
                            : isKm
                              ? 'បើកប្រើកម្មវិធី'
                              : 'Open Tool'}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
