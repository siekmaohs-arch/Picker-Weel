import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Gift,
  Globe,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  Minus,
  Monitor,
  Pencil,
  Play,
  Plus,
  QrCode,
  Repeat,
  RotateCcw,
  Search,
  Share2,
  Sigma,
  Trash2,
  Trophy,
  Upload,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { WheelSettings } from '../types/wheel';
import {
  BAAMBOOZLE_CATEGORIES,
  BAAMBOOZLE_TILE_COLORS,
  BaamboozleCategory,
  BaamboozleGame,
  BaamboozleMode,
  BaamboozleQuestion,
  BaamboozleTeam,
  POWER_UP_DECK,
  PowerUpDefinition,
  STARTER_BAAMBOOZLE_GAMES,
  createBaamboozleId,
  decodeBaamboozleHash,
  encodeBaamboozleHash,
  generateBaamboozleCode,
} from '../data/baamboozleData';
import { FeatureMascot, StarburstBadge, TileSticker } from './baamboozle/BaamboozleArtwork';
import { MathText } from './forms/MathText';
import { MathTypeModal } from './forms/MathTypeModal';
import { playAssignChime, playTickSound, playWinFanfare } from '../utils/audio';
import dogMascotImg from '../assets/images/baamboozle_dog_mascot_1798272717660.jpg';
import rainbowCloudImg from '../assets/images/baamboozle_rainbow_cloud_1798272720402.jpg';

interface BaamboozleStudioProps {
  settings: WheelSettings;
  initialCode?: string | null;
  standalone?: boolean;
  onVictory?: () => void;
  onNotify: (msg: string) => void;
  canShareLinks?: boolean;
  onRequestAccess?: () => void;
  onLogSharedLink?: (input: {
    title: string;
    tool: 'baamboozle';
    code: string;
    url: string;
  }) => void;
}

type BzView = 'home' | 'games' | 'create' | 'play' | 'study';

interface BoardTile {
  number: number;
  color: string;
  stickerIndex: number;
  revealed: boolean;
  kind: 'question' | 'powerup';
  question?: BaamboozleQuestion;
  powerUp?: PowerUpDefinition;
}

const STORAGE_GAMES_KEY = 'pw_baamboozle_games_v1';
const STORAGE_PUBLIC_URL_KEY = 'pw_menti_public_url_v1';
const OFFICIAL_BAAMBOOZLE_GAMES_URL = 'https://www.baamboozle.com/games';
const MAX_BAAMBOOZLE_TEAMS = 12;
const TEAM_BADGE_COLORS = [
  '#EF4444',
  '#1D7BE8',
  '#08C48C',
  '#F59E0B',
  '#7B4EFF',
  '#EC4899',
  '#0694A2',
  '#F97316',
  '#6366F1',
  '#84CC16',
  '#14B8A6',
  '#E11D48',
];

interface SearchTopicPreset {
  id: string;
  query: string;
  labelKm: string;
  labelEn: string;
  category: BaamboozleCategory | 'all';
  synonyms: string[];
}

const SEARCH_TOPIC_PRESETS: SearchTopicPreset[] = [
  {
    id: 'topic-math',
    query: 'Math',
    labelKm: 'គណិតវិទ្យា (MathType)',
    labelEn: 'Math & MathType',
    category: 'math',
    synonyms: ['math', 'mathtype', 'គណិត', 'ប្រភាគ', 'fraction', 'ស្វ័យគុណ', 'power', 'powers', 'វិជ្ជមាន', 'អវិជ្ជមាន', 'algebra', 'ពិជគណិត', 'លីមីត', 'limit', 'ដេរីវេ', 'derivative', 'integral', 'សមីការ', 'ស្វ៊ីត', 'ស្វ៊ីតនព្វន្ត', 'ស្វ៊ីតធរណីមាត្រ', 'sequence', 'arithmetic', 'geometric', 'ថ្នាក់ទី១១', '5038483', 'វិធីបូក', 'បូក', 'addition', '3998916', 'ការប្រាក់សមាសធាតុ', 'ផលបូកអនន្ត', '5038484', 'ចំនួនសនិទាន', 'ទម្រង់ស្តង់ដារ', 'វិទ្យាសាស្ត្រ', 'scientific notation', 'និទស្សន្ត', 'exponent', '2556242'],
  },
  {
    id: 'topic-geometry',
    query: 'Geometry',
    labelKm: 'ធរណីមាត្រ & ក្រឡាផ្ទៃ',
    labelEn: 'Geometry & Area',
    category: 'math',
    synonyms: ['geometry', 'ធរណីមាត្រ', 'ក្រឡាផ្ទៃ', 'ត្រីកោណ', 'pythagoras', 'ពីតាករ', 'area', 'perimeter', 'មុំ', 'បរិមាត្រ', 'ការេ', 'ចតុកោណកែង', 'រង្វង់', 'អង្កត់ផ្ចិត', '3891929', 'ចំណុច', 'បន្ទាត់', 'កន្លះបន្ទាត់', 'អង្កត់', '2011353'],
  },
  {
    id: 'topic-time',
    query: 'ពេលវេលា',
    labelKm: 'ពេលវេលា & ការអានម៉ោង',
    labelEn: 'Telling Time & Units',
    category: 'math',
    synonyms: ['time', 'clock', 'ពេលវេលា', 'ម៉ោង', 'នាទី', 'វិនាទី', 'នាឡិកា', 'ខ្នាតពេលវេលា', '3733716'],
  },
  {
    id: 'topic-physics',
    query: 'Physics',
    labelKm: 'រូបវិទ្យា (Physics)',
    labelEn: 'Science & Physics',
    category: 'science',
    synonyms: ['physics', 'science', 'រូបវិទ្យា', 'វិទ្យាសាស្ត្រ', 'newton', 'ញូតុន', 'ohm', 'អូម', 'light', 'ពន្លឺ', 'energy', 'ថាមពល', 'អគ្គិសនីស្តាទិច', 'គូឡុំ', 'ដែនអគ្គិសនី', 'coulomb', 'electric field', 'ev', '881260', 'រលក', 'wave', 'waves', 'រលកទទឹង', 'រលកបណ្តោយ', 'ជំហានរលក', 'ហ្វ្រេកង់', 'មេកានិច', 'អេឡិចត្រូម៉ាញេទិច', '881270', 'pv=nrt', 'កំបោររស់', 'cao', 'ល្បឿនប្រតិកម្ម', 'អ៊ុយរ៉ាញ៉ូម', '881300'],
  },
  {
    id: 'topic-chemistry',
    query: 'Chemistry',
    labelKm: 'គីមីវិទ្យា (Chemistry)',
    labelEn: 'Chemistry & Elements',
    category: 'science',
    synonyms: ['chemistry', 'គីមី', 'ធាតុគីមី', 'element', 'ph', 'acid', 'អាស៊ីត', 'បាស', 'base', 'អំបិល', 'salt', 'លំនឹងគីមី', 'equilibrium', 'le chatelier', 'poh', 'ka', 'h2o', 'nacl', 'oxygen', 'gold', '881280'],
  },
  {
    id: 'topic-biology',
    query: 'Biology',
    labelKm: 'ជីវវិទ្យា & រាងកាយ',
    labelEn: 'Biology & Human Body',
    category: 'science',
    synonyms: ['biology', 'ជីវវិទ្យា', 'រាងកាយ', 'heart', 'បេះដូង', 'dna', 'adn', 'arn', 'rna', 'gene', 'សែន', 'ក្រមសេនេទិច', 'codon', 'ប្រូតេអ៊ីន', 'cell', 'កោសិកា', 'plant', 'រុក្ខជាតិ', 'vitamin', 'microscope', 'មីក្រូទស្សន៍', 'អូគុយលែ', 'អុបសិចទីប', 'ភាវៈរស់', '5009127', 'រុក្ខជាតិមានផ្កា', 'រូបផ្គុំកោសិកា', 'រស្មីសំយោគ', 'ឫស', 'ស្លឹក', 'ផ្កា', 'photosynthesis', '881240', '881290'],
  },
  {
    id: 'topic-khmer-history',
    query: 'ប្រវត្តិសាស្ត្រ',
    labelKm: 'ប្រវត្តិសាស្ត្រ & អង្គរ',
    labelEn: 'Khmer History & Angkor',
    category: 'khmer',
    synonyms: ['history', 'ប្រវត្តិ', 'ប្រវត្តិសាស្ត្រ', 'angkor', 'អង្គរ', 'វប្បធម៌', 'កម្ពុជា', 'cambodia', 'ប្រាសាទ', 'ជ្វា', 'សែលេន្ទ្រ', 'រដ្ឋមន', 'អំបូរខ្មែរ', 'មីយ៉ាន់ម៉ា', 'ជ័យវរ្ម័នទី២', '1678945', 'ចតុមុខ', 'លង្វែក', 'ពញាយ៉ាត', 'ចន្ទរាជា', 'ស្តេចកន', '3002997'],
  },
  {
    id: 'topic-khmer-lang',
    query: 'ភាសាខ្មែរ',
    labelKm: 'ភាសាខ្មែរ & វេយ្យាករណ៍',
    labelEn: 'Khmer Grammar & Proverbs',
    category: 'khmer',
    synonyms: ['khmer', 'ភាសាខ្មែរ', 'វេយ្យាករណ៍', 'សុភាសិត', 'ព្យញ្ជនៈ', 'ស្រៈ', 'នាម', 'កិរិយាសព្ទ', 'ពន្យល់ពាក្យ', 'វចនានុក្រម', 'សិលាចារឹក', 'បេតិកភណ្ឌ', '4847281', 'គុណកិរិយា', 'ល្បះ', 'កាព្យ', 'ពាក្យចួន', 'រណ្ដំ', '881250'],
  },
  {
    id: 'topic-khmer-typing',
    query: 'Unicode',
    labelKm: 'វាយអក្សរខ្មែរ Unicode (NiDA)',
    labelEn: 'Khmer Unicode Typing (NiDA)',
    category: 'khmer',
    synonyms: ['unicode', 'nida', 'typing', 'keyboard', 'វាយអក្សរ', 'ក្ដារចុច', 'shift', 'alt', 'អង្គរវត្ត', 'កុំព្យូទ័រ', 'រចនាសម្ព័ន្ធ', '881224'],
  },
  {
    id: 'topic-ict',
    query: 'ICT',
    labelKm: 'ព័ត៌មានវិទ្យា (ICT / កុំព្យូទ័រ)',
    labelEn: 'ICT & Computer Basics',
    category: 'science',
    synonyms: ['ict', 'computer', 'កុំព្យូទ័រ', 'ព័ត៌មានវិទ្យា', 'hardware', 'software', 'monitor', 'cpu', 'ram', 'ssd', 'shortcut', 'ctrl', 'windows', 'word', 'excel'],
  },
  {
    id: 'topic-civics',
    query: 'សីលធម៌',
    labelKm: 'សីលធម៌ & ពលរដ្ឋ',
    labelEn: 'Civics & Etiquette',
    category: 'khmer',
    synonyms: ['civics', 'សីលធម៌', 'ពលរដ្ឋ', 'សុជីវធម៌', 'ចរាចរណ៍', 'បាវចនា', 'វិន័យ', 'ពលរដ្ឋល្អ', 'យុវជន', 'កាតព្វកិច្ច', 'បរិស្ថាន', '4150879', 'គំនិតច្នៃប្រឌិត', 'បង្កើតថ្មី', 'ទំនួលខុសត្រូវ', 'ការសម្រេចចិត្ត', 'សីលធម៌ថ្នាក់ទី១០', '1367136'],
  },
  {
    id: 'topic-english-grammar',
    query: 'Grammar',
    labelKm: 'English Grammar & Tenses',
    labelEn: 'English Grammar & Tenses',
    category: 'english',
    synonyms: ['english', 'អង់គ្លេស', 'grammar', 'tense', 'tenses', 'verb', 'past', 'present', 'future', 'វេយ្យាករណ៍អង់គ្លេស'],
  },
  {
    id: 'topic-english-speaking',
    query: 'Speaking',
    labelKm: 'English Speaking & Daily Life',
    labelEn: 'English Speaking & Vocab',
    category: 'english',
    synonyms: ['speaking', 'vocab', 'vocabulary', 'trivia', 'daily', 'fruits', 'greet', 'conversation', 'សន្ទនា'],
  },
  {
    id: 'topic-colors',
    query: 'Colors',
    labelKm: 'ពណ៌ & ការលាយពណ៌ (Colors)',
    labelEn: 'Colors & Mixing Colors',
    category: 'english',
    synonyms: ['color', 'colors', 'colour', 'colours', 'ពណ៌', 'លាយពណ៌', 'mixing', 'red', 'yellow', 'orange', 'green', 'blue', 'purple', '582317'],
  },
  {
    id: 'topic-numbers-shapes',
    query: 'Shapes',
    labelKm: 'លេខ 11-20 រូបរាង & ពណ៌',
    labelEn: 'Numbers 11-20, Shapes & Colors',
    category: 'english',
    synonyms: ['numbers', 'number', '11-20', '11 to 20', 'shapes', 'shape', 'circle', 'triangle', 'square', 'rectangle', 'star', 'heart', 'oval', 'diamond', 'pentagon', 'hexagon', 'លេខ', 'រូបរាង', 'រង្វង់', 'ត្រីកោណ', 'ការ៉េ', '398009'],
  },
  {
    id: 'topic-english-review',
    query: 'What colour',
    labelKm: "រំលឹកពាក្យ & ប្រយោគ (It's...)",
    labelEn: "What colour / number / object?",
    category: 'english',
    synonyms: ['what colour', 'what color', 'what is it', 'what number', "it's", '1-10', 'numbers 1-10', 'pencil', 'book', 'ruler', 'eraser', 'apple', 'house', 'splash', '45279', 'សម្ភារៈសិក្សា'],
  },
  {
    id: 'topic-written-numbers',
    query: 'Written Numbers',
    labelKm: 'លេខជាអក្សរអង់គ្លេស (10–2,025)',
    labelEn: 'Written Numbers Quiz',
    category: 'english',
    synonyms: ['written numbers', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'twenty', 'thirty', 'forty', 'hundred', 'thousand', 'teen', 'ty', '239752', 'លេខជាអក្សរ'],
  },
  {
    id: 'topic-counting',
    query: 'How Many',
    labelKm: 'រាប់ចំនួនសត្វ & វត្ថុ (How Many?)',
    labelEn: 'How Many? Counting 1-15',
    category: 'english',
    synonyms: ['how many', 'count', 'counting', 'រាប់', 'រាប់ចំនួន', 'turtles', 'rabbits', 'fish', 'beach balls', 'ladybugs', 'cupcakes', 'butterflies', '4384'],
  },
  {
    id: 'topic-asean',
    query: 'ASEAN',
    labelKm: 'ភូមិវិទ្យាអាស៊ាន (ASEAN)',
    labelEn: 'ASEAN & Cambodia Geo',
    category: 'geography',
    synonyms: ['asean', 'អាស៊ាន', 'ភូមិវិទ្យា', 'geography', 'laos', 'thailand', 'vietnam', 'malaysia', 'singapore', 'រាជធានី', 'capital'],
  },
  {
    id: 'topic-agri-industry',
    query: 'កសិកម្ម',
    labelKm: 'កសិកម្ម & បដិវត្តន៍ឧស្សាហកម្ម',
    labelEn: 'Agriculture, Industry & Climate',
    category: 'geography',
    synonyms: ['កសិកម្ម', 'agriculture', 'ឧស្សាហកម្ម', 'industry', 'បដិវត្តន៍ឧស្សាហកម្ម', 'កម្ដៅសាកល', 'global warming', 'co2', '5210615'],
  },
  {
    id: 'topic-population',
    query: 'ប្រជាជន',
    labelKm: 'ប្រជាជន បំលាស់លំនៅ & សុខភាព',
    labelEn: 'Population, Migration & Health',
    category: 'geography',
    synonyms: ['ប្រជាជន', 'population', 'ដង់ស៊ីតេ', 'បំលាស់លំនៅ', 'migration', 'គ្រុនចាញ់', 'malaria', 'អេដស៍', 'hiv', 'aids', 'អក្ខរភាព', 'literacy', 'ភូមិវិទ្យាទី១២', '3979797'],
  },
  {
    id: 'topic-solar',
    query: 'Solar',
    labelKm: 'ភព & ប្រព័ន្ធព្រះអាទិត្យ',
    labelEn: 'Solar System & World',
    category: 'geography',
    synonyms: ['solar', 'planet', 'ភព', 'mars', 'jupiter', 'saturn', 'ocean', 'world', 'continent', 'everest'],
  },
  {
    id: 'topic-riddles',
    query: 'Riddles',
    labelKm: 'ល្បែងប្រាជ្ញា & សត្វ',
    labelEn: 'Riddles & Animals',
    category: 'riddles',
    synonyms: ['riddle', 'riddles', 'animal', 'animals', 'សត្វ', 'ល្បែងប្រាជ្ញា', 'brain', 'teaser', 'ទាយ', 'ទាយពាក្យ', 'zebra'],
  },
];

