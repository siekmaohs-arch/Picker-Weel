import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, BellRing, BookOpen, Check, ChevronDown, ChevronUp, ClipboardList, Crown, Eye, EyeOff, Fish, Gamepad2, Grid3x3, HelpCircle, Layers, List, Pencil, Share2, Sparkles, Timer, UserCheck, Users, Waves, Wifi, WifiOff, X } from 'lucide-react';
import {
  CLASS_11D_NAMES,
  DEFAULT_SETTINGS,
  TOOL_DEFINITIONS,
  WHEEL_THEMES,
  createEntryId,
  getDefaultWheelForTool,
  makeEntries,
} from './data/presets';
import {
  SavedWheel,
  SpinResult,
  ToolId,
  WheelEntry,
  WheelSettings,
} from './types/wheel';
import { TopBar } from './components/TopBar';
import { WheelCanvas } from './components/WheelCanvas';
import { SidePanel } from './components/SidePanel';
import { AutoSpinPace, TeamBoard, TeamGroup } from './components/TeamBoard';
import { FishingPond } from './components/FishingPond';
import { ColorReader } from './components/ColorReader';
import { StopwatchTimer } from './components/StopwatchTimer';
import { MentiPoll } from './components/MentiPoll';
import { KahootStudio } from './components/KahootStudio';
import { GoogleFormBuilder } from './components/GoogleFormBuilder';
import { CardFlipGame } from './components/CardFlipGame';
import { WaygroundStudio } from './components/WaygroundStudio';
import { BaamboozleStudio } from './components/BaamboozleStudio';
import { SwimRaceGame } from './components/SwimRaceGame';
import {
  AllToolsModal,
  FileModal,
  NewWheelModal,
  SettingsModal,
  ShareModal,
  WinnerModal,
} from './components/Modals';
import { launchConfetti } from './utils/confetti';
import { decodeWheelFromUrl, downloadTextFile } from './utils/share';
import { TeamVideoRecorder } from './utils/videoRecorder';
import { OfflineIndicator } from './components/PWAStatus';
import { buildPortableOfflineHtml } from './utils/exportOfflineHtml';
import { AdminAccessModal } from './components/AdminAccessModal';
import { UserGuideModal } from './components/UserGuideModal';
import { WelcomeOnboardingModal } from './components/WelcomeOnboardingModal';
import { UpgradeProModal } from './components/UpgradeProModal';
import { getGuideForTool } from './data/toolGuides';
import { isToolAllowedForUser } from './data/plans';
import { useUserAccess } from './hooks/useUserAccess';

const STORAGE_SETTINGS_KEY = 'pw_settings_v1';
const STORAGE_SAVED_WHEELS_KEY = 'pw_saved_wheels_v1';
const STORAGE_CURRENT_KEY = 'pw_current_state_v1';

function buildEmptyTeams(count: number, lang: 'en' | 'km', existingNames?: string[]): TeamGroup[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `team-${idx + 1}`,
    name: existingNames?.[idx] || (lang === 'km' ? `ក្រុម ${idx + 1}` : `Team ${idx + 1}`),
    members: [],
  }));
}

const PACE_CONFIG: Record<AutoSpinPace, { spinSec: number; spotlightMs: number }> = {
  fast: { spinSec: 0.9, spotlightMs: 380 },
  normal: { spinSec: 1.6, spotlightMs: 620 },
  dramatic: { spinSec: 2.6, spotlightMs: 880 },
};

