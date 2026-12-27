import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  EyeOff,
  Play,
  RotateCcw,
  Shuffle,
  Trophy,
  Users,
  Volume2,
  Waves,
} from 'lucide-react';
import { WheelEntry, WheelSettings } from '../types/wheel';

interface SwimRaceGameProps {
  entries: WheelEntry[];
  settings: WheelSettings;
  onHideEntry?: (id: string) => void;
  onVictory?: () => void;
  onNotify: (msg: string) => void;
}

type RaceDistance = 25 | 50 | 100;
type RacePhase = 'ready' | 'countdown' | 'racing' | 'finished';

interface SwimmerState {
  id: string;
  label: string;
  lane: number;
  progress: number; // 0 to 1
  speed: number;
  baseSpeed: number;
  burstTimer: number;
  burstFactor: number;
  strokePhase: number;
  capColor: string;
  suitColor: string;
  skinColor: string;
  finishTime: number | null;
  finishRank: number | null;
  splashCooldown: number;
}

interface WaterParticle {
  x: number; // normalized 0..1 of pool width
  y: number; // lane index float
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'splash' | 'bubble';
}

const LANE_PALETTES = [
  { cap: '#EF4444', suit: '#B91C1C', skin: '#F2C197' },
  { cap: '#F59E0B', suit: '#D97706', skin: '#E5AE80' },
  { cap: '#10B981', suit: '#047857', skin: '#F5C9A3' },
  { cap: '#3B82F6', suit: '#1D4ED8', skin: '#DBA173' },
  { cap: '#8B5CF6', suit: '#6D28D9', skin: '#F0BC91' },
  { cap: '#EC4899', suit: '#BE185D', skin: '#E8B388' },
  { cap: '#14B8A6', suit: '#0F766E', skin: '#C98E63' },
  { cap: '#F97316', suit: '#C2410C', skin: '#F6CCA8' },
  { cap: '#6366F1', suit: '#4338CA', skin: '#DFA578' },
  { cap: '#84CC16', suit: '#4D7C0F', skin: '#EDB98E' },
];

const DISTANCE_DURATION_SEC: Record<RaceDistance, number> = {
  25: 6.8,
  50: 10.5,
  100: 15.0,
};

function createAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    return new AudioCtx();
  } catch {
    return null;
  }
}