function expandSearchTokens(rawQuery: string): string[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const tokens = new Set<string>([q]);
  for (const preset of SEARCH_TOPIC_PRESETS) {
    if (
      preset.query.toLowerCase().includes(q) ||
      preset.labelKm.toLowerCase().includes(q) ||
      preset.labelEn.toLowerCase().includes(q) ||
      preset.synonyms.some((syn) => syn.includes(q) || q.includes(syn))
    ) {
      tokens.add(preset.query.toLowerCase());
      preset.synonyms.forEach((syn) => tokens.add(syn));
    }
  }
  return Array.from(tokens);
}

function isPrivatePreviewUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return (
      host.startsWith('ais-dev-') ||
      host === 'aistudio.google.com' ||
      host === 'localhost' ||
      host === '127.0.0.1'
    );
  } catch {
    return false;
  }
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getBlankGame(isKm: boolean): BaamboozleGame {
  return {
    id: createBaamboozleId('bz'),
    code: generateBaamboozleCode(),
    title: '',
    description: '',
    category: 'riddles',
    author: isKm ? 'គ្រូបង្រៀន' : 'Teacher',
    plays: 0,
    updatedAt: Date.now(),
    isCustom: true,
    questions: Array.from({ length: 6 }, (_, i) => ({
      id: createBaamboozleId(`q${i + 1}`),
      prompt: '',
      answer: '',
      points: 15,
    })),
  };
}