export default function App() {
  // Initialize from URL share param first, else localStorage, else default active tool title
  const initialData = useMemo(() => {
    const shared = decodeWheelFromUrl();
    if (shared) return shared;
    try {
      const raw = localStorage.getItem(STORAGE_CURRENT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.entries)) {
          const savedTitle = String(parsed.title || '');
          const isLegacyTitle =
            savedTitle === '11 D' ||
            savedTitle === 'Class 11 D — Teams' ||
            savedTitle === '11 D — ស្ទូចត្រី';
          return {
            title: isLegacyTitle ? '' : savedTitle,
            toolId: (parsed.toolId as ToolId) || 'picker',
            entries: parsed.entries as WheelEntry[],
          };
        }
      }
    } catch {
      // Ignore storage error
    }
    return {
      title: '',
      toolId: 'picker' as ToolId,
      entries: makeEntries(CLASS_11D_NAMES),
    };
  }, []);

  const initialPollCode = useMemo(() => {
    if (typeof window === 'undefined') return null;
    try {
      const code = new URLSearchParams(window.location.search).get('poll');
      return code ? code.trim().toUpperCase() : null;
    } catch {
      return null;
    }
  }, []);

  const initialKahootPin = useMemo(() => {
    if (typeof window === 'undefined') return null;
    try {
      const pin = new URLSearchParams(window.location.search).get('kahoot');
      return pin ? pin.trim() : null;
    } catch {
      return null;
    }
  }, []);

  const initialFormCode = useMemo(() => {
    if (typeof window === 'undefined') return null;
    try {
      const code = new URLSearchParams(window.location.search).get('form');
      return code ? code.trim() : null;
    } catch {
      return null;
    }
  }, []);

  const initialWaygroundCode = useMemo(() => {
    if (typeof window === 'undefined') return null;
    try {
      const code = new URLSearchParams(window.location.search).get('wayground');
      return code ? code.trim() : null;
    } catch {
      return null;
    }
  }, []);

  const initialBaamboozleCode = useMemo(() => {
    if (typeof window === 'undefined') return null;
    try {
      const code = new URLSearchParams(window.location.search).get('baamboozle');
      return code ? code.trim() : null;
    } catch {
      return null;
    }
  }, []);

  const [activeTool, setActiveTool] = useState<ToolId>(
    initialBaamboozleCode
      ? 'baamboozle'
      : initialWaygroundCode
        ? 'wayground'
        : initialFormCode
          ? 'forms'
          : initialKahootPin
            ? 'kahoot'
            : initialPollCode
              ? 'menti'
              : initialData.toolId
  );
  const [title, setTitle] = useState<string>(
    initialBaamboozleCode
      ? 'Baamboozle'
      : initialWaygroundCode
        ? 'Wayground'
        : initialFormCode
          ? 'Exit Ticket'
          : initialKahootPin
            ? 'ហ្គេមសំណួរ Kahoot!'
            : initialPollCode
              ? 'ស្ទង់មតិ Menti'
              : initialData.title
  );
  const [entries, setEntries] = useState<WheelEntry[]>(initialData.entries);
  const [editingTitle, setEditingTitle] = useState(false);

  const [settings, setSettings] = useState<WheelSettings>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
      if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    } catch {
      // Ignore
    }
    return DEFAULT_SETTINGS;
  });

  const [savedWheels, setSavedWheels] = useState<SavedWheel[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_SAVED_WHEELS_KEY);
      if (raw) return JSON.parse(raw) as SavedWheel[];
    } catch {
      // Ignore
    }
    return [];
  });

  const [results, setResults] = useState<SpinResult[]>([]);
  const [isSpinning, setIsSpinning] = useState(false);
  const [spinTrigger, setSpinTrigger] = useState(0);
  const [winner, setWinner] = useState<WheelEntry | null>(null);
  const [activeModal, setActiveModal] = useState<
    'none' | 'new' | 'file' | 'settings' | 'share' | 'allTools'
  >('none');
  const [isPanelOpen, setIsPanelOpen] = useState(() => {
    const isJoin =
      Boolean(initialPollCode) ||
      Boolean(initialFormCode) ||
      Boolean(initialWaygroundCode) ||
      Boolean(initialBaamboozleCode);
    if (isJoin) return false;
    if (typeof window !== 'undefined' && window.innerWidth < 1024) return false;
    return true;
  });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [flagQuizScore, setFlagQuizScore] = useState({ correct: 0, total: 0 });
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [accessModalOpen, setAccessModalOpen] = useState(false);
  const [upgradeModal, setUpgradeModal] = useState<{ open: boolean; toolName?: string }>({
    open: false,
  });
  const [guideModalOpen, setGuideModalOpen] = useState(false);
  const [showGuideStrip, setShowGuideStrip] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('pw_show_guide_strip_v1');
      if (saved !== null) return saved === '1';
      return typeof window !== 'undefined' ? window.innerWidth >= 640 : true;
    } catch {
      return true;
    }
  });
  const [welcomeOpen, setWelcomeOpen] = useState<boolean>(() => {
    const isStudentJoinLink =
      Boolean(initialPollCode) ||
      Boolean(initialKahootPin) ||
      Boolean(initialFormCode) ||
      Boolean(initialWaygroundCode) ||
      Boolean(initialBaamboozleCode);
    if (isStudentJoinLink) return false;
    try {
      return localStorage.getItem('pw_welcome_completed_v1') !== '1';
    } catch {
      return true;
    }
  });
  const [welcomeReopened, setWelcomeReopened] = useState(false);

  // Team Splitter & Video-style Sequential Auto-Spin State
  const [splitMode, setSplitMode] = useState<'byTeams' | 'bySize'>('byTeams');
  const [teamCount, setTeamCount] = useState<number>(4);
  const [teamSize, setTeamSize] = useState<number>(4);
  const [teams, setTeams] = useState<TeamGroup[]>(() =>
    buildEmptyTeams(4, settings.language)
  );
  const [nextTeamIndex, setNextTeamIndex] = useState<number>(0);
  const [lastAssignedTeamIndex, setLastAssignedTeamIndex] = useState<number | null>(null);
  const [lastAssignedMemberId, setLastAssignedMemberId] = useState<string | null>(null);
  const [autoSpinActive, setAutoSpinActive] = useState<boolean>(false);
  const [autoSpinPace, setAutoSpinPace] = useState<AutoSpinPace>('fast');
  const [isRecordingVideo, setIsRecordingVideo] = useState<boolean>(false);
  const [teamSpotlight, setTeamSpotlight] = useState<{
    name: string;
    teamName: string;
    color: string;
  } | null>(null);

  // Fishing Pond Mode State
  const [autoFishActive, setAutoFishActive] = useState<boolean>(false);
  const [hideCaughtFish, setHideCaughtFish] = useState<boolean>(true);
  const [fishingCastTrigger, setFishingCastTrigger] = useState<number>(0);
  const [fishingCatchCount, setFishingCatchCount] = useState<number>(0);
  const [fishingSpotlight, setFishingSpotlight] = useState<{
    name: string;
    catchNumber: number;
    color: string;
  } | null>(null);

  const autoFishActiveRef = useRef(autoFishActive);
  autoFishActiveRef.current = autoFishActive;
  const hideCaughtFishRef = useRef(hideCaughtFish);
  hideCaughtFishRef.current = hideCaughtFish;
  const fishingCatchCountRef = useRef(fishingCatchCount);
  fishingCatchCountRef.current = fishingCatchCount;
  const autoFishTimerRef = useRef<number | null>(null);

  const autoSpinActiveRef = useRef(autoSpinActive);
  autoSpinActiveRef.current = autoSpinActive;
  const entriesRef = useRef(entries);
  entriesRef.current = entries;
  const teamsRef = useRef(teams);
  teamsRef.current = teams;
  const nextTeamIndexRef = useRef(nextTeamIndex);
  nextTeamIndexRef.current = nextTeamIndex;
  const autoSpinTimerRef = useRef<number | null>(null);
  const confettiCanvasRef = useRef<HTMLCanvasElement>(null);
  const wheelCanvasElRef = useRef<HTMLCanvasElement | null>(null);
  const videoRecorderRef = useRef<TeamVideoRecorder | null>(null);
  const videoStateRef = useRef({
    title,
    teams,
    colors: WHEEL_THEMES[0].colors,
    spotlight: teamSpotlight,
    totalAssigned: 0,
    totalEntries: entries.length,
    nextTeamName: '',
  });

  const clearAutoSpinTimer = useCallback(() => {
    if (autoSpinTimerRef.current !== null) {
      window.clearTimeout(autoSpinTimerRef.current);
      autoSpinTimerRef.current = null;
    }
  }, []);

  const clearAutoFishTimer = useCallback(() => {
    if (autoFishTimerRef.current !== null) {
      window.clearTimeout(autoFishTimerRef.current);
      autoFishTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearAutoSpinTimer();
      clearAutoFishTimer();
      videoRecorderRef.current?.stop();
    };
  }, [clearAutoFishTimer, clearAutoSpinTimer]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 2400);
  }, []);

  const openAccessModal = useCallback(() => setAccessModalOpen(true), []);
  const userAccess = useUserAccess(showToast, settings.language === 'km', openAccessModal);
  const isStudentJoinLink =
    Boolean(initialPollCode) ||
    Boolean(initialKahootPin) ||
    Boolean(initialFormCode) ||
    Boolean(initialWaygroundCode) ||
    Boolean(initialBaamboozleCode);
  const shouldShowOnboarding =
    !isStudentJoinLink &&
    (welcomeOpen ||
      (userAccess.authReady && !userAccess.profileLoading && !userAccess.isApproved));
  const accessState = !userAccess.user
    ? 'signedOut'
    : userAccess.isAdmin
      ? 'admin'
      : userAccess.isApproved
        ? 'approved'
        : userAccess.isRejected
          ? 'rejected'
          : 'pending';

  useEffect(() => {
    const onOfflineReady = () => {
      showToast(
        settings.language === 'km'
          ? 'រួចរាល់សម្រាប់ប្រើ Offline ដោយគ្មានអ៊ីនធឺណិត!'
          : 'App cached — Ready for offline use!'
      );
    };
    window.addEventListener('pw-offline-ready', onOfflineReady);
    return () => window.removeEventListener('pw-offline-ready', onOfflineReady);
  }, [settings.language, showToast]);

  // Keep team slots synced with teamCount / teamSize
  const effectiveTeamCount = useMemo(() => {
    if (splitMode === 'byTeams') return teamCount;
    const poolLen = Math.max(1, entries.length);
    return Math.max(2, Math.ceil(poolLen / Math.max(1, teamSize)));
  }, [entries.length, splitMode, teamCount, teamSize]);

  useEffect(() => {
    setTeams((prev) => {
      if (prev.length === effectiveTeamCount) return prev;
      const existingNames = prev.map((t) => t.name);
      const next = buildEmptyTeams(effectiveTeamCount, settings.language, existingNames);
      const assigned = prev.flatMap((t) => t.members);
      assigned.forEach((m, i) => {
        next[i % next.length].members.push(m);
      });
      return next;
    });
  }, [effectiveTeamCount, settings.language]);

  // Persist current wheel state, settings, and saved wheels
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_CURRENT_KEY,
        JSON.stringify({ title, toolId: activeTool, entries })
      );
    } catch {
      // Ignore quota errors
    }
  }, [title, activeTool, entries]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SAVED_WHEELS_KEY, JSON.stringify(savedWheels));
    } catch {
      // Ignore
    }
  }, [savedWheels]);

  // Listen to fullscreen state changes
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Spacebar shortcut to spin when not typing or viewing modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isInput || activeModal !== 'none' || winner !== null || editingTitle) return;

      if (e.code === 'Space') {
        if (activeTool === 'reading' || activeTool === 'timer' || activeTool === 'menti' || activeTool === 'kahoot' || activeTool === 'forms' || activeTool === 'cards' || activeTool === 'wayground' || activeTool === 'baamboozle' || activeTool === 'swim') return;
        e.preventDefault();
        if (activeTool === 'fishing') {
          if (!isSpinning && !autoFishActive && entries.some((item) => !item.hidden)) {
            setFishingCastTrigger((n) => n + 1);
          }
          return;
        }
        if (!isSpinning && !autoSpinActive && entries.some((item) => !item.hidden)) {
          if (activeTool === 'team') {
            setAutoSpinActive(true);
            autoSpinActiveRef.current = true;
          }
          setSpinTrigger((n) => n + 1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModal, activeTool, autoFishActive, autoSpinActive, editingTitle, entries, isSpinning, winner]);

  const activeColors = useMemo(() => {
    const found = WHEEL_THEMES.find((t) => t.id === settings.themeId);
    return found ? found.colors : WHEEL_THEMES[0].colors;
  }, [settings.themeId]);

  videoStateRef.current = {
    title,
    teams,
    colors: activeColors,
    spotlight: teamSpotlight,
    totalAssigned: teams.reduce((acc, t) => acc + t.members.length, 0),
    totalEntries: entries.length,
    nextTeamName: teams[nextTeamIndex % Math.max(1, teams.length)]?.name || '',
  };

  const currentToolDef = useMemo(
    () => TOOL_DEFINITIONS.find((t) => t.id === activeTool) || TOOL_DEFINITIONS[0],
    [activeTool]
  );

  const displayedTitle =
    title || (settings.language === 'km' ? currentToolDef.nameKm : currentToolDef.name);

  const activeToolGuide = useMemo(() => getGuideForTool(activeTool), [activeTool]);

  const toggleGuideStrip = useCallback(() => {
    setShowGuideStrip((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('pw_show_guide_strip_v1', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleSelectTool = useCallback(
    (toolId: ToolId) => {
      if (!isToolAllowedForUser(toolId, userAccess.isPro)) {
        const def = TOOL_DEFINITIONS.find((t) => t.id === toolId);
        const toolName = def
          ? settings.language === 'km'
            ? def.nameKm
            : def.name
          : toolId;
        setUpgradeModal({ open: true, toolName });
        showToast(
          settings.language === 'km'
            ? `"${toolName}" សម្រាប់គម្រោង Pro ($${userAccess.billingConfig.priceUsd}/ឆ្នាំ) — សូមដំឡើងគម្រោង!`
            : `"${toolName}" requires Pro ($${userAccess.billingConfig.priceUsd}/year).`
        );
        return;
      }
      clearAutoSpinTimer();
      clearAutoFishTimer();
      setAutoSpinActive(false);
      setAutoFishActive(false);
      autoFishActiveRef.current = false;
      setTeamSpotlight(null);
      setFishingSpotlight(null);
      setWinner(null);
      setIsSpinning(false);
      setTitle('');
      if (toolId === 'team') {
        setActiveTool('team');
        const sourceEntries =
          entries.length > 0 ? entries : getDefaultWheelForTool('picker').entries;
        if (entries.length === 0) {
          setEntries(sourceEntries.map((e) => ({ ...e, hidden: false })));
        } else {
          setEntries((prev) => prev.map((e) => ({ ...e, hidden: false })));
        }
        setTeams((prev) => prev.map((t) => ({ ...t, members: [] })));
        setNextTeamIndex(0);
        nextTeamIndexRef.current = 0;
        setLastAssignedTeamIndex(null);
        setLastAssignedMemberId(null);

        if (sourceEntries.length > 0) {
          setAutoSpinActive(true);
          autoSpinActiveRef.current = true;
          autoSpinTimerRef.current = window.setTimeout(() => {
            if (autoSpinActiveRef.current) {
              setSpinTrigger((n) => n + 1);
            }
          }, 180);
        }
        return;
      }
      if (toolId === 'fishing') {
        setActiveTool('fishing');
        setFishingCatchCount(0);
        fishingCatchCountRef.current = 0;
        const shouldPreserve =
          (activeTool === 'picker' || activeTool === 'team' || activeTool === 'reading' || activeTool === 'timer' || activeTool === 'menti') && entries.length > 0;
        if (shouldPreserve) {
          setEntries((prev) => prev.map((e) => ({ ...e, hidden: false })));
        } else {
          const preset = getDefaultWheelForTool('fishing');
          setEntries(preset.entries);
        }
        return;
      }
      if (toolId === 'reading') {
        setActiveTool('reading');
        const shouldPreserve =
          (activeTool === 'picker' || activeTool === 'team' || activeTool === 'fishing' || activeTool === 'timer' || activeTool === 'menti') && entries.length > 0;
        if (!shouldPreserve) {
          const preset = getDefaultWheelForTool('reading');
          setEntries(preset.entries);
        }
        return;
      }
      if (toolId === 'timer') {
        setActiveTool('timer');
        const shouldPreserve =
          (activeTool === 'picker' || activeTool === 'team' || activeTool === 'fishing' || activeTool === 'reading' || activeTool === 'menti') && entries.length > 0;
        if (!shouldPreserve) {
          const preset = getDefaultWheelForTool('timer');
          setEntries(preset.entries);
        }
        return;
      }
      if (toolId === 'menti') {
        setActiveTool('menti');
        const shouldPreserve =
          (activeTool === 'picker' || activeTool === 'team' || activeTool === 'fishing' || activeTool === 'reading' || activeTool === 'timer' || activeTool === 'kahoot' || activeTool === 'wayground') && entries.length > 0;
        if (!shouldPreserve) {
          const preset = getDefaultWheelForTool('menti');
          setEntries(preset.entries);
        }
        return;
      }
      if (toolId === 'kahoot') {
        setActiveTool('kahoot');
        const shouldPreserve =
          (activeTool === 'picker' || activeTool === 'team' || activeTool === 'fishing' || activeTool === 'reading' || activeTool === 'timer' || activeTool === 'menti' || activeTool === 'forms' || activeTool === 'wayground') && entries.length > 0;
        if (!shouldPreserve) {
          const preset = getDefaultWheelForTool('kahoot');
          setEntries(preset.entries);
        }
        return;
      }
      if (toolId === 'forms') {
        setActiveTool('forms');
        setIsPanelOpen(false);
        const shouldPreserve =
          (activeTool === 'picker' || activeTool === 'team' || activeTool === 'fishing' || activeTool === 'reading' || activeTool === 'timer' || activeTool === 'menti' || activeTool === 'kahoot' || activeTool === 'cards' || activeTool === 'wayground') && entries.length > 0;
        if (!shouldPreserve) {
          const preset = getDefaultWheelForTool('forms');
          setEntries(preset.entries);
        }
        return;
      }
      if (toolId === 'cards') {
        setActiveTool('cards');
        const shouldPreserve =
          (activeTool === 'picker' || activeTool === 'team' || activeTool === 'fishing' || activeTool === 'reading' || activeTool === 'timer' || activeTool === 'menti' || activeTool === 'kahoot' || activeTool === 'forms' || activeTool === 'wayground') && entries.length > 0;
        if (!shouldPreserve) {
          const preset = getDefaultWheelForTool('cards');
          setEntries(preset.entries);
        }
        return;
      }
      if (toolId === 'wayground') {
        setActiveTool('wayground');
        setIsPanelOpen(false);
        const shouldPreserve =
          (activeTool === 'picker' || activeTool === 'team' || activeTool === 'fishing' || activeTool === 'reading' || activeTool === 'timer' || activeTool === 'menti' || activeTool === 'kahoot' || activeTool === 'forms' || activeTool === 'cards' || activeTool === 'baamboozle') && entries.length > 0;
        if (!shouldPreserve) {
          const preset = getDefaultWheelForTool('wayground');
          setEntries(preset.entries);
        }
        return;
      }
      if (toolId === 'baamboozle') {
        setActiveTool('baamboozle');
        setIsPanelOpen(false);
        const shouldPreserve =
          (activeTool === 'picker' || activeTool === 'team' || activeTool === 'fishing' || activeTool === 'reading' || activeTool === 'timer' || activeTool === 'menti' || activeTool === 'kahoot' || activeTool === 'forms' || activeTool === 'cards' || activeTool === 'wayground' || activeTool === 'swim') && entries.length > 0;
        if (!shouldPreserve) {
          const preset = getDefaultWheelForTool('baamboozle');
          setEntries(preset.entries);
        }
        return;
      }
      if (toolId === 'swim') {
        setActiveTool('swim');
        const shouldPreserve =
          (activeTool === 'picker' || activeTool === 'team' || activeTool === 'fishing' || activeTool === 'reading' || activeTool === 'timer' || activeTool === 'menti' || activeTool === 'kahoot' || activeTool === 'forms' || activeTool === 'cards' || activeTool === 'wayground' || activeTool === 'baamboozle') && entries.length > 0;
        if (!shouldPreserve) {
          const preset = getDefaultWheelForTool('swim');
          setEntries(preset.entries);
        }
        return;
      }
      if (toolId === 'picker' && (activeTool === 'team' || activeTool === 'fishing' || activeTool === 'reading' || activeTool === 'timer' || activeTool === 'menti' || activeTool === 'kahoot' || activeTool === 'forms' || activeTool === 'cards' || activeTool === 'wayground' || activeTool === 'baamboozle' || activeTool === 'swim')) {
        setActiveTool('picker');
        setEntries((prev) => prev.map((e) => ({ ...e, hidden: false })));
        return;
      }
      setActiveTool(toolId);
      const preset = getDefaultWheelForTool(toolId);
      setEntries(preset.entries);
    },
    [
      activeTool,
      clearAutoFishTimer,
      clearAutoSpinTimer,
      entries,
      settings.language,
      showToast,
      userAccess.billingConfig.priceUsd,
      userAccess.isPro,
    ]
  );

  // Ensure Free users cannot remain on a Pro tool restored from localStorage (never blocks student join links)
  useEffect(() => {
    if (isStudentJoinLink) return;
    if (!userAccess.authReady || userAccess.profileLoading) return;
    if (userAccess.isApproved && !userAccess.isPro && !isToolAllowedForUser(activeTool, false)) {
      setActiveTool('picker');
    }
  }, [
    activeTool,
    isStudentJoinLink,
    userAccess.authReady,
    userAccess.isApproved,
    userAccess.isPro,
    userAccess.profileLoading,
  ]);

  const handleResetTeams = useCallback(() => {
    clearAutoSpinTimer();
    videoRecorderRef.current?.stop();
    setIsRecordingVideo(false);
    setAutoSpinActive(false);
    setTeamSpotlight(null);
    setLastAssignedTeamIndex(null);
    setLastAssignedMemberId(null);
    setTeams((prev) => prev.map((t) => ({ ...t, members: [] })));
    setEntries((prev) => prev.map((e) => ({ ...e, hidden: false })));
    nextTeamIndexRef.current = 0;
    setNextTeamIndex(0);
  }, [clearAutoSpinTimer]);

  const handleStartAutoSpin = useCallback(() => {
    if (entries.length === 0 || isSpinning) return;
    clearAutoSpinTimer();

    // If everyone was already assigned, reset teams & unhide all before starting fresh sequence
    const hasRemaining = entries.some((e) => !e.hidden);
    if (!hasRemaining) {
      setTeams((prev) => prev.map((t) => ({ ...t, members: [] })));
      setEntries((prev) => prev.map((e) => ({ ...e, hidden: false })));
      nextTeamIndexRef.current = 0;
      setNextTeamIndex(0);
      setLastAssignedTeamIndex(null);
      setLastAssignedMemberId(null);
    }

    setAutoSpinActive(true);
    autoSpinActiveRef.current = true;
    autoSpinTimerRef.current = window.setTimeout(() => {
      setSpinTrigger((n) => n + 1);
    }, 60);
  }, [clearAutoSpinTimer, entries, isSpinning]);

  const handleStartRecordVideo = useCallback(() => {
    if (entries.length === 0 || isSpinning || isRecordingVideo) return;
    clearAutoSpinTimer();

    // Always start recording from a clean slate of all members
    setTeams((prev) => prev.map((t) => ({ ...t, members: [] })));
    setEntries((prev) => prev.map((e) => ({ ...e, hidden: false })));
    nextTeamIndexRef.current = 0;
    setNextTeamIndex(0);
    setLastAssignedTeamIndex(null);
    setLastAssignedMemberId(null);
    setTeamSpotlight(null);

    const recorder = new TeamVideoRecorder(
      () => ({
        ...videoStateRef.current,
        wheelCanvas: wheelCanvasElRef.current,
      }),
      (blob) => {
        setIsRecordingVideo(false);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${(title || 'picker-wheel-teams').replace(/\s+/g, '-')}.webm`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast(
          settings.language === 'km'
            ? 'បានទាញយកវីដេអូចែកក្រុម (.webm) រួចរាល់!'
            : 'Team spin video (.webm) downloaded!'
        );
      }
    );

    videoRecorderRef.current = recorder;
    const started = recorder.start();
    if (!started) {
      showToast('Video recording is not supported in this browser.');
      return;
    }

    setIsRecordingVideo(true);
    setAutoSpinActive(true);
    autoSpinActiveRef.current = true;
    autoSpinTimerRef.current = window.setTimeout(() => {
      setSpinTrigger((n) => n + 1);
    }, 120);
  }, [clearAutoSpinTimer, entries.length, isRecordingVideo, isSpinning, settings.language, showToast, title]);

  const handleStopAutoSpin = useCallback(() => {
    clearAutoSpinTimer();
    setAutoSpinActive(false);
    autoSpinActiveRef.current = false;
    setTeamSpotlight(null);
    if (isRecordingVideo) {
      videoRecorderRef.current?.stop();
    }
  }, [clearAutoSpinTimer, isRecordingVideo]);

  const handleInstantSplit = useCallback(() => {
    clearAutoSpinTimer();
    setAutoSpinActive(false);
    setTeamSpotlight(null);
    const allPool = entries.map((e) => ({ ...e, hidden: false }));
    for (let i = allPool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [allPool[i], allPool[j]] = [allPool[j], allPool[i]];
    }
    const count = effectiveTeamCount;
    const nextTeams = buildEmptyTeams(
      count,
      settings.language,
      teams.map((t) => t.name)
    );
    allPool.forEach((member, idx) => {
      nextTeams[idx % count].members.push(member);
    });
    setTeams(nextTeams);
    setEntries(allPool);
    nextTeamIndexRef.current = 0;
    setNextTeamIndex(0);
    setLastAssignedTeamIndex(null);
    setLastAssignedMemberId(null);
    if (settings.confetti) {
      launchConfetti(confettiCanvasRef.current);
    }
    showToast(
      settings.language === 'km'
        ? `បានចែក ${allPool.length} នាក់ជា ${count} ក្រុមរួចរាល់!`
        : `Split ${allPool.length} members into ${count} teams!`
    );
  }, [
    clearAutoSpinTimer,
    effectiveTeamCount,
    entries,
    settings.confetti,
    settings.language,
    showToast,
    teams,
  ]);

  const handleSpinEnd = useCallback(
    (winEntry: WheelEntry) => {
      setIsSpinning(false);
      setResults((prev) => [
        {
          id: createEntryId(),
          entry: winEntry,
          timestamp: Date.now(),
          toolId: activeTool,
        },
        ...prev,
      ]);

      // In Team Picker mode, assign winner to the next team, highlight, and continue sequence if autoSpinActive
      if (activeTool === 'team') {
        const currentTeams = teamsRef.current;
        const currentNextIdx = nextTeamIndexRef.current;
        const targetIdx = currentNextIdx % Math.max(1, currentTeams.length);
        const targetTeamName = currentTeams[targetIdx]?.name || `Team ${targetIdx + 1}`;
        const teamColor = activeColors[targetIdx % activeColors.length] || '#245308';

        setTeams((prev) =>
          prev.map((team, idx) =>
            idx === targetIdx
              ? { ...team, members: [...team.members, winEntry] }
              : team
          )
        );
        nextTeamIndexRef.current = currentNextIdx + 1;
        setNextTeamIndex(currentNextIdx + 1);
        setLastAssignedTeamIndex(targetIdx);
        setLastAssignedMemberId(winEntry.id);
        setEntries((prev) =>
          prev.map((item) => (item.id === winEntry.id ? { ...item, hidden: true } : item))
        );

        const remainingCount = entriesRef.current.filter(
          (e) => !e.hidden && e.id !== winEntry.id
        ).length;

        setTeamSpotlight({
          name: winEntry.label,
          teamName: targetTeamName,
          color: teamColor,
        });

        if (remainingCount === 0) {
          setAutoSpinActive(false);
          autoSpinActiveRef.current = false;
          if (settings.confetti) {
            launchConfetti(confettiCanvasRef.current);
          }
          showToast(
            settings.language === 'km'
              ? 'ចែកក្រុមបានបញ្ចប់ទាំងស្រុង!'
              : 'All team members assigned!'
          );
          autoSpinTimerRef.current = window.setTimeout(() => {
            setTeamSpotlight(null);
            videoRecorderRef.current?.stop();
          }, 1600);
          return;
        }

        if (autoSpinActiveRef.current) {
          const { spotlightMs } = PACE_CONFIG[autoSpinPace];
          autoSpinTimerRef.current = window.setTimeout(() => {
            setTeamSpotlight(null);
            if (autoSpinActiveRef.current) {
              setSpinTrigger((n) => n + 1);
            }
          }, spotlightMs);
        } else {
          showToast(`${winEntry.label} → ${targetTeamName}`);
          autoSpinTimerRef.current = window.setTimeout(() => {
            setTeamSpotlight(null);
          }, 900);
        }
        return;
      }

      setWinner(winEntry);

      if (settings.confetti) {
        launchConfetti(confettiCanvasRef.current);
      }

      if (settings.autoHideWinner) {
        setEntries((prev) =>
          prev.map((item) => (item.id === winEntry.id ? { ...item, hidden: true } : item))
        );
      }
    },
    [
      activeColors,
      activeTool,
      autoSpinPace,
      entries,
      nextTeamIndex,
      settings.autoHideWinner,
      settings.confetti,
      settings.language,
      showToast,
      teams,
    ]
  );

  const handleReleaseAllFish = useCallback(() => {
    clearAutoFishTimer();
    setAutoFishActive(false);
    autoFishActiveRef.current = false;
    setFishingSpotlight(null);
    setFishingCatchCount(0);
    fishingCatchCountRef.current = 0;
    setEntries((prev) => prev.map((e) => ({ ...e, hidden: false })));
    showToast(
      settings.language === 'km'
        ? 'បានលែងត្រីទាំងអស់ចូលស្រះវិញហើយ!'
        : 'Released all fish back into the pond!'
    );
  }, [clearAutoFishTimer, settings.language, showToast]);

  const handleToggleAutoFish = useCallback(() => {
    if (autoFishActiveRef.current) {
      clearAutoFishTimer();
      setAutoFishActive(false);
      autoFishActiveRef.current = false;
      setFishingSpotlight(null);
      return;
    }
    if (entriesRef.current.length === 0) return;
    const hasRemaining = entriesRef.current.some((e) => !e.hidden);
    if (!hasRemaining) {
      setEntries((prev) => prev.map((e) => ({ ...e, hidden: false })));
      setFishingCatchCount(0);
      fishingCatchCountRef.current = 0;
    }
    setAutoFishActive(true);
    autoFishActiveRef.current = true;
    autoFishTimerRef.current = window.setTimeout(() => {
      if (autoFishActiveRef.current && !isSpinning) {
        setFishingCastTrigger((n) => n + 1);
      }
    }, 140);
  }, [clearAutoFishTimer, isSpinning]);

  const handleFishingCatchEnd = useCallback(
    (caughtEntry: WheelEntry) => {
      setIsSpinning(false);
      const nextCatchNum = fishingCatchCountRef.current + 1;
      fishingCatchCountRef.current = nextCatchNum;
      setFishingCatchCount(nextCatchNum);

      setResults((prev) => [
        {
          id: createEntryId(),
          entry: caughtEntry,
          timestamp: Date.now(),
          toolId: 'fishing',
        },
        ...prev,
      ]);

      const shouldHide = hideCaughtFishRef.current;
      if (shouldHide) {
        setEntries((prev) =>
          prev.map((item) => (item.id === caughtEntry.id ? { ...item, hidden: true } : item))
        );
      }

      if (settings.confetti) {
        launchConfetti(confettiCanvasRef.current);
      }

      const remainingCount = shouldHide
        ? entriesRef.current.filter((e) => !e.hidden && e.id !== caughtEntry.id).length
        : entriesRef.current.filter((e) => !e.hidden).length;

      if (autoFishActiveRef.current) {
        const badgeColor =
          activeColors[(nextCatchNum - 1) % activeColors.length] || '#F7B917';
        setFishingSpotlight({
          name: caughtEntry.label,
          catchNumber: nextCatchNum,
          color: badgeColor,
        });

        if (shouldHide && remainingCount === 0) {
          setAutoFishActive(false);
          autoFishActiveRef.current = false;
          showToast(
            settings.language === 'km'
              ? 'ស្ទូចបានត្រីទាំងអស់រួចរាល់!'
              : 'All fish caught!'
          );
          autoFishTimerRef.current = window.setTimeout(() => {
            setFishingSpotlight(null);
          }, 1600);
          return;
        }

        autoFishTimerRef.current = window.setTimeout(() => {
          setFishingSpotlight(null);
          if (autoFishActiveRef.current) {
            setFishingCastTrigger((n) => n + 1);
          }
        }, 520);
        return;
      }

      setWinner(caughtEntry);
    },
    [activeColors, settings.confetti, settings.language, showToast]
  );

  const handleToggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleSaveCurrentWheel = () => {
    const newSaved: SavedWheel = {
      id: createEntryId(),
      title: displayedTitle,
      toolId: activeTool,
      entries,
      updatedAt: Date.now(),
    };
    setSavedWheels((prev) => [newSaved, ...prev]);
    showToast(
      settings.language === 'km'
        ? `បានរក្សាទុក "${newSaved.title}"`
        : `Saved "${newSaved.title}" to browser`
    );
  };

  const handleDownloadOfflineHtml = useCallback(() => {
    if (!userAccess.isAdmin) {
      showToast(
        settings.language === 'km'
          ? 'មុខងារទាញយក HTML អនុញ្ញាតសម្រាប់តែ Admin ប៉ុណ្ណោះ'
          : 'Offline HTML download is restricted to Admin only.'
      );
      return;
    }
    const html = buildPortableOfflineHtml({
      title: displayedTitle,
      entries,
      settings,
      activeTool,
    });
    const safeName = (displayedTitle || 'SmartClassKH').replace(/[^\p{L}\p{N}_-]+/gu, '-');
    downloadTextFile(`${safeName}-Offline.html`, html, 'text/html;charset=utf-8');
    showToast(
      settings.language === 'km'
        ? 'បានទាញយកឯកសារ HTML Offline រួចរាល់!'
        : 'Downloaded portable Offline HTML file!'
    );
  }, [activeTool, displayedTitle, entries, settings, showToast, userAccess.isAdmin]);

  const activeEntryCount = entries.filter((e) => !e.hidden).length;
  const hiddenEntryCount = entries.length - activeEntryCount;

  // Standalone participant mode when opened via separate Wayground Link or QR (?wayground=join or ?wayground=CODE)
  if (initialWaygroundCode) {
    return (
      <div className="min-h-screen w-full bg-[#2B0D20]">
        <WaygroundStudio
          settings={settings}
          initialCode={initialWaygroundCode}
          standalone
          onNotify={showToast}
        />
        {toastMessage && (
          <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 bg-[#1E201D] text-white text-sm font-semibold px-4 py-2.5 rounded shadow-lg">
            {toastMessage}
          </div>
        )}
        <OfflineIndicator language={settings.language} />
      </div>
    );
  }

  // Standalone Baamboozle classroom game mode when opened via ?baamboozle=CODE
  if (initialBaamboozleCode) {
    return (
      <div className="min-h-screen w-full bg-[#F3ECFF]">
        <canvas
          ref={confettiCanvasRef}
          className="pointer-events-none fixed inset-0 w-full h-full z-40"
        />
        <BaamboozleStudio
          settings={settings}
          initialCode={initialBaamboozleCode}
          standalone
          onVictory={() => {
            if (settings.confetti) launchConfetti(confettiCanvasRef.current);
          }}
          onNotify={showToast}
        />
        {toastMessage && (
          <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 bg-[#1E201D] text-white text-sm font-semibold px-4 py-2.5 rounded shadow-lg">
            {toastMessage}
          </div>
        )}
        <OfflineIndicator language={settings.language} />
      </div>
    );
  }

  // Strictly block ALL app tools for non-student links until user registers (Free/Pro) AND Admin approves
  if (!isStudentJoinLink && (!userAccess.authReady || userAccess.profileLoading)) {
    return (
      <div className="min-h-screen w-full bg-[#182810] flex flex-col items-center justify-center p-6 text-white">
        <div className="bg-white rounded-2xl p-2 shadow-xl mb-4">
          <img
            src="/smartclass-kh-logo.png"
            alt="SmartClass KH"
            width={64}
            height={64}
            referrerPolicy="no-referrer"
            className="object-contain rounded-xl"
          />
        </div>
        <h1 className="font-display font-bold text-xl">SmartClass KH</h1>
        <p className="text-sm text-[#DCEFD0] mt-1">
          {settings.language === 'km'
            ? 'កំពុងពិនិត្យសិទ្ធិចូលប្រើកម្មវិធី...'
            : 'Checking account access...'}
        </p>
      </div>
    );
  }

  if (!isStudentJoinLink && !userAccess.isApproved) {
    return (
      <div className="min-h-screen w-full bg-[#182810]">
        <WelcomeOnboardingModal
          open
          language={settings.language}
          authReady={userAccess.authReady}
          user={userAccess.user}
          profile={userAccess.profile}
          profileLoading={userAccess.profileLoading}
          authBusy={userAccess.authBusy}
          accessError={userAccess.accessError}
          isAdmin={userAccess.isAdmin}
          isApproved={userAccess.isApproved}
          isPro={userAccess.isPro}
          isRejected={userAccess.isRejected}
          billingConfig={userAccess.billingConfig}
          onSignIn={userAccess.signInWithGoogle}
          onSignOut={userAccess.signOutUser}
          onUpdateOwnProfile={userAccess.updateOwnProfile}
          onSubmitPlan={userAccess.submitPlanRequest}
          onComplete={() => {
            if (!userAccess.isApproved) return;
            setWelcomeOpen(false);
            setWelcomeReopened(false);
            try {
              localStorage.setItem('pw_welcome_completed_v1', '1');
            } catch {
              // ignore
            }
          }}
          onNotify={showToast}
        />
        {toastMessage && (
          <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[90] bg-[#1E201D] text-white text-sm font-semibold px-4 py-2.5 rounded shadow-lg">
            {toastMessage}
          </div>
        )}
        <OfflineIndicator language={settings.language} />
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#E2E6DE] text-[#181C16]">
      <TopBar
        activeTool={activeTool}
        language={settings.language}
        isMuted={settings.soundPreset === 'mute' || settings.soundVolume === 0}
        isFullscreen={isFullscreen}
        isPanelOpen={isPanelOpen}
        activeModal={activeModal}
        onSelectTool={handleSelectTool}
        onOpenModal={setActiveModal}
        onToggleLanguage={() =>
          setSettings((s) => ({ ...s, language: s.language === 'en' ? 'km' : 'en' }))
        }
        onToggleMute={() =>
          setSettings((s) => ({
            ...s,
            soundPreset: s.soundPreset === 'mute' ? 'classic' : 'mute',
          }))
        }
        onToggleFullscreen={handleToggleFullscreen}
        onTogglePanel={() => setIsPanelOpen((v) => !v)}
        onDownloadOfflineHtml={handleDownloadOfflineHtml}
        canDownloadHtml={userAccess.isAdmin}
        onOpenAccess={() => setAccessModalOpen(true)}
        onOpenGuide={() => setGuideModalOpen(true)}
        onOpenWelcome={() => {
          setWelcomeReopened(true);
          setWelcomeOpen(true);
        }}
        accessState={accessState}
        pendingApprovalsCount={userAccess.pendingCount}
      />

      {/* Live Admin alert banner when new users are waiting for approval */}
      {userAccess.isAdmin && userAccess.pendingCount > 0 && (() => {
        const latestPending = userAccess.pendingUsers[0];
        const isKm = settings.language === 'km';
        return (
          <div className="bg-amber-50 border-b border-amber-300 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-full bg-amber-400 text-[#181C16] flex items-center justify-center shrink-0">
                <BellRing className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-amber-950 truncate">
                  {isKm
                    ? `អ្នកប្រើថ្មី ${userAccess.pendingCount} នាក់ កំពុងរង់ចាំ Approve!`
                    : `${userAccess.pendingCount} user(s) waiting for approval!`}
                </div>
                {latestPending && (
                  <div className="text-xs text-amber-900/90 truncate">
                    {latestPending.displayName} ({latestPending.email})
                    {latestPending.school ? ` • ${latestPending.school}` : ''}
                  </div>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {userAccess.notificationPermission !== 'granted' &&
                userAccess.notificationPermission !== 'unsupported' && (
                  <button
                    type="button"
                    onClick={() => {
                      void userAccess.enableBrowserNotifications();
                    }}
                    className="px-2.5 py-1.5 rounded bg-white hover:bg-amber-100 border border-amber-400 text-amber-950 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <BellRing className="w-3.5 h-3.5" />
                    <span>{isKm ? 'បើកដំណឹង' : 'Enable Alerts'}</span>
                  </button>
                )}
              {latestPending && (
                <button
                  type="button"
                  onClick={() => {
                    void userAccess.adminUpdateUser(latestPending.uid, {
                      status: 'approved',
                      ...(latestPending.paymentStatus === 'submitted' ||
                      latestPending.requestedPlan === 'pro'
                        ? {
                            plan: 'pro',
                            paymentStatus: 'verified',
                            durationMonths: userAccess.billingConfig.durationMonths,
                            maxDevices: 5,
                          }
                        : { plan: 'free' }),
                    });
                  }}
                  className="px-3 py-1.5 rounded bg-[#245308] hover:bg-[#1B3F06] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  {latestPending.paymentStatus === 'submitted' ||
                  latestPending.requestedPlan === 'pro' ? (
                    <Crown className="w-3.5 h-3.5 text-amber-300" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {latestPending.paymentStatus === 'submitted' ||
                    latestPending.requestedPlan === 'pro'
                      ? isKm
                        ? `Approve Pro ($${userAccess.billingConfig.priceUsd})`
                        : 'Approve Pro'
                      : isKm
                        ? 'Approve Free'
                        : 'Quick Approve'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setAccessModalOpen(true)}
                className="px-3 py-1.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
              >
                {isKm ? 'មើលទាំងអស់' : 'Review All'}
              </button>
            </div>
          </div>
        );
      })()}

      {/* Sub-header olive band matching screenshot */}
      <section className="bg-[#B9C4B0] border-b border-[#A6B29C]">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-start justify-between gap-1 sm:gap-4 sm:pr-4">
          <div>
            {/* Top-left dark forest brand indicator tag */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-block bg-[#2B5B0B] text-white text-xs font-semibold px-3 py-1">
                {settings.language === 'km' ? 'ថ្នាក់រៀនឆ្លាត • SmartClass KH' : 'SmartClass KH'}
              </div>
              {userAccess.isApproved && !userAccess.isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    if (!userAccess.isPro) setUpgradeModal({ open: true });
                  }}
                  className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                    userAccess.isPro
                      ? 'bg-amber-200 text-amber-950 border-amber-400'
                      : 'bg-white text-[#245308] border-[#245308]/30 hover:bg-amber-50 hover:border-amber-500 cursor-pointer'
                  }`}
                >
                  {userAccess.isPro ? (
                    <>
                      <Crown className="w-3 h-3 text-amber-700" />
                      <span>
                        {settings.language === 'km'
                          ? `PRO • ប្រើបានគ្រប់កម្មវិធី`
                          : 'PRO • All Tools'}
                      </span>
                    </>
                  ) : (
                    <>
                      <Crown className="w-3 h-3 text-amber-600" />
                      <span>
                        {settings.language === 'km'
                          ? `FREE (7 កម្មវិធី) • ដំឡើង Pro $${userAccess.billingConfig.priceUsd}/ឆ្នាំ`
                          : `FREE (7 Tools) • Upgrade $${userAccess.billingConfig.priceUsd}/yr`}
                      </span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Active Tool Heading (click pencil to customize) */}
            <div className="px-4 py-2.5 flex items-center gap-2.5">
              {editingTitle ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setEditingTitle(false);
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    autoFocus
                    value={displayedTitle}
                    onChange={(e) => setTitle(e.target.value)}
                    onBlur={() => setEditingTitle(false)}
                    className="font-display font-semibold text-2xl sm:text-3xl text-[#181C16] bg-white/90 px-2.5 py-0.5 rounded border border-[#245308] focus:outline-none max-w-xs sm:max-w-md"
                  />
                  <button
                    type="submit"
                    className="p-1.5 bg-[#245308] text-white rounded cursor-pointer"
                    aria-label="Save title"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingTitle(true)}
                  className="group flex items-center gap-2 text-left cursor-pointer"
                  title={settings.language === 'km' ? 'ចុចដើម្បីកែឈ្មោះ' : 'Click to edit title'}
                >
                  <h1 className="font-display font-semibold text-2xl sm:text-3xl tracking-tight text-[#1A1E17]">
                    {displayedTitle}
                  </h1>
                  <Pencil className="w-4 h-4 text-[#3F4A37] opacity-0 group-hover:opacity-100 transition-opacity" />
                </button>
              )}
            </div>
          </div>

          {/* Right side clean metadata, Mode quick toggles & panel toggle */}
          <div className="sm:self-center flex flex-nowrap sm:flex-wrap items-center gap-1.5 sm:gap-2.5 overflow-x-auto pw-no-scrollbar w-full sm:w-auto px-3 sm:px-0 pb-2.5 pt-1 sm:py-2 sm:pl-0">
            <div className="hidden md:flex items-center gap-2 text-xs font-medium text-[#343E2D] font-mono-num">
              <span>{activeEntryCount} active</span>
              {hiddenEntryCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{hiddenEntryCount} hidden</span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() =>
                handleSelectTool(activeTool === 'team' ? 'picker' : 'team')
              }
              className={`px-3 py-1.5 text-xs font-semibold rounded flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0 border ${
                activeTool === 'team'
                  ? 'bg-[#245308] text-white border-[#245308]'
                  : 'bg-[#F7B917] hover:bg-[#eab015] text-[#181C16] border-[#D99F0E]'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>
                {activeTool === 'team'
                  ? settings.language === 'km'
                    ? 'ត្រឡប់ទៅកង់ធម្មតា'
                    : 'Standard Wheel'
                  : settings.language === 'km'
                    ? 'ចែកក្រុម'
                    : 'Divide Teams'}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                handleSelectTool(activeTool === 'fishing' ? 'picker' : 'fishing')
              }
              className={`px-3 py-1.5 text-xs font-semibold rounded flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0 border ${
                activeTool === 'fishing'
                  ? 'bg-[#0E4D64] text-white border-[#0E4D64]'
                  : 'bg-[#DCEEF4] hover:bg-[#CBE5EE] text-[#0E4D64] border-[#8FB9C8]'
              }`}
            >
              <Fish className="w-3.5 h-3.5" />
              <span>
                {activeTool === 'fishing'
                  ? settings.language === 'km'
                    ? 'ត្រឡប់ទៅកង់ធម្មតា'
                    : 'Standard Wheel'
                  : settings.language === 'km'
                    ? 'ស្ទូចត្រី'
                    : 'Fishing'}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                handleSelectTool(activeTool === 'reading' ? 'picker' : 'reading')
              }
              className={`px-3 py-1.5 text-xs font-semibold rounded flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0 border ${
                activeTool === 'reading'
                  ? 'bg-[#6D28D9] text-white border-[#6D28D9]'
                  : 'bg-[#F3EEFE] hover:bg-[#E7DDFD] text-[#5B21B6] border-[#C4B5FD]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>
                {activeTool === 'reading'
                  ? settings.language === 'km'
                    ? 'ត្រឡប់ទៅកង់ធម្មតា'
                    : 'Standard Wheel'
                  : settings.language === 'km'
                    ? 'អានតាមពណ៌'
                    : 'Color Reading'}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                handleSelectTool(activeTool === 'timer' ? 'picker' : 'timer')
              }
              className={`px-3 py-1.5 text-xs font-semibold rounded flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0 border ${
                activeTool === 'timer'
                  ? 'bg-[#B45309] text-white border-[#B45309]'
                  : 'bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] border-[#F59E0B]'
              }`}
            >
              <Timer className="w-3.5 h-3.5" />
              <span>
                {activeTool === 'timer'
                  ? settings.language === 'km'
                    ? 'ត្រឡប់ទៅកង់ធម្មតា'
                    : 'Standard Wheel'
                  : settings.language === 'km'
                    ? 'នាឡិកា'
                    : 'Stopwatch'}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                handleSelectTool(activeTool === 'menti' ? 'picker' : 'menti')
              }
              className={`px-3 py-1.5 text-xs font-semibold rounded flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0 border ${
                activeTool === 'menti'
                  ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                  : 'bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] border-[#93C5FD]'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>
                {activeTool === 'menti'
                  ? settings.language === 'km'
                    ? 'ត្រឡប់ទៅកង់ធម្មតា'
                    : 'Standard Wheel'
                  : settings.language === 'km'
                    ? 'ស្ទង់មតិ Menti'
                    : 'Menti Poll'}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                handleSelectTool(activeTool === 'kahoot' ? 'picker' : 'kahoot')
              }
              className={`px-3 py-1.5 text-xs font-semibold rounded flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0 border ${
                activeTool === 'kahoot'
                  ? 'bg-[#46178F] text-white border-[#46178F]'
                  : 'bg-[#F5F0FF] hover:bg-[#EAE0FF] text-[#46178F] border-[#C9B3EC]'
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>
                {activeTool === 'kahoot'
                  ? settings.language === 'km'
                    ? 'ត្រឡប់ទៅកង់ធម្មតា'
                    : 'Standard Wheel'
                  : 'Kahoot!'}
              </span>
              {!userAccess.isPro && activeTool !== 'kahoot' && (
                <Crown className="w-3 h-3 text-amber-600 shrink-0" />
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                handleSelectTool(activeTool === 'forms' ? 'picker' : 'forms')
              }
              className={`px-3 py-1.5 text-xs font-semibold rounded flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0 border ${
                activeTool === 'forms'
                  ? 'bg-[#1F6E0A] text-white border-[#1F6E0A]'
                  : 'bg-[#EBF2E8] hover:bg-[#DCE8D8] text-[#1F6E0A] border-[#A7C79E]'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>
                {activeTool === 'forms'
                  ? settings.language === 'km'
                    ? 'ត្រឡប់ទៅកង់ធម្មតា'
                    : 'Standard Wheel'
                  : settings.language === 'km'
                    ? 'Google Form'
                    : 'Google Form'}
              </span>
              {!userAccess.isPro && activeTool !== 'forms' && (
                <Crown className="w-3 h-3 text-amber-600 shrink-0" />
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                handleSelectTool(activeTool === 'cards' ? 'picker' : 'cards')
              }
              className={`px-3 py-1.5 text-xs font-semibold rounded flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0 border ${
                activeTool === 'cards'
                  ? 'bg-[#2563EB] text-white border-[#2563EB]'
                  : 'bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] border-[#93C5FD]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>
                {activeTool === 'cards'
                  ? settings.language === 'km'
                    ? 'ត្រឡប់ទៅកង់ធម្មតា'
                    : 'Standard Wheel'
                  : settings.language === 'km'
                    ? 'បើកសន្លឹកបៀរ'
                    : 'Card Flip'}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                handleSelectTool(activeTool === 'wayground' ? 'picker' : 'wayground')
              }
              className={`px-3 py-1.5 text-xs font-semibold rounded flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0 border ${
                activeTool === 'wayground'
                  ? 'bg-[#361329] text-[#F4F1DF] border-[#361329]'
                  : 'bg-[#FFF0F8] hover:bg-[#FFE0F1] text-[#C80F78] border-[#F5C6E0]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {activeTool === 'wayground'
                  ? settings.language === 'km'
                    ? 'ត្រឡប់ទៅកង់ធម្មតា'
                    : 'Standard Wheel'
                  : 'Wayground'}
              </span>
              {!userAccess.isPro && activeTool !== 'wayground' && (
                <Crown className="w-3 h-3 text-amber-600 shrink-0" />
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                handleSelectTool(activeTool === 'baamboozle' ? 'picker' : 'baamboozle')
              }
              className={`px-3 py-1.5 text-xs font-semibold rounded flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0 border ${
                activeTool === 'baamboozle'
                  ? 'bg-[#7B4EFF] text-[#FFC800] border-[#7B4EFF]'
                  : 'bg-[#FFF8D6] hover:bg-[#FFEEA8] text-[#5B21B6] border-[#F0C946]'
              }`}
            >
              <Grid3x3 className="w-3.5 h-3.5" />
              <span>
                {activeTool === 'baamboozle'
                  ? settings.language === 'km'
                    ? 'ត្រឡប់ទៅកង់ធម្មតា'
                    : 'Standard Wheel'
                  : 'Baamboozle'}
              </span>
              {!userAccess.isPro && activeTool !== 'baamboozle' && (
                <Crown className="w-3 h-3 text-amber-600 shrink-0" />
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                handleSelectTool(activeTool === 'swim' ? 'picker' : 'swim')
              }
              className={`px-3 py-1.5 text-xs font-semibold rounded flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0 border ${
                activeTool === 'swim'
                  ? 'bg-[#0284C7] text-white border-[#0284C7]'
                  : 'bg-[#E0F2FE] hover:bg-[#BAE6FD] text-[#0369A1] border-[#7DD3FC]'
              }`}
            >
              <Waves className="w-3.5 h-3.5" />
              <span>
                {activeTool === 'swim'
                  ? settings.language === 'km'
                    ? 'ត្រឡប់ទៅកង់ធម្មតា'
                    : 'Standard Wheel'
                  : settings.language === 'km'
                    ? 'ហែលទឹកប្រណាំង'
                    : 'Swim Race'}
              </span>
              {!userAccess.isPro && activeTool !== 'swim' && (
                <Crown className="w-3 h-3 text-amber-600 shrink-0" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsPanelOpen((v) => !v)}
              className="px-3 py-1.5 text-xs font-semibold bg-white/85 hover:bg-white text-[#1E231B] border border-[#96A38C] rounded flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-0"
            >
              {isPanelOpen ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>{settings.language === 'km' ? 'លាក់បញ្ជី' : 'Hide Inputs'}</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>{settings.language === 'km' ? 'បង្ហាញបញ្ជី' : 'Show Inputs'}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Front-page collapsible Quick Usage Guide for the active tool */}
        <div className="border-t border-[#A6B29C]/70 bg-[#EFF4EA]/95 px-4 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#245308]">
                <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {settings.language === 'km'
                    ? `របៀបប្រើ៖ ${activeToolGuide.titleKm}`
                    : `How to use: ${activeToolGuide.titleEn}`}
                </span>
              </span>
              <span
                className={`inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                  activeToolGuide.mode === 'offline'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : activeToolGuide.mode === 'hybrid'
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-blue-50 text-blue-700 border-blue-200'
                }`}
              >
                {activeToolGuide.mode === 'offline' ? (
                  <WifiOff className="w-2.5 h-2.5" />
                ) : (
                  <Wifi className="w-2.5 h-2.5" />
                )}
                <span>
                  {activeToolGuide.mode === 'offline'
                    ? 'Offline'
                    : activeToolGuide.mode === 'hybrid'
                      ? 'Offline + Online Link'
                      : 'Online'}
                </span>
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setGuideModalOpen(true)}
                className="px-2.5 py-1 rounded bg-[#245308] hover:bg-[#1B3F06] text-white text-[11px] font-bold cursor-pointer transition-colors"
              >
                {settings.language === 'km' ? 'មើលការណែនាំទាំងអស់' : 'All Tools Guide'}
              </button>
              <button
                type="button"
                onClick={toggleGuideStrip}
                className="px-2 py-1 rounded border border-[#B9C4B0] bg-white hover:bg-[#F6F9F3] text-[#2B3326] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                aria-expanded={showGuideStrip}
              >
                {showGuideStrip ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    <span>{settings.language === 'km' ? 'បង្រួម' : 'Hide'}</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>{settings.language === 'km' ? 'បង្ហាញ' : 'Show'}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {showGuideStrip && (
            <div className="mt-2 grid grid-cols-1 md:grid-cols-3 gap-2">
              {(settings.language === 'km'
                ? activeToolGuide.stepsKm
                : activeToolGuide.stepsEn
              ).map((step, idx) => (
                <div
                  key={idx}
                  className="bg-white border border-[#D4DCD0] rounded px-2.5 py-1.5 text-xs text-[#252E20] flex items-start gap-2 leading-snug"
                >
                  <span className="w-4 h-4 rounded-full bg-[#245308] text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <span>{step}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Main Split Stage */}
      <main className="relative flex-1 flex flex-col lg:flex-row min-h-0 pb-[calc(64px+env(safe-area-inset-bottom))] lg:pb-0">
        {/* Confetti overlay canvas */}
        <canvas
          ref={confettiCanvasRef}
          className="pointer-events-none fixed inset-0 w-full h-full z-40"
        />

        {/* Wheel / Fishing Pond / Color Reading / Stopwatch / Menti Stage */}
        <div
          className={`flex-1 flex ${
            activeTool === 'team'
              ? 'flex-col xl:flex-row items-center xl:items-start justify-center gap-5 p-3 sm:p-5'
              : activeTool === 'wayground' || activeTool === 'baamboozle'
                ? 'items-stretch justify-start p-0 overflow-y-auto'
                : activeTool === 'reading' || activeTool === 'timer' || activeTool === 'menti' || activeTool === 'kahoot' || activeTool === 'forms' || activeTool === 'cards' || activeTool === 'swim'
                  ? 'items-start justify-center p-3 sm:p-5 overflow-y-auto'
                  : 'items-center justify-center p-2 sm:p-4'
          } min-h-[320px] sm:min-h-[400px]`}
        >
          {activeTool === 'fishing' ? (
            <FishingPond
              entries={entries}
              colors={activeColors}
              settings={settings}
              castTrigger={fishingCastTrigger}
              autoFish={autoFishActive}
              hideCaught={hideCaughtFish}
              spotlight={fishingSpotlight}
              onCastStart={() => setIsSpinning(true)}
              onCatchEnd={handleFishingCatchEnd}
              onToggleAutoFish={handleToggleAutoFish}
              onToggleHideCaught={() => setHideCaughtFish((v) => !v)}
              onReleaseAll={handleReleaseAllFish}
            />
          ) : activeTool === 'reading' ? (
            <ColorReader
              entries={entries}
              settings={settings}
              onNotify={showToast}
            />
          ) : activeTool === 'timer' ? (
            <StopwatchTimer
              settings={settings}
              onNotify={showToast}
              onTimerFinished={() => {
                if (settings.confetti) {
                  launchConfetti(confettiCanvasRef.current);
                }
              }}
            />
          ) : activeTool === 'menti' ? (
            <MentiPoll
              settings={settings}
              initialJoinCode={initialPollCode}
              onNotify={showToast}
            />
          ) : activeTool === 'kahoot' ? (
            <KahootStudio
              settings={settings}
              initialPin={initialKahootPin}
              onNotify={showToast}
            />
          ) : activeTool === 'forms' ? (
            <GoogleFormBuilder
              settings={settings}
              initialFormCode={initialFormCode}
              onNotify={showToast}
            />
          ) : activeTool === 'cards' ? (
            <CardFlipGame
              entries={entries}
              settings={settings}
              onHideEntry={(id) =>
                setEntries((prev) =>
                  prev.map((item) =>
                    item.id === id ? { ...item, hidden: true } : item
                  )
                )
              }
              onAllMatched={() => {
                if (settings.confetti) {
                  launchConfetti(confettiCanvasRef.current);
                }
              }}
              onNotify={showToast}
            />
          ) : activeTool === 'wayground' ? (
            <WaygroundStudio
              settings={settings}
              initialCode={initialWaygroundCode}
              onNotify={showToast}
              canShareLinks={userAccess.isApproved}
              onRequestAccess={() => setAccessModalOpen(true)}
              onLogSharedLink={userAccess.logSharedLink}
            />
          ) : activeTool === 'baamboozle' ? (
            <BaamboozleStudio
              settings={settings}
              initialCode={initialBaamboozleCode}
              onVictory={() => {
                if (settings.confetti) launchConfetti(confettiCanvasRef.current);
              }}
              onNotify={showToast}
              canShareLinks={userAccess.isApproved}
              onRequestAccess={() => setAccessModalOpen(true)}
              onLogSharedLink={userAccess.logSharedLink}
            />
          ) : activeTool === 'swim' ? (
            <SwimRaceGame
              entries={entries}
              settings={settings}
              onHideEntry={(id) =>
                setEntries((prev) =>
                  prev.map((item) => (item.id === id ? { ...item, hidden: true } : item))
                )
              }
              onVictory={() => {
                if (settings.confetti) launchConfetti(confettiCanvasRef.current);
              }}
              onNotify={showToast}
            />
          ) : (
            <div className={activeTool === 'team' ? 'w-full xl:w-[48%] flex justify-center' : 'w-full flex justify-center'}>
              <WheelCanvas
                entries={entries}
                colors={activeColors}
                settings={settings}
                isSpinning={isSpinning}
                onSpinStart={() => {
                  setIsSpinning(true);
                  if (activeTool === 'team') {
                    setAutoSpinActive(true);
                    autoSpinActiveRef.current = true;
                  }
                }}
                onSpinEnd={handleSpinEnd}
                spinTrigger={spinTrigger}
                spinDurationOverride={
                  activeTool === 'team'
                    ? PACE_CONFIG[autoSpinPace].spinSec
                    : undefined
                }
                useAssignChime={activeTool === 'team'}
                spotlight={activeTool === 'team' ? teamSpotlight : null}
                onCanvasReady={(el) => {
                  wheelCanvasElRef.current = el;
                }}
              />
            </div>
          )}

          {activeTool === 'team' && (
            <div className="w-full xl:w-[52%] self-stretch flex items-start">
              <TeamBoard
                title={title}
                language={settings.language}
                colors={activeColors}
                teams={teams}
                nextTeamIndex={nextTeamIndex}
                lastAssignedTeamIndex={lastAssignedTeamIndex}
                lastAssignedMemberId={lastAssignedMemberId}
                splitMode={splitMode}
                teamCount={teamCount}
                teamSize={teamSize}
                totalActivePool={activeEntryCount}
                totalEntries={entries.length}
                autoSpinActive={autoSpinActive}
                isSpinning={isSpinning}
                isRecordingVideo={isRecordingVideo}
                videoSupported={TeamVideoRecorder.isSupported()}
                autoSpinPace={autoSpinPace}
                onChangeSplitMode={setSplitMode}
                onChangeTeamCount={setTeamCount}
                onChangeTeamSize={setTeamSize}
                onChangeAutoSpinPace={setAutoSpinPace}
                onRenameTeam={(teamId, newName) =>
                  setTeams((prev) =>
                    prev.map((t) => (t.id === teamId ? { ...t, name: newName } : t))
                  )
                }
                onStartAutoSpin={handleStartAutoSpin}
                onStartRecordVideo={handleStartRecordVideo}
                onStopAutoSpin={handleStopAutoSpin}
                onInstantSplit={handleInstantSplit}
                onResetTeams={handleResetTeams}
                onNotify={showToast}
              />
            </div>
          )}
        </div>

        {/* Collapsible Right Inputs & Results Panel (Slide-up Bottom Sheet on Mobile/Tablet, Docked Sidebar on Desktop) */}
        {isPanelOpen && (
          <>
            <div
              className="fixed inset-0 z-40 bg-black/45 lg:hidden"
              onClick={() => setIsPanelOpen(false)}
              aria-hidden="true"
            />
            <div className="fixed inset-x-0 bottom-0 z-50 h-[82dvh] rounded-t-3xl overflow-hidden bg-white shadow-2xl border-t border-[#C6D1BD] flex flex-col lg:static lg:z-auto lg:rounded-none lg:shadow-none lg:border-t-0 lg:w-[360px] xl:w-[390px] lg:shrink-0 lg:h-[calc(100vh-124px)] lg:sticky lg:top-0 pb-safe lg:pb-0">
              <div className="lg:hidden px-4 pt-2 pb-1.5 bg-white border-b border-[#E5EAE0] flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-1 rounded-full bg-[#CBD3C4]" aria-hidden="true" />
                  <span className="font-display font-bold text-sm text-[#181C16]">
                    {settings.language === 'km' ? 'បញ្ជីឈ្មោះ & លទ្ធផល' : 'Inputs & Results'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsPanelOpen(false)}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full hover:bg-[#F3F6F0] text-[#343E2D] cursor-pointer"
                  aria-label="Close panel"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-hidden">
                <SidePanel
                  activeTool={activeTool}
                  entries={entries}
                  results={results}
                  language={settings.language}
                  colors={activeColors}
                  flagQuizScore={flagQuizScore}
                  onChangeEntries={setEntries}
                  onClearResults={() => setResults([])}
                  onResetDefaultTool={() => {
                    const preset = getDefaultWheelForTool(
                      activeTool === 'team' ? 'picker' : activeTool
                    );
                    setTitle('');
                    setEntries(preset.entries);
                    if (activeTool === 'team') handleResetTeams();
                    if (activeTool === 'fishing') {
                      clearAutoFishTimer();
                      setAutoFishActive(false);
                      autoFishActiveRef.current = false;
                      setFishingCatchCount(0);
                      fishingCatchCountRef.current = 0;
                      setFishingSpotlight(null);
                    }
                  }}
                />
              </div>
            </div>
          </>
        )}
      </main>

      {/* Mobile & Tablet Fixed Thumb-Zone Bottom Navigation Bar */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-30 lg:hidden bg-white/95 backdrop-blur-md border-t border-[#D4DCD0] pb-safe shadow-[0_-2px_10px_rgba(24,28,22,0.06)]"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-4 h-14">
          <button
            type="button"
            onClick={() => setActiveModal('allTools')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer transition-colors ${
              activeModal === 'allTools'
                ? 'text-[#245308] bg-[#EEF5E7]'
                : 'text-[#4C5744] active:bg-[#F3F6F0]'
            }`}
          >
            <Grid3x3 className="w-5 h-5" />
            <span className="truncate max-w-full px-1">
              {settings.language === 'km' ? 'ឧបករណ៍' : 'Tools'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsPanelOpen((v) => !v)}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer transition-colors ${
              isPanelOpen
                ? 'text-[#245308] bg-[#EEF5E7]'
                : 'text-[#4C5744] active:bg-[#F3F6F0]'
            }`}
          >
            <List className="w-5 h-5" />
            <span className="truncate max-w-full px-1">
              {settings.language === 'km'
                ? `បញ្ជី (${activeEntryCount})`
                : `List (${activeEntryCount})`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveModal('share')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer transition-colors ${
              activeModal === 'share'
                ? 'text-[#245308] bg-[#EEF5E7]'
                : 'text-[#4C5744] active:bg-[#F3F6F0]'
            }`}
          >
            <Share2 className="w-5 h-5" />
            <span className="truncate max-w-full px-1">
              {settings.language === 'km' ? 'ចែករំលែក' : 'Share'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setAccessModalOpen(true)}
            className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer transition-colors ${
              accessModalOpen
                ? 'text-[#245308] bg-[#EEF5E7]'
                : 'text-[#4C5744] active:bg-[#F3F6F0]'
            }`}
          >
            <UserCheck className="w-5 h-5" />
            <span className="truncate max-w-full px-1">
              {settings.language === 'km'
                ? userAccess.isAdmin
                  ? 'Admin'
                  : 'គណនី'
                : userAccess.isAdmin
                  ? 'Admin'
                  : 'Account'}
            </span>
            {userAccess.isAdmin && userAccess.pendingCount > 0 && (
              <span className="absolute top-1.5 right-[22%] min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-white text-[9px] font-extrabold leading-4 text-center">
                {userAccess.pendingCount}
              </span>
            )}
          </button>
        </div>
      </nav>

      {/* Subtle feedback toast */}
      {toastMessage && (
        <div className="fixed bottom-20 lg:bottom-5 left-1/2 -translate-x-1/2 z-50 max-w-[calc(100vw-24px)] bg-[#1E201D] text-white text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-lg lg:rounded shadow-lg text-center">
          {toastMessage}
        </div>
      )}

      {/* Interactive Modals */}
      <WinnerModal
        winner={winner}
        activeTool={activeTool}
        language={settings.language}
        onClose={() => setWinner(null)}
        onHideWinner={(id) =>
          setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, hidden: true } : e)))
        }
        onRemoveWinner={(id) =>
          setEntries((prev) => prev.filter((e) => e.id !== id))
        }
        onSpinAgain={() =>
          activeTool === 'fishing'
            ? setFishingCastTrigger((n) => n + 1)
            : setSpinTrigger((n) => n + 1)
        }
        onFlagQuizAnswer={(ok) =>
          setFlagQuizScore((s) => ({
            correct: s.correct + (ok ? 1 : 0),
            total: s.total + 1,
          }))
        }
      />

      <SettingsModal
        open={activeModal === 'settings'}
        settings={settings}
        onChangeSettings={setSettings}
        onClose={() => setActiveModal('none')}
      />

      <FileModal
        open={activeModal === 'file'}
        title={title}
        activeTool={activeTool}
        entries={entries}
        savedWheels={savedWheels}
        onSaveCurrent={handleSaveCurrentWheel}
        onLoadWheel={(w) => {
          setActiveTool(w.toolId);
          setTitle(w.title);
          setEntries(w.entries);
        }}
        onDeleteSaved={(id) =>
          setSavedWheels((prev) => prev.filter((w) => w.id !== id))
        }
        onImportEntries={(importedTitle, importedEntries) => {
          setTitle(importedTitle);
          setEntries(importedEntries);
        }}
        onDownloadOfflineHtml={handleDownloadOfflineHtml}
        canDownloadHtml={userAccess.isAdmin}
        onClose={() => setActiveModal('none')}
      />

      <NewWheelModal
        open={activeModal === 'new'}
        onCreateBlank={() => {
          setActiveTool('picker');
          setTitle('New Wheel');
          setEntries(makeEntries(['Choice 1', 'Choice 2', 'Choice 3', 'Choice 4']));
        }}
        onLoadClass11D={() => {
          setActiveTool('picker');
          setTitle('');
          setEntries(makeEntries(CLASS_11D_NAMES));
        }}
        onSelectTool={handleSelectTool}
        onClose={() => setActiveModal('none')}
      />

      <ShareModal
        open={activeModal === 'share'}
        title={displayedTitle}
        activeTool={activeTool}
        entries={entries}
        onClose={() => setActiveModal('none')}
      />

      <AllToolsModal
        open={activeModal === 'allTools'}
        activeTool={activeTool}
        language={settings.language}
        onSelectTool={handleSelectTool}
        onClose={() => setActiveModal('none')}
      />

      <AdminAccessModal
        open={accessModalOpen}
        language={settings.language}
        user={userAccess.user}
        profile={userAccess.profile}
        profileLoading={userAccess.profileLoading}
        authBusy={userAccess.authBusy}
        accessError={userAccess.accessError}
        isAdmin={userAccess.isAdmin}
        isApproved={userAccess.isApproved}
        isPro={userAccess.isPro}
        billingConfig={userAccess.billingConfig}
        isPending={userAccess.isPending}
        isRejected={userAccess.isRejected}
        allUsers={userAccess.allUsers}
        sharedLinks={userAccess.sharedLinks}
        onClose={() => setAccessModalOpen(false)}
        onSignIn={userAccess.signInWithGoogle}
        onSignOut={userAccess.signOutUser}
        onUpdateOwnProfile={userAccess.updateOwnProfile}
        onAdminUpdateUser={userAccess.adminUpdateUser}
        onAdminSaveBillingConfig={userAccess.adminSaveBillingConfig}
        onOpenUpgradePro={() => setUpgradeModal({ open: true })}
        onAdminDeleteUser={userAccess.adminDeleteUser}
        onLogSharedLink={userAccess.logSharedLink}
        onToggleSharedLinkActive={userAccess.toggleSharedLinkActive}
        onDeleteSharedLink={userAccess.deleteSharedLink}
        notificationPermission={userAccess.notificationPermission}
        onEnableBrowserNotifications={userAccess.enableBrowserNotifications}
        onNotify={showToast}
      />

      <UserGuideModal
        open={guideModalOpen}
        language={settings.language}
        onClose={() => setGuideModalOpen(false)}
        onSelectTool={handleSelectTool}
        onOpenAccess={() => setAccessModalOpen(true)}
      />

      <WelcomeOnboardingModal
        open={shouldShowOnboarding}
        language={settings.language}
        authReady={userAccess.authReady}
        user={userAccess.user}
        profile={userAccess.profile}
        profileLoading={userAccess.profileLoading}
        authBusy={userAccess.authBusy}
        accessError={userAccess.accessError}
        isAdmin={userAccess.isAdmin}
        isApproved={userAccess.isApproved}
        isPro={userAccess.isPro}
        isRejected={userAccess.isRejected}
        billingConfig={userAccess.billingConfig}
        reopenedByUser={welcomeReopened}
        onSignIn={userAccess.signInWithGoogle}
        onSignOut={userAccess.signOutUser}
        onUpdateOwnProfile={userAccess.updateOwnProfile}
        onSubmitPlan={userAccess.submitPlanRequest}
        onComplete={() => {
          if (!userAccess.isApproved) return;
          setWelcomeOpen(false);
          setWelcomeReopened(false);
          try {
            localStorage.setItem('pw_welcome_completed_v1', '1');
          } catch {
            // ignore
          }
        }}
        onNotify={showToast}
      />

      <UpgradeProModal
        open={upgradeModal.open}
        language={settings.language}
        lockedToolName={upgradeModal.toolName}
        billingConfig={userAccess.billingConfig}
        userEmail={userAccess.user?.email || ''}
        userName={userAccess.profile?.displayName || userAccess.user?.displayName || ''}
        userSchool={userAccess.profile?.school}
        userNote={userAccess.profile?.note}
        initialPaymentRef={userAccess.profile?.paymentRef}
        paymentAlreadySubmitted={userAccess.profile?.paymentStatus === 'submitted'}
        isPro={userAccess.isPro}
        onClose={() => setUpgradeModal({ open: false })}
        onSubmitPlan={(input) =>
          userAccess.submitPlanRequest({
            requestedPlan: input.requestedPlan,
            paymentRef: input.paymentRef,
            receiptDataUrl: input.receiptDataUrl,
          })
        }
        onNotify={showToast}
      />

      <OfflineIndicator language={settings.language} />
    </div>
  );
}
