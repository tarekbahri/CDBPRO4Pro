import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, Volume2, VolumeX } from 'lucide-react';
import promoMainstageImg from '../assets/images/promo_mainstage_lasers_1796432517698.jpg';
import promoConsoleImg from '../assets/images/promo_console_arena_1796432519170.jpg';
import promoSunsetImg from '../assets/images/promo_sunset_lagoon_1796432520181.jpg';
import type { AppLanguage } from '../i18n/translations';
import { playSynthChimeAndWhoosh } from '../audio/welcomeAudio';

interface ShowreelScene {
  id: string;
  src: string;
  durationSec: number;
  laserHue: string;
  laserAlt: string;
  title: Record<AppLanguage, string>;
  subtitle: Record<AppLanguage, string>;
  chapter: Record<AppLanguage, string>;
  fxMode: 'lasers_pyro' | 'console_crowd' | 'sunset_waterfall';
}

const SHOWREEL_SCENES: ShowreelScene[] = [
  {
    id: 'mainstage',
    src: promoMainstageImg,
    durationSec: 6.5,
    laserHue: '#22d3ee',
    laserAlt: '#10b981',
    chapter: { en: '01. Architecture', fr: '01. Architecture', de: '01. Architektur', ar: '01. تصميم 3D' },
    title: {
      en: 'Build Stadium-Scale 3D Stages',
      fr: 'Créez des scènes 3D de stade',
      de: 'Baue 3D-Bühnen im Stadionformat',
      ar: 'صمّم مسارح مهرجانات عالمية بتقنية 3D',
    },
    subtitle: {
      en: 'Solid laser occlusion · Bounce mirrors · Curved LED video walls · Aerial fireworks',
      fr: 'Occlusion laser · Miroirs réflecteurs · Écrans LED vidéo · Feux d’artifice',
      de: 'Laser-Okklusion · Spiegel-Reflexion · Gebogene LED-Wände · Feuerwerk',
      ar: 'إيقاف الليزر على الجماد · مرايا عاكسة · شاشات LED فيديو · ألعاب نارية واقعية',
    },
    fxMode: 'lasers_pyro',
  },
  {
    id: 'console',
    src: promoConsoleImg,
    durationSec: 6.5,
    laserHue: '#f43f5e',
    laserAlt: '#fbbf24',
    chapter: { en: '02. Live Desk', fr: '02. Console Live', de: '02. Live-Pult', ar: '02. الكونسول المباشر' },
    title: {
      en: 'Command Every Beam & Wristband Live',
      fr: 'Pilotez chaque faisceau et bracelet LED',
      de: 'Steuere jeden Strahl & LED-Armbänder live',
      ar: 'تحكّم مباشر في الليزر وأساور الجمهور المضيئة',
    },
    subtitle: {
      en: '6-channel DMX faders · Tap Tempo · Auto-DJ mic sync · Dual-screen pairing',
      fr: 'Faders DMX 6 canaux · Tap Tempo · Synchro micro · Double écran',
      de: '6-Kanal-DMX-Fader · Tap Tempo · Mikro-Sync · Dual-Screen',
      ar: 'متحكمات DMX احترافية · Tap Tempo · مزامنة صوتية · ربط شاشتين',
    },
    fxMode: 'console_crowd',
  },
  {
    id: 'sunset',
    src: promoSunsetImg,
    durationSec: 6.5,
    laserHue: '#fbbf24',
    laserAlt: '#38bdf8',
    chapter: { en: '03. Atmosphere', fr: '03. Atmosphère', de: '03. Atmosphäre', ar: '03. الأجواء والبيئة' },
    title: {
      en: 'Sunset to Midnight in Any Venue',
      fr: 'Du coucher de soleil à minuit',
      de: 'Vom Sonnenuntergang bis Mitternacht',
      ar: 'من الغروب إلى منتصف الليل في أي مكان',
    },
    subtitle: {
      en: '10 PBR floors · Mountains, Stadium & City horizons · Waterfall sparks · Spatial audio',
      fr: '10 sols PBR · Montagnes, stade et ville · Cascades d’étincelles · Audio 3D',
      de: '10 PBR-Böden · Berge, Stadion & Skyline · Funkenfall · 3D-Audio',
      ar: '10 أرضيات واقعية · جبال وملاعب ومدن · شلال شرارات · صوت ثلاثي الأبعاد',
    },
    fxMode: 'sunset_waterfall',
  },
];

const TOTAL_DURATION = SHOWREEL_SCENES.reduce((acc, s) => acc + s.durationSec, 0);

interface PromoShowreelPlayerProps {
  language: AppLanguage;
  accentHex: string;
}