export const BaamboozleStudio: React.FC<BaamboozleStudioProps> = ({
  settings,
  initialCode,
  standalone = false,
  onVictory,
  onNotify,
  canShareLinks = true,
  onRequestAccess,
  onLogSharedLink,
}) => {
  const isKm = settings.language === 'km';

  // Custom saved games
  const [customGames, setCustomGames] = useState<BaamboozleGame[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_GAMES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [sharedHashGame] = useState<BaamboozleGame | null>(() => decodeBaamboozleHash());

  const allGames = useMemo(() => {
    const base = [...customGames, ...STARTER_BAAMBOOZLE_GAMES];
    if (sharedHashGame && !base.some((g) => g.code === sharedHashGame.code)) {
      return [sharedHashGame, ...base];
    }
    return base;
  }, [customGames, sharedHashGame]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_GAMES_KEY, JSON.stringify(customGames));
    } catch {
      // ignore
    }
  }, [customGames]);

  // Navigation & filter state
  const [view, setView] = useState<BzView>(initialCode ? 'games' : 'home');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchDropdownOpen, setSearchDropdownOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<BaamboozleCategory | 'all'>('all');
  const [soundEnabled, setSoundEnabled] = useState(true);

  useEffect(() => {
    if (!searchDropdownOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchDropdownOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSearchDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [searchDropdownOpen]);

  // Setup modal state
  const [setupGame, setSetupGame] = useState<BaamboozleGame | null>(null);
  // Study & Slideshow state
  const [studyGame, setStudyGame] = useState<BaamboozleGame | null>(null);
  const [studyHideAnswers, setStudyHideAnswers] = useState(false);
  const [revealedStudyIds, setRevealedStudyIds] = useState<Record<string, boolean>>({});
  const [slideshowOpen, setSlideshowOpen] = useState(false);
  const [slideshowIndex, setSlideshowIndex] = useState(0);
  const [slideshowShowAnswer, setSlideshowShowAnswer] = useState(false);
  const [teamCount, setTeamCount] = useState<number>(3);
  const [teamDraftNames, setTeamDraftNames] = useState<string[]>(() =>
    Array.from({ length: MAX_BAAMBOOZLE_TEAMS }, (_, i) => `Team ${i + 1}`)
  );
  const [gameMode, setGameMode] = useState<BaamboozleMode>('classic');
  const [gridSize, setGridSize] = useState<9 | 12 | 16 | 24>(9);
  const [shuffleTiles, setShuffleTiles] = useState(true);

  // Active gameplay state
  const [activeGame, setActiveGame] = useState<BaamboozleGame | null>(null);
  const [teams, setTeams] = useState<BaamboozleTeam[]>([]);
  const [turnIndex, setTurnIndex] = useState(0);
  const [tiles, setTiles] = useState<BoardTile[]>([]);
  const [activeTile, setActiveTile] = useState<BoardTile | null>(null);
  const [answerRevealed, setAnswerRevealed] = useState(false);
  const [powerUpMessage, setPowerUpMessage] = useState<string | null>(null);
  const [showScoreEditor, setShowScoreEditor] = useState(false);
  const [gameFinished, setGameFinished] = useState(false);

  // Editor state
  const [editingGame, setEditingGame] = useState<BaamboozleGame>(() => getBlankGame(isKm));
  const [mathTarget, setMathTarget] = useState<{
    questionId: string;
    field: 'prompt' | 'answer';
  } | null>(null);

  // Share / QR state
  const [shareGame, setShareGame] = useState<BaamboozleGame | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [showProjectorQr, setShowProjectorQr] = useState(false);
  const [publicUrl, setPublicUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_PUBLIC_URL_KEY) || '';
    } catch {
      return '';
    }
  });

  // Bulk import modal state (paste Q&A from Word/Excel/web or upload CSV/TXT)
  const [importOpen, setImportOpen] = useState(false);
  const [importTitle, setImportTitle] = useState('');
  const [importCategory, setImportCategory] = useState<BaamboozleCategory>('english');
  const [importRawText, setImportRawText] = useState('');

  // Auto-open setup if deep-linked with ?baamboozle=CODE
  useEffect(() => {
    if (!initialCode) return;
    const clean = initialCode.trim();
    const match = allGames.find((g) => g.code === clean);
    if (match) {
      setSetupGame(match);
      setGridSize(match.questions.length >= 16 ? 16 : match.questions.length >= 12 ? 12 : 9);
    }
  }, [allGames, initialCode]);

  const playSound = (kind: 'tick' | 'chime' | 'win') => {
    if (!soundEnabled) return;
    const preset = settings.soundPreset === 'mute' ? 'classic' : settings.soundPreset;
    try {
      if (kind === 'tick') playTickSound(preset, 0.35);
      else if (kind === 'chime') playAssignChime(preset, 0.45);
      else playWinFanfare(preset, 0.5);
    } catch {
      // ignore audio context errors
    }
  };

  // Filtered library (matches title, description, category, code, author, bilingual synonyms, AND question/answer text!)
  const filteredGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const tokens = expandSearchTokens(q);
    return allGames.filter((g) => {
      if (categoryFilter !== 'all' && g.category !== categoryFilter) return false;
      if (!q) return true;
      const meta = `${g.title} ${g.description} ${g.category} ${g.code} ${g.author}`.toLowerCase();
      if (tokens.some((tok) => meta.includes(tok))) return true;
      return g.questions.some((item) => {
        const qa = `${item.prompt} ${item.answer}`.toLowerCase();
        return qa.includes(q) || tokens.some((tok) => tok.length >= 3 && qa.includes(tok));
      });
    });
  }, [allGames, searchQuery, categoryFilter]);

  // Suggestions shown inside the live search dropdown
  const matchingTopicPresets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return SEARCH_TOPIC_PRESETS;
    return SEARCH_TOPIC_PRESETS.filter(
      (preset) =>
        preset.labelKm.toLowerCase().includes(q) ||
        preset.labelEn.toLowerCase().includes(q) ||
        preset.query.toLowerCase().includes(q) ||
        preset.synonyms.some((syn) => syn.includes(q) || q.includes(syn))
    );
  }, [searchQuery]);

  const matchingQuestionSnippets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    const hits: { game: BaamboozleGame; question: BaamboozleQuestion }[] = [];
    for (const g of allGames) {
      for (const item of g.questions) {
        if (
          item.prompt.toLowerCase().includes(q) ||
          item.answer.toLowerCase().includes(q)
        ) {
          hits.push({ game: g, question: item });
          if (hits.length >= 5) return hits;
        }
      }
    }
    return hits;
  }, [allGames, searchQuery]);

  const dropdownGames = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return allGames.slice(0, 6);
    return filteredGames.slice(0, 6);
  }, [allGames, filteredGames, searchQuery]);

  // Parse pasted lines (Tab / | / :: / ;) into playable Baamboozle questions
  const parsedImportQuestions = useMemo((): BaamboozleQuestion[] => {
    const lines = importRawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    const out: BaamboozleQuestion[] = [];
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      let parts: string[] = [];
      if (line.includes('\t')) parts = line.split('\t');
      else if (line.includes('|')) parts = line.split('|');
      else if (line.includes('::')) parts = line.split('::');
      else if (line.includes(';')) parts = line.split(';');
      else if (line.includes(' - ')) parts = line.split(' - ');
      const prompt = (parts[0] || '').trim();
      const answer = (parts[1] || '').trim();
      if (!prompt || !answer) continue;
      const maybePts = parseInt((parts[2] || '').trim(), 10);
      const points = Number.isFinite(maybePts) && maybePts >= 5 && maybePts <= 100 ? maybePts : 15;
      out.push({
        id: `imp-${i}-${Date.now().toString(36).slice(-3)}`,
        prompt,
        answer,
        points,
      });
    }
    return out;
  }, [importRawText]);

  const handleSaveImportedGame = () => {
    if (parsedImportQuestions.length === 0) {
      onNotify(
        isKm
          ? 'សូមបញ្ចូលសំណួរ | ចម្លើយ យ៉ាងតិច ១ ជួរជាមុន!'
          : 'Please paste at least 1 "Question | Answer" line first.'
      );
      return;
    }
    const cleanTitle =
      importTitle.trim() ||
      (isKm
        ? `ហ្គេមនាំចូល (${parsedImportQuestions.length} សំណួរ)`
        : `Imported Game (${parsedImportQuestions.length} Q)`);
    const newGame: BaamboozleGame = {
      id: createBaamboozleId('imp'),
      code: generateBaamboozleCode(),
      title: cleanTitle,
      description: isKm
        ? `នាំចូលរហ័ស · ${parsedImportQuestions.length} សំណួរ (លេងបានភ្លាមៗមិនបាច់ Login Baamboozle)`
        : `Quick imported · ${parsedImportQuestions.length} questions (no external login needed)`,
      category: importCategory,
      author: isKm ? 'នាំចូលដោយគ្រូ' : 'Teacher Import',
      plays: 0,
      updatedAt: Date.now(),
      isCustom: true,
      questions: parsedImportQuestions,
    };
    setCustomGames((prev) => [newGame, ...prev]);
    setImportOpen(false);
    setImportTitle('');
    setImportRawText('');
    setSearchQuery('');
    setCategoryFilter('all');
    onNotify(
      isKm
        ? `បាននាំចូលហ្គេម "${cleanTitle}" (${newGame.questions.length} សំណួរ) រួចរាល់!`
        : `Imported "${cleanTitle}" (${newGame.questions.length} questions)!`
    );
  };

  const openSetup = (game: BaamboozleGame) => {
    setSetupGame(game);
    const defaultSize: 9 | 12 | 16 | 24 =
      game.questions.length >= 16 ? 16 : game.questions.length >= 12 ? 12 : 9;
    setGridSize(defaultSize);
  };

  const openStudy = (game: BaamboozleGame) => {
    setStudyGame(game);
    setStudyHideAnswers(false);
    setRevealedStudyIds({});
    setSlideshowOpen(false);
    setSlideshowIndex(0);
    setSlideshowShowAnswer(false);
    setView('study');
  };

  useEffect(() => {
    if (!slideshowOpen || !studyGame) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSlideshowOpen(false);
      else if (e.key === 'ArrowRight') {
        setSlideshowIndex((i) => Math.min(studyGame.questions.length - 1, i + 1));
        setSlideshowShowAnswer(false);
      } else if (e.key === 'ArrowLeft') {
        setSlideshowIndex((i) => Math.max(0, i - 1));
        setSlideshowShowAnswer(false);
      } else if (e.code === 'Space') {
        e.preventDefault();
        setSlideshowShowAnswer((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [slideshowOpen, studyGame]);

  const buildBoardAndStart = (
    game: BaamboozleGame,
    tCount: number,
    mode: BaamboozleMode,
    size: 9 | 12 | 16 | 24,
    doShuffle: boolean
  ) => {
    const safeCount = Math.max(2, Math.min(MAX_BAAMBOOZLE_TEAMS, tCount));
    const initialTeams: BaamboozleTeam[] = Array.from({ length: safeCount }, (_, i) => ({
      id: `team-${i + 1}`,
      name: (teamDraftNames[i] || `Team ${i + 1}`).trim() || `Team ${i + 1}`,
      score: 0,
    }));

    const baseQuestions = doShuffle ? shuffleArray(game.questions) : [...game.questions];
    const powerPool =
      mode === 'quiz'
        ? []
        : mode === 'jr'
          ? POWER_UP_DECK.filter((p) => p.friendly)
          : POWER_UP_DECK;

    const powerUpCount = mode === 'quiz' ? 0 : Math.max(2, Math.floor(size / 4));
    const questionCount = Math.max(1, size - powerUpCount);

    const tileContents: Array<{ kind: 'question'; question: BaamboozleQuestion } | { kind: 'powerup'; powerUp: PowerUpDefinition }> = [];
    for (let i = 0; i < questionCount; i += 1) {
      const q = baseQuestions[i % baseQuestions.length];
      tileContents.push({ kind: 'question', question: q });
    }
    const shuffledPowers = shuffleArray(powerPool);
    for (let i = 0; i < powerUpCount; i += 1) {
      const p = shuffledPowers[i % shuffledPowers.length];
      tileContents.push({ kind: 'powerup', powerUp: p });
    }

    const ordered = doShuffle ? shuffleArray(tileContents) : tileContents;
    const builtTiles: BoardTile[] = ordered.map((item, idx) => ({
      number: idx + 1,
      color: BAAMBOOZLE_TILE_COLORS[(idx + Math.floor(idx / 3)) % BAAMBOOZLE_TILE_COLORS.length],
      stickerIndex: idx,
      revealed: false,
      ...(item.kind === 'question'
        ? { kind: 'question' as const, question: item.question }
        : { kind: 'powerup' as const, powerUp: item.powerUp }),
    }));

    setActiveGame(game);
    setTeams(initialTeams);
    setTurnIndex(0);
    setTiles(builtTiles);
    setActiveTile(null);
    setAnswerRevealed(false);
    setPowerUpMessage(null);
    setGameFinished(false);
    setSetupGame(null);
    setView('play');
  };

  const advanceTurnAndCheckEnd = (updatedTiles: BoardTile[], keepTurn = false) => {
    setActiveTile(null);
    setAnswerRevealed(false);
    setPowerUpMessage(null);
    const allDone = updatedTiles.every((t) => t.revealed);
    if (allDone) {
      setGameFinished(true);
      playSound('win');
      onVictory?.();
      return;
    }
    if (!keepTurn && teams.length > 0) {
      setTurnIndex((prev) => (prev + 1) % teams.length);
    }
  };

  const handlePickTile = (tile: BoardTile) => {
    if (tile.revealed || activeTile || gameFinished) return;
    playSound('tick');
    setActiveTile(tile);
    setAnswerRevealed(false);
    setPowerUpMessage(null);
  };

  const handleRevealAnswer = () => {
    playSound('tick');
    setAnswerRevealed(true);
  };

  const handleScoreQuestion = (correct: boolean) => {
    if (!activeTile || activeTile.kind !== 'question' || !activeTile.question) return;
    const pts = activeTile.question.points || 15;
    if (correct) {
      playSound('chime');
      setTeams((prev) =>
        prev.map((t, idx) => (idx === turnIndex ? { ...t, score: t.score + pts } : t))
      );
    } else {
      playSound('tick');
    }
    const updated = tiles.map((t) =>
      t.number === activeTile.number ? { ...t, revealed: true } : t
    );
    setTiles(updated);
    advanceTurnAndCheckEnd(updated, false);
  };

  const handleApplyPowerUp = (targetTeamIdx?: number) => {
    if (!activeTile || activeTile.kind !== 'powerup' || !activeTile.powerUp) return;
    const p = activeTile.powerUp;
    const currentTeam = teams[turnIndex];
    if (!currentTeam) return;

    let keepTurn = false;
    setTeams((prev) => {
      const next = prev.map((t) => ({ ...t }));
      const me = next[turnIndex];
      const other = targetTeamIdx !== undefined ? next[targetTeamIdx] : undefined;
      if (!me) return prev;

      switch (p.type) {
        case 'bonus25':
          me.score += 25;
          playSound('chime');
          break;
        case 'bonus50':
          me.score += 50;
          playSound('win');
          break;
        case 'extraTurn':
          keepTurn = true;
          playSound('chime');
          break;
        case 'lose15':
          me.score = Math.max(0, me.score - 15);
          break;
        case 'reset':
          me.score = 0;
          break;
        case 'steal20':
          if (other) {
            const stolen = Math.min(20, Math.max(0, other.score));
            other.score -= stolen;
            me.score += stolen;
            playSound('chime');
          }
          break;
        case 'swap':
          if (other) {
            const tmp = me.score;
            me.score = other.score;
            other.score = tmp;
            playSound('chime');
          }
          break;
        case 'give15':
          if (other) {
            const gift = Math.min(15, Math.max(0, me.score));
            me.score -= gift;
            other.score += gift;
            playSound('chime');
          }
          break;
      }
      return next;
    });

    const updated = tiles.map((t) =>
      t.number === activeTile.number ? { ...t, revealed: true } : t
    );
    setTiles(updated);
    onNotify(isKm ? p.titleKm : p.title);
    advanceTurnAndCheckEnd(updated, keepTurn);
  };

  // Save custom game
  const handleSaveGame = () => {
    if (!editingGame.title.trim()) {
      onNotify(isKm ? 'សូមបញ្ចូលចំណងជើងហ្គេម!' : 'Please enter a game title.');
      return;
    }
    const cleanQs = editingGame.questions.filter((q) => q.prompt.trim() && q.answer.trim());
    if (cleanQs.length < 3) {
      onNotify(
        isKm ? 'សូមបញ្ចូលយ៉ាងតិច ៣ សំណួរ!' : 'Add at least 3 complete questions.'
      );
      return;
    }
    const saved: BaamboozleGame = {
      ...editingGame,
      title: editingGame.title.trim(),
      questions: cleanQs,
      updatedAt: Date.now(),
      isCustom: true,
    };
    setCustomGames((prev) => {
      const idx = prev.findIndex((g) => g.id === saved.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = saved;
        return copy;
      }
      return [saved, ...prev];
    });
    onNotify(isKm ? `បានរក្សាទុក "${saved.title}"!` : `Saved "${saved.title}"!`);
    setView('games');
  };

  const insertMath = (latex: string, display = false) => {
    if (!mathTarget) return;
    const wrapped = display ? `$$${latex}$$` : `$${latex}$`;
    setEditingGame((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => {
        if (q.id !== mathTarget.questionId) return q;
        const cur = q[mathTarget.field] || '';
        return { ...q, [mathTarget.field]: cur ? `${cur} ${wrapped}` : wrapped };
      }),
    }));
    setMathTarget(null);
  };

  // Share Link & QR helpers
  const getBaseShareUrl = () => {
    const raw = publicUrl.trim();
    if (raw) {
      try {
        const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
        const parsed = new URL(candidate);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          parsed.search = '';
          parsed.hash = '';
          return parsed.toString();
        }
      } catch {
        // fallback below
      }
    }
    return typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : '';
  };

  const getShareUrl = (game: BaamboozleGame | null, forQr = false) => {
    if (!game) return '';
    const base = getBaseShareUrl();
    const sep = base.includes('?') ? '&' : '?';
    const url = `${base}${sep}baamboozle=${game.code}`;
    if (game.isCustom) {
      const enc = encodeBaamboozleHash(game);
      if (enc) {
        const full = `${url}#bz=${enc}`;
        if (!forQr || full.length <= 1300) return full;
      }
    }
    return url;
  };

  const activeShareUrl = getShareUrl(shareGame, false);
  const activeQrUrl = getShareUrl(shareGame, true);
  const isSharePrivate = activeShareUrl ? isPrivatePreviewUrl(activeShareUrl) : false;

  const openShareModal = (game: BaamboozleGame) => {
    if (!canShareLinks) {
      onNotify(
        isKm
          ? 'សូមចូលគណនី និងរង់ចាំ Admin អនុម័តសិន ទើបអាចដាក់លីងឱ្យសិស្សចូលលេងបាន'
          : 'Please sign in and wait for Admin approval before sharing student links.'
      );
      onRequestAccess?.();
      return;
    }
    setShareGame(game);
    setCopiedLink(false);
    setShowProjectorQr(false);
  };

  useEffect(() => {
    if (!shareGame || !activeQrUrl) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(activeQrUrl, {
      width: 520,
      margin: 2,
      color: { dark: '#4B28B5', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [shareGame, activeQrUrl]);

  const handleDownloadPoster = () => {
    if (!qrDataUrl || !shareGame) return;
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 720;
      canvas.height = 900;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#FFC800';
      ctx.fillRect(0, 0, 720, 900);

      ctx.fillStyle = '#7B4EFF';
      ctx.font = 'bold 42px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Baamboozle', 360, 82);

      ctx.fillStyle = '#2D1B69';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText(shareGame.title.slice(0, 32), 360, 130);

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(100, 165, 520, 520, 28);
      ctx.fill();
      ctx.drawImage(img, 120, 185, 480, 480);

      ctx.fillStyle = '#7B4EFF';
      ctx.font = 'bold 58px monospace';
      ctx.fillText(shareGame.code, 360, 768);

      ctx.fillStyle = '#2D1B69';
      ctx.font = '18px monospace';
      ctx.fillText(activeQrUrl.split('#')[0].slice(0, 56), 360, 835);

      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = `baamboozle-${shareGame.code}-qr.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      onNotify(isKm ? 'បានទាញយករូបភាព QR!' : 'Downloaded QR poster!');
    };
    img.src = qrDataUrl;
  };

  const gridColsClass =
    tiles.length <= 9
      ? 'grid-cols-3'
      : tiles.length <= 12
        ? 'grid-cols-3 sm:grid-cols-4'
        : tiles.length <= 16
          ? 'grid-cols-4'
          : 'grid-cols-4 sm:grid-cols-6';

  const rankedTeams = useMemo(
    () => [...teams].sort((a, b) => b.score - a.score),
    [teams]
  );

  return (
    <div
      className={
        standalone
          ? 'w-full min-h-screen flex flex-col bg-[#F3ECFF] text-[#2D1B69]'
          : 'w-full min-h-[calc(100vh-124px)] flex flex-col bg-[#F3ECFF] text-[#2D1B69]'
      }
    >
      {/* ── CLEAN 3-ZONE TOP BAR ─────────────────────────────────────── */}
      <header className="sticky top-0 z-30 bg-[#FFC800] border-b-2 border-[#EAB600]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Brand wordmark */}
          <button
            type="button"
            onClick={() => setView('home')}
            className="text-2xl font-display font-black tracking-tight text-[#7B4EFF] cursor-pointer whitespace-nowrap shrink-0"
            style={{ textShadow: '2px 2px 0 #FFFFFF' }}
          >
            Baamboozle
          </button>

          {/* Zone 2: Concise nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-bold text-[#4B28B5]">
            <button
              type="button"
              onClick={() => setView('games')}
              className="hover:underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0"
            >
              {isKm ? 'ហ្គេមទាំងអស់' : 'Games'}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingGame(getBlankGame(isKm));
                setView('create');
              }}
              className="hover:underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0"
            >
              {isKm ? 'បង្កើតហ្គេម' : 'Create'}
            </button>
            <button
              type="button"
              onClick={() => openShareModal(activeGame || allGames[0])}
              className="hover:underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0"
            >
              {isKm ? 'ចែករំលែក QR' : 'Share QR'}
            </button>
            {standalone && (
              <a
                href={getBaseShareUrl() || '/'}
                className="hover:underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                {isKm ? 'ទំព័រដើម' : 'Full Studio'}
              </a>
            )}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openSetup(STARTER_BAAMBOOZLE_GAMES[0])}
              className="px-5 py-2.5 rounded-full bg-[#7B4EFF] hover:bg-[#6538EB] text-white text-sm font-extrabold shadow-[0_3px_0_#4B28B5] active:translate-y-0.5 active:shadow-none transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              {isKm ? 'លេងភ្លាមៗ' : 'Play Demo'}
            </button>
          </div>
        </div>
      </header>

      {/* ── VIEW 1: SUNNY YELLOW HERO + LAVENDER STARBURSTS ──────────── */}
      {view === 'home' && (
        <div className="flex-1">
          {/* Hero Section matching image_da8c87d4.png */}
          <section className="relative bg-[#FFC800] overflow-hidden px-4 sm:px-8 py-14 sm:py-20 lg:py-24">
            {/* Subtle floating confetti dashes */}
            <div className="pointer-events-none absolute inset-0" aria-hidden="true">
              <span className="hidden sm:block absolute top-10 left-[14%] w-5 h-2 rounded-full bg-[#FF785A] rotate-45" />
              <span className="hidden sm:block absolute top-14 left-[36%] w-6 h-2 rounded-full bg-[#FFF2A8] -rotate-12" />
              <span className="hidden sm:block absolute top-12 right-[28%] w-5 h-2 rounded-full bg-[#FF785A] -rotate-45" />
              <span className="hidden sm:block absolute top-20 right-[12%] w-7 h-2 rounded-full bg-[#FFF2A8] rotate-12" />
              <span className="hidden sm:block absolute bottom-16 left-[28%] w-5 h-2 rounded-full bg-[#FF785A] rotate-75" />
              <span className="hidden sm:block absolute bottom-12 right-[30%] w-6 h-2 rounded-full bg-[#FFF2A8] -rotate-30" />
            </div>

            <div className="relative z-10 max-w-[1220px] mx-auto grid grid-cols-1 lg:grid-cols-[230px_1fr_230px] items-center gap-8 text-center">
              {/* Left Mascot: Blue Dog WOW */}
              <div className="hidden lg:flex justify-center">
                <div className="relative w-52 h-52 rounded-3xl overflow-hidden -rotate-3">
                  <img
                    src={dogMascotImg}
                    alt="Playful blue dog mascot"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <span className="sr-only">Playful Baamboozle mascot</span>
                </div>
              </div>

              {/* Center Display Headline & CTA */}
              <div className="space-y-6">
                <h1
                  className="font-display font-black tracking-tight text-white text-4xl sm:text-5xl lg:text-[64px] leading-[1.05]"
                  style={{
                    textShadow:
                      '-3px -3px 0 #7B4EFF, 3px -3px 0 #7B4EFF, -3px 3px 0 #7B4EFF, 3px 3px 0 #7B4EFF, 0 7px 0 #6B3FE8',
                  }}
                >
                  {isKm ? (
                    <>
                      វិធីងាយៗធ្វើឱ្យ
                      <br />
                      ការបង្រៀនសប្បាយ
                    </>
                  ) : (
                    <>
                      The easy way to
                      <br />
                      make teaching fun
                    </>
                  )}
                </h1>

                <p className="text-base sm:text-xl font-bold text-[#6B3FE8] max-w-lg mx-auto leading-snug">
                  {isKm
                    ? 'លេងជាក្រុមលើអេក្រង់តែមួយ មិនបាច់ឱ្យសិស្សមានទូរស័ព្ទ ឬកុំព្យូទ័រ!'
                    : 'Join millions of teachers making fun classroom games!'}
                </p>

                <div className="pt-2 flex flex-wrap items-center justify-center gap-4">
                  <button
                    type="button"
                    onClick={() => setView('games')}
                    className="px-9 py-4 rounded-full bg-[#7B4EFF] hover:bg-[#6538EB] text-white text-xl font-black shadow-[0_6px_0_#4B28B5] active:translate-y-1 active:shadow-[0_2px_0_#4B28B5] transition-all cursor-pointer"
                  >
                    {isKm ? 'ចាប់ផ្តើមលេងឥតគិតថ្លៃ' : 'Join for free'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingGame(getBlankGame(isKm));
                      setView('create');
                    }}
                    className="px-6 py-4 rounded-full bg-white hover:bg-[#F3ECFF] text-[#6B3FE8] text-base font-extrabold shadow-[0_5px_0_#D8C8FF] active:translate-y-1 transition-all cursor-pointer"
                  >
                    {isKm ? '+ បង្កើតហ្គេមថ្មី' : '+ Create a Game'}
                  </button>
                </div>
              </div>

              {/* Right Mascot: Smiling Rainbow Cloud */}
              <div className="hidden lg:flex justify-center">
                <div className="relative w-52 h-52 rounded-3xl overflow-hidden rotate-3">
                  <img
                    src={rainbowCloudImg}
                    alt="Smiling rainbow cloud mascot"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Lavender Feature Section matching image_e696488f.png */}
          <section className="relative bg-[#F3ECFF] px-4 sm:px-8 py-16 sm:py-20">
            <div className="max-w-[1160px] mx-auto text-center space-y-12">
              <h2
                className="font-display font-black tracking-tight text-[#FFC800] text-3xl sm:text-5xl leading-[1.08]"
                style={{
                  textShadow:
                    '-2px -2px 0 #7B4EFF, 2px -2px 0 #7B4EFF, -2px 2px 0 #7B4EFF, 2px 2px 0 #7B4EFF, 0 5px 0 #6B3FE8',
                }}
              >
                {isKm ? (
                  <>
                    មិនបាច់ត្រូវការឧបករណ៍
                    <br />
                    សម្រាប់សិស្សម្នាក់ៗទេ!
                  </>
                ) : (
                  <>
                    Kiss Chromebooks
                    <br />
                    goodbye for good!
                  </>
                )}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
                {[
                  {
                    kind: 'tech' as const,
                    title: isKm ? 'បច្ចេកវិទ្យាតិច' : 'Less Tech',
                    desc: isKm
                      ? 'លេងពីអេក្រង់តែមួយ គ្មានទូរស័ព្ទក៏លេងបាន'
                      : 'Play from one screen, no devices needed',
                  },
                  {
                    kind: 'prep' as const,
                    title: isKm ? 'រៀបចំលឿន' : 'Less Prep',
                    desc: isKm
                      ? 'មានហ្គេមគំរូស្រាប់ៗ ចុចលេងបានភ្លាមៗ'
                      : 'Discover ready-made teacher classroom games',
                  },
                  {
                    kind: 'fun' as const,
                    title: isKm ? 'សប្បាយខ្លាំង' : 'More Fun',
                    desc: isKm
                      ? 'មាន Power-Ups ប្តូរពិន្ទុ និងស្ទីកគ័រគួរឱ្យស្រឡាញ់'
                      : 'Make engaging games for students of all ages',
                  },
                  {
                    kind: 'play' as const,
                    title: isKm ? 'លេងបានច្រើន' : 'More Play',
                    desc: isKm
                      ? 'ស័ក្តិសមសម្រាប់រំឭកមេរៀន និងប្រកួតក្រុម'
                      : 'Ideal for assessments, review, and more',
                  },
                ].map((item) => (
                  <div key={item.kind} className="space-y-4">
                    <StarburstBadge>
                      <FeatureMascot kind={item.kind} />
                    </StarburstBadge>
                    <h3 className="font-display font-black text-2xl text-[#7B4EFF]">
                      {item.title}
                    </h3>
                    <p className="text-sm font-bold text-[#6B3FE8]/85 max-w-[200px] mx-auto leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Ready-to-Play Games Showcase */}
          <section className="bg-white border-t border-[#E4D8FF] px-4 sm:px-8 py-14">
            <div className="max-w-[1160px] mx-auto space-y-8">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="font-display font-black text-2xl sm:text-3xl text-[#2D1B69]">
                    {isKm ? 'ហ្គេមពេញនិយមអាចលេងបានភ្លាម' : 'Popular Classroom Games'}
                  </h2>
                  <p className="text-sm text-[#6B5B95] mt-1">
                    {isKm
                      ? 'ចុចលើហ្គេមណាមួយដើម្បីជ្រើសក្រុម និងចាប់ផ្តើមប្រកួត!'
                      : 'Pick any game to choose teams, grid size, and power-ups.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setView('games')}
                  className="text-sm font-extrabold text-[#7B4EFF] hover:underline cursor-pointer"
                >
                  {isKm ? 'មើលហ្គេមទាំងអស់ →' : 'Browse all games →'}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {allGames.slice(0, 6).map((game, idx) => {
                  const accent = BAAMBOOZLE_TILE_COLORS[idx % BAAMBOOZLE_TILE_COLORS.length];
                  return (
                    <div
                      key={game.id}
                      className="rounded-2xl bg-[#FAF7FF] border-2 border-[#E4D8FF] p-5 flex flex-col gap-3 hover:border-[#7B4EFF] transition-colors"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="text-xs font-semibold text-[#6B5B95]">
                            {game.category}
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono tabular-nums">
                              {game.questions.length} Q
                            </span>
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono tabular-nums">{game.code}</span>
                          </div>
                          <h3 className="font-display font-black text-lg text-[#2D1B69]">
                            {game.title}
                          </h3>
                        </div>
                        <span
                          className="w-10 h-10 rounded-xl shrink-0 flex items-center justify-center text-white font-black text-sm shadow-sm"
                          style={{ backgroundColor: accent }}
                        >
                          {idx + 1}
                        </span>
                      </div>
                      <p className="text-sm text-[#584B7A] line-clamp-2 flex-1">
                        {game.description}
                      </p>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => openSetup(game)}
                          className="flex-1 py-2.5 px-4 rounded-xl bg-[#7B4EFF] hover:bg-[#6538EB] text-white text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Play className="w-4 h-4 fill-current" />
                          <span>{isKm ? 'លេង' : 'Play'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openShareModal(game)}
                          className="p-2.5 rounded-xl bg-white border border-[#D8C8FF] text-[#6B3FE8] hover:bg-[#F3ECFF] cursor-pointer"
                          title={isKm ? 'QR & Link' : 'Share QR & Link'}
                        >
                          <QrCode className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ── VIEW 2: GAMES LIBRARY ────────────────────────────────────── */}
      {view === 'games' && (
        <section className="flex-1 max-w-[1160px] w-full mx-auto px-4 sm:px-6 py-10 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="font-display font-black text-3xl text-[#2D1B69]">
                {isKm ? 'បណ្ណាល័យហ្គេម Baamboozle' : 'Baamboozle Game Library'}
              </h1>
              <p className="text-sm text-[#6B5B95] mt-1">
                {allGames.length}{' '}
                {isKm
                  ? 'ហ្គេមរួចរាល់ — លេងបានភ្លាមៗដោយមិនបាច់ Login Baamboozle.com'
                  : 'games ready — play immediately with no Baamboozle.com login'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="px-4 py-2.5 rounded-full bg-[#08C48C] hover:bg-[#059669] text-white text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-[0_3px_0_#04835D]"
              >
                <Upload className="w-4 h-4" />
                <span>{isKm ? 'នាំចូលសំណួរ' : 'Import Q&A'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingGame(getBlankGame(isKm));
                  setView('create');
                }}
                className="px-5 py-2.5 rounded-full bg-[#7B4EFF] hover:bg-[#6538EB] text-white text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{isKm ? 'បង្កើតហ្គេមថ្មី' : 'New Game'}</span>
              </button>
            </div>
          </div>

          {/* Search, Explore & Category Filter */}
          <div className="space-y-3">
            <div className="flex flex-col lg:flex-row gap-2.5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const q = searchQuery.trim();
                  if (!q) {
                    setSearchDropdownOpen(true);
                    onNotify(
                      isKm
                        ? 'សូមជ្រើសមុខវិជ្ជា ឬវាយពាក្យស្វែងរកមេរៀន!'
                        : 'Pick a subject or type a keyword to search!'
                    );
                    return;
                  }
                  setSearchDropdownOpen(false);
                  onNotify(
                    isKm
                      ? `រកឃើញ ${filteredGames.length} ហ្គេមក្នុងបណ្ណាល័យសម្រាប់ "${q}"`
                      : `Found ${filteredGames.length} local game(s) for "${q}"`
                  );
                }}
                className="flex flex-1 items-center gap-2"
              >
                <div ref={searchBoxRef} className="relative flex-1">
                  <Search className="w-4 h-4 text-[#7B4EFF] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onFocus={() => setSearchDropdownOpen(true)}
                    onClick={() => setSearchDropdownOpen(true)}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setSearchDropdownOpen(true);
                    }}
                    placeholder={
                      isKm
                        ? 'ស្វែងរកមុខវិជ្ជា (គណិត, រូបវិទ្យា, ខ្មែរ, អង់គ្លេស...) ឬលេខកូដ...'
                        : 'Search subjects (Math, Physics, Khmer, English...), lessons, or code...'
                    }
                    className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-white border-2 border-[#D8C8FF] text-sm focus:outline-none focus:border-[#7B4EFF] shadow-sm"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setCategoryFilter('all');
                        setSearchDropdownOpen(true);
                      }}
                      aria-label={isKm ? 'សម្អាត' : 'Clear search'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[#7B4EFF] hover:bg-[#EDE5FF] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {/* Interactive Search Autocomplete Dropdown (Subjects, Games, Q&A Matches) */}
                  {searchDropdownOpen && (
                    <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 bg-white border-2 border-[#D8C8FF] rounded-2xl shadow-2xl overflow-hidden max-h-[68vh] overflow-y-auto">
                      {/* Quick Subject / Topic Chips */}
                      {matchingTopicPresets.length > 0 && (
                        <div className="p-3 border-b border-[#F1EAFF]">
                          <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#7B4EFF] mb-2 flex items-center justify-between">
                            <span>
                              {searchQuery.trim()
                                ? isKm
                                  ? 'មុខវិជ្ជា & ប្រធានបទដែលត្រូវគ្នា'
                                  : 'Matching Subjects & Topics'
                                : isKm
                                  ? 'ជ្រើសមុខវិជ្ជា & ប្រធានបទមានស្រាប់'
                                  : 'Browse Available Subjects & Topics'}
                            </span>
                            <button
                              type="button"
                              onClick={() => setSearchDropdownOpen(false)}
                              className="text-[#9483C4] hover:text-[#5B21B6] cursor-pointer"
                              aria-label="Close"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {matchingTopicPresets.map((preset) => (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => {
                                  setSearchQuery(preset.query);
                                  setCategoryFilter('all');
                                  setSearchDropdownOpen(false);
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-[#F5F0FF] hover:bg-[#7B4EFF] hover:text-white text-[#4B28B5] text-xs font-bold transition-colors cursor-pointer"
                              >
                                {isKm ? preset.labelKm : preset.labelEn}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Direct Matching Games (one-click Play!) */}
                      {dropdownGames.length > 0 && (
                        <div className="p-3 border-b border-[#F1EAFF]">
                          <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#0694A2] mb-1.5">
                            {searchQuery.trim()
                              ? isKm
                                ? `ហ្គេមដែលរកឃើញ (${filteredGames.length})`
                                : `Matching Games (${filteredGames.length})`
                              : isKm
                                ? 'ហ្គេមណែនាំលេងភ្លាមៗ (មិនបាច់ Login)'
                                : 'Popular Ready-to-Play Games (No Login)'}
                          </div>
                          <div className="space-y-1">
                            {dropdownGames.map((g) => (
                              <div
                                key={g.id}
                                className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl hover:bg-[#F8F5FF] transition-colors"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSearchQuery(g.title);
                                    setCategoryFilter('all');
                                    setSearchDropdownOpen(false);
                                  }}
                                  className="min-w-0 flex-1 text-left cursor-pointer"
                                >
                                  <div className="font-bold text-xs sm:text-sm text-[#2D1B69] truncate">
                                    {g.title}
                                  </div>
                                  <div className="text-[11px] text-[#6B5B95] truncate">
                                    {g.category} · {g.questions.length} Q · #{g.code}
                                  </div>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSearchDropdownOpen(false);
                                    openSetup(g);
                                  }}
                                  className="px-3 py-1 rounded-lg bg-[#7B4EFF] hover:bg-[#6538EB] text-white text-xs font-extrabold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                                >
                                  <Play className="w-3 h-3 fill-current" />
                                  <span>{isKm ? 'លេង' : 'Play'}</span>
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Direct Question/Answer Snippet Matches */}
                      {matchingQuestionSnippets.length > 0 && (
                        <div className="p-3 border-b border-[#F1EAFF]">
                          <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#D97706] mb-1.5">
                            {isKm ? 'សំណួរដែលត្រូវនឹងពាក្យស្វែងរក' : 'Questions Matching Your Search'}
                          </div>
                          <div className="space-y-1">
                            {matchingQuestionSnippets.map((hit) => (
                              <button
                                key={`${hit.game.id}-${hit.question.id}`}
                                type="button"
                                onClick={() => {
                                  setSearchDropdownOpen(false);
                                  openSetup(hit.game);
                                }}
                                className="w-full text-left px-2.5 py-1.5 rounded-lg bg-amber-50/70 hover:bg-amber-100/80 transition-colors cursor-pointer"
                              >
                                <div className="text-xs font-bold text-[#2D1B69] truncate">
                                  {hit.question.prompt}
                                </div>
                                <div className="text-[11px] text-[#6B5B95] truncate">
                                  → {hit.question.answer} · <span className="font-semibold text-[#7B4EFF]">{hit.game.title}</span>
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Footer action: search externally or import */}
                      <div className="p-2.5 bg-[#FAF7FF] flex flex-wrap items-center justify-between gap-2 text-xs">
                        <a
                          href={
                            searchQuery.trim()
                              ? `https://www.google.com/search?q=${encodeURIComponent(
                                  `site:baamboozle.com/game ${searchQuery.trim()}`
                                )}`
                              : OFFICIAL_BAAMBOOZLE_GAMES_URL
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 font-extrabold text-[#5B21B6] hover:underline"
                        >
                          <Globe className="w-3.5 h-3.5" />
                          <span>
                            {searchQuery.trim()
                              ? isKm
                                ? `រុករក "${searchQuery.trim()}" លើ Baamboozle.com`
                                : `Search "${searchQuery.trim()}" on Baamboozle.com`
                              : isKm
                                ? 'បើកគេហទំព័រដើម Baamboozle.com'
                                : 'Browse official Baamboozle.com'}
                          </span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchDropdownOpen(false);
                            setImportOpen(true);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#08C48C] hover:bg-[#059669] text-white font-bold cursor-pointer"
                        >
                          <Upload className="w-3 h-3" />
                          <span>{isKm ? 'នាំចូលសំណួរ' : 'Import Q&A'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-[#7B4EFF] hover:bg-[#6538EB] text-white text-sm font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0 shadow-[0_3px_0_#5B2FD4]"
                >
                  <Search className="w-4 h-4" />
                  <span>{isKm ? 'រុករក' : 'Explore'}</span>
                </button>
              </form>

              <a
                href={OFFICIAL_BAAMBOOZLE_GAMES_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2.5 rounded-xl bg-[#FFC800] hover:bg-[#F5B800] text-[#2D1B69] text-sm font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-[0_3px_0_#D9A500] transition-colors"
              >
                <Globe className="w-4 h-4" />
                <span>{isKm ? 'លីងដើម Baamboozle.com' : 'Official Baamboozle.com'}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            {/* Quick external lesson discovery helper when a query is entered */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-white/80 border border-[#E4D8FF] rounded-xl px-3.5 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 text-[#584B7A]">
                <Globe className="w-3.5 h-3.5 text-[#7B4EFF] shrink-0" />
                {searchQuery.trim() ? (
                  <>
                    <span>
                      {isKm
                        ? `ចង់រកមេរៀន "${searchQuery.trim()}" បន្ថែមលើគេហទំព័រដើម?`
                        : `Want more "${searchQuery.trim()}" lessons from the official site?`}
                    </span>
                    <a
                      href={`https://www.google.com/search?q=${encodeURIComponent(
                        `site:baamboozle.com/game ${searchQuery.trim()}`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EDE5FF] hover:bg-[#DFD2FF] text-[#5B21B6] font-extrabold"
                    >
                      <Search className="w-3 h-3" />
                      <span>{isKm ? 'រុករកមេរៀនលើ Baamboozle' : 'Find on Baamboozle'}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(searchQuery.trim());
                        onNotify(
                          isKm
                            ? 'បានចម្លងពាក្យស្វែងរក! បិទភ្ជាប់លើ Baamboozle.com បានភ្លាម។'
                            : 'Copied keyword! Paste it into Baamboozle.com search.'
                        );
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#334155] font-bold cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{isKm ? 'ចម្លងពាក្យ' : 'Copy'}</span>
                    </button>
                  </>
                ) : (
                  <span>
                    {isKm
                      ? 'ហ្គេមក្នុងបណ្ណាល័យ SmartClass KH ទាំងអស់ ស្វែងរក និងលេងបានភ្លាមៗ (Offline, មិនបាច់ Login Baamboozle)។ ចង់យកមេរៀនពីខាងក្រៅមកលេង ចុច "នាំចូលសំណួរ"!'
                      : 'All SmartClass KH library games play instantly offline with zero Baamboozle login. Paste Q&A via "Import Q&A" to add any external lesson!'}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-bold text-[#7B4EFF] font-mono tabular-nums">
                {filteredGames.length} / {allGames.length}
              </span>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                  categoryFilter === 'all'
                    ? 'bg-[#7B4EFF] text-white'
                    : 'bg-white text-[#584B7A] border border-[#E4D8FF] hover:bg-[#EDE5FF]'
                }`}
              >
                {isKm ? 'ទាំងអស់' : 'All'}
              </button>
              {BAAMBOOZLE_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                    categoryFilter === cat.id
                      ? 'bg-[#7B4EFF] text-white'
                      : 'bg-white text-[#584B7A] border border-[#E4D8FF] hover:bg-[#EDE5FF]'
                  }`}
                >
                  {isKm ? cat.labelKm : cat.label}
                </button>
              ))}
            </div>
          </div>

          {filteredGames.length === 0 && (
            <div className="bg-white rounded-2xl border-2 border-dashed border-[#D8C8FF] p-8 text-center space-y-4">
              <Search className="w-9 h-9 text-[#7B4EFF] mx-auto" />
              <div className="space-y-1">
                <h3 className="font-display font-black text-xl text-[#2D1B69]">
                  {isKm
                    ? `រកមិនឃើញហ្គេម "${searchQuery.trim()}" ក្នុងបណ្ណាល័យក្នុងកម្មវិធីទេ`
                    : `No local games matched "${searchQuery.trim()}"`}
                </h3>
                <p className="text-sm text-[#6B5B95]">
                  {isKm
                    ? 'អ្នកអាចរុករកមេរៀននេះដោយផ្ទាល់នៅលើគេហទំព័រដើម Baamboozle.com ឬបង្កើតហ្គេមថ្មីផ្ទាល់ខ្លួន។'
                    : 'Explore this topic directly on official Baamboozle.com or create a new custom game.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <a
                  href={
                    searchQuery.trim()
                      ? `https://www.google.com/search?q=${encodeURIComponent(
                          `site:baamboozle.com/game ${searchQuery.trim()}`
                        )}`
                      : OFFICIAL_BAAMBOOZLE_GAMES_URL
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-5 py-2.5 rounded-full bg-[#FFC800] hover:bg-[#F5B800] text-[#2D1B69] font-extrabold text-sm inline-flex items-center gap-1.5 shadow-[0_3px_0_#D9A500]"
                >
                  <Globe className="w-4 h-4" />
                  <span>{isKm ? 'រុករកលើ Baamboozle.com' : 'Explore on Baamboozle.com'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <a
                  href={OFFICIAL_BAAMBOOZLE_GAMES_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2.5 rounded-full bg-[#EDE5FF] hover:bg-[#DFD2FF] text-[#5B21B6] font-extrabold text-sm inline-flex items-center gap-1.5"
                >
                  <span>{isKm ? 'ទំព័រដើម Baamboozle/games' : 'Open baamboozle.com/games'}</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCategoryFilter('all');
                  }}
                  className="px-4 py-2.5 rounded-full border border-[#D8C8FF] text-[#584B7A] font-bold text-sm hover:bg-[#FAF7FF] cursor-pointer"
                >
                  {isKm ? 'បង្ហាញទាំងអស់' : 'Show All'}
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredGames.map((game, idx) => {
              const tileColor = BAAMBOOZLE_TILE_COLORS[idx % BAAMBOOZLE_TILE_COLORS.length];
              return (
                <div
                  key={game.id}
                  className="bg-white rounded-2xl border-2 border-[#E4D8FF] overflow-hidden flex flex-col hover:border-[#7B4EFF] transition-colors"
                >
                  <div
                    className="h-3"
                    style={{ backgroundColor: tileColor }}
                  />
                  <div className="p-5 flex-1 flex flex-col gap-3">
                    <div className="text-xs font-semibold text-[#6B5B95]">
                      {game.category}
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono tabular-nums">{game.questions.length} Q</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono tabular-nums">{game.code}</span>
                    </div>
                    <h3 className="font-display font-black text-xl text-[#2D1B69]">
                      {game.title}
                    </h3>
                    <p className="text-sm text-[#584B7A] flex-1">{game.description}</p>
                    <div className="flex items-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => openSetup(game)}
                        className="flex-1 py-2.5 px-3 rounded-xl bg-[#7B4EFF] hover:bg-[#6538EB] text-white text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        <span>{isKm ? 'លេង' : 'Play'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openStudy(game)}
                        className="py-2.5 px-3 rounded-xl bg-[#1D7BE8] hover:bg-[#1668C7] text-white text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        title={isKm ? 'មើលកាតសំណួរ & Slideshow' : 'Study cards & Slideshow'}
                      >
                        <BookOpen className="w-4 h-4" />
                        <span>{isKm ? 'មើល' : 'Study'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openShareModal(game)}
                        className="p-2.5 rounded-xl bg-[#F3ECFF] text-[#6B3FE8] hover:bg-[#E4D8FF] cursor-pointer"
                        title="QR & Link"
                      >
                        <QrCode className="w-4 h-4" />
                      </button>
                      {game.isCustom && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingGame(game);
                              setView('create');
                            }}
                            className="p-2.5 rounded-xl bg-amber-50 text-amber-700 hover:bg-amber-100 cursor-pointer"
                            title={isKm ? 'កែសម្រួល' : 'Edit'}
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCustomGames((prev) => prev.filter((g) => g.id !== game.id));
                              onNotify(isKm ? 'បានលុបហ្គេម!' : 'Game deleted');
                            }}
                            className="p-2.5 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                            title={isKm ? 'លុប' : 'Delete'}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ── VIEW 2B: STUDY CARD GRID & SLIDESHOW SIDEBAR ─────────────── */}
      {view === 'study' && studyGame && (
        <section className="flex-1 max-w-[1260px] w-full mx-auto px-4 sm:px-6 py-8">
          <button
            type="button"
            onClick={() => setView('games')}
            className="mb-4 inline-flex items-center gap-1.5 text-sm font-bold text-[#6B3FE8] hover:underline cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{isKm ? 'ត្រឡប់ទៅបណ្ណាល័យ' : 'Back to Game Library'}</span>
          </button>

          <div className="flex flex-col lg:flex-row gap-6 items-start">
            {/* Left Action Sidebar matching Baamboozle Study Page */}
            <aside className="w-full lg:w-[270px] shrink-0 lg:sticky lg:top-6 bg-white rounded-2xl border border-[#E4D8FF] shadow-md overflow-hidden">
              <div className="bg-[#0694A2] text-white px-4 py-3 text-center">
                <div className="text-[11px] font-bold uppercase tracking-wider opacity-85">
                  {isKm ? 'លេខកូដហ្គេម' : 'Game Code'}
                </div>
                <div className="font-mono font-black text-2xl tracking-wider tabular-nums">
                  {studyGame.code}
                </div>
              </div>
              <div className="p-4 space-y-4">
                <div className="text-center space-y-1">
                  <div className="text-xs font-bold text-[#6B5B95] flex items-center justify-center gap-2">
                    <span className="capitalize">{studyGame.category}</span>
                    <span>·</span>
                    <span>? {studyGame.questions.length}</span>
                    <span>·</span>
                    <span>Public</span>
                  </div>
                  <h2 className="font-display font-black text-lg text-[#2D1B69] leading-snug">
                    {studyGame.title}
                  </h2>
                  <p className="text-xs text-[#6B5B95]">{studyGame.description}</p>
                </div>

                {/* Hide / Show Answers Toggle */}
                <button
                  type="button"
                  onClick={() => {
                    setStudyHideAnswers((v) => !v);
                    setRevealedStudyIds({});
                  }}
                  className={`w-full py-2 px-3 rounded-lg border-2 text-xs font-extrabold flex items-center justify-between cursor-pointer transition-colors ${
                    studyHideAnswers
                      ? 'bg-[#F1F5F9] border-[#94A3B8] text-[#334155]'
                      : 'bg-[#E6F8F3] border-[#08C48C] text-[#047857]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    {studyHideAnswers ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {studyHideAnswers
                        ? isKm
                          ? 'ចម្លើយ៖ កំពុងលាក់'
                          : 'Answers: Hidden'
                        : isKm
                          ? 'ចម្លើយ៖ កំពុងបង្ហាញ'
                          : 'Answers: Shown'}
                    </span>
                  </span>
                  <span className="px-2 py-0.5 rounded bg-white text-[11px] font-black shadow-sm">
                    {studyHideAnswers ? (isKm ? 'បង្ហាញ' : 'Show') : isKm ? 'លាក់' : 'Hide'}
                  </span>
                </button>

                {/* Primary Baamboozle-style Action Stack */}
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => openSetup(studyGame)}
                    className="w-full py-2.5 rounded-xl bg-[#F5495C] hover:bg-[#E03549] text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 shadow-[0_3px_0_#C82337] cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>{isKm ? 'លេង (Play)' : 'Play'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStudyHideAnswers(false);
                      onNotify(
                        isKm
                          ? 'កំពុងបង្ហាញកាតសំណួរទាំងអស់'
                          : 'Showing all study cards'
                      );
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#1D7BE8] hover:bg-[#1668C7] text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 shadow-[0_3px_0_#13529E] cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>{isKm ? 'សិក្សា (Study)' : 'Study'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSlideshowIndex(0);
                      setSlideshowShowAnswer(false);
                      setSlideshowOpen(true);
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#EC4899] hover:bg-[#DB2777] text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 shadow-[0_3px_0_#BE185D] cursor-pointer"
                  >
                    <Monitor className="w-4 h-4" />
                    <span>{isKm ? 'បញ្ចាំងស្លាយ (Slideshow)' : 'Slideshow'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openShareModal(studyGame)}
                    className="w-full py-2.5 rounded-xl bg-[#7B4EFF] hover:bg-[#6538EB] text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 shadow-[0_3px_0_#5B2FD4] cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>{isKm ? 'ចែករំលែក (Share)' : 'Share'}</span>
                  </button>
                </div>

                <div className="pt-2 border-t border-[#F1EAFF] flex items-center justify-between text-[11px] font-bold text-[#6B5B95]">
                  <span className="truncate">@{studyGame.author}</span>
                  <span className="font-mono">▶ {studyGame.plays}</span>
                </div>
              </div>
            </aside>

            {/* Right Clean Card Grid matching user screenshot */}
            <div className="flex-1 w-full grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {studyGame.questions.map((q, idx) => {
                const isAnswerVisible = !studyHideAnswers || !!revealedStudyIds[q.id];
                return (
                  <div
                    key={q.id}
                    onClick={() => {
                      if (studyHideAnswers) {
                        setRevealedStudyIds((prev) => ({
                          ...prev,
                          [q.id]: !prev[q.id],
                        }));
                      }
                    }}
                    className={`bg-white rounded-2xl border border-[#E4D8FF] shadow-sm p-5 flex flex-col justify-between gap-4 min-h-[168px] transition-all ${
                      studyHideAnswers ? 'cursor-pointer hover:border-[#7B4EFF]' : ''
                    }`}
                  >
                    <div className="space-y-3 text-center my-auto">
                      {q.imageUrl && (
                        <img
                          src={q.imageUrl}
                          alt={`Q${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full max-h-44 object-contain bg-white rounded-xl mx-auto"
                        />
                      )}
                      <div className="font-bold text-sm sm:text-base text-[#2D2D2D] leading-relaxed whitespace-pre-line break-words">
                        <MathText text={q.prompt} />
                      </div>
                      {isAnswerVisible ? (
                        <div className="font-extrabold text-sm sm:text-base text-[#0694A2] pt-1 whitespace-pre-line">
                          <MathText text={q.answer} />
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#F3ECFF] text-[#6B3FE8] text-xs font-bold">
                          <Eye className="w-3 h-3" />
                          <span>{isKm ? 'ចុចដើម្បីមើលចម្លើយ' : 'Click to reveal'}</span>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-xs font-black">
                      <span className="inline-flex items-center gap-1 text-amber-500 font-mono tabular-nums">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                        {q.points}
                      </span>
                      <span className="text-[#9483C4] font-mono text-[11px]">
                        #{idx + 1}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Fullscreen Flashcard Slideshow Modal */}
          {slideshowOpen && studyGame.questions[slideshowIndex] && (
            <div className="fixed inset-0 z-[60] bg-[#1E1348] text-white flex flex-col">
              <div className="px-5 py-3.5 flex items-center justify-between border-b border-white/15">
                <div className="font-display font-black text-base sm:text-lg truncate">
                  {studyGame.title}
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono font-bold text-sm text-[#FFC800] tabular-nums">
                    {slideshowIndex + 1} / {studyGame.questions.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSlideshowOpen(false)}
                    className="px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                    <span>{isKm ? 'បិទ' : 'Close'}</span>
                  </button>
                </div>
              </div>

              <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-10">
                <div className="max-w-4xl w-full bg-white text-[#2D2D2D] rounded-3xl shadow-2xl p-8 sm:p-12 text-center space-y-6">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-black font-mono">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                    <span>{studyGame.questions[slideshowIndex].points} pts</span>
                  </div>
                  {studyGame.questions[slideshowIndex].imageUrl && (
                    <img
                      src={studyGame.questions[slideshowIndex].imageUrl}
                      alt="Slide visual"
                      referrerPolicy="no-referrer"
                      className="max-h-72 mx-auto rounded-2xl object-contain bg-white"
                    />
                  )}
                  <div className="font-bold text-2xl sm:text-4xl leading-relaxed whitespace-pre-line break-words">
                    <MathText text={studyGame.questions[slideshowIndex].prompt} />
                  </div>
                  {slideshowShowAnswer ? (
                    <div className="pt-4 border-t-2 border-dashed border-[#E4D8FF] font-extrabold text-2xl sm:text-4xl text-[#0694A2] whitespace-pre-line">
                      <MathText text={studyGame.questions[slideshowIndex].answer} />
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSlideshowShowAnswer(true)}
                      className="px-8 py-3 rounded-full bg-[#1D7BE8] hover:bg-[#1668C7] text-white font-extrabold text-base shadow-[0_4px_0_#13529E] inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Eye className="w-5 h-5" />
                      <span>{isKm ? 'បង្ហាញចម្លើយ (Space)' : 'Show Answer (Space)'}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="px-6 py-4 flex items-center justify-center gap-4 border-t border-white/15">
                <button
                  type="button"
                  disabled={slideshowIndex === 0}
                  onClick={() => {
                    setSlideshowIndex((i) => Math.max(0, i - 1));
                    setSlideshowShowAnswer(false);
                  }}
                  className="px-5 py-2.5 rounded-full bg-white/15 hover:bg-white/25 font-extrabold text-sm inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>{isKm ? 'មុន' : 'Prev'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSlideshowShowAnswer((v) => !v)}
                  className="px-5 py-2.5 rounded-full bg-[#FFC800] text-[#2D1B69] font-extrabold text-sm cursor-pointer"
                >
                  {slideshowShowAnswer
                    ? isKm
                      ? 'លាក់ចម្លើយ'
                      : 'Hide Answer'
                    : isKm
                      ? 'បង្ហាញចម្លើយ'
                      : 'Show Answer'}
                </button>
                <button
                  type="button"
                  disabled={slideshowIndex >= studyGame.questions.length - 1}
                  onClick={() => {
                    setSlideshowIndex((i) =>
                      Math.min(studyGame.questions.length - 1, i + 1)
                    );
                    setSlideshowShowAnswer(false);
                  }}
                  className="px-5 py-2.5 rounded-full bg-[#08C48C] hover:bg-[#059669] text-white font-extrabold text-sm inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <span>{isKm ? 'បន្ទាប់' : 'Next'}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ── VIEW 3: CREATE / EDIT GAME (WITH MATHTYPE) ───────────────── */}
      {view === 'create' && (
        <section className="flex-1 max-w-[960px] w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setView('games')}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#6B3FE8] hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{isKm ? 'ត្រឡប់ទៅបណ្ណាល័យ' : 'Back to Games'}</span>
            </button>
            <button
              type="button"
              onClick={handleSaveGame}
              className="px-6 py-2.5 rounded-full bg-[#08C48C] hover:bg-[#059669] text-white text-sm font-extrabold shadow-sm cursor-pointer"
            >
              {isKm ? 'រក្សាទុកហ្គេម' : 'Save Game'}
            </button>
          </div>

          <div className="bg-white rounded-2xl border-2 border-[#E4D8FF] p-5 sm:p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#584B7A] mb-1">
                  {isKm ? 'ចំណងជើងហ្គេម' : 'Game Title'}
                </label>
                <input
                  type="text"
                  value={editingGame.title}
                  onChange={(e) => setEditingGame({ ...editingGame, title: e.target.value })}
                  placeholder={isKm ? 'ឧ. ប្រកួតសំណួរថ្នាក់ទី១១D...' : 'e.g. Animal Riddles'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D8C8FF] text-sm font-semibold focus:outline-none focus:border-[#7B4EFF]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#584B7A] mb-1">
                  {isKm ? 'ប្រភេទ' : 'Category'}
                </label>
                <select
                  value={editingGame.category}
                  onChange={(e) =>
                    setEditingGame({
                      ...editingGame,
                      category: e.target.value as BaamboozleCategory,
                    })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D8C8FF] text-sm font-semibold bg-white focus:outline-none focus:border-[#7B4EFF]"
                >
                  {BAAMBOOZLE_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {isKm ? c.labelKm : c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#584B7A] mb-1">
                {isKm ? 'ការពិពណ៌នាខ្លី' : 'Description'}
              </label>
              <input
                type="text"
                value={editingGame.description}
                onChange={(e) => setEditingGame({ ...editingGame, description: e.target.value })}
                placeholder={isKm ? 'ពិពណ៌នាអំពីហ្គេមនេះ...' : 'Short description for teachers...'}
                className="w-full px-3.5 py-2 rounded-xl border border-[#D8C8FF] text-sm focus:outline-none focus:border-[#7B4EFF]"
              />
            </div>
          </div>

          <div className="space-y-4">
            {editingGame.questions.map((q, idx) => (
              <div
                key={q.id}
                className="bg-white rounded-2xl border-2 border-[#E4D8FF] p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-white font-black text-sm"
                      style={{
                        backgroundColor:
                          BAAMBOOZLE_TILE_COLORS[idx % BAAMBOOZLE_TILE_COLORS.length],
                      }}
                    >
                      {idx + 1}
                    </span>
                    <select
                      value={q.points}
                      onChange={(e) => {
                        const pts = Number(e.target.value);
                        setEditingGame((prev) => ({
                          ...prev,
                          questions: prev.questions.map((item) =>
                            item.id === q.id ? { ...item, points: pts } : item
                          ),
                        }));
                      }}
                      className="px-2.5 py-1 rounded-lg border border-[#D8C8FF] text-xs font-bold"
                    >
                      {[5, 10, 15, 20, 25].map((p) => (
                        <option key={p} value={p}>
                          {p} pts
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingGame((prev) => ({
                        ...prev,
                        questions: prev.questions.filter((item) => item.id !== q.id),
                      }))
                    }
                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                    aria-label="Remove question"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-[#584B7A]">
                        {isKm ? 'សំណួរ' : 'Question'}
                      </label>
                      <button
                        type="button"
                        onClick={() => setMathTarget({ questionId: q.id, field: 'prompt' })}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#7B4EFF] hover:underline cursor-pointer"
                      >
                        <Sigma className="w-3 h-3" /> MathType
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={q.prompt}
                      onChange={(e) =>
                        setEditingGame((prev) => ({
                          ...prev,
                          questions: prev.questions.map((item) =>
                            item.id === q.id ? { ...item, prompt: e.target.value } : item
                          ),
                        }))
                      }
                      placeholder={isKm ? 'វាយសំណួរទីនេះ...' : "e.g. I'm black and white..."}
                      className="w-full px-3 py-2 rounded-xl border border-[#D8C8FF] text-sm focus:outline-none focus:border-[#7B4EFF]"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-[#584B7A]">
                        {isKm ? 'ចម្លើយ' : 'Answer'}
                      </label>
                      <button
                        type="button"
                        onClick={() => setMathTarget({ questionId: q.id, field: 'answer' })}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0694A2] hover:underline cursor-pointer"
                      >
                        <Sigma className="w-3 h-3" /> MathType
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={q.answer}
                      onChange={(e) =>
                        setEditingGame((prev) => ({
                          ...prev,
                          questions: prev.questions.map((item) =>
                            item.id === q.id ? { ...item, answer: e.target.value } : item
                          ),
                        }))
                      }
                      placeholder={isKm ? 'វាយចម្លើយទីនេះ...' : 'e.g. Zebra'}
                      className="w-full px-3 py-2 rounded-xl border border-[#D8C8FF] text-sm focus:outline-none focus:border-[#0694A2]"
                    />
                  </div>
                </div>

                {/* Optional image upload */}
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F3ECFF] text-[#6B3FE8] text-xs font-bold cursor-pointer hover:bg-[#E4D8FF]">
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>{isKm ? 'បញ្ចូលរូបភាព' : 'Upload Image'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          setEditingGame((prev) => ({
                            ...prev,
                            questions: prev.questions.map((item) =>
                              item.id === q.id
                                ? { ...item, imageUrl: String(reader.result) }
                                : item
                            ),
                          }));
                        };
                        reader.readAsDataURL(file);
                      }}
                    />
                  </label>
                  {q.imageUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setEditingGame((prev) => ({
                          ...prev,
                          questions: prev.questions.map((item) =>
                            item.id === q.id ? { ...item, imageUrl: undefined } : item
                          ),
                        }))
                      }
                      className="text-xs font-semibold text-rose-500 hover:underline cursor-pointer"
                    >
                      {isKm ? 'ដករូបចេញ' : 'Remove image'}
                    </button>
                  )}
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={() =>
                setEditingGame((prev) => ({
                  ...prev,
                  questions: [
                    ...prev.questions,
                    { id: createBaamboozleId('q'), prompt: '', answer: '', points: 15 },
                  ],
                }))
              }
              className="w-full py-3.5 rounded-2xl border-2 border-dashed border-[#7B4EFF]/50 text-[#6B3FE8] font-extrabold text-sm hover:bg-white cursor-pointer"
            >
              + {isKm ? 'បន្ថែមសំណួរ' : 'Add Question Tile'}
            </button>
          </div>
        </section>
      )}

      {/* ── VIEW 4: LIVE ONE-SCREEN BOARD (MATCHING SCREENSHOTS 3, 4, 5) ─ */}
      {view === 'play' && activeGame && (
        <section className="flex-1 max-w-[1160px] w-full mx-auto px-3 sm:px-6 py-5 sm:py-8 flex flex-col justify-center">
          {/* Outer signature purple game frame matching screenshots 3, 4, 5 */}
          <div className="w-full rounded-[28px] border-[8px] sm:border-[12px] border-[#7B4EFF] bg-[#EFEFEF] shadow-2xl overflow-hidden flex flex-col min-h-[540px]">
            {/* Golden Scoreboard Bar (#F7C552) */}
            <div className="relative bg-[#F7C552] px-3 sm:px-6 py-3 flex items-center justify-between gap-3 border-b-2 border-[#E3B23C]">
              <div
                className={`flex-1 flex items-center ${
                  teams.length > 4
                    ? 'flex-wrap justify-center gap-2'
                    : 'justify-around gap-2 sm:gap-4'
                }`}
              >
                {teams.map((team, idx) => {
                  const isActive = idx === turnIndex && !gameFinished;
                  const teamColor = TEAM_BADGE_COLORS[idx % TEAM_BADGE_COLORS.length];
                  return (
                    <button
                      key={team.id}
                      type="button"
                      onClick={() => setTurnIndex(idx)}
                      className={`flex flex-col items-center cursor-pointer transition-transform active:scale-95 ${
                        teams.length > 4 ? 'min-w-[82px]' : ''
                      }`}
                      title={isKm ? 'ចុចដើម្បីប្តូរវេនក្រុម' : 'Click to set active turn'}
                    >
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md font-display font-black whitespace-nowrap transition-colors ${
                          teams.length > 4
                            ? 'px-2.5 py-0.5 text-xs sm:text-sm'
                            : 'px-3 sm:px-5 py-1 text-base sm:text-xl'
                        } ${
                          isActive
                            ? 'bg-[#0694A2] text-white shadow-sm'
                            : 'text-[#3B3328]'
                        }`}
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: isActive ? '#FFC800' : teamColor }}
                        />
                        <span className="truncate max-w-[110px]">{team.name}</span>
                      </span>
                      <span
                        className={`font-mono font-black tabular-nums text-[#2F2A22] mt-0.5 leading-none ${
                          teams.length > 4 ? 'text-lg sm:text-xl' : 'text-2xl sm:text-3xl'
                        }`}
                      >
                        {team.score}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Right circular orange icon controls matching screenshots */}
              <div className="flex flex-col gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setView('games')}
                  title={isKm ? 'ចាកចេញ' : 'Exit Game'}
                  className="w-7 h-7 rounded-full bg-[#FF9F43] hover:bg-[#F58B27] text-white flex items-center justify-center shadow-sm cursor-pointer"
                >
                  <X className="w-4 h-4 stroke-[3]" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowScoreEditor(true)}
                  title={isKm ? 'កែពិន្ទុ' : 'Edit Scores'}
                  className="w-7 h-7 rounded-full bg-[#FF9F43] hover:bg-[#F58B27] text-white flex items-center justify-center shadow-sm cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSoundEnabled((v) => !v)}
                  title={isKm ? 'សំឡេង' : 'Toggle Sound'}
                  className="w-7 h-7 rounded-full bg-[#FF9F43] hover:bg-[#F58B27] text-white flex items-center justify-center shadow-sm cursor-pointer"
                >
                  {soundEnabled ? (
                    <Volume2 className="w-3.5 h-3.5" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            {/* Stage Body: Tile Grid, Active Question Card, Power-Up Card, or Podium */}
            <div className="flex-1 p-4 sm:p-6 flex flex-col justify-center">
              {gameFinished ? (
                /* ── VICTORY PODIUM ── */
                <div className="max-w-xl mx-auto w-full bg-white rounded-2xl shadow-lg p-6 sm:p-8 text-center space-y-6">
                  <div className="w-16 h-16 mx-auto rounded-full bg-[#FFC800]/25 text-[#D97706] flex items-center justify-center">
                    <Trophy className="w-9 h-9" />
                  </div>
                  <div>
                    <h2 className="font-display font-black text-3xl text-[#2D1B69]">
                      {isKm ? 'អបអរសាទរអ្នកឈ្នះ!' : 'Game Complete!'}
                    </h2>
                    <p className="text-sm font-bold text-[#0694A2] mt-1">
                      {rankedTeams[0]?.name} — {rankedTeams[0]?.score} pts
                    </p>
                  </div>
                  <div
                    className={`gap-2.5 max-h-[50vh] overflow-y-auto pr-1 ${
                      rankedTeams.length > 6 ? 'grid grid-cols-1 sm:grid-cols-2' : 'space-y-2.5'
                    }`}
                  >
                    {rankedTeams.map((t, rank) => (
                      <div
                        key={t.id}
                        className={`flex items-center justify-between px-4 py-2.5 rounded-xl font-bold ${
                          rank === 0
                            ? 'bg-[#FFC800] text-[#2D1B69]'
                            : 'bg-[#F3ECFF] text-[#4B28B5]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <span className="font-mono font-black shrink-0">#{rank + 1}</span>
                          <span className="truncate">{t.name}</span>
                        </span>
                        <span className="font-mono font-black text-xl tabular-nums shrink-0 ml-2">
                          {t.score}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        buildBoardAndStart(
                          activeGame,
                          teamCount,
                          gameMode,
                          gridSize,
                          shuffleTiles
                        )
                      }
                      className="px-6 py-3 rounded-full bg-[#7B4EFF] hover:bg-[#6538EB] text-white font-extrabold text-sm inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>{isKm ? 'លេងម្តងទៀត' : 'Play Again'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setView('games')}
                      className="px-6 py-3 rounded-full bg-white border-2 border-[#D8C8FF] text-[#4B28B5] font-extrabold text-sm cursor-pointer"
                    >
                      {isKm ? 'ជ្រើសហ្គេមផ្សេង' : 'Pick Another Game'}
                    </button>
                  </div>
                </div>
              ) : activeTile ? (
                /* ── ACTIVE QUESTION OR POWER-UP CARD (MATCHING SCREENSHOTS 3 & 5) ── */
                activeTile.kind === 'question' && activeTile.question ? (
                  <div className="max-w-3xl w-full mx-auto space-y-4">
                    <div className="rounded-xl overflow-hidden shadow-lg bg-white">
                      {/* Vivid blue tile number bar */}
                      <div className="bg-[#1D7BE8] text-white px-4 py-2 flex items-center justify-between">
                        <span className="text-xs font-bold opacity-85 font-mono">
                          +{activeTile.question.points} pts
                        </span>
                        <span className="font-display font-black text-xl text-[#FFC800] font-mono tabular-nums">
                          {activeTile.number}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTile(null);
                            setAnswerRevealed(false);
                          }}
                          className="p-1 rounded hover:bg-white/20 cursor-pointer"
                          aria-label="Close card"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Question Body */}
                      <div className="px-6 py-8 sm:py-10 text-center space-y-5">
                        {activeTile.question.imageUrl && (
                          <div className="max-w-md mx-auto rounded-xl overflow-hidden shadow-sm border border-slate-200 bg-slate-50">
                            <img
                              src={activeTile.question.imageUrl}
                              alt="Question illustration"
                              referrerPolicy="no-referrer"
                              className="w-full max-h-72 object-contain bg-white mx-auto"
                            />
                          </div>
                        )}
                        <div className="font-serif font-bold text-xl sm:text-3xl text-[#2D2D2D] leading-relaxed whitespace-pre-line">
                          <MathText text={activeTile.question.prompt} />
                        </div>
                      </div>
                    </div>

                    {/* Revealed Answer Card (matching screenshot 3) */}
                    {answerRevealed ? (
                      <>
                        <div className="rounded-xl bg-white shadow-md px-6 py-4 text-center">
                          <div className="font-serif font-bold text-2xl sm:text-3xl text-[#0694A2] whitespace-pre-line">
                            <MathText text={activeTile.question.answer} />
                          </div>
                        </div>
                        <div className="flex items-center justify-center gap-4 pt-1">
                          <button
                            type="button"
                            onClick={() => handleScoreQuestion(false)}
                            className="min-w-[130px] px-7 py-3 rounded-full bg-[#F5495C] hover:bg-[#E03549] text-white font-extrabold text-base shadow-[0_4px_0_#C82337] active:translate-y-0.5 cursor-pointer"
                          >
                            {isKm ? '✗ ខុស (Oops!)' : 'Oops!'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleScoreQuestion(true)}
                            className="min-w-[130px] px-7 py-3 rounded-full bg-[#08C48C] hover:bg-[#05A877] text-white font-extrabold text-base shadow-[0_4px_0_#04835D] active:translate-y-0.5 cursor-pointer"
                          >
                            {isKm ? '✓ ត្រូវ (Okay!)' : 'Okay!'}
                          </button>
                        </div>
                      </>
                    ) : (
                      /* Blue Check button (matching screenshot 5) */
                      <div className="flex justify-center pt-1">
                        <button
                          type="button"
                          onClick={handleRevealAnswer}
                          className="min-w-[150px] px-8 py-3 rounded-full bg-[#1D7BE8] hover:bg-[#1668C7] text-white font-extrabold text-base shadow-[0_4px_0_#13529E] inline-flex items-center justify-center gap-2 active:translate-y-0.5 cursor-pointer"
                        >
                          <Search className="w-4 h-4 stroke-[3]" />
                          <span>{isKm ? 'ពិនិត្យចម្លើយ' : 'Check'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  /* ── POWER-UP SURPRISE CARD ── */
                  activeTile.powerUp && (
                    <div className="max-w-lg w-full mx-auto rounded-2xl overflow-hidden shadow-xl bg-white text-center">
                      <div
                        className="px-6 py-4 text-white flex items-center justify-between"
                        style={{ backgroundColor: activeTile.powerUp.color }}
                      >
                        <span className="font-mono font-bold text-sm">
                          #{activeTile.number}
                        </span>
                        <span className="font-display font-black text-lg uppercase tracking-wide">
                          Power-Up!
                        </span>
                        <span className="w-5" />
                      </div>
                      <div className="p-8 space-y-5">
                        <div
                          className="w-20 h-20 mx-auto rounded-2xl flex items-center justify-center text-white shadow-md"
                          style={{ backgroundColor: activeTile.powerUp.color }}
                        >
                          {activeTile.powerUp.type === 'swap' ? (
                            <Repeat className="w-10 h-10" />
                          ) : activeTile.powerUp.type === 'give15' ? (
                            <Gift className="w-10 h-10" />
                          ) : (
                            <Zap className="w-10 h-10" />
                          )}
                        </div>
                        <div>
                          <h3 className="font-display font-black text-3xl text-[#2D1B69]">
                            {isKm ? activeTile.powerUp.titleKm : activeTile.powerUp.title}
                          </h3>
                          <p className="text-sm font-semibold text-[#584B7A] mt-1.5">
                            {isKm ? activeTile.powerUp.descKm : activeTile.powerUp.desc}
                          </p>
                        </div>

                        {activeTile.powerUp.needsTargetTeam ? (
                          <div className="space-y-2.5 pt-2">
                            <div className="text-xs font-bold uppercase tracking-wide text-[#6B5B95]">
                              {isKm ? 'ជ្រើសរើសក្រុមគោលដៅ៖' : 'Choose a team:'}
                            </div>
                            <div className="flex flex-wrap justify-center gap-2.5">
                              {teams.map((t, idx) =>
                                idx === turnIndex ? null : (
                                  <button
                                    key={t.id}
                                    type="button"
                                    onClick={() => handleApplyPowerUp(idx)}
                                    className="px-5 py-2.5 rounded-xl bg-[#7B4EFF] hover:bg-[#6538EB] text-white font-bold text-sm cursor-pointer"
                                  >
                                    {t.name} ({t.score})
                                  </button>
                                )
                              )}
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleApplyPowerUp()}
                            className="px-8 py-3 rounded-full bg-[#08C48C] hover:bg-[#059669] text-white font-extrabold text-base shadow-[0_4px_0_#04835D] cursor-pointer"
                          >
                            {isKm ? 'យល់ព្រម!' : 'Apply!'}
                          </button>
                        )}
                      </div>
                    </div>
                  )
                )
              ) : (
                /* ── COLORFUL NUMBERED / STICKER TILE BOARD (MATCHING SCREENSHOT 4) ── */
                <div className={`grid ${gridColsClass} gap-3 sm:gap-4 h-full`}>
                  {tiles.map((tile) => (
                    <button
                      key={tile.number}
                      type="button"
                      disabled={tile.revealed}
                      onClick={() => handlePickTile(tile)}
                      style={{ backgroundColor: tile.color }}
                      className={`relative min-h-[110px] sm:min-h-[132px] rounded-2xl shadow-[0_5px_0_rgba(0,0,0,0.16)] flex items-center justify-center transition-transform ${
                        tile.revealed
                          ? 'opacity-90 cursor-default'
                          : 'hover:scale-[1.03] active:scale-[0.98] cursor-pointer'
                      }`}
                    >
                      {tile.revealed ? (
                        <TileSticker index={tile.stickerIndex} />
                      ) : (
                        <span className="font-display font-black text-4xl sm:text-5xl text-white drop-shadow-[0_2px_0_rgba(0,0,0,0.2)] tabular-nums">
                          {tile.number}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
              {powerUpMessage && (
                <div className="text-center text-sm font-bold text-[#7B4EFF] mt-3">
                  {powerUpMessage}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ── MODAL: PRE-GAME SETUP ────────────────────────────────────── */}
      {setupGame && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setSetupGame(null)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden text-[#2D1B69]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#7B4EFF] text-white px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-display font-black text-xl">{setupGame.title}</h3>
                <p className="text-xs text-white/80">
                  {setupGame.questions.length} {isKm ? 'សំណួរ' : 'questions'} · {setupGame.code}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSetupGame(null)}
                className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-5 max-h-[78vh] overflow-y-auto">
              {/* Team Count (2 up to 12 teams) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-extrabold uppercase tracking-wide text-[#6B5B95]">
                    {isKm ? `ចំនួនក្រុម (${teamCount} ក្រុម)` : `Teams (${teamCount})`}
                  </label>
                  <div className="inline-flex items-center gap-1.5 bg-[#F3ECFF] rounded-full p-1">
                    <button
                      type="button"
                      disabled={teamCount <= 2}
                      onClick={() => setTeamCount((c) => Math.max(2, c - 1))}
                      aria-label={isKm ? 'បន្ថយក្រុម' : 'Decrease teams'}
                      className="w-6 h-6 rounded-full bg-white text-[#6B3FE8] flex items-center justify-center shadow-sm cursor-pointer disabled:opacity-40"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="font-mono font-black text-xs text-[#2D1B69] min-w-[24px] text-center tabular-nums">
                      {teamCount}
                    </span>
                    <button
                      type="button"
                      disabled={teamCount >= MAX_BAAMBOOZLE_TEAMS}
                      onClick={() => setTeamCount((c) => Math.min(MAX_BAAMBOOZLE_TEAMS, c + 1))}
                      aria-label={isKm ? 'បន្ថែមក្រុម' : 'Increase teams'}
                      className="w-6 h-6 rounded-full bg-white text-[#6B3FE8] flex items-center justify-center shadow-sm cursor-pointer disabled:opacity-40"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {[2, 3, 4, 5, 6, 8].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setTeamCount(n)}
                      className={`py-2 rounded-xl font-black text-xs sm:text-sm cursor-pointer transition-colors ${
                        teamCount === n
                          ? 'bg-[#FFC800] text-[#2D1B69] shadow-[0_3px_0_#D9A500]'
                          : 'bg-[#F3ECFF] text-[#6B3FE8] hover:bg-[#E7DCFF]'
                      }`}
                    >
                      {n} {isKm ? 'ក្រុម' : 'Teams'}
                    </button>
                  ))}
                </div>
                <div
                  className={`grid gap-2 pt-1 ${
                    teamCount > 4 ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'
                  }`}
                >
                  {Array.from({ length: teamCount }).map((_, idx) => (
                    <div key={idx} className="relative flex items-center">
                      <span
                        className="w-2.5 h-2.5 rounded-full absolute left-2.5 pointer-events-none"
                        style={{ backgroundColor: TEAM_BADGE_COLORS[idx % TEAM_BADGE_COLORS.length] }}
                      />
                      <input
                        type="text"
                        value={teamDraftNames[idx] ?? `Team ${idx + 1}`}
                        onChange={(e) => {
                          const copy = [...teamDraftNames];
                          copy[idx] = e.target.value;
                          setTeamDraftNames(copy);
                        }}
                        className="w-full pl-6 pr-2.5 py-1.5 rounded-lg border border-[#D8C8FF] text-xs font-bold focus:outline-none focus:border-[#7B4EFF]"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Game Mode */}
              <div className="space-y-2">
                <label className="text-xs font-extrabold uppercase tracking-wide text-[#6B5B95]">
                  {isKm ? 'ទម្រង់លេង' : 'Mode'}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'classic' as BaamboozleMode, label: isKm ? 'Classic' : 'Classic' },
                    { id: 'jr' as BaamboozleMode, label: isKm ? 'Classic Jr' : 'Classic Jr' },
                    { id: 'quiz' as BaamboozleMode, label: isKm ? 'សំណួរសុទ្ធ' : 'Quiz Only' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setGameMode(m.id)}
                      className={`py-2.5 rounded-xl font-bold text-xs cursor-pointer ${
                        gameMode === m.id
                          ? 'bg-[#0694A2] text-white'
                          : 'bg-[#F3ECFF] text-[#584B7A]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Grid Size */}
              <div className="space-y-2">
                <label className="text-xs font-extrabold uppercase tracking-wide text-[#6B5B95]">
                  {isKm ? 'ចំនួនក្រឡា' : 'Grid Size'}
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {([9, 12, 16, 24] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setGridSize(sz)}
                      className={`py-2 rounded-xl font-mono font-black text-sm cursor-pointer ${
                        gridSize === sz
                          ? 'bg-[#1D7BE8] text-white'
                          : 'bg-[#F3ECFF] text-[#584B7A]'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="inline-flex items-center gap-2 text-sm font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shuffleTiles}
                    onChange={(e) => setShuffleTiles(e.target.checked)}
                    className="accent-[#7B4EFF] w-4 h-4"
                  />
                  <span>{isKm ? 'ច្របល់ក្រឡា' : 'Shuffle tiles'}</span>
                </label>
                <button
                  type="button"
                  onClick={() =>
                    buildBoardAndStart(setupGame, teamCount, gameMode, gridSize, shuffleTiles)
                  }
                  className="px-8 py-3 rounded-full bg-[#08C48C] hover:bg-[#059669] text-white font-black text-base shadow-[0_4px_0_#04835D] cursor-pointer"
                >
                  {isKm ? 'ចាប់ផ្តើម!' : 'Play!'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: SCORE EDITOR (✎) ─────────────────────────────────── */}
      {showScoreEditor && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setShowScoreEditor(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden text-[#2D1B69]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#F7C552] px-5 py-3.5 flex items-center justify-between">
              <h3 className="font-display font-black text-lg">
                {isKm ? 'កែប្រែពិន្ទុ & ឈ្មោះក្រុម' : 'Edit Team Scores'}
              </h3>
              <button
                type="button"
                onClick={() => setShowScoreEditor(false)}
                className="p-1 rounded hover:bg-black/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3 max-h-[65vh] overflow-y-auto">
              {teams.map((team, idx) => (
                <div
                  key={team.id}
                  className="flex items-center gap-2 bg-[#FAF7FF] border border-[#E4D8FF] rounded-xl p-2.5"
                >
                  <input
                    type="text"
                    value={team.name}
                    onChange={(e) =>
                      setTeams((prev) =>
                        prev.map((t, i) => (i === idx ? { ...t, name: e.target.value } : t))
                      )
                    }
                    className="flex-1 min-w-0 px-2 py-1 text-sm font-bold bg-white border border-[#D8C8FF] rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setTeams((prev) =>
                        prev.map((t, i) =>
                          i === idx ? { ...t, score: Math.max(0, t.score - 5) } : t
                        )
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-rose-100 text-rose-700 font-black text-xs cursor-pointer"
                  >
                    -5
                  </button>
                  <input
                    type="number"
                    value={team.score}
                    onChange={(e) =>
                      setTeams((prev) =>
                        prev.map((t, i) =>
                          i === idx ? { ...t, score: Number(e.target.value) || 0 } : t
                        )
                      )
                    }
                    className="w-16 text-center py-1 font-mono font-black text-sm border border-[#D8C8FF] rounded-lg bg-white"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setTeams((prev) =>
                        prev.map((t, i) => (i === idx ? { ...t, score: t.score + 5 } : t))
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-700 font-black text-xs cursor-pointer"
                  >
                    +5
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => setShowScoreEditor(false)}
                className="w-full py-2.5 rounded-xl bg-[#7B4EFF] text-white font-extrabold text-sm cursor-pointer"
              >
                {isKm ? 'រួចរាល់' : 'Done'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: STANDALONE QR CODE & SHARE LINK ───────────────────── */}
      {shareGame && !showProjectorQr && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setShareGame(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden text-[#2D1B69]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#FFC800] px-5 py-4 flex items-center justify-between border-b border-[#EAB600]">
              <div className="flex items-center gap-2">
                <QrCode className="w-5 h-5 text-[#7B4EFF]" />
                <h3 className="font-display font-black text-base">
                  {isKm ? 'Link & QR ដាច់ដោយឡែក' : 'Share Baamboozle Link & QR'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShareGame(null)}
                className="p-1 rounded hover:bg-black/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-center">
              <div>
                <select
                  value={shareGame.id}
                  onChange={(e) => {
                    const g = allGames.find((x) => x.id === e.target.value);
                    if (g) {
                      setShareGame(g);
                      setCopiedLink(false);
                    }
                  }}
                  className="w-full px-3 py-2 text-sm font-bold rounded-xl border border-[#D8C8FF] bg-[#FAF7FF]"
                >
                  {allGames.map((g) => (
                    <option key={g.id} value={g.id}>
                      [{g.code}] {g.title}
                    </option>
                  ))}
                </select>
              </div>
              {isSharePrivate && (
                <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-left text-xs text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    {isKm
                      ? 'តំណ ais-dev ជា Private Preview។ សូមបិទភ្ជាប់ Link សាធារណៈ (ais-pre-...) ខាងក្រោម។'
                      : 'Private preview URL detected. Paste your shared/published public URL below.'}
                  </span>
                </div>
              )}
              <div className="text-3xl font-mono font-black tracking-[0.18em] text-[#7B4EFF]">
                {shareGame.code}
              </div>
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt="Baamboozle QR"
                  className="w-48 h-48 mx-auto rounded-2xl border-2 border-[#E4D8FF] p-2 bg-white"
                />
              )}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={activeShareUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 px-3 py-2 text-xs font-mono bg-[#FAF7FF] border border-[#D8C8FF] rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(activeShareUrl).then(() => {
                      setCopiedLink(true);
                      if (shareGame) {
                        onLogSharedLink?.({
                          title: shareGame.title,
                          tool: 'baamboozle',
                          code: shareGame.code,
                          url: activeShareUrl,
                        });
                      }
                      onNotify(isKm ? 'បានចម្លង Link!' : 'Link copied!');
                      setTimeout(() => setCopiedLink(false), 1800);
                    });
                  }}
                  className="px-3 py-2 rounded-lg bg-[#7B4EFF] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedLink ? (isKm ? 'រួច' : 'Copied') : isKm ? 'ចម្លង' : 'Copy'}</span>
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={handleDownloadPoster}
                  className="py-2 px-2 rounded-xl bg-[#FFC800] text-[#2D1B69] text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isKm ? 'ទាញយក' : 'PNG'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowProjectorQr(true)}
                  className="py-2 px-2 rounded-xl bg-[#F3ECFF] text-[#6B3FE8] text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>{isKm ? 'បញ្ចាំងធំ' : 'Project'}</span>
                </button>
                <a
                  href={activeShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2 px-2 rounded-xl border border-[#D8C8FF] text-[#4B28B5] text-xs font-extrabold inline-flex items-center justify-center gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{isKm ? 'បើក' : 'Open'}</span>
                </a>
              </div>
              <div className="space-y-1 text-left pt-2 border-t border-[#F0E6FF]">
                <label className="flex items-center gap-1 text-[11px] font-bold text-[#6B5B95]">
                  <Globe className="w-3 h-3" />
                  <span>{isKm ? 'Public App URL' : 'Public App URL'}</span>
                </label>
                <input
                  type="url"
                  value={publicUrl}
                  onChange={(e) => {
                    setPublicUrl(e.target.value);
                    try {
                      localStorage.setItem(STORAGE_PUBLIC_URL_KEY, e.target.value);
                    } catch {
                      // ignore
                    }
                  }}
                  placeholder="https://ais-pre-...run.app"
                  className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-[#D8C8FF]"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── FULLSCREEN PROJECTOR QR POSTER ───────────────────────────── */}
      {shareGame && showProjectorQr && (
        <div className="fixed inset-0 z-[60] bg-[#FFC800] text-[#2D1B69] flex flex-col items-center justify-center p-6 text-center">
          <button
            type="button"
            onClick={() => setShowProjectorQr(false)}
            className="absolute top-5 right-5 px-4 py-2 rounded-full bg-[#7B4EFF] text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Minimize2 className="w-4 h-4" />
            <span>{isKm ? 'បិទ' : 'Exit'}</span>
          </button>
          <div className="text-4xl font-display font-black text-[#7B4EFF]">Baamboozle</div>
          <h2 className="font-display font-black text-3xl sm:text-5xl mt-3">{shareGame.title}</h2>
          <div className="mt-6 bg-white rounded-3xl p-5 shadow-2xl">
            {qrDataUrl && <img src={qrDataUrl} alt="QR" className="w-72 h-72 sm:w-80 sm:h-80" />}
          </div>
          <div className="mt-5 text-5xl sm:text-6xl font-mono font-black tracking-[0.2em] text-[#7B4EFF]">
            {shareGame.code}
          </div>
        </div>
      )}

      {/* ── MODAL: QUICK BULK IMPORT (PASTE OR CSV/TXT — NO LOGIN) ───── */}
      {importOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setImportOpen(false)}
        >
          <div
            className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl overflow-hidden text-[#2D1B69]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#08C48C] text-white px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-display font-black text-xl">
                  {isKm ? 'នាំចូលសំណួររហ័ស (មិនបាច់ Login)' : 'Quick Import Questions (No Login)'}
                </h3>
                <p className="text-xs text-white/90">
                  {isKm
                    ? 'ចម្លងពី Word, Excel, Google Sheets ឬវេបសាយផ្សេងៗ រួចបិទភ្ជាប់មកទីនេះ'
                    : 'Paste from Word, Excel, Google Sheets, or any lesson page'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/20 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 max-h-[78vh] overflow-y-auto">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-extrabold text-[#6B5B95] mb-1">
                    {isKm ? 'ឈ្មោះហ្គេម' : 'Game Title'}
                  </label>
                  <input
                    type="text"
                    value={importTitle}
                    onChange={(e) => setImportTitle(e.target.value)}
                    placeholder={isKm ? 'ឧ. វេយ្យាករណ៍អង់គ្លេស ថ្នាក់ទី ៩' : 'e.g. Grade 9 English Review'}
                    className="w-full px-3 py-2 rounded-xl border border-[#D8C8FF] text-sm font-semibold focus:outline-none focus:border-[#08C48C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-[#6B5B95] mb-1">
                    {isKm ? 'ប្រភេទមេរៀន' : 'Category'}
                  </label>
                  <select
                    value={importCategory}
                    onChange={(e) => setImportCategory(e.target.value as BaamboozleCategory)}
                    className="w-full px-3 py-2 rounded-xl border border-[#D8C8FF] text-sm font-semibold bg-white focus:outline-none focus:border-[#08C48C]"
                  >
                    {BAAMBOOZLE_CATEGORIES.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {isKm ? cat.labelKm : cat.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-extrabold text-[#6B5B95]">
                    {isKm
                      ? 'បិទភ្ជាប់សំណួរ ១ ជួរ = ១ សំណួរ (ប្រើ | ឬ Tab ឬ ::)'
                      : 'One question per line (separate with |, Tab, or ::)'}
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#EDE5FF] hover:bg-[#DFD2FF] text-[#5B21B6] text-xs font-bold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{isKm ? 'ជ្រើសឯកសារ .TXT / .CSV' : 'Upload .TXT / .CSV'}</span>
                    <input
                      type="file"
                      accept=".txt,.csv,.tsv"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          setImportRawText(String(reader.result || ''));
                          if (!importTitle) {
                            setImportTitle(file.name.replace(/\.[^.]+$/, ''));
                          }
                        };
                        reader.readAsText(file);
                      }}
                    />
                  </label>
                </div>
                <textarea
                  rows={8}
                  value={importRawText}
                  onChange={(e) => setImportRawText(e.target.value)}
                  placeholder={
                    isKm
                      ? `តើរាជធានីនៃប្រទេសកម្ពុជា គឺអ្វី? | ភ្នំពេញ\nWhat is 5 x 6? | 30 | 20\nតើទឹកពុះនៅប៉ុន្មានអង្សាសេ? | 100°C`
                      : `What is the capital of Cambodia? | Phnom Penh\nWhat is 5 x 6? | 30 | 20\nWater boils at what temperature? | 100°C`
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#D8C8FF] text-sm font-mono focus:outline-none focus:border-[#08C48C]"
                />
              </div>

              <div className="bg-[#F8F5FF] border border-[#E4D8FF] rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-[#5B21B6]">
                    {isKm
                      ? `រកឃើញសំណួរត្រឹមត្រូវ៖ ${parsedImportQuestions.length} សំណួរ`
                      : `Detected valid questions: ${parsedImportQuestions.length}`}
                  </span>
                  <span className="text-[#059669]">
                    {isKm ? 'គាំទ្រ MathType ($...$)' : 'Supports MathType ($...$)'}
                  </span>
                </div>
                {parsedImportQuestions.length > 0 && (
                  <div className="space-y-1 max-h-28 overflow-y-auto text-xs">
                    {parsedImportQuestions.slice(0, 5).map((q, idx) => (
                      <div
                        key={q.id}
                        className="flex items-center justify-between gap-2 bg-white rounded-lg px-2.5 py-1 border border-[#E4D8FF]"
                      >
                        <span className="truncate font-semibold text-[#2D1B69]">
                          {idx + 1}. {q.prompt}
                        </span>
                        <span className="truncate max-w-[40%] text-[#0694A2] font-bold">
                          → {q.answer}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="px-4 py-2.5 rounded-full border border-[#D8C8FF] text-[#584B7A] font-bold text-sm cursor-pointer"
                >
                  {isKm ? 'បោះបង់' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={parsedImportQuestions.length === 0}
                  onClick={handleSaveImportedGame}
                  className="px-6 py-2.5 rounded-full bg-[#08C48C] hover:bg-[#059669] text-white font-extrabold text-sm shadow-[0_3px_0_#04835D] cursor-pointer disabled:opacity-50"
                >
                  {isKm
                    ? `រក្សាទុក & លេង (${parsedImportQuestions.length})`
                    : `Save & Ready (${parsedImportQuestions.length})`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MATHTYPE MODAL FOR EDITOR ────────────────────────────────── */}
      {mathTarget && (
        <MathTypeModal
          language={isKm ? 'km' : 'en'}
          targetLabel={isKm ? 'Baamboozle — រូបមន្ត' : 'Baamboozle Formula'}
          onInsertInline={(latex) => insertMath(latex, false)}
          onInsertDisplay={(latex) => insertMath(latex, true)}
          onClose={() => setMathTarget(null)}
        />
      )}
    </div>
  );
};
