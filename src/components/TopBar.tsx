import React, { useEffect, useRef, useState } from 'react';
import {
  BellRing,
  Clock,
  FileCode2,
  Folder,
  Globe,
  Hammer,
  HelpCircle,
  Maximize2,
  Menu,
  Minimize2,
  PanelRightClose,
  PanelRightOpen,
  PieChart,
  Settings,
  Share2,
  ShieldCheck,
  Smartphone,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AppLanguage, ToolId } from '../types/wheel';
import { PickerWheelLogo } from './ToolIcons';
import { ToolsMenu } from './ToolsMenu';
import { PWAInstallButton } from './PWAStatus';

interface TopBarProps {
  activeTool: ToolId;
  language: AppLanguage;
  isMuted: boolean;
  isFullscreen: boolean;
  isPanelOpen: boolean;
  activeModal: 'none' | 'new' | 'file' | 'settings' | 'share' | 'allTools';
  onSelectTool: (toolId: ToolId) => void;
  onOpenModal: (modal: 'none' | 'new' | 'file' | 'settings' | 'share' | 'allTools') => void;
  onToggleLanguage: () => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onTogglePanel: () => void;
  onDownloadOfflineHtml: () => void;
  canDownloadHtml?: boolean;
  onOpenAccess: () => void;
  onOpenGuide: () => void;
  onOpenWelcome: () => void;
  accessState?: 'signedOut' | 'pending' | 'rejected' | 'approved' | 'admin';
  pendingApprovalsCount?: number;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeTool,
  language,
  isMuted,
  isFullscreen,
  isPanelOpen,
  activeModal,
  onSelectTool,
  onOpenModal,
  onToggleLanguage,
  onToggleMute,
  onToggleFullscreen,
  onTogglePanel,
  onDownloadOfflineHtml,
  canDownloadHtml = false,
  onOpenAccess,
  onOpenGuide,
  onOpenWelcome,
  accessState = 'signedOut',
  pendingApprovalsCount = 0,
}) => {
  const [toolsOpen, setToolsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const toolsContainerRef = useRef<HTMLDivElement>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (toolsContainerRef.current && !toolsContainerRef.current.contains(e.target as Node)) {
        setToolsOpen(false);
      }
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const labels = {
    newWheel: language === 'km' ? 'កង់ថ្មី' : 'New Wheel',
    file: language === 'km' ? 'ឯកសារ' : 'File',
    settings: language === 'km' ? 'ការកំណត់' : 'Settings',
    share: language === 'km' ? 'ចែករំលែក' : 'Share',
    tools: language === 'km' ? 'ឧបករណ៍' : 'Tools',
  };

  return (
    <header className="sticky top-0 sm:relative z-30 bg-white/95 backdrop-blur-md border-b border-[#DCE2D6] pt-[env(safe-area-inset-top)]">
      <div className="h-[52px] sm:h-14 px-2.5 sm:px-5 flex items-center justify-between gap-2 sm:gap-4">
      {/* Brand mark */}
      <button
        type="button"
        onClick={() => {
          onSelectTool('picker');
          setToolsOpen(false);
        }}
        className="flex items-center gap-2 sm:gap-2.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#245308] rounded min-w-0"
      >
        <span className="shrink-0 sm:hidden">
          <PickerWheelLogo size={32} />
        </span>
        <span className="shrink-0 hidden sm:inline-flex">
          <PickerWheelLogo size={38} />
        </span>
        <div className="flex flex-col leading-tight text-left min-w-0">
          <span className="font-display font-bold text-[15px] sm:text-xl tracking-tight text-[#181C16] truncate">
            SmartClass KH
          </span>
          <span className="hidden min-[380px]:block text-[10px] sm:text-[11px] font-semibold text-[#245308] -mt-0.5 truncate">
            ថ្នាក់រៀនឆ្លាត
          </span>
        </div>
      </button>

      {/* Action buttons matching the exact screenshot bar */}
      <nav className="flex items-center h-full shrink-0" aria-label="Primary actions">
        <div className="hidden sm:flex h-full items-center">
          <PWAInstallButton language={language} />
        </div>

        <button
          type="button"
          onClick={() => {
            setToolsOpen(false);
            setMenuOpen(false);
            onOpenGuide();
          }}
          title={
            language === 'km'
              ? 'ការណែនាំរបៀបប្រើប្រាស់កម្មវិធីទាំងអស់'
              : 'User Guide for all tools'
          }
          className="hidden sm:flex h-full px-2.5 sm:px-3.5 items-center gap-1.5 text-sm font-semibold text-[#245308] hover:bg-[#EEF5E7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <HelpCircle className="w-4 h-4" />
          <span className="hidden lg:inline">
            {language === 'km' ? 'របៀបប្រើ' : 'Guide'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setToolsOpen(false);
            setMenuOpen(false);
            onOpenAccess();
          }}
          title={
            language === 'km'
              ? 'គ្រប់គ្រង Admin / User និងសិទ្ធិដាក់លីងឱ្យសិស្ស'
              : 'Admin / User account and student link approval'
          }
          className={`relative h-full min-w-[44px] sm:min-w-0 px-2.5 sm:px-3.5 flex items-center justify-center gap-1.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            accessState === 'admin'
              ? 'bg-[#245308] text-white hover:bg-[#1B3F06]'
              : accessState === 'pending'
                ? 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                : accessState === 'rejected'
                  ? 'bg-red-50 text-red-700 hover:bg-red-100'
                  : accessState === 'approved'
                    ? 'bg-[#EBF5E3] text-[#245308] hover:bg-[#DCEFD0]'
                    : 'text-[#1E231B] hover:bg-[#F3F6F0]'
          }`}
        >
          {accessState === 'admin' ? (
            <ShieldCheck className="w-4 h-4" />
          ) : accessState === 'pending' ? (
            <Clock className="w-4 h-4" />
          ) : (
            <UserCheck className="w-4 h-4" />
          )}
          <span className="hidden lg:inline">
            {accessState === 'admin'
              ? 'Admin'
              : accessState === 'pending'
                ? language === 'km'
                  ? 'រង់ចាំ'
                  : 'Pending'
                : accessState === 'rejected'
                  ? language === 'km'
                    ? 'បដិសេធ'
                    : 'Declined'
                  : accessState === 'approved'
                    ? 'User'
                    : language === 'km'
                      ? 'ចូលគណនី'
                      : 'Sign In'}
          </span>
          {accessState === 'admin' && pendingApprovalsCount > 0 && (
            <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-amber-400 text-[#181C16] text-[10px] font-extrabold leading-none inline-flex items-center gap-0.5 animate-pulse">
              <BellRing className="w-2.5 h-2.5" />
              {pendingApprovalsCount}
            </span>
          )}
        </button>

        {canDownloadHtml && (
          <button
            type="button"
            onClick={() => {
              setToolsOpen(false);
              onDownloadOfflineHtml();
            }}
            title={
              language === 'km'
                ? 'ទាញយកឯកសារ HTML ប្រើ Offline លើទូរសព្ទ iPad Tablet ឬ Laptop (Admin)'
                : 'Download standalone HTML for Smartphone, iPad, Tablet, or Laptop (Admin)'
            }
            className="hidden sm:flex h-full px-2.5 sm:px-3.5 items-center gap-1.5 text-sm font-semibold text-[#245308] hover:bg-[#EEF5E7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileCode2 className="w-4 h-4" />
            <span className="hidden lg:inline">
              {language === 'km' ? 'ទាញយក HTML' : 'Offline HTML'}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setToolsOpen(false);
            onOpenModal('new');
          }}
          className="hidden sm:flex h-full px-2.5 sm:px-4 items-center gap-1.5 text-sm font-medium text-[#1E231B] hover:bg-[#F3F6F0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <PieChart className="w-4 h-4 text-[#2B3326]" />
          <span className="hidden md:inline">{labels.newWheel}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setToolsOpen(false);
            onOpenModal('file');
          }}
          className={`hidden sm:flex h-full px-2.5 sm:px-4 items-center gap-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeModal === 'file'
              ? 'bg-[#3C3F3B] text-white'
              : 'text-[#1E231B] hover:bg-[#F3F6F0]'
          }`}
        >
          <Folder className="w-4 h-4" />
          <span className="hidden md:inline">{labels.file}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setToolsOpen(false);
            onOpenModal('settings');
          }}
          aria-label={labels.settings}
          className={`h-full min-w-[44px] sm:min-w-0 px-2.5 sm:px-4 flex items-center justify-center gap-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeModal === 'settings'
              ? 'bg-[#2C2F2B] text-white'
              : 'bg-[#3F423E] text-white hover:bg-[#2C2F2B]'
          }`}
        >
          <Settings className="w-4 h-4" />
          <span className="hidden sm:inline">{labels.settings}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setToolsOpen(false);
            onOpenModal('share');
          }}
          className="hidden sm:flex h-full px-2.5 sm:px-4 items-center gap-1.5 text-sm font-medium bg-[#C6EBAA] hover:bg-[#B7E397] text-[#17280B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Share2 className="w-4 h-4" />
          <span className="hidden sm:inline">{labels.share}</span>
        </button>

        <div ref={toolsContainerRef} className="relative h-full">
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setToolsOpen((v) => !v);
            }}
            aria-label={labels.tools}
            aria-expanded={toolsOpen}
            className={`h-full min-w-[44px] sm:min-w-0 px-2.5 sm:px-4 flex items-center justify-center gap-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              toolsOpen ? 'bg-[#F0F4EC] text-[#245308]' : 'text-[#1E231B] hover:bg-[#F3F6F0]'
            }`}
          >
            <Hammer className="w-4 h-4" />
            <span className="hidden sm:inline">{labels.tools}</span>
          </button>

          {toolsOpen && (
            <>
              <div
                className="fixed inset-0 z-40 bg-black/40 md:hidden"
                onClick={() => setToolsOpen(false)}
                aria-hidden="true"
              />
              <ToolsMenu
                activeTool={activeTool}
                language={language}
                onSelectTool={(id) => {
                  onSelectTool(id);
                  setToolsOpen(false);
                }}
                onOpenAllTools={() => {
                  setToolsOpen(false);
                  onOpenModal('allTools');
                }}
              />
            </>
          )}
        </div>

        {/* Overflow menu for language, fullscreen, panel toggle, mute */}
        <div ref={menuContainerRef} className="relative h-full">
          <button
            type="button"
            onClick={() => {
              setToolsOpen(false);
              setMenuOpen((v) => !v);
            }}
            aria-label="Quick options menu"
            aria-expanded={menuOpen}
            className="h-full min-w-[44px] px-2.5 sm:px-3 flex items-center justify-center text-[#1E231B] hover:bg-[#F3F6F0] transition-colors cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-full mt-1 w-64 max-w-[calc(100vw-16px)] bg-white border border-[#D4DCD0] rounded-xl sm:rounded-none shadow-2xl py-1.5 z-50 max-h-[80dvh] overflow-y-auto pw-scroll">
              {/* Mobile-only quick actions moved out of narrow top bar */}
              <div className="sm:hidden border-b border-[#E5EAE0] pb-1.5 mb-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onOpenModal('new');
                    setMenuOpen(false);
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 text-left text-sm font-medium text-[#1E231B] hover:bg-[#F3F6F0] flex items-center gap-2.5 cursor-pointer"
                >
                  <PieChart className="w-4 h-4 text-[#245308]" />
                  <span>{labels.newWheel}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenModal('file');
                    setMenuOpen(false);
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 text-left text-sm font-medium text-[#1E231B] hover:bg-[#F3F6F0] flex items-center gap-2.5 cursor-pointer"
                >
                  <Folder className="w-4 h-4 text-[#245308]" />
                  <span>{labels.file}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenModal('share');
                    setMenuOpen(false);
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 text-left text-sm font-medium text-[#1E231B] hover:bg-[#F3F6F0] flex items-center gap-2.5 cursor-pointer"
                >
                  <Share2 className="w-4 h-4 text-[#245308]" />
                  <span>{labels.share}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenGuide();
                    setMenuOpen(false);
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 text-left text-sm font-medium text-[#245308] hover:bg-[#EEF5E7] flex items-center gap-2.5 cursor-pointer"
                >
                  <HelpCircle className="w-4 h-4" />
                  <span>{language === 'km' ? 'របៀបប្រើ (Guide)' : 'User Guide'}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  onToggleLanguage();
                  setMenuOpen(false);
                }}
                className="w-full min-h-[44px] px-4 py-2.5 text-left text-sm text-[#1E231B] hover:bg-[#F3F6F0] flex items-center justify-between cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Globe className="w-4 h-4 text-[#245308]" />
                  <span>{language === 'km' ? 'ភាសា (Language)' : 'Language'}</span>
                </span>
                <span className="text-xs font-semibold text-[#245308]">
                  {language === 'km' ? 'ខ្មែរ → EN' : 'EN → ខ្មែរ'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onToggleMute();
                  setMenuOpen(false);
                }}
                className="w-full min-h-[44px] px-4 py-2.5 text-left text-sm text-[#1E231B] hover:bg-[#F3F6F0] flex items-center justify-between cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  {isMuted ? (
                    <VolumeX className="w-4 h-4 text-[#6B7280]" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-[#245308]" />
                  )}
                  <span>{language === 'km' ? 'សំឡេងបង្វិល' : 'Sound Effects'}</span>
                </span>
                <span className="text-xs font-semibold text-[#4C5744]">
                  {isMuted ? (language === 'km' ? 'បិទ' : 'Muted') : (language === 'km' ? 'បើក' : 'On')}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onTogglePanel();
                  setMenuOpen(false);
                }}
                className="w-full min-h-[44px] px-4 py-2.5 text-left text-sm text-[#1E231B] hover:bg-[#F3F6F0] flex items-center gap-2.5 cursor-pointer"
              >
                {isPanelOpen ? (
                  <PanelRightClose className="w-4 h-4 text-[#245308]" />
                ) : (
                  <PanelRightOpen className="w-4 h-4 text-[#245308]" />
                )}
                <span>
                  {isPanelOpen
                    ? language === 'km'
                      ? 'លាក់បញ្ជីឈ្មោះ'
                      : 'Hide Inputs Panel'
                    : language === 'km'
                      ? 'បង្ហាញបញ្ជីឈ្មោះ'
                      : 'Show Inputs Panel'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenWelcome();
                  setMenuOpen(false);
                }}
                className="w-full min-h-[44px] px-4 py-2.5 text-left text-sm text-[#1E231B] hover:bg-[#F3F6F0] flex items-center gap-2.5 cursor-pointer"
              >
                <Smartphone className="w-4 h-4 text-[#245308]" />
                <span>
                  {language === 'km'
                    ? 'ជ្រើសឧបករណ៍ & តម្លើង App'
                    : 'Device Setup & Install'}
                </span>
              </button>

              {canDownloadHtml && (
                <button
                  type="button"
                  onClick={() => {
                    onDownloadOfflineHtml();
                    setMenuOpen(false);
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 text-left text-sm text-[#1E231B] hover:bg-[#F3F6F0] flex items-center gap-2.5 cursor-pointer"
                >
                  <FileCode2 className="w-4 h-4 text-[#245308]" />
                  <span>
                    {language === 'km'
                      ? 'ទាញយក HTML (Offline)'
                      : 'Download Offline HTML'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onToggleFullscreen();
                  setMenuOpen(false);
                }}
                className="w-full min-h-[44px] px-4 py-2.5 text-left text-sm text-[#1E231B] hover:bg-[#F3F6F0] flex items-center gap-2.5 cursor-pointer"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4 text-[#245308]" />
                ) : (
                  <Maximize2 className="w-4 h-4 text-[#245308]" />
                )}
                <span>
                  {isFullscreen
                    ? language === 'km'
                      ? 'ចាកចេញពីពេញអេក្រង់'
                      : 'Exit Fullscreen'
                    : language === 'km'
                      ? 'បង្ហាញពេញអេក្រង់'
                      : 'Fullscreen Mode'}
                </span>
              </button>
            </div>
          )}
        </div>
      </nav>
      </div>
    </header>
  );
};