export const PromoShowreelPlayer: React.FC<PromoShowreelPlayerProps> = ({
  language,
  accentHex,
}) => {
  const [playing, setPlaying] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playingRef = useRef(playing);
  const elapsedRef = useRef(elapsed);
  const soundTimerRef = useRef<number | null>(null);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  // Subtle repeating cinematic synth trailer audio when user opts in
  useEffect(() => {
    if (!soundEnabled || !playing) {
      if (soundTimerRef.current !== null) {
        window.clearInterval(soundTimerRef.current);
        soundTimerRef.current = null;
      }
      return;
    }
    void playSynthChimeAndWhoosh();
    soundTimerRef.current = window.setInterval(() => {
      if (playingRef.current) {
        void playSynthChimeAndWhoosh();
      }
    }, 6400);
    return () => {
      if (soundTimerRef.current !== null) {
        window.clearInterval(soundTimerRef.current);
        soundTimerRef.current = null;
      }
    };
  }, [soundEnabled, playing]);

  // Determine active scene from elapsed
  let acc = 0;
  let sceneIndex = 0;
  let sceneLocal = 0;
  for (let i = 0; i < SHOWREEL_SCENES.length; i++) {
    const dur = SHOWREEL_SCENES[i].durationSec;
    if (elapsed < acc + dur || i === SHOWREEL_SCENES.length - 1) {
      sceneIndex = i;
      sceneLocal = Math.max(0, Math.min(dur, elapsed - acc));
      break;
    }
    acc += dur;
  }
  const activeScene = SHOWREEL_SCENES[sceneIndex];

  // Live volumetric laser, fireworks & waterfall spark animation overlay on 2D canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastTs = performance.now();
    let uiTick = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(320, Math.floor(rect.width * dpr));
      canvas.height = Math.max(180, Math.floor(rect.height * dpr));
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const drawFrame = (now: number) => {
      const dt = Math.min(0.08, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      if (playingRef.current && !reducedMotion) {
        elapsedRef.current = (elapsedRef.current + dt) % TOTAL_DURATION;
        uiTick += dt;
        if (uiTick >= 0.08) {
          uiTick = 0;
          setElapsed(elapsedRef.current);
        }
      }

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Compute scene index inside rAF without stale closure
      let a = 0;
      let idx = 0;
      let localT = 0;
      for (let i = 0; i < SHOWREEL_SCENES.length; i++) {
        const d = SHOWREEL_SCENES[i].durationSec;
        if (elapsedRef.current < a + d || i === SHOWREEL_SCENES.length - 1) {
          idx = i;
          localT = elapsedRef.current - a;
          break;
        }
        a += d;
      }
      const sc = SHOWREEL_SCENES[idx];
      const t = elapsedRef.current;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      if (sc.fxMode === 'lasers_pyro') {
        // Sweeping volumetric cyan & emerald laser fan beams
        const origins = [
          [w * 0.28, h * 0.63],
          [w * 0.72, h * 0.63],
        ];
        origins.forEach(([ox, oy], oi) => {
          const beamCount = 7;
          for (let b = 0; b < beamCount; b++) {
            const frac = (b / (beamCount - 1)) * 2 - 1;
            const sway = Math.sin(t * 1.65 + oi * 1.4 + b * 0.25) * 0.22;
            const angle = -Math.PI / 2 + frac * 0.72 + sway + (oi === 0 ? 0.16 : -0.16);
            const len = Math.max(w, h) * 0.92;
            const tx = ox + Math.cos(angle) * len;
            const ty = oy + Math.sin(angle) * len;
            const grad = ctx.createLinearGradient(ox, oy, tx, ty);
            const col = b % 2 === 0 ? '34,211,238' : '16,185,129';
            grad.addColorStop(0, `rgba(${col}, 0.42)`);
            grad.addColorStop(0.5, `rgba(${col}, 0.14)`);
            grad.addColorStop(1, `rgba(${col}, 0)`);
            ctx.strokeStyle = grad;
            ctx.lineWidth = Math.max(1.5, w * 0.0022);
            ctx.beginPath();
            ctx.moveTo(ox, oy);
            ctx.lineTo(tx, ty);
            ctx.stroke();
          }
        });

        // Twinkling golden aerial firework micro-sparks in upper sky
        const cycle = (localT * 0.55) % 1;
        const burstX = w * (idx === 0 ? 0.49 : 0.55);
        const burstY = h * 0.22;
        const sparkR = cycle * h * 0.22;
        const alpha = Math.max(0, 1 - cycle * 1.15) * 0.58;
        if (alpha > 0.02) {
          for (let k = 0; k < 28; k++) {
            const ang = (k / 28) * Math.PI * 2 + 0.15;
            const drop = cycle * cycle * h * 0.08;
            const sx = burstX + Math.cos(ang) * sparkR;
            const sy = burstY + Math.sin(ang) * sparkR + drop;
            ctx.strokeStyle = `rgba(255, 224, 130, ${alpha.toFixed(3)})`;
            ctx.lineWidth = Math.max(1, w * 0.0014);
            ctx.beginPath();
            ctx.moveTo(burstX + Math.cos(ang) * sparkR * 0.76, burstY + Math.sin(ang) * sparkR * 0.76 + drop * 0.65);
            ctx.lineTo(sx, sy);
            ctx.stroke();
          }
        }
      } else if (sc.fxMode === 'console_crowd') {
        // Synchronized arena wristband wave shimmer across audience band
        const wavePhase = t * 2.4;
        for (let i = 0; i < 42; i++) {
          const rx = ((Math.sin(i * 17.31) * 43758.5453) % 1 + 1) % 1;
          const ry = 0.5 + (((Math.sin(i * 73.17) * 19283.11) % 1 + 1) % 1) * 0.24;
          const pulse = 0.25 + 0.75 * Math.pow(Math.max(0, Math.sin(wavePhase - rx * 6.2)), 2);
          const col = i % 2 === 0 ? '244,63,94' : '251,191,36';
          ctx.fillStyle = `rgba(${col}, ${(pulse * 0.52).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(rx * w, ry * h, Math.max(1.8, w * 0.0026 * (0.6 + pulse * 0.6)), 0, Math.PI * 2);
          ctx.fill();
        }
        // Subtle sweeping white moving-head beams from stage truss
        for (let b = 0; b < 5; b++) {
          const ox = w * (0.48 + (b - 2) * 0.065);
          const oy = h * 0.24;
          const ang = Math.PI / 2 + Math.sin(t * 1.2 + b * 0.7) * 0.45 - 0.15;
          const tx = ox + Math.cos(ang) * h * 0.55;
          const ty = oy + Math.sin(ang) * h * 0.55;
          const g = ctx.createLinearGradient(ox, oy, tx, ty);
          g.addColorStop(0, 'rgba(255,255,255,0.28)');
          g.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.strokeStyle = g;
          ctx.lineWidth = Math.max(5, w * 0.011);
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(tx, ty);
          ctx.stroke();
        }
      } else {
        // Golden cascading waterfall pyro sparks reflecting softly in the lagoon
        for (let i = 0; i < 44; i++) {
          const sx = w * (0.33 + (((Math.sin(i * 41.7) * 9182.3) % 1 + 1) % 1) * 0.11);
          const fall = ((t * 0.65 + i * 0.09) % 1);
          const sy = h * (0.42 + fall * 0.16);
          const aFall = (1 - fall) * 0.55;
          ctx.fillStyle = `rgba(255, 222, 130, ${aFall.toFixed(3)})`;
          ctx.fillRect(sx, sy, Math.max(1.5, w * 0.0018), Math.max(5, h * 0.018));
          // Mirrored lagoon shimmer
          const rsy = h * (0.76 - fall * 0.14);
          ctx.fillStyle = `rgba(255, 204, 102, ${(aFall * 0.42).toFixed(3)})`;
          ctx.fillRect(sx + Math.sin(t * 4 + i) * 2, rsy, Math.max(2, w * 0.0022), Math.max(4, h * 0.014));
        }
      }

      ctx.restore();
      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const jumpToScene = (idx: number) => {
    let start = 0;
    for (let i = 0; i < idx; i++) start += SHOWREEL_SCENES[i].durationSec;
    elapsedRef.current = start;
    setElapsed(start);
  };

  const handleScrub = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const target = frac * TOTAL_DURATION;
    elapsedRef.current = target;
    setElapsed(target);
  };

  const progressPct = (elapsed / TOTAL_DURATION) * 100;
  const formatTime = (sec: number) => {
    const s = Math.floor(sec);
    return `0:${s < 10 ? '0' : ''}${s}`;
  };

  const reelLabel: Record<AppLanguage, string> = {
    en: 'Official Preview Reel',
    fr: 'Bande-annonce officielle',
    de: 'Offizieller Showreel',
    ar: 'العرض الإعلاني للتطبيق',
  };

  return (
    <div className="relative w-full overflow-hidden rounded-xl bg-black border border-white/12 shadow-2xl select-none">
      {/* 16:9 / cinematic responsive stage */}
      <div className="relative w-full aspect-[16/9] max-h-[44dvh] sm:max-h-[47dvh] min-h-[210px] overflow-hidden">
        {SHOWREEL_SCENES.map((sc, i) => {
          const isActive = i === sceneIndex;
          const zoom = isActive
            ? 1.02 + (sceneLocal / sc.durationSec) * 0.075
            : 1.09;
          const panX = isActive
            ? (i % 2 === 0 ? -1 : 1) * ((sceneLocal / sc.durationSec) - 0.5) * 2.4
            : 0;
          return (
            <img
              key={sc.id}
              src={sc.src}
              alt={sc.title[language]}
              draggable={false}
              className="absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ease-out"
              style={{
                opacity: isActive ? 1 : 0,
                transform: `scale(${zoom.toFixed(4)}) translateX(${panX.toFixed(2)}%)`,
                transitionProperty: 'opacity',
              }}
            />
          );
        })}

        {/* Live 60fps Volumetric Laser / Fireworks / Spark Canvas Overlay */}
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full"
        />

        {/* Editorial dark scrim strictly at bottom for crisp typography */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(2,6,14,0.34) 0%, rgba(2,6,14,0.04) 40%, rgba(2,6,14,0.68) 76%, rgba(2,6,14,0.95) 100%)',
          }}
        />

        {/* Top-left quiet unboxed kicker + top-right media transport buttons */}
        <div className="absolute top-3 inset-x-3 sm:top-4 sm:inset-x-5 flex items-center justify-between gap-2">
          <div className="min-w-0 truncate text-[11px] sm:text-xs font-display font-semibold tracking-wider uppercase text-slate-200/90 drop-shadow">
            <span>{reelLabel[language]}</span>
            <span className="hidden sm:inline mx-2 text-white/40" aria-hidden="true">·</span>
            <span className="hidden sm:inline" style={{ color: accentHex }}>{activeScene.chapter[language]}</span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              aria-label={soundEnabled ? 'Mute preview audio' : 'Play preview synth audio'}
              aria-pressed={soundEnabled}
              className="w-9 h-9 rounded-lg bg-black/70 hover:bg-black/90 border border-white/20 text-white flex items-center justify-center cursor-pointer transition-colors"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-slate-300" />}
            </button>
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? 'Pause preview reel' : 'Play preview reel'}
              aria-pressed={playing}
              className="w-9 h-9 rounded-lg bg-black/70 hover:bg-black/90 border border-white/20 text-white flex items-center justify-center cursor-pointer transition-colors"
            >
              {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Bottom overlay: Editorial headline, quiet metadata, interactive progress bar */}
        <div className="absolute bottom-0 inset-x-0 px-3.5 pb-3 sm:px-6 sm:pb-4 flex flex-col gap-2.5">
          <div className="max-w-3xl">
            <h2 className="font-display text-lg sm:text-2xl lg:text-3xl font-bold tracking-tight text-white leading-tight drop-shadow">
              {activeScene.title[language]}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-200/90 leading-snug line-clamp-2 sm:line-clamp-none">
              {activeScene.subtitle[language]}
            </p>
          </div>

          {/* Scrubbable video timeline + chapter jump buttons */}
          <div className="flex flex-col gap-1.5">
            <div
              role="slider"
              tabIndex={0}
              aria-label="Showreel progress"
              aria-valuemin={0}
              aria-valuemax={Math.round(TOTAL_DURATION)}
              aria-valuenow={Math.round(elapsed)}
              onClick={handleScrub}
              className="w-full h-2 py-0.5 cursor-pointer flex items-center group"
            >
              <div className="w-full h-1 rounded-full bg-white/20 overflow-hidden">
                <div
                  className="h-full rounded-full transition-[width] duration-75"
                  style={{ width: `${progressPct.toFixed(2)}%`, backgroundColor: accentHex }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] font-display">
              <div className="flex items-center gap-2.5 sm:gap-5 min-w-0">
                {SHOWREEL_SCENES.map((sc, idx) => {
                  const active = idx === sceneIndex;
                  const shortCode = `0${idx + 1}`;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => jumpToScene(idx)}
                      aria-label={sc.chapter[language]}
                      className={`whitespace-nowrap cursor-pointer transition-colors pb-0.5 border-b ${
                        active
                          ? 'text-white font-bold truncate max-w-[165px] sm:max-w-none'
                          : 'text-slate-400 hover:text-slate-200 border-transparent shrink-0'
                      }`}
                      style={active ? { borderColor: accentHex } : undefined}
                    >
                      <span className="hidden sm:inline">{sc.chapter[language]}</span>
                      <span className="sm:hidden">{active ? sc.chapter[language] : shortCode}</span>
                    </button>
                  );
                })}
              </div>

              <span className="font-mono-tabular text-slate-300 shrink-0" dir="ltr">
                {formatTime(elapsed)} / {formatTime(TOTAL_DURATION)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