export const SwimRaceGame: React.FC<SwimRaceGameProps> = ({
  entries,
  settings,
  onHideEntry,
  onVictory,
  onNotify,
}) => {
  const isKm = settings.language === 'km';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const raceElapsedRef = useRef<number>(0);
  const countdownTimerRef = useRef<number | null>(null);
  const finishedOrderRef = useRef<string[]>([]);
  const swimmersRef = useRef<SwimmerState[]>([]);
  const particlesRef = useRef<WaterParticle[]>([]);
  const phaseRef = useRef<RacePhase>('ready');

  const [distance, setDistance] = useState<RaceDistance>(50);
  const [laneMode, setLaneMode] = useState<'all' | 'preset' | 'custom'>('preset');
  const [maxLanes, setMaxLanes] = useState<number>(6);
  const [customLaneInput, setCustomLaneInput] = useState<string>('12');
  const [phase, setPhase] = useState<RacePhase>('ready');
  const [countdownText, setCountdownText] = useState<string>('');
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [heatSeed, setHeatSeed] = useState<number>(0);
  const [results, setResults] = useState<
    { id: string; label: string; rank: number; time: number; capColor: string }[]
  >([]);
  const [liveLeader, setLiveLeader] = useState<string>('');

  phaseRef.current = phase;

  const activeEntries = useMemo(
    () => entries.filter((e) => !e.hidden && e.label.trim().length > 0),
    [entries]
  );

  // Pick racers for the current heat (shuffled deterministically by heatSeed)
  const currentRacers = useMemo(() => {
    const pool = [...activeEntries];
    if (pool.length === 0) return [];
    if (heatSeed > 0) {
      let seed = heatSeed * 2654435761;
      for (let i = pool.length - 1; i > 0; i--) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const j = seed % (i + 1);
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
    }
    if (laneMode === 'all') {
      return pool;
    }
    const target = Math.max(2, maxLanes);
    return pool.slice(0, Math.min(target, pool.length));
  }, [activeEntries, laneMode, maxLanes, heatSeed]);

  const laneSelectValue =
    laneMode === 'all' ? 'all' : laneMode === 'custom' ? 'custom' : String(maxLanes);

  const handleLaneSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    if (val === 'all') {
      setLaneMode('all');
      return;
    }
    if (val === 'custom') {
      setLaneMode('custom');
      const fallback = Math.max(2, Math.min(activeEntries.length || 12, maxLanes || 12));
      setCustomLaneInput(String(fallback));
      setMaxLanes(fallback);
      return;
    }
    const parsed = Number(val);
    if (Number.isFinite(parsed) && parsed >= 2) {
      setLaneMode('preset');
      setMaxLanes(parsed);
    }
  };

  const handleCustomLaneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setCustomLaneInput(raw);
    const parsed = parseInt(raw, 10);
    if (Number.isFinite(parsed) && parsed >= 2) {
      setMaxLanes(Math.min(100, parsed));
    }
  };

  const handleCustomLaneBlur = () => {
    const parsed = parseInt(customLaneInput, 10);
    const maxAllowed = Math.max(2, activeEntries.length || 100);
    const clamped = Number.isFinite(parsed)
      ? Math.max(2, Math.min(maxAllowed, parsed))
      : Math.max(2, Math.min(maxAllowed, maxLanes || 6));
    setMaxLanes(clamped);
    setCustomLaneInput(String(clamped));
  };

  const playTone = useCallback(
    (freq: number, duration: number, type: OscillatorType = 'sine', gainScale = 0.25) => {
      if (settings.soundPreset === 'mute' || settings.soundVolume <= 0) return;
      try {
        if (!audioCtxRef.current) audioCtxRef.current = createAudioContext();
        const ctx = audioCtxRef.current;
        if (!ctx) return;
        if (ctx.state === 'suspended') void ctx.resume();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        const peak = Math.max(0.01, settings.soundVolume * gainScale);
        gain.gain.setValueAtTime(peak, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + duration);
      } catch {
        // ignore audio errors
      }
    },
    [settings.soundPreset, settings.soundVolume]
  );

  const playWhistle = useCallback(() => {
    if (settings.soundPreset === 'mute' || settings.soundVolume <= 0) return;
    try {
      if (!audioCtxRef.current) audioCtxRef.current = createAudioContext();
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      if (ctx.state === 'suspended') void ctx.resume();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2150, now);
      lfo.frequency.setValueAtTime(28, now);
      lfoGain.gain.setValueAtTime(110, now);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      gain.gain.setValueAtTime(Math.max(0.01, settings.soundVolume * 0.22), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      lfo.start(now);
      osc.stop(now + 0.5);
      lfo.stop(now + 0.5);
    } catch {
      // ignore
    }
  }, [settings.soundPreset, settings.soundVolume]);

  const playSplashNoise = useCallback(() => {
    if (settings.soundPreset === 'mute' || settings.soundVolume <= 0) return;
    try {
      if (!audioCtxRef.current) audioCtxRef.current = createAudioContext();
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      if (ctx.state === 'suspended') void ctx.resume();
      const sampleRate = ctx.sampleRate;
      const length = Math.floor(sampleRate * 0.35);
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleRate * 0.14));
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900;
      filter.Q.value = 0.8;
      const gain = ctx.createGain();
      gain.gain.value = Math.max(0.02, settings.soundVolume * 0.22);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();
    } catch {
      // ignore
    }
  }, [settings.soundPreset, settings.soundVolume]);

  const playVictoryFanfare = useCallback(() => {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      window.setTimeout(() => playTone(freq, 0.35, 'triangle', 0.22), i * 110);
    });
  }, [playTone]);

  const buildSwimmers = useCallback(
    (racers: WheelEntry[], dist: RaceDistance): SwimmerState[] => {
      const targetBase = 1 / DISTANCE_DURATION_SEC[dist];
      return racers.map((entry, idx) => {
        const pal = LANE_PALETTES[idx % LANE_PALETTES.length];
        return {
          id: entry.id,
          label: entry.label,
          lane: idx,
          progress: 0,
          speed: 0,
          baseSpeed: targetBase * (0.94 + Math.random() * 0.13),
          burstTimer: 0.4 + Math.random() * 1.4,
          burstFactor: 1,
          strokePhase: Math.random() * Math.PI * 2,
          capColor: pal.cap,
          suitColor: pal.suit,
          skinColor: pal.skin,
          finishTime: null,
          finishRank: null,
          splashCooldown: 0,
        };
      });
    },
    []
  );

  // Sync swimmers whenever lineup or distance changes in ready mode
  useEffect(() => {
    if (phase !== 'ready') return;
    swimmersRef.current = buildSwimmers(currentRacers, distance);
    particlesRef.current = [];
    finishedOrderRef.current = [];
    setResults([]);
    setElapsedSec(0);
    setLiveLeader('');
  }, [buildSwimmers, currentRacers, distance, phase]);

  const clearCountdown = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearTimeout(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearCountdown(), [clearCountdown]);

  const handleReset = useCallback(() => {
    clearCountdown();
    setPhase('ready');
    setCountdownText('');
    setElapsedSec(0);
    setResults([]);
    setLiveLeader('');
    finishedOrderRef.current = [];
    particlesRef.current = [];
    swimmersRef.current = buildSwimmers(currentRacers, distance);
  }, [buildSwimmers, clearCountdown, currentRacers, distance]);

  const handleShuffleHeat = useCallback(() => {
    if (activeEntries.length <= 1) return;
    clearCountdown();
    setPhase('ready');
    setCountdownText('');
    setHeatSeed((s) => s + 1);
    onNotify(
      isKm
        ? 'បានច្របល់ឈ្មោះអ្នកហែលទឹកជុំថ្មី!'
        : 'Shuffled a new heat of swimmers!'
    );
  }, [activeEntries.length, clearCountdown, isKm, onNotify]);

  const handleStartRace = useCallback(() => {
    if (currentRacers.length < 2) {
      onNotify(
        isKm
          ? 'សូមបញ្ចូលឈ្មោះសិស្សយ៉ាងតិច ២ នាក់នៅផ្ទាំងខាងស្ដាំ!'
          : 'Please add at least 2 student names in the right panel!'
      );
      return;
    }
    clearCountdown();
    swimmersRef.current = buildSwimmers(currentRacers, distance);
    particlesRef.current = [];
    finishedOrderRef.current = [];
    raceElapsedRef.current = 0;
    setResults([]);
    setElapsedSec(0);
    setLiveLeader('');
    setPhase('countdown');

    const steps = ['3', '2', '1', isKm ? 'ទៅ!' : 'GO!'];
    let stepIdx = 0;

    const runStep = () => {
      const label = steps[stepIdx];
      setCountdownText(label);
      if (stepIdx < 3) {
        playTone(440 + stepIdx * 90, 0.22, 'sine', 0.25);
        stepIdx += 1;
        countdownTimerRef.current = window.setTimeout(runStep, 680);
      } else {
        playWhistle();
        playSplashNoise();
        // Big dive splash for every swimmer!
        swimmersRef.current.forEach((s) => {
          for (let k = 0; k < 10; k++) {
            particlesRef.current.push({
              x: 0.02 + Math.random() * 0.025,
              y: s.lane + 0.5 + (Math.random() - 0.5) * 0.35,
              vx: 0.02 + Math.random() * 0.04,
              vy: (Math.random() - 0.5) * 1.1,
              radius: 2.5 + Math.random() * 3.5,
              alpha: 0.95,
              life: 0,
              maxLife: 0.45 + Math.random() * 0.35,
              kind: 'splash',
            });
          }
        });
        setPhase('racing');
        lastFrameRef.current = performance.now();
        countdownTimerRef.current = window.setTimeout(() => {
          setCountdownText('');
        }, 550);
      }
    };

    runStep();
  }, [
    buildSwimmers,
    clearCountdown,
    currentRacers,
    distance,
    isKm,
    onNotify,
    playSplashNoise,
    playTone,
    playWhistle,
  ]);

  // Draw Olympic pool + animated swimmers at 60fps
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let hudTick = 0;
    lastFrameRef.current = performance.now();

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameRef.current) / 1000));
      lastFrameRef.current = now;

      const cssW = canvas.clientWidth || 800;
      const swimmers = swimmersRef.current;
      const laneCount = Math.max(2, swimmers.length);
      const laneH =
        laneCount <= 8
          ? Math.max(54, Math.min(72, Math.floor(440 / laneCount)))
          : laneCount <= 16
            ? 46
            : 40;
      const headerH = 38;
      const footerH = 26;
      const cssH = headerH + laneCount * laneH + footerH;
      const rawDpr = Math.min(2, window.devicePixelRatio || 1);
      const dpr = cssH * rawDpr > 7000 ? Math.max(1, 7000 / cssH) : rawDpr;

      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
        canvas.style.height = `${cssH}px`;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      const startWallW = 54;
      const finishWallW = 30;
      const poolX = startWallW;
      const poolW = Math.max(160, cssW - startWallW - finishWallW);
      const poolY = headerH;
      const poolH = laneCount * laneH;

      // Update race physics when racing
      if (phaseRef.current === 'racing') {
        raceElapsedRef.current += dt;
        let unfinished = 0;

        for (const s of swimmers) {
          if (s.finishTime !== null) {
            // Gentle idle kick after touching wall
            s.strokePhase += dt * 2.5;
            continue;
          }
          unfinished += 1;

          s.burstTimer -= dt;
          if (s.burstTimer <= 0) {
            // Exciting randomized stamina surges for dramatic overtakes!
            const finalStretch = s.progress > 0.72;
            s.burstFactor = finalStretch
              ? 0.86 + Math.random() * 0.44
              : 0.78 + Math.random() * 0.46;
            s.burstTimer = 0.55 + Math.random() * 1.15;
          }

          const targetSpeed = s.baseSpeed * s.burstFactor;
          s.speed += (targetSpeed - s.speed) * Math.min(1, dt * 4.5);
          s.progress = Math.min(1, s.progress + s.speed * dt);
          s.strokePhase += dt * (6.5 + (s.speed / Math.max(0.01, s.baseSpeed)) * 4.5);

          // Wake bubbles & splashes
          s.splashCooldown -= dt;
          if (s.splashCooldown <= 0) {
            s.splashCooldown = 0.055;
            particlesRef.current.push({
              x: Math.max(0, s.progress - 0.03),
              y: s.lane + 0.5 + (Math.random() - 0.5) * 0.24,
              vx: -0.025 - Math.random() * 0.025,
              vy: (Math.random() - 0.5) * 0.25,
              radius: 2 + Math.random() * 3.2,
              alpha: 0.72,
              life: 0,
              maxLife: 0.55 + Math.random() * 0.35,
              kind: 'bubble',
            });
            if (Math.random() > 0.45) {
              particlesRef.current.push({
                x: s.progress + 0.01,
                y: s.lane + 0.5 + (Math.random() - 0.5) * 0.3,
                vx: -0.01 + Math.random() * 0.02,
                vy: (Math.random() - 0.5) * 0.65,
                radius: 1.8 + Math.random() * 2.2,
                alpha: 0.85,
                life: 0,
                maxLife: 0.25 + Math.random() * 0.2,
                kind: 'splash',
              });
            }
          }

          if (s.progress >= 1) {
            s.finishTime = raceElapsedRef.current;
            finishedOrderRef.current.push(s.id);
            s.finishRank = finishedOrderRef.current.length;
            // Touchpad splash burst
            for (let k = 0; k < 12; k++) {
              particlesRef.current.push({
                x: 0.99,
                y: s.lane + 0.5 + (Math.random() - 0.5) * 0.35,
                vx: -0.03 - Math.random() * 0.04,
                vy: (Math.random() - 0.5) * 1.1,
                radius: 2.2 + Math.random() * 3,
                alpha: 0.95,
                life: 0,
                maxLife: 0.45 + Math.random() * 0.25,
                kind: 'splash',
              });
            }
            if (s.finishRank === 1) {
              playVictoryFanfare();
              onVictory?.();
            } else {
              playTone(580, 0.14, 'triangle', 0.16);
            }
          }
        }

        hudTick += dt;
        if (hudTick >= 0.08) {
          hudTick = 0;
          setElapsedSec(raceElapsedRef.current);
          const ranked = [...swimmers].sort((a, b) => {
            if (a.finishRank !== null && b.finishRank !== null) return a.finishRank - b.finishRank;
            if (a.finishRank !== null) return -1;
            if (b.finishRank !== null) return 1;
            return b.progress - a.progress;
          });
          setLiveLeader(ranked[0]?.label || '');
        }

        if (unfinished === 0 && swimmers.length > 0) {
          setElapsedSec(raceElapsedRef.current);
          const finalResults = [...swimmers]
            .sort((a, b) => (a.finishRank || 999) - (b.finishRank || 999))
            .map((s) => ({
              id: s.id,
              label: s.label,
              rank: s.finishRank || 1,
              time: s.finishTime || raceElapsedRef.current,
              capColor: s.capColor,
            }));
          setResults(finalResults);
          setPhase('finished');
        }
      } else {
        // Gentle idle bobbing in ready/countdown mode
        for (const s of swimmers) {
          s.strokePhase += dt * 2.2;
        }
      }

      // Compute live ranks for lane badges
      const rankOrder = [...swimmers].sort((a, b) => {
        if (a.finishRank !== null && b.finishRank !== null) return a.finishRank - b.finishRank;
        if (a.finishRank !== null) return -1;
        if (b.finishRank !== null) return 1;
        return b.progress - a.progress;
      });
      const rankMap = new Map<string, number>();
      rankOrder.forEach((s, i) => rankMap.set(s.id, i + 1));

      // ─── 1. Pool deck top & bottom edges ───
      ctx.fillStyle = '#E5EEF5';
      ctx.fillRect(0, 0, cssW, cssH);

      // Distance markers header strip
      ctx.fillStyle = '#0B3A5C';
      ctx.fillRect(0, 0, cssW, headerH);
      ctx.font = '700 11px "Plus Jakarta Sans", "Noto Sans Khmer", sans-serif';
      ctx.fillStyle = '#BAE6FD';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const marks = [0, 0.25, 0.5, 0.75, 1];
      marks.forEach((m) => {
        const mx = poolX + m * poolW;
        const meterVal = Math.round(m * distance);
        ctx.fillText(m === 1 ? 'FINISH' : `${meterVal}m`, mx, headerH / 2);
      });

      // Bottom deck strip
      ctx.fillStyle = '#CBD9E6';
      ctx.fillRect(0, poolY + poolH, cssW, footerH);
      ctx.fillStyle = '#1E3A5F';
      ctx.font = '600 10px "Plus Jakarta Sans", "Noto Sans Khmer", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        isKm
          ? `អាងហែលទឹកប្រណាំង SmartClass KH • ចម្ងាយ ${distance}m`
          : `SmartClass KH Olympic Pool • ${distance}m Freestyle`,
        poolX + poolW / 2,
        poolY + poolH + footerH / 2
      );

      // ─── 2. Crystal turquoise pool water ───
      const waterGrad = ctx.createLinearGradient(0, poolY, 0, poolY + poolH);
      waterGrad.addColorStop(0, '#0EA5E9');
      waterGrad.addColorStop(0.5, '#0284C7');
      waterGrad.addColorStop(1, '#0369A1');
      ctx.fillStyle = waterGrad;
      ctx.fillRect(poolX, poolY, poolW, poolH);

      // Animated subtle water shimmer waves
      const t = now * 0.0014;
      ctx.save();
      ctx.beginPath();
      ctx.rect(poolX, poolY, poolW, poolH);
      ctx.clip();

      ctx.strokeStyle = 'rgba(224, 242, 254, 0.16)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 14; i++) {
        const waveY = poolY + ((i + 0.5) / 14) * poolH;
        ctx.beginPath();
        for (let x = poolX; x <= poolX + poolW; x += 28) {
          const offset = Math.sin(x * 0.025 + t * 2.1 + i * 0.9) * 3.5;
          if (x === poolX) ctx.moveTo(x, waveY + offset);
          else ctx.lineTo(x, waveY + offset);
        }
        ctx.stroke();
      }

      // Pool floor dark-blue lane guide stripes (centered in each lane)
      for (let i = 0; i < laneCount; i++) {
        const cy = poolY + i * laneH + laneH / 2;
        ctx.fillStyle = 'rgba(12, 74, 110, 0.45)';
        ctx.fillRect(poolX + 26, cy - 3, poolW - 52, 6);
        // Cross T-mark near each wall
        ctx.fillRect(poolX + 26, cy - 11, 5, 22);
        ctx.fillRect(poolX + poolW - 31, cy - 11, 5, 22);
      }

      // 5m backstroke flag dashed line
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      const flagX = poolX + poolW * 0.85;
      ctx.beginPath();
      ctx.moveTo(flagX, poolY);
      ctx.lineTo(flagX, poolY + poolH);
      ctx.stroke();
      ctx.setLineDash([]);

      // Update & draw wake bubbles/splashes
      const nextParticles: WaterParticle[] = [];
      for (const p of particlesRef.current) {
        p.life += dt;
        if (p.life >= p.maxLife) continue;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const lifeRatio = 1 - p.life / p.maxLife;
        const px = poolX + p.x * poolW;
        const py = poolY + p.y * laneH;
        ctx.fillStyle =
          p.kind === 'splash'
            ? `rgba(255, 255, 255, ${p.alpha * lifeRatio})`
            : `rgba(224, 242, 254, ${p.alpha * lifeRatio * 0.7})`;
        ctx.beginPath();
        ctx.arc(px, py, p.radius * (p.kind === 'bubble' ? 0.8 + (1 - lifeRatio) * 0.6 : lifeRatio), 0, Math.PI * 2);
        ctx.fill();
        nextParticles.push(p);
      }
      particlesRef.current = nextParticles;

      // ─── 3. Floating Olympic lane ropes (red/white/gold buoys) ───
      const isCompact = laneH < 48;
      const buoyH = isCompact ? 5 : 7;
      const buoyYOff = buoyH / 2;
      for (let i = 1; i < laneCount; i++) {
        const ropeY = poolY + i * laneH;
        const buoyW = 10;
        for (let bx = poolX; bx < poolX + poolW; bx += buoyW + 1.5) {
          const idx = Math.floor((bx - poolX) / (buoyW + 1.5));
          const bob = Math.sin(t * 3 + idx * 0.5 + i) * 0.8;
          const isEnd = bx - poolX < 55 || poolX + poolW - bx < 55;
          ctx.fillStyle = isEnd
            ? '#EF4444'
            : idx % 3 === 0
              ? '#FFFFFF'
              : i % 2 === 0
                ? '#FACC15'
                : '#38BDF8';
          ctx.beginPath();
          ctx.roundRect(bx, ropeY - buoyYOff + bob, buoyW, buoyH, 2.5);
          ctx.fill();
        }
      }
      ctx.restore();

      // ─── 4. Starting blocks (left wall) ───
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, poolY, startWallW, poolH);
      const blockPadY = isCompact ? 4 : 8;
      const blockFont = laneH < 43 ? '800 12px "Outfit", sans-serif' : isCompact ? '800 14px "Outfit", sans-serif' : '800 16px "Outfit", sans-serif';
      for (let i = 0; i < laneCount; i++) {
        const ly = poolY + i * laneH;
        const pal = LANE_PALETTES[i % LANE_PALETTES.length];
        ctx.fillStyle = '#E2E8F0';
        ctx.beginPath();
        ctx.roundRect(6, ly + blockPadY, startWallW - 12, laneH - blockPadY * 2, 5);
        ctx.fill();
        ctx.fillStyle = pal.cap;
        ctx.fillRect(startWallW - 10, ly + blockPadY, 5, laneH - blockPadY * 2);
        ctx.fillStyle = '#0F172A';
        ctx.font = blockFont;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(i + 1), startWallW / 2 - 2, ly + laneH / 2);
      }

      // ─── 5. Checkered finish touchpad wall (right) ───
      const sq = 8;
      for (let y = poolY; y < poolY + poolH; y += sq) {
        for (let x = poolX + poolW; x < poolX + poolW + finishWallW; x += sq) {
          const dark =
            (Math.floor((y - poolY) / sq) + Math.floor((x - (poolX + poolW)) / sq)) % 2 === 0;
          ctx.fillStyle = dark ? '#0F172A' : '#FFFFFF';
          ctx.fillRect(x, y, Math.min(sq, poolX + poolW + finishWallW - x), Math.min(sq, poolY + poolH - y));
        }
      }
      // Yellow electronic touchpad rim
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(poolX + poolW - 3, poolY, 4, poolH);

      // ─── 6. Animated swimmers ───
      const swimmerScale = laneH < 43 ? 0.74 : laneH < 50 ? 0.86 : 1;
      for (let i = 0; i < swimmers.length; i++) {
        const s = swimmers[i];
        const cy = poolY + i * laneH + laneH / 2;
        const swimStart = poolX + 26;
        const swimEnd = poolX + poolW - 22;
        const sx = swimStart + s.progress * (swimEnd - swimStart);
        const bob = Math.sin(s.strokePhase * 2) * (isCompact ? 1.0 : 1.4);
        const sy = cy + bob;

        ctx.save();
        ctx.translate(sx, sy);
        if (swimmerScale !== 1) ctx.scale(swimmerScale, swimmerScale);

        // Kick foam behind legs
        if (phaseRef.current === 'racing' || s.finishTime !== null) {
          const kickA = Math.sin(s.strokePhase * 4) * 4;
          const kickB = -kickA;
          ctx.fillStyle = 'rgba(255,255,255,0.55)';
          ctx.beginPath();
          ctx.ellipse(-28, kickA, 7, 3.2, 0, 0, Math.PI * 2);
          ctx.ellipse(-28, kickB, 6, 2.8, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Legs (flutter kick)
        const legSwing = Math.sin(s.strokePhase * 4) * 3.5;
        ctx.fillStyle = s.skinColor;
        ctx.beginPath();
        ctx.roundRect(-27, -6 + legSwing * 0.5, 16, 4.5, 2.2);
        ctx.roundRect(-27, 1.5 - legSwing * 0.5, 16, 4.5, 2.2);
        ctx.fill();

        // Torso / swimsuit
        ctx.fillStyle = s.suitColor;
        ctx.beginPath();
        ctx.ellipse(-4, 0, 12, 7.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Shoulders
        ctx.fillStyle = s.skinColor;
        ctx.beginPath();
        ctx.ellipse(5, 0, 5.5, 8.2, 0, 0, Math.PI * 2);
        ctx.fill();

        // Alternating freestyle arms
        const leftArmReach = Math.sin(s.strokePhase);
        const rightArmReach = Math.sin(s.strokePhase + Math.PI);
        ctx.lineCap = 'round';
        ctx.lineWidth = 4.6;
        ctx.strokeStyle = s.skinColor;

        // Top arm
        ctx.beginPath();
        ctx.moveTo(4, -6);
        ctx.lineTo(4 + leftArmReach * 15, -11 - Math.max(0, leftArmReach) * 2);
        ctx.stroke();

        // Bottom arm
        ctx.beginPath();
        ctx.moveTo(4, 6);
        ctx.lineTo(4 + rightArmReach * 15, 11 + Math.max(0, rightArmReach) * 2);
        ctx.stroke();

        // Head & vibrant swim cap
        ctx.fillStyle = s.skinColor;
        ctx.beginPath();
        ctx.arc(13, 0, 6.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = s.capColor;
        ctx.beginPath();
        ctx.arc(12.2, 0, 6.4, Math.PI * 0.55, Math.PI * 1.45, false);
        ctx.lineTo(14.5, -5.8);
        ctx.quadraticCurveTo(18.5, 0, 14.5, 5.8);
        ctx.closePath();
        ctx.fill();

        // Swimming goggles
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(15.5, -4, 3.2, 2.8);
        ctx.fillRect(15.5, 1.2, 3.2, 2.8);
        ctx.fillStyle = '#7DD3FC';
        ctx.fillRect(16.2, -3.5, 1.8, 1.8);
        ctx.fillRect(16.2, 1.7, 1.8, 1.8);

        ctx.restore();

        // Name pill neatly rendered inside lane (stays legible at any position!)
        const pillText = s.label.length > 16 ? `${s.label.slice(0, 15)}…` : s.label;
        const rank = rankMap.get(s.id) || i + 1;
        const badgePrefix =
          s.finishRank === 1
            ? '🥇 '
            : s.finishRank === 2
              ? '🥈 '
              : s.finishRank === 3
                ? '🥉 '
                : phaseRef.current !== 'ready'
                  ? `#${rank} `
                  : '';
        const displayLabel = `${badgePrefix}${pillText}`;

        ctx.font = isCompact
          ? '700 11px "Plus Jakarta Sans", "Noto Sans Khmer", sans-serif'
          : '700 12px "Plus Jakarta Sans", "Noto Sans Khmer", sans-serif';
        const textW = ctx.measureText(displayLabel).width;
        const pillW = textW + 14;
        const pillH = isCompact ? 18 : 20;
        const pillOffset = Math.round(28 * swimmerScale);
        const pillBackOffset = Math.round(36 * swimmerScale);
        const pillX =
          s.progress > 0.62
            ? Math.max(poolX + 8, sx - pillBackOffset - pillW)
            : Math.min(poolX + poolW - pillW - 6, sx + pillOffset);
        const pillY = cy - pillH / 2;

        ctx.fillStyle =
          s.finishRank === 1
            ? '#FEF08A'
            : 'rgba(15, 23, 42, 0.72)';
        ctx.beginPath();
        ctx.roundRect(pillX, pillY, pillW, pillH, 6);
        ctx.fill();
        if (s.finishRank === 1) {
          ctx.strokeStyle = '#CA8A04';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        ctx.fillStyle = s.finishRank === 1 ? '#713F12' : '#FFFFFF';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(displayLabel, pillX + 7, pillY + pillH / 2 + 0.5);
      }

      ctx.restore();
      rafRef.current = window.requestAnimationFrame(drawFrame);
    };

    rafRef.current = window.requestAnimationFrame(drawFrame);
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, [distance, isKm, onVictory, playTone, playVictoryFanfare]);

  // Keyboard shortcut: Spacebar to start / reset when on this tool
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (phase === 'ready' || phase === 'finished') {
          handleStartRace();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleStartRace, phase]);

  const winner = results[0] || null;

  return (
    <div className="w-full max-w-5xl space-y-4">
      {/* Control Bar */}
      <div className="bg-white border border-[#C6D1BD] rounded-xl p-3.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0369A1] mr-1">
            <Waves className="w-4 h-4" />
            <span>{isKm ? 'ប្រណាំងហែលទឹក' : 'Swim Race'}</span>
          </span>

          {/* Distance Picker */}
          <div className="flex items-center rounded-lg border border-[#CBD5E1] overflow-hidden text-xs font-bold">
            {([25, 50, 100] as RaceDistance[]).map((d) => (
              <button
                key={d}
                type="button"
                disabled={phase === 'racing' || phase === 'countdown'}
                onClick={() => setDistance(d)}
                className={`px-2.5 py-1.5 cursor-pointer transition-colors disabled:opacity-60 ${
                  distance === d
                    ? 'bg-[#0284C7] text-white'
                    : 'bg-white text-[#334155] hover:bg-[#F1F5F9]'
                }`}
              >
                {d}m
              </button>
            ))}
          </div>

          {/* Lane count selector */}
          <div className="inline-flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#334155] bg-[#F1F5F9] border border-[#CBD5E1] rounded-lg px-2.5 py-1">
            <Users className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
            <span>{isKm ? 'ចំនួនជួរ៖' : 'Lanes:'}</span>
            <select
              value={laneSelectValue}
              disabled={phase === 'racing' || phase === 'countdown'}
              onChange={handleLaneSelectChange}
              className="bg-transparent font-bold text-[#0F172A] focus:outline-none cursor-pointer"
            >
              <option value="all">
                {isKm
                  ? `ទាំងអស់ (${activeEntries.length})`
                  : `All (${activeEntries.length})`}
              </option>
              {[2, 4, 6, 8, 10, 12, 16, 20].map((n) => (
                <option key={n} value={String(n)}>
                  {n}
                </option>
              ))}
              <option value="custom">
                {isKm ? 'កំណត់ផ្ទាល់ខ្លួន...' : 'Custom...'}
              </option>
            </select>
            {laneMode === 'custom' && (
              <input
                type="number"
                min={2}
                max={Math.max(2, activeEntries.length || 100)}
                value={customLaneInput}
                disabled={phase === 'racing' || phase === 'countdown'}
                onChange={handleCustomLaneChange}
                onBlur={handleCustomLaneBlur}
                aria-label={isKm ? 'បញ្ចូលចំនួនជួរ' : 'Custom lane count'}
                className="w-14 px-1.5 py-0.5 text-xs font-bold text-[#0F172A] bg-white border border-[#94A3B8] rounded focus:outline-none focus:border-[#0284C7] font-mono-num"
              />
            )}
            {laneMode !== 'all' && activeEntries.length > currentRacers.length && (
              <span className="text-[11px] font-bold text-[#0369A1] bg-[#E0F2FE] px-1.5 py-0.5 rounded font-mono-num">
                {currentRacers.length}/{activeEntries.length}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono-num text-sm font-extrabold text-[#0369A1] bg-[#E0F2FE] border border-[#7DD3FC] px-2.5 py-1 rounded-lg min-w-[74px] text-center">
            {elapsedSec.toFixed(2)}s
          </span>

          <button
            type="button"
            disabled={phase === 'racing' || phase === 'countdown' || activeEntries.length < 2}
            onClick={handleShuffleHeat}
            className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#1E293B] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>{isKm ? 'ច្របល់ជុំថ្មី' : 'New Heat'}</span>
          </button>

          {phase === 'racing' || phase === 'countdown' ? (
            <button
              type="button"
              onClick={handleReset}
              className="px-4 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isKm ? 'បញ្ឈប់ / កំណត់ឡើងវិញ' : 'Reset'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStartRace}
              disabled={currentRacers.length < 2}
              className="px-4 py-2 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold inline-flex items-center gap-1.5 shadow cursor-pointer disabled:opacity-50"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>
                {phase === 'finished'
                  ? isKm
                    ? 'ប្រណាំងម្ដងទៀត'
                    : 'Race Again'
                  : isKm
                    ? 'ចាប់ផ្ដើមប្រណាំង!'
                    : 'Start Race!'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Live status strip while racing */}
      {phase === 'racing' && liveLeader && (
        <div className="bg-[#E0F2FE] border border-[#38BDF8] rounded-lg px-3.5 py-2 flex items-center justify-between text-xs font-bold text-[#0C4A6E]">
          <span className="inline-flex items-center gap-1.5">
            <Volume2 className="w-3.5 h-3.5 text-[#0284C7]" />
            <span>
              {isKm ? `កំពុងនាំមុខ៖ ${liveLeader}` : `Currently Leading: ${liveLeader}`}
            </span>
          </span>
          <span>{distance}m</span>
        </div>
      )}

      {/* Olympic Pool Canvas */}
      {currentRacers.length < 2 ? (
        <div className="bg-white border-2 border-dashed border-[#7DD3FC] rounded-xl p-10 text-center space-y-2">
          <Waves className="w-10 h-10 text-[#0284C7] mx-auto" />
          <h3 className="font-display font-bold text-lg text-[#0F172A]">
            {isKm
              ? 'សូមបញ្ចូលឈ្មោះសិស្សយ៉ាងតិច ២ នាក់ដើម្បីប្រណាំងហែលទឹក!'
              : 'Add at least 2 names to start swimming!'}
          </h3>
          <p className="text-xs text-[#475569]">
            {isKm
              ? 'បន្ថែមឈ្មោះសិស្សនៅបញ្ជីខាងស្ដាំ រួចចុច "ចាប់ផ្ដើមប្រណាំង!" ឬចុច Spacebar'
              : 'Add entries in the right panel, then click Start Race or press Spacebar.'}
          </p>
        </div>
      ) : (
        <div className="relative rounded-xl overflow-hidden border-2 border-[#0369A1] shadow-xl bg-[#0B3A5C]">
          <div className={currentRacers.length > 10 ? 'max-h-[70vh] overflow-y-auto' : ''}>
            <canvas ref={canvasRef} className="w-full block" />
          </div>
          {countdownText && (
            <div className="absolute inset-0 bg-slate-900/35 flex items-center justify-center pointer-events-none">
              <span
                className="font-display font-extrabold text-6xl sm:text-7xl text-yellow-300 drop-shadow-[0_6px_0_rgba(15,23,42,0.95)]"
              >
                {countdownText}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Winner Podium & Full Results */}
      {phase === 'finished' && winner && (
        <div className="bg-white border-2 border-amber-400 rounded-xl p-4 sm:p-5 shadow-md space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-amber-100 border-2 border-amber-400 text-amber-700 flex items-center justify-center shrink-0">
                <Trophy className="w-6 h-6" />
              </div>
              <div>
                <div className="text-xs font-bold uppercase tracking-wide text-amber-700">
                  {isKm ? '🥇 ជើងឯកហែលទឹក' : '🥇 Race Champion'}
                </div>
                <h3 className="font-display font-extrabold text-xl text-[#181C16]">
                  {winner.label}{' '}
                  <span className="font-mono-num text-base font-bold text-[#0284C7]">
                    ({winner.time.toFixed(2)}s)
                  </span>
                </h3>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onHideEntry && (
                <button
                  type="button"
                  onClick={() => {
                    onHideEntry(winner.id);
                    setHeatSeed((s) => s + 1);
                    setPhase('ready');
                    onNotify(
                      isKm
                        ? `បានលាក់ឈ្មោះ "${winner.label}" សម្រាប់ជុំបន្ទាប់`
                        : `Hidden "${winner.label}" for the next heat`
                    );
                  }}
                  className="px-3 py-1.5 rounded-lg border border-amber-400 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>{isKm ? 'លាក់អ្នកឈ្នះ & រើសជុំថ្មី' : 'Hide Winner'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleShuffleHeat}
                className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#1E293B] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>{isKm ? 'ជុំថ្មីចៃដន្យ' : 'Next Random Heat'}</span>
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-2">
            {results.map((r) => (
              <div
                key={r.id}
                className={`rounded-lg px-3 py-2 border flex items-center justify-between gap-2 text-xs ${
                  r.rank === 1
                    ? 'bg-amber-50 border-amber-400 font-bold'
                    : r.rank === 2
                      ? 'bg-slate-50 border-slate-300 font-semibold'
                      : r.rank === 3
                        ? 'bg-orange-50 border-orange-300 font-semibold'
                        : 'bg-white border-[#E2E8F0]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono-num font-extrabold shrink-0">
                    {r.rank === 1 ? '🥇' : r.rank === 2 ? '🥈' : r.rank === 3 ? '🥉' : `#${r.rank}`}
                  </span>
                  <span className="truncate text-[#1E293B]">{r.label}</span>
                </div>
                <span className="font-mono-num font-bold text-[#0369A1] shrink-0">
                  {r.time.toFixed(2)}s
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
