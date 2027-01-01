import { useCallback, useEffect, useRef, useState } from 'react';
import type { Category, EasterEggGame, Person } from '../domain/entities';
import { getItemImageUrl } from '../lib/imageUrl';

interface EasterEggOverlayProps {
  game: EasterEggGame;
  person: Person;
  category: Category;
  /**
   * false (domyślnie dla nagrody na wyjeździe) = do maxRestarts (3) restartów.
   * true (np. podgląd w Panelu admina / tryb dev) = pozwala uruchomić grę dowolną liczbę razy.
   */
  allowReplay?: boolean;
  /** Maksymalna liczba restartów w normalnym trybie (domyślnie 3). */
  maxRestarts?: number;
  durationSeconds?: number;
  onClose: () => void;
}

interface Palette {
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  m1: string;
  m2: string;
  m3: string;
  sunCore: string;
  sunGlow: string;
  tree: string;
  aurora1: string;
  aurora2: string;
  particleType: 'snow' | 'bubbles' | 'leaves' | 'sparkles';
  collectibles: Array<{ icon: string; pts: number; color: string; weight: number }>;
}

function getPaletteForEffect(
  effect: EasterEggGame['particleEffect'],
  categoryId?: string,
): Palette {
  if (categoryId === 'zima') {
    return {
      skyTop: '#2589d6',
      skyMid: '#7bc6f5',
      skyBottom: '#eef8ff',
      m1: '#8dc4e8',
      m2: '#5ea3d1',
      m3: '#e2eef7',
      sunCore: 'rgba(255,253,240,0.98)',
      sunGlow: 'rgba(255,246,196,0.62)',
      tree: '#266185',
      aurora1: 'rgba(255,255,255,0.22)',
      aurora2: 'rgba(254,240,138,0.14)',
      particleType: 'snow',
      collectibles: [
        { icon: '🦴', pts: 2, color: '#fde047', weight: 4 },
        { icon: '🐾', pts: 3, color: '#f472b6', weight: 3 },
        { icon: '⭐', pts: 4, color: '#facc15', weight: 2 },
        { icon: '🩷', pts: 5, color: '#ec4899', weight: 1 },
      ],
    };
  }
  switch (effect) {
    case 'snow':
      return {
        skyTop: '#2589d6',
        skyMid: '#7bc6f5',
        skyBottom: '#eef8ff',
        m1: '#8dc4e8',
        m2: '#5ea3d1',
        m3: '#e2eef7',
        sunCore: 'rgba(255,253,240,0.98)',
        sunGlow: 'rgba(255,246,196,0.62)',
        tree: '#266185',
        aurora1: 'rgba(255,255,255,0.22)',
        aurora2: 'rgba(254,240,138,0.14)',
        particleType: 'snow',
        collectibles: [
          { icon: '🦴', pts: 2, color: '#fde047', weight: 3 },
          { icon: '❄️', pts: 2, color: '#7dd3fc', weight: 2 },
          { icon: '⭐', pts: 4, color: '#facc15', weight: 2 },
          { icon: '🩷', pts: 5, color: '#ec4899', weight: 1 },
        ],
      };
    case 'bubbles':
      return {
        skyTop: '#0e7490',
        skyMid: '#06b6d4',
        skyBottom: '#cffafe',
        m1: '#0891b2',
        m2: '#0e7490',
        m3: '#155e75',
        sunCore: 'rgba(236,254,255,0.9)',
        sunGlow: 'rgba(103,232,249,0.5)',
        tree: '#0f766e',
        aurora1: 'rgba(103,232,249,0.2)',
        aurora2: 'rgba(94,234,212,0.18)',
        particleType: 'bubbles',
        collectibles: [
          { icon: '🫧', pts: 1, color: '#67e8f9', weight: 3 },
          { icon: '🐚', pts: 2, color: '#fde68a', weight: 2 },
          { icon: '⭐', pts: 3, color: '#facc15', weight: 2 },
          { icon: '🐬', pts: 5, color: '#22d3ee', weight: 1 },
        ],
      };
    case 'sunbeams':
      return {
        skyTop: '#0284c7',
        skyMid: '#38bdf8',
        skyBottom: '#fef3c7',
        m1: '#60a5fa',
        m2: '#34d399',
        m3: '#059669',
        sunCore: 'rgba(255,251,235,0.98)',
        sunGlow: 'rgba(251,191,36,0.55)',
        tree: '#065f46',
        aurora1: 'rgba(251,191,36,0.18)',
        aurora2: 'rgba(244,114,182,0.12)',
        particleType: 'sparkles',
        collectibles: [
          { icon: '🍦', pts: 2, color: '#f9a8d4', weight: 3 },
          { icon: '☀️', pts: 2, color: '#facc15', weight: 2 },
          { icon: '⭐', pts: 3, color: '#fbbf24', weight: 2 },
          { icon: '🌈', pts: 5, color: '#ec4899', weight: 1 },
        ],
      };
    case 'leaves':
      return {
        skyTop: '#0369a1',
        skyMid: '#38bdf8',
        skyBottom: '#dcfce7',
        m1: '#4ade80',
        m2: '#16a34a',
        m3: '#15803d',
        sunCore: 'rgba(255,251,235,0.95)',
        sunGlow: 'rgba(253,224,71,0.45)',
        tree: '#14532d',
        aurora1: 'rgba(134,239,172,0.2)',
        aurora2: 'rgba(253,224,71,0.14)',
        particleType: 'leaves',
        collectibles: [
          { icon: '🌸', pts: 2, color: '#f9a8d4', weight: 3 },
          { icon: '🦋', pts: 3, color: '#38bdf8', weight: 2 },
          { icon: '⭐', pts: 3, color: '#facc15', weight: 2 },
          { icon: '🍎', pts: 5, color: '#ef4444', weight: 1 },
        ],
      };
    default:
      return {
        skyTop: '#312e81',
        skyMid: '#6366f1',
        skyBottom: '#e0e7ff',
        m1: '#6366f1',
        m2: '#4338ca',
        m3: '#312e81',
        sunCore: 'rgba(255,251,235,0.95)',
        sunGlow: 'rgba(244,114,182,0.45)',
        tree: '#1e1b4b',
        aurora1: 'rgba(244,114,182,0.2)',
        aurora2: 'rgba(129,140,248,0.2)',
        particleType: 'sparkles',
        collectibles: [
          { icon: '✨', pts: 1, color: '#fde047', weight: 3 },
          { icon: '🎈', pts: 2, color: '#f472b6', weight: 2 },
          { icon: '⭐', pts: 3, color: '#facc15', weight: 2 },
          { icon: '🎉', pts: 5, color: '#ec4899', weight: 1 },
        ],
      };
  }
}

export function EasterEggOverlay({
  game,
  person,
  category,
  allowReplay = false,
  maxRestarts = 3,
  durationSeconds = 60,
  onClose,
}: EasterEggOverlayProps) {
  const isSkiMode = game.engine === 'ski-track';
  const isSquirrelMode = game.engine === 'squirrel-run';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const spriteImgRef = useRef<HTMLImageElement | null>(null);
  const spriteLoadedRef = useRef(false);

  const [score, setScore] = useState(0);
  const [nutsCount, setNutsCount] = useState(0);
  const [gatesPassed, setGatesPassed] = useState(0);
  const [gatesTotal, setGatesTotal] = useState(0);
  const [timeLeft, setTimeLeft] = useState(durationSeconds);
  const [racePct, setRacePct] = useState(0);
  const [combo, setCombo] = useState(0);
  const [offTrack, setOffTrack] = useState(false);
  const [started, setStarted] = useState(false);
  const [finished, setFinished] = useState(false);
  const [lost, setLost] = useState(false);
  const [restartsLeft, setRestartsLeft] = useState(maxRestarts);
  const [summary, setSummary] = useState({
    score: 0,
    caught: 0,
    gatesTotal: 0,
    maxCombo: 1,
    onTrackPct: 100,
  });
  const [runId, setRunId] = useState(0);
  const startedRef = useRef(false);
  startedRef.current = started;

  const canRestart = allowReplay || restartsLeft > 0;

  const imageSrc = game.imageUrl ? getItemImageUrl(game.imageUrl) : '';

  useEffect(() => {
    spriteLoadedRef.current = false;
    spriteImgRef.current = null;
    if (!imageSrc) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      spriteImgRef.current = img;
      spriteLoadedRef.current = true;
    };
    img.src = imageSrc;
  }, [imageSrc]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const restartGame = useCallback(() => {
    if (!allowReplay && restartsLeft <= 0) return;
    if (!allowReplay) {
      setRestartsLeft((n) => Math.max(0, n - 1));
    }
    setScore(0);
    setNutsCount(0);
    setGatesPassed(0);
    setGatesTotal(0);
    setCombo(0);
    setOffTrack(false);
    setTimeLeft(durationSeconds);
    setRacePct(0);
    setStarted(true);
    setFinished(false);
    setLost(false);
    setSummary({ score: 0, caught: 0, gatesTotal: 0, maxCombo: 1, onTrackPct: 100 });
    setRunId((n) => n + 1);
  }, [allowReplay, restartsLeft, durationSeconds]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let W = window.innerWidth;
    let H = window.innerHeight;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(320, window.innerWidth);
      H = Math.max(360, window.innerHeight);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastTs = 0;
    let elapsed = 0;
    let lastUiSync = 0;
    let playing = true;
    let localTimeLeft = durationSeconds;
    let localScore = 0;
    let localCaught = 0;
    let localCombo = 0;
    let localMaxCombo = 1;
    let comboTimer = 0;

    /* ======================================================================
       TRYB 1: NARTY — Slalom przez bramki z utrudnieniami i ostrzejszymi zakrętami (60 s)
       Sterowanie: przesuwaj myszkę w lewo/prawo od środka (im dalej, tym mocniejszy skręt)
       ====================================================================== */
    if (isSkiMode) {
      let steerDir = 0; // płynny skręt -1 (max lewo) .. 0 (na graczu/prosto) .. 1 (max prawo)
      let pointerRelX: number | null = null;
      const keys = new Set<string>();
      let skierX = W * 0.5;
      let skierVx = 0;
      let trackScroll = 0;
      let lastOffState = false;
      let nextGateZ = 340;
      let gateIndex = 0;
      let localGatesPassed = 0;
      let localGatesTotal = 0;
      let hitSlowTimer = 0;
      let iceTimer = 0;
      let shakeTimer = 0;

      type SlalomGate = {
        z: number;
        offsetRatio: number; // -0.58 .. +0.58 względem połowy szerokości trasy
        halfWidthRatio: number; // szerokość otworu bramki jako ułamek halfWidth
        color: 'red' | 'blue';
        state: 'pending' | 'passed' | 'missed';
        isTight: boolean;
      };
      type SkiObstacle = {
        z: number;
        laneOffset: number;
        kind: 'tree' | 'rock' | 'ice';
        hit: boolean;
      };

      const slalomGates: SlalomGate[] = [];
      const obstacles: SkiObstacle[] = [];
      const skiPopups: Array<{ x: number; y: number; text: string; color: string; life: number }> = [];
      const snowPuffs: Array<{ x: number; y: number; vx: number; vy: number; r: number; life: number; color?: string }> = [];
      const flakes = Array.from({ length: 65 }, () => ({
        x: Math.random() * W,
        y: Math.random() * H,
        r: 1.5 + Math.random() * 2.5,
        vy: 1.8 + Math.random() * 2.5,
        vx: -0.6 + Math.random() * 1.2,
      }));

      const calcSteerRelativeToSkier = () => {
        if (pointerRelX === null) return 0;
        const dx = pointerRelX - skierX;
        const deadzone = 12;
        if (Math.abs(dx) < deadzone) return 0;
        const range = Math.max(160, Math.min(320, W * 0.26));
        const mag = Math.min(1, (Math.abs(dx) - deadzone) / (range - deadzone));
        return Math.sign(dx) * mag;
      };

      const syncSteer = () => {
        if (keys.has('ArrowLeft') && !keys.has('ArrowRight')) steerDir = -1;
        else if (keys.has('ArrowRight') && !keys.has('ArrowLeft')) steerDir = 1;
        else steerDir = calcSteerRelativeToSkier();
      };

      const onPointerDown = (e: PointerEvent) => {
        if (!playing) return;
        const rect = canvas.getBoundingClientRect();
        pointerRelX = e.clientX - rect.left;
        syncSteer();
      };
      const onPointerMove = (e: PointerEvent) => {
        if (!playing) return;
        const rect = canvas.getBoundingClientRect();
        pointerRelX = e.clientX - rect.left;
        syncSteer();
      };
      const onPointerLeave = () => {
        pointerRelX = null;
        syncSteer();
      };
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          keys.add(e.key);
          syncSteer();
        }
      };
      const onKeyUp = (e: KeyboardEvent) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          keys.delete(e.key);
          syncSteer();
        }
      };

      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerleave', onPointerLeave);
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);

      // Kształt krętej trasy — im dalej w zjeździe, tym ostrzejsze zakręty!
      const getDifficulty = () =>
        startedRef.current
          ? Math.max(0, Math.min(1, (durationSeconds - localTimeLeft) / durationSeconds))
          : 0;

      const trackCenterAt = (worldZ: number, diff = getDifficulty()) => {
        const amp = Math.min(W * (0.14 + diff * 0.1), 115 + diff * 95);
        return (
          W * 0.5 +
          Math.sin(worldZ * 0.0034) * amp * 0.62 +
          Math.sin(worldZ * 0.0074 + 1.1) * amp * (0.3 + diff * 0.24) +
          Math.sin(worldZ * 0.012 + 2.3) * amp * (diff * 0.16)
        );
      };

      const spawnNextGate = (diff: number) => {
        const side = gateIndex % 2 === 0 ? -1 : 1;
        const spread = 0.22 + Math.random() * 0.24 + diff * 0.14;
        const isTight = diff > 0.35 && (gateIndex % 4 === 3 || Math.random() < 0.22);
        const offsetRatio = Math.max(-0.56, Math.min(0.56, side * spread));
        const halfWidthRatio = Math.max(0.28, 0.44 - diff * 0.12 - (isTight ? 0.04 : 0));

        slalomGates.push({
          z: nextGateZ,
          offsetRatio,
          halfWidthRatio,
          color: gateIndex % 2 === 0 ? 'red' : 'blue',
          state: 'pending',
          isTight,
        });

        // Utrudnienie pomiędzy bramkami (zawsze poza światłem przejazdu bramki)
        if (startedRef.current && gateIndex >= 1) {
          const obsZ = nextGateZ - 110;
          const roll = Math.random();
          const obstacleChance = 0.55 + diff * 0.35;
          if (roll < obstacleChance) {
            // Ustaw przeszkodę po przeciwnej stronie niż kolejna bramka, żeby slalom był uczciwy
            const safeSide = -side;
            const laneOffset = Math.max(
              -0.78,
              Math.min(0.78, safeSide * (0.28 + Math.random() * 0.45)),
            );
            const kRoll = Math.random();
            const kind: SkiObstacle['kind'] =
              kRoll < 0.42 ? 'tree' : kRoll < 0.74 ? 'rock' : 'ice';
            obstacles.push({ z: obsZ, laneOffset, kind, hit: false });
          }
          // Na trudniejszych odcinkach czasem druga łata lodu lub kamień na poboczu
          if (diff > 0.45 && Math.random() < 0.32) {
            obstacles.push({
              z: nextGateZ - 65,
              laneOffset: Math.max(-0.82, Math.min(0.82, side * 0.76)),
              kind: Math.random() < 0.5 ? 'ice' : 'rock',
              hit: false,
            });
          }
        }

        const spacing = Math.max(195, 255 - diff * 50);
        nextGateZ += spacing;
        gateIndex++;
      };

      // Wstępne bramki widoczne od razu na starcie
      for (let i = 0; i < 4; i++) {
        spawnNextGate(0);
      }

      const emitPuff = (x: number, y: number, count: number, color = '#ffffff') => {
        for (let i = 0; i < count; i++) {
          snowPuffs.push({
            x,
            y,
            vx: (Math.random() - 0.5) * (color !== '#ffffff' ? 6.5 : 4),
            vy: -1 - Math.random() * 2.5,
            r: 3 + Math.random() * 5,
            life: 1,
            color,
          });
        }
      };

      const addPopup = (x: number, y: number, text: string, color: string) => {
        skiPopups.push({ x, y, text, color, life: 1 });
      };

      const drawSkiGirl = (x: number, y: number, tilt: number, isOff: boolean) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(tilt);

        if (spriteLoadedRef.current && spriteImgRef.current) {
          const size = Math.min(148, Math.max(106, W * 0.16));
          ctx.shadowColor = 'rgba(15,23,42,0.28)';
          ctx.shadowBlur = 16;
          ctx.shadowOffsetY = 10;
          ctx.drawImage(spriteImgRef.current, -size / 2, -size / 2, size, size);
          ctx.restore();
          return;
        }

        // Cień na śniegu
        ctx.fillStyle = 'rgba(15,23,42,0.18)';
        ctx.beginPath();
        ctx.ellipse(0, 32, 28, 9, 0, 0, Math.PI * 2);
        ctx.fill();

        // Narty
        ctx.strokeStyle = '#9333ea';
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-12, 16);
        ctx.lineTo(-14, 38);
        ctx.moveTo(12, 16);
        ctx.lineTo(14, 38);
        ctx.stroke();

        // Kijki narciarskie
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-18, -4);
        ctx.lineTo(-32, 22);
        ctx.moveTo(18, -4);
        ctx.lineTo(32, 22);
        ctx.stroke();

        // Fioletowy kombinezon narciarski
        ctx.fillStyle = isOff ? '#c084fc' : '#9333ea';
        ctx.strokeStyle = '#6b21a8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(-18, -14, 36, 36, 14);
        ctx.fill();
        ctx.stroke();

        // Białe futerko przy kapturze
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(0, -14, 17, 6, 0, 0, Math.PI * 2);
        ctx.fill();

        // Szalik powiewający do góry
        ctx.fillStyle = '#f472b6';
        ctx.beginPath();
        ctx.moveTo(4, -12);
        ctx.quadraticCurveTo(18, -22 + Math.sin(elapsed * 12) * 5, 28, -12);
        ctx.lineTo(24, -6);
        ctx.quadraticCurveTo(14, -14, 4, -6);
        ctx.closePath();
        ctx.fill();

        // Głowa z tyłu / kask narciarski
        ctx.fillStyle = '#7e22ce';
        ctx.strokeStyle = '#581c87';
        ctx.beginPath();
        ctx.arc(0, -28, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Pasek gogli z tyłu
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(-16, -31, 32, 6);

        // Wystające kosmyki włosów
        ctx.fillStyle = '#a16207';
        ctx.beginPath();
        ctx.arc(-13, -18, 5, 0, Math.PI * 2);
        ctx.arc(13, -18, 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      };

      const skiFrame = (ts: number) => {
        if (!lastTs) lastTs = ts;
        const dt = Math.min(0.05, (ts - lastTs) / 1000);
        lastTs = ts;
        elapsed += dt;
        const activePlay = playing && startedRef.current;

        const diff = getDifficulty();
        const horizonY = H * 0.24;
        const skierY = H * 0.76;
        const trackHalfWidthBottom = Math.min(W * 0.28, 240);
        const speedBase = activePlay ? 225 + diff * 110 : 65;

        // Timery efektów utrudnień
        if (hitSlowTimer > 0) hitSlowTimer = Math.max(0, hitSlowTimer - dt);
        if (iceTimer > 0) iceTimer = Math.max(0, iceTimer - dt);
        if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - dt);

        // Sprawdzenie czy narciarka jest na trasie
        const skierWorldZ = trackScroll;
        const centerAtSkier = trackCenterAt(skierWorldZ, diff);
        const distFromCenter = Math.abs(skierX - centerAtSkier);
        const isOff = activePlay && distFromCenter > trackHalfWidthBottom * 0.98;

        if (activePlay) {
          localTimeLeft = Math.max(0, localTimeLeft - dt);
          if (isOff !== lastOffState) {
            lastOffState = isOff;
            setOffTrack(isOff);
          }
          const pctNow = Math.min(100, Math.round(((durationSeconds - localTimeLeft) / durationSeconds) * 100));
          if (elapsed - lastUiSync > 0.08) {
            lastUiSync = elapsed;
            setTimeLeft(localTimeLeft);
            setRacePct(pctNow);
          }
        }

        let speedMult = 1;
        if (isOff) speedMult *= 0.72;
        if (hitSlowTimer > 0) speedMult *= 0.56;
        trackScroll += speedBase * speedMult * dt;

        // Generuj kolejne bramki slalomowe (przestań w ostatnich ~2.6s przed METĄ)
        if (activePlay && localTimeLeft > 2.6) {
          while (nextGateZ < trackScroll + 740) {
            spawnNextGate(diff);
          }
        }

        // Zakończenie po upływie durationSeconds (60 s) na linii METY
        if (activePlay && localTimeLeft <= 0) {
          playing = false;
          const accuracyPct =
            localGatesTotal > 0 ? Math.round((localGatesPassed / localGatesTotal) * 100) : 100;
          setTimeLeft(0);
          setRacePct(100);
          setOffTrack(false);
          setGatesPassed(localGatesPassed);
          setGatesTotal(localGatesTotal);
          setScore(localScore);
          setSummary({
            score: localScore,
            caught: localGatesPassed,
            gatesTotal: localGatesTotal,
            maxCombo: localMaxCombo,
            onTrackPct: accuracyPct,
          });
          setFinished(true);
          emitPuff(skierX, H * 0.7, 32, '#fde047');
        }

        // Ruch narciarki proporcjonalnie do odległości kursora na lewo/prawo od gracza (na lodzie bardziej ślisko!)
        if (activePlay) {
          syncSteer();
          const targetVx = steerDir * (445 + diff * 55);
          const grip = iceTimer > 0 ? 2.4 : 9.2;
          skierVx += (targetVx - skierVx) * (1 - Math.exp(-grip * dt));
          skierX += skierVx * dt;
          skierX = Math.max(40, Math.min(W - 40, skierX));

          if (Math.abs(skierVx) > 85 || isOff || iceTimer > 0) {
            emitPuff(
              skierX + (skierVx > 0 ? -12 : 12),
              skierY + 26,
              isOff ? 2 : 1,
              iceTimer > 0 ? '#bae6fd' : '#ffffff',
            );
          }
        }

        ctx.save();
        if (shakeTimer > 0) {
          const mag = shakeTimer * 18;
          ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
        }

        // Niebo nad górami
        const sky = ctx.createLinearGradient(0, 0, 0, horizonY + 40);
        sky.addColorStop(0, '#0284c7');
        sky.addColorStop(1, '#bae6fd');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, horizonY + 40);

        // Słońce
        const sg = ctx.createRadialGradient(W * 0.78, horizonY * 0.5, 8, W * 0.78, horizonY * 0.5, 95);
        sg.addColorStop(0, 'rgba(255,253,240,0.98)');
        sg.addColorStop(0.3, 'rgba(254,240,138,0.55)');
        sg.addColorStop(1, 'rgba(254,240,138,0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(W * 0.78, horizonY * 0.5, 95, 0, Math.PI * 2);
        ctx.fill();

        // Alpejskie szczyty na horyzoncie
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.moveTo(0, horizonY + 10);
        for (let x = 0; x <= W + 20; x += 24) {
          const h = 28 + Math.abs(Math.sin(x * 0.008)) * 52;
          ctx.lineTo(x, horizonY - h + 20);
        }
        ctx.lineTo(W, horizonY + 30);
        ctx.closePath();
        ctx.fill();

        // Pole śnieżne pod horyzontem
        const snowGround = ctx.createLinearGradient(0, horizonY, 0, H);
        snowGround.addColorStop(0, '#e2e8f0');
        snowGround.addColorStop(0.4, '#f1f5f9');
        snowGround.addColorStop(1, '#ffffff');
        ctx.fillStyle = snowGround;
        ctx.fillRect(0, horizonY, W, H - horizonY);

        // Rysowanie perspektywicznej, krętej trasy narciarskiej
        const segments = 28;
        const leftEdge: Array<{ x: number; y: number }> = [];
        const rightEdge: Array<{ x: number; y: number }> = [];

        for (let i = 0; i <= segments; i++) {
          const p = i / segments; // 0 = horyzont, 1 = dół ekranu
          const depth = Math.pow(p, 1.85);
          const y = horizonY + depth * (H - horizonY);
          const worldZ = trackScroll + (1 - p) * 650;
          const cx = W * 0.5 + (trackCenterAt(worldZ, diff) - W * 0.5) * (0.25 + 0.75 * p);
          const hw = 18 + depth * (trackHalfWidthBottom - 18);
          leftEdge.push({ x: cx - hw, y });
          rightEdge.push({ x: cx + hw, y });
        }

        // Trasa (ubity śnieg)
        ctx.beginPath();
        ctx.moveTo(leftEdge[0].x, leftEdge[0].y);
        for (let i = 1; i <= segments; i++) ctx.lineTo(leftEdge[i].x, leftEdge[i].y);
        for (let i = segments; i >= 0; i--) ctx.lineTo(rightEdge[i].x, rightEdge[i].y);
        ctx.closePath();
        ctx.fillStyle = '#f8fafc';
        ctx.fill();
        ctx.strokeStyle = '#9333ea';
        ctx.lineWidth = 4;
        ctx.stroke();

        // Ślady po nartach na środku
        ctx.save();
        ctx.setLineDash([12, 14]);
        ctx.strokeStyle = 'rgba(148,163,184,0.32)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i <= segments; i++) {
          const mx = (leftEdge[i].x + rightEdge[i].x) / 2;
          if (i === 0) ctx.moveTo(mx, leftEdge[i].y);
          else ctx.lineTo(mx, leftEdge[i].y);
        }
        ctx.stroke();
        ctx.restore();

        // Choinki po bokach trasy (dekoracja perspektywiczna)
        const treeSpacing = 135;
        const firstTree = Math.floor(trackScroll / treeSpacing) * treeSpacing;
        for (let tz = firstTree; tz < trackScroll + 700; tz += treeSpacing) {
          const rel = (tz - trackScroll) / 650;
          if (rel < -0.15 || rel > 1) continue;
          const p = 1 - rel;
          const depth = Math.pow(Math.max(0, p), 1.85);
          const y = horizonY + depth * (H - horizonY);
          const cx = W * 0.5 + (trackCenterAt(tz, diff) - W * 0.5) * (0.25 + 0.75 * Math.max(0, p));
          const hw = 18 + depth * (trackHalfWidthBottom - 18);
          const scale = 0.25 + depth * 0.9;

          [cx - hw - 68 * scale, cx + hw + 68 * scale].forEach((tx) => {
            ctx.fillStyle = '#0f3d56';
            ctx.beginPath();
            ctx.moveTo(tx, y - 58 * scale);
            ctx.lineTo(tx - 24 * scale, y + 4 * scale);
            ctx.lineTo(tx + 24 * scale, y + 4 * scale);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#f1f5f9';
            ctx.beginPath();
            ctx.moveTo(tx, y - 58 * scale);
            ctx.lineTo(tx - 11 * scale, y - 28 * scale);
            ctx.lineTo(tx + 11 * scale, y - 28 * scale);
            ctx.closePath();
            ctx.fill();
          });
        }

        // Łaty lodu (rysuj pod bramkami i narciarką)
        for (let i = obstacles.length - 1; i >= 0; i--) {
          const obs = obstacles[i];
          const rel = (obs.z - trackScroll) / 650;
          if (rel < -0.18) {
            obstacles.splice(i, 1);
            continue;
          }
          if (rel > 1 || obs.kind !== 'ice') continue;
          const p = 1 - rel;
          const depth = Math.pow(p, 1.85);
          const y = horizonY + depth * (H - horizonY);
          const cx = W * 0.5 + (trackCenterAt(obs.z, diff) - W * 0.5) * (0.25 + 0.75 * p);
          const hw = 18 + depth * (trackHalfWidthBottom - 18);
          const ox = cx + obs.laneOffset * hw;
          const rx = 24 + depth * 42;
          const ry = 8 + depth * 15;

          ctx.save();
          ctx.fillStyle = 'rgba(125, 211, 252, 0.58)';
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
          ctx.lineWidth = Math.max(1.5, 2.5 * depth);
          ctx.beginPath();
          ctx.ellipse(ox, y, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();

          if (activePlay && !obs.hit && Math.abs(y - skierY) < 28 && Math.abs(ox - skierX) < rx + 12) {
            obs.hit = true;
            iceTimer = 1.15;
            addPopup(skierX, skierY - 56, 'ŚLISKO! ❄️', '#0284c7');
          }
        }

        // Bramki slalomowe (od najdalszych do najbliższych)
        for (let i = slalomGates.length - 1; i >= 0; i--) {
          const g = slalomGates[i];
          const rel = (g.z - trackScroll) / 650;
          if (rel < -0.18) {
            slalomGates.splice(i, 1);
            continue;
          }
          if (rel > 1) continue;

          const p = 1 - rel;
          const depth = Math.pow(p, 1.85);
          const y = horizonY + depth * (H - horizonY);
          const cx = W * 0.5 + (trackCenterAt(g.z, diff) - W * 0.5) * (0.25 + 0.75 * p);
          const hw = 18 + depth * (trackHalfWidthBottom - 18);
          const gateCenter = cx + g.offsetRatio * hw;
          const gateHalfW = Math.max(14, g.halfWidthRatio * hw);
          const leftPole = gateCenter - gateHalfW;
          const rightPole = gateCenter + gateHalfW;
          const sc = 0.25 + depth * 0.95;

          // Sprawdzanie przejazdu przez bramkę
          if (activePlay && g.state === 'pending' && y >= skierY - 10) {
            localGatesTotal++;
            const margin = 16; // przyjazny margines na krawędziach bramki
            if (skierX >= leftPole - margin && skierX <= rightPole + margin) {
              g.state = 'passed';
              localGatesPassed++;
              localCombo++;
              const mult = Math.min(localCombo, 5);
              if (mult > localMaxCombo) localMaxCombo = mult;
              const pts = (g.isTight ? 15 : 10) * mult;
              localScore += pts;
              setScore(localScore);
              setGatesPassed(localGatesPassed);
              setGatesTotal(localGatesTotal);
              setCombo(mult);
              emitPuff(gateCenter, skierY, 16, '#34d399');
              addPopup(gateCenter, skierY - 58, `BRAMKA! +${pts}`, '#10b981');
            } else {
              g.state = 'missed';
              localCombo = 0;
              hitSlowTimer = Math.max(hitSlowTimer, 0.45);
              setGatesPassed(localGatesPassed);
              setGatesTotal(localGatesTotal);
              setCombo(0);
              addPopup(skierX, skierY - 58, 'OMINIĘTA!', '#f97316');
            }
          }

          const poleColor =
            g.state === 'passed'
              ? '#10b981'
              : g.state === 'missed'
                ? '#94a3b8'
                : g.color === 'red'
                  ? '#ef4444'
                  : '#2563eb';
          const poleH = 54 * sc;

          // Delikatna strefa przejazdu na śniegu
          if (g.state === 'pending') {
            ctx.save();
            ctx.fillStyle =
              g.color === 'red' ? 'rgba(239, 68, 68, 0.14)' : 'rgba(37, 99, 235, 0.14)';
            ctx.fillRect(leftPole, y - 5 * sc, gateHalfW * 2, 10 * sc);
            ctx.restore();
          }

          // Słupki i chorągiewki bramki
          [leftPole, rightPole].forEach((px, idx) => {
            ctx.strokeStyle = poleColor;
            ctx.lineWidth = Math.max(2, 4.5 * sc);
            ctx.beginPath();
            ctx.moveTo(px, y);
            ctx.lineTo(px, y - poleH);
            ctx.stroke();

            ctx.fillStyle = g.isTight && g.state === 'pending' ? '#f59e0b' : poleColor;
            const flagDir = idx === 0 ? 1 : -1;
            ctx.beginPath();
            ctx.moveTo(px, y - poleH);
            ctx.lineTo(px + flagDir * 20 * sc, y - poleH + 10 * sc);
            ctx.lineTo(px, y - poleH + 20 * sc);
            ctx.closePath();
            ctx.fill();
          });

          // Górna poprzeczka/taśma z napisem dla ciasnych (trudnych) bramek
          if (g.isTight && g.state === 'pending' && sc > 0.45) {
            ctx.strokeStyle = 'rgba(245, 158, 11, 0.9)';
            ctx.lineWidth = Math.max(1.5, 2.5 * sc);
            ctx.setLineDash([6 * sc, 5 * sc]);
            ctx.beginPath();
            ctx.moveTo(leftPole, y - poleH + 4 * sc);
            ctx.lineTo(rightPole, y - poleH + 4 * sc);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }

        // Solidne przeszkody na trasie (choinki i kamienie)
        for (let i = obstacles.length - 1; i >= 0; i--) {
          const obs = obstacles[i];
          if (obs.kind === 'ice') continue;
          const rel = (obs.z - trackScroll) / 650;
          if (rel < -0.18 || rel > 1) continue;
          const p = 1 - rel;
          const depth = Math.pow(p, 1.85);
          const y = horizonY + depth * (H - horizonY);
          const cx = W * 0.5 + (trackCenterAt(obs.z, diff) - W * 0.5) * (0.25 + 0.75 * p);
          const hw = 18 + depth * (trackHalfWidthBottom - 18);
          const ox = cx + obs.laneOffset * hw;
          const sc = 0.25 + depth * 0.95;

          if (obs.kind === 'tree') {
            ctx.fillStyle = '#78350f';
            ctx.fillRect(ox - 5 * sc, y - 8 * sc, 10 * sc, 12 * sc);
            ctx.fillStyle = '#15803d';
            ctx.beginPath();
            ctx.moveTo(ox, y - 54 * sc);
            ctx.lineTo(ox - 20 * sc, y - 6 * sc);
            ctx.lineTo(ox + 20 * sc, y - 6 * sc);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#f8fafc';
            ctx.beginPath();
            ctx.moveTo(ox, y - 54 * sc);
            ctx.lineTo(ox - 9 * sc, y - 28 * sc);
            ctx.lineTo(ox + 9 * sc, y - 28 * sc);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.fillStyle = '#64748b';
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = Math.max(1, 2 * sc);
            ctx.beginPath();
            ctx.ellipse(ox, y - 8 * sc, 22 * sc, 14 * sc, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#e2e8f0';
            ctx.beginPath();
            ctx.ellipse(ox - 5 * sc, y - 14 * sc, 9 * sc, 5 * sc, -0.2, 0, Math.PI * 2);
            ctx.fill();
          }

          if (activePlay && !obs.hit && Math.abs(y - skierY) < 28 && Math.abs(ox - skierX) < 30 * sc) {
            obs.hit = true;
            hitSlowTimer = 0.95;
            shakeTimer = 0.35;
            localCombo = 0;
            setCombo(0);
            emitPuff(ox, y - 10, 18, '#f8fafc');
            addPopup(skierX, skierY - 62, 'BUCH! -tempo', '#ef4444');
          }
        }

        // Brama i linia METY (pojawia się w ostatnich ~3 sekundach zjazdu!)
        if (startedRef.current && localTimeLeft <= 3.0) {
          const metaRel = Math.max(0, Math.min(1, localTimeLeft / 3.0));
          const p = 1 - metaRel;
          const depth = Math.pow(Math.max(0, p), 1.85);
          const y = horizonY + depth * (H - horizonY);
          const metaWorldZ = trackScroll + metaRel * 650;
          const cx = W * 0.5 + (trackCenterAt(metaWorldZ, diff) - W * 0.5) * (0.25 + 0.75 * Math.max(0, p));
          const hw = 18 + depth * (trackHalfWidthBottom - 18);
          const sc = 0.25 + depth * 0.9;

          const tiles = 12;
          const tw = (hw * 2) / tiles;
          const th = Math.max(6, 18 * sc);
          for (let ti = 0; ti < tiles; ti++) {
            ctx.fillStyle = ti % 2 === 0 ? '#0f172a' : '#ffffff';
            ctx.fillRect(cx - hw + ti * tw, y - th / 2, tw, th);
          }

          const postH = 88 * sc;
          ctx.fillStyle = '#9333ea';
          ctx.fillRect(cx - hw - 8 * sc, y - postH, 10 * sc, postH);
          ctx.fillRect(cx + hw - 2 * sc, y - postH, 10 * sc, postH);

          const bannerH = Math.max(14, 30 * sc);
          ctx.fillStyle = '#ec4899';
          ctx.fillRect(cx - hw - 6 * sc, y - postH, hw * 2 + 12 * sc, bannerH);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = Math.max(1, 2.5 * sc);
          ctx.strokeRect(cx - hw - 6 * sc, y - postH, hw * 2 + 12 * sc, bannerH);

          ctx.fillStyle = '#ffffff';
          ctx.font = `900 ${Math.max(10, Math.round(20 * sc))}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('🏁 META 🏁', cx, y - postH + bannerH / 2);
        }

        // Tumany śniegu
        for (let i = snowPuffs.length - 1; i >= 0; i--) {
          const pf = snowPuffs[i];
          pf.x += pf.vx;
          pf.y += pf.vy;
          pf.life -= dt * 2.1;
          if (pf.life <= 0) {
            snowPuffs.splice(i, 1);
            continue;
          }
          ctx.globalAlpha = pf.life * 0.85;
          ctx.fillStyle = pf.color || '#ffffff';
          ctx.beginPath();
          ctx.arc(pf.x, pf.y, pf.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }

        // Narciarka
        drawSkiGirl(skierX, skierY, Math.max(-0.32, Math.min(0.32, skierVx * 0.00075)), isOff);

        // Ostrzeżenie przed ostrym zakrętem na horyzoncie
        if (activePlay) {
          const aheadDelta = trackCenterAt(trackScroll + 360, diff) - trackCenterAt(trackScroll + 120, diff);
          if (Math.abs(aheadDelta) > 58) {
            ctx.save();
            ctx.fillStyle = 'rgba(245, 158, 11, 0.92)';
            ctx.beginPath();
            ctx.roundRect(W * 0.5 - 78, horizonY - 46, 156, 30, 15);
            ctx.fill();
            ctx.fillStyle = '#0f172a';
            ctx.font = '900 13px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(
              aheadDelta > 0 ? 'OSTRY ZAKRĘT ↪' : '↩ OSTRY ZAKRĘT',
              W * 0.5,
              horizonY - 31,
            );
            ctx.restore();
          }
        }

        // Ostrzeżenie, gdy lekko wyjedziesz poza trasę
        if (isOff) {
          ctx.save();
          ctx.fillStyle = 'rgba(234, 88, 12, 0.88)';
          ctx.font = 'bold 14px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('Wróć na trasę! ⛷️', W * 0.5, skierY - 68);
          ctx.restore();
        }

        // Floating popups (BRAMKA!, OMINIĘTA!, ŚLISKO!, BUCH!)
        for (let i = skiPopups.length - 1; i >= 0; i--) {
          const pp = skiPopups[i];
          pp.y -= 1.6;
          pp.life -= 0.022;
          if (pp.life <= 0) {
            skiPopups.splice(i, 1);
            continue;
          }
          ctx.globalAlpha = pp.life;
          ctx.font = '900 19px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 3.5;
          ctx.strokeText(pp.text, pp.x, pp.y);
          ctx.fillStyle = pp.color;
          ctx.fillText(pp.text, pp.x, pp.y);
          ctx.globalAlpha = 1;
        }

        // Subtelny wskaźnik skrętu od środka (pokazuje siłę wychylenia)
        if (activePlay) {
          const barW = Math.min(260, W * 0.52);
          const barH = 8;
          const bx = W * 0.5 - barW / 2;
          const by = H - 58;
          ctx.save();
          ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
          ctx.beginPath();
          ctx.roundRect(bx, by, barW, barH, 4);
          ctx.fill();

          const fillW = Math.abs(steerDir) * (barW / 2);
          ctx.fillStyle = iceTimer > 0 ? '#38bdf8' : Math.abs(steerDir) > 0.7 ? '#ec4899' : '#a855f7';
          ctx.beginPath();
          if (steerDir >= 0) {
            ctx.roundRect(W * 0.5, by, fillW, barH, 4);
          } else {
            ctx.roundRect(W * 0.5 - fillW, by, fillW, barH, 4);
          }
          ctx.fill();

          // Znacznik środka
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(W * 0.5 - 1.5, by - 3, 3, barH + 6);
          ctx.restore();
        }

        // Padający śnieg
        flakes.forEach((f) => {
          f.x += f.vx;
          f.y += f.vy;
          if (f.y > H + 8) {
            f.y = -8;
            f.x = Math.random() * W;
          }
          if (f.x < -8) f.x = W + 8;
          if (f.x > W + 8) f.x = -8;
          ctx.fillStyle = 'rgba(255,255,255,0.82)';
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
        });

        ctx.restore();

        rafId = requestAnimationFrame(skiFrame);
      };

      rafId = requestAnimationFrame(skiFrame);

      return () => {
        cancelAnimationFrame(rafId);
        window.removeEventListener('resize', resize);
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerleave', onPointerLeave);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
      };
    }

    /* ======================================================================
       TRYB 3: WIEWIÓRKA — Jesienny las, ucieczka przed zimą do dziupli (60 s)
       Skacz po konarach i gałęziach, zbieraj orzechy. Upadek na zmarzniętą ziemię = koniec gry!
       ====================================================================== */
    if (isSquirrelMode) {
      const grassHeight = 74;
      const frozenGroundY = () => H - 30;
      const logBaseY = () => H - grassHeight - 14;
      const SQ_SCALE = 1.55;
      const SQ_FOOT = Math.round(19 * SQ_SCALE); // ~29 px

      type Platform = {
        x: number;
        y: number;
        w: number;
        h: number;
        dy: number; // pochylenie konara/gałęzi (różnica wysokości od lewego do prawego końca)
        kind: 'log' | 'branch' | 'hollowBridge';
        mossSeed: number;
        knotSeed: number;
        hasRootBall?: 'left' | 'right';
      };
      type StandingTree = {
        x: number;
        trunkW: number;
        canopyY: number;
        canopyR: number;
        lean: number;
        seed: number;
        palette: [string, string, string];
      };
      const standingTrees: StandingTree[] = [];

      const platformSurfaceY = (p: Platform, x: number) => {
        const t = Math.max(0, Math.min(1, (x - p.x) / Math.max(1, p.w)));
        return p.y + p.dy * t;
      };
      type Nut = {
        x: number;
        y: number;
        pts: number;
        golden: boolean;
        bob: number;
        collected: boolean;
      };
      type AutumnLeaf = {
        x: number;
        y: number;
        vx: number;
        vy: number;
        rot: number;
        vrot: number;
        size: number;
        color: string;
        isSnow: boolean;
      };

      const leafColors = ['#ea580c', '#d97706', '#eab308', '#dc2626', '#f59e0b', '#ca8a04'];
      const leaves: AutumnLeaf[] = Array.from({ length: 48 }, () => ({
        x: Math.random() * W,
        y: Math.random() * H,
        vx: -1.4 - Math.random() * 1.4,
        vy: 0.9 + Math.random() * 1.4,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.06,
        size: 5 + Math.random() * 6,
        color: leafColors[Math.floor(Math.random() * leafColors.length)],
        isSnow: false,
      }));

      const forestTrees = Array.from({ length: 14 }, (_, i) => ({
        x: i * (W / 10) + Math.random() * 60,
        scale: 0.72 + Math.random() * 0.55,
        layer: i % 2,
        color: leafColors[i % leafColors.length],
        trunkColor: i % 3 === 0 ? '#d6d3d1' : '#57361f',
      }));

      const platforms: Platform[] = [];
      const nuts: Nut[] = [];
      const popups: Array<{ x: number; y: number; text: string; color: string; life: number }> = [];
      const sparks: Array<{ x: number; y: number; vx: number; vy: number; r: number; life: number; color: string }> = [];

      const sq = {
        x: Math.min(220, W * 0.25),
        y: logBaseY() - SQ_FOOT,
        vy: 0,
        onGround: true,
        groundAngle: 0,
        jumpsLeft: 2,
        coyote: 0.12,
        jumpBuffer: 0,
        holdingJump: false,
        runPhase: 0,
      };

      let scroll = 0;
      let nextSpawnX = 0;
      let hollowSpawned = false;
      let hollowX = W + 600;
      let localNuts = 0;
      let didLose = false;

      // Startowy długi bezpieczny konar pod wiewiórką
      platforms.push({
        x: 0,
        y: logBaseY(),
        w: Math.max(460, W * 0.48),
        h: 34,
        dy: 0,
        kind: 'log',
        mossSeed: 0.3,
        knotSeed: 0.62,
      });
      nextSpawnX = platforms[0].x + platforms[0].w + 95;

      const addPopup = (x: number, y: number, text: string, color: string) => {
        popups.push({ x, y, text, color, life: 1 });
      };

      const burst = (x: number, y: number, color: string, count = 14) => {
        for (let i = 0; i < count; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 1.6 + Math.random() * 4.5;
          sparks.push({
            x,
            y,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp - 1,
            r: 2.5 + Math.random() * 4,
            life: 1,
            color,
          });
        }
      };

      const spawnChunk = (diff: number) => {
        const gapMin = 80 + diff * 20;
        const gapMax = 138 + diff * 46;
        const gap = gapMin + Math.random() * (gapMax - gapMin);
        const startX = nextSpawnX + gap;
        const roll = Math.random();

        // 55% zwykłe stojące drzewo z gałęziami do skakania, 45% przewalone drzewo do wspinaczki
        if (roll < 0.55) {
          const trunkW = 48 + Math.random() * 18;
          const leftReach = 85 + Math.random() * 55;
          const rightReach = 120 + Math.random() * 75;
          const trunkX = startX + leftReach;
          const canopyR = 82 + Math.random() * 28;
          const canopyY = 58 + Math.random() * 44;

          const treePalettes: Array<[string, string, string]> = [
            ['#b45309', '#d97706', '#f59e0b'], // złoty dąb
            ['#9a3412', '#ea580c', '#fb923c'], // rudy klon
            ['#991b1b', '#dc2626', '#f97316'], // czerwony buk
            ['#854d0e', '#ca8a04', '#eab308'], // żółta brzoza
          ];
          standingTrees.push({
            x: trunkX,
            trunkW,
            canopyY,
            canopyR,
            lean: -14 + Math.random() * 28,
            seed: Math.random() * 1000,
            palette: treePalettes[Math.floor(Math.random() * treePalettes.length)],
          });

          // Główna gałąź wyrastająca lekko ukośnie wprost z pnia
          const bY = logBaseY() - (64 + Math.random() * Math.min(82, H * 0.12));
          const bDy = -16 + Math.random() * 32;
          const mainBranch: Platform = {
            x: startX,
            y: bY,
            w: leftReach + rightReach,
            h: 22,
            dy: bDy,
            kind: 'branch',
            mossSeed: Math.random(),
            knotSeed: 0.3 + Math.random() * 0.4,
          };
          platforms.push(mainBranch);

          // Orzechy na gałęzi stojącego drzewa
          const nutCount = 2 + (Math.random() < 0.5 ? 1 : 0);
          for (let i = 0; i < nutCount; i++) {
            const nx = mainBranch.x + 28 + (i / Math.max(1, nutCount - 1)) * (mainBranch.w - 56);
            nuts.push({
              x: nx,
              y: platformSurfaceY(mainBranch, nx) - 42,
              pts: 5,
              golden: false,
              bob: Math.random() * Math.PI * 2,
              collected: false,
            });
          }

          // Wyższa gałąź wyrastająca z tego samego pnia (bonusowy złoty orzech!)
          if (Math.random() < 0.58) {
            const topW = 115 + Math.random() * 65;
            const toRight = Math.random() < 0.6;
            const tx = toRight ? trunkX - 18 : trunkX + 18 - topW;
            const ty = Math.max(canopyY + canopyR * 0.55, bY - (92 + Math.random() * 28));
            const topBranch: Platform = {
              x: tx,
              y: ty,
              w: topW,
              h: 18,
              dy: toRight ? -18 : 18,
              kind: 'branch',
              mossSeed: Math.random(),
              knotSeed: 0.5,
            };
            platforms.push(topBranch);
            const gnx = toRight ? tx + topW - 44 : tx + 44;
            nuts.push({
              x: gnx,
              y: platformSurfaceY(topBranch, gnx) - 42,
              pts: 10,
              golden: true,
              bob: Math.random() * Math.PI * 2,
              collected: false,
            });
          }

          nextSpawnX = startX + leftReach + rightReach;
        } else {
          // Przewalone drzewo leżące na ziemi — korzeniami przy podłożu, pień ukośnie w górę
          const w = 185 + Math.random() * 110;
          const h = 34;
          const leanUp = Math.random() < 0.65;
          const dy = leanUp ? -(42 + Math.random() * 52) : 42 + Math.random() * 52;
          const groundAnchorY = frozenGroundY() - 22;
          const y = leanUp ? groundAnchorY - h * 0.45 : Math.max(150, groundAnchorY - h * 0.45 - dy);

          const fallenLog: Platform = {
            x: startX,
            y,
            w,
            h,
            dy,
            kind: 'log',
            mossSeed: Math.random(),
            knotSeed: 0.28 + Math.random() * 0.44,
            hasRootBall: leanUp ? 'left' : 'right',
          };
          platforms.push(fallenLog);

          const nutCount = Math.random() < 0.65 ? 2 : 3;
          for (let i = 0; i < nutCount; i++) {
            const nx = fallenLog.x + 36 + (i / Math.max(1, nutCount - 1)) * (fallenLog.w - 72);
            nuts.push({
              x: nx,
              y: platformSurfaceY(fallenLog, nx) - 42,
              pts: 5,
              golden: false,
              bob: Math.random() * Math.PI * 2,
              collected: false,
            });
          }

          nextSpawnX = startX + w;
        }
      };

      // Wstępne konary przed startem
      while (nextSpawnX < W + 450) {
        spawnChunk(0);
      }

      const triggerJump = () => {
        if (!playing || !startedRef.current) return;
        sq.jumpBuffer = 0.13;
        sq.holdingJump = true;
      };

      const onPointerDown = () => triggerJump();
      const onPointerUp = () => {
        sq.holdingJump = false;
      };
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
          e.preventDefault();
          if (!e.repeat) triggerJump();
        }
      };
      const onKeyUp = (e: KeyboardEvent) => {
        if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
          sq.holdingJump = false;
        }
      };

      canvas.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);

      const drawSquirrel = (x: number, y: number, vy: number, phase: number, groundAngle: number) => {
        ctx.save();
        ctx.translate(x, y);
        const tilt = sq.onGround
          ? groundAngle * 0.85
          : Math.max(-0.28, Math.min(0.28, vy * 0.00055));
        ctx.rotate(tilt);
        ctx.scale(SQ_SCALE, SQ_SCALE);

        // Puszysty ogon
        const tailWag = Math.sin(phase * 1.4) * 5;
        ctx.fillStyle = '#c2410c';
        ctx.strokeStyle = '#7c2d12';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-12, 4);
        ctx.bezierCurveTo(-36, -6 + tailWag, -38, -36 + tailWag, -18, -32 + tailWag);
        ctx.bezierCurveTo(-8, -28 + tailWag, -10, -10, -4, -2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Jaśniejsza końcówka ogona
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.ellipse(-22, -24 + tailWag, 7, 10, -0.35, 0, Math.PI * 2);
        ctx.fill();

        // Tylna łapka (bieg)
        const stride = sq.onGround ? Math.sin(phase * 2.2) * 8 : 5;
        ctx.fillStyle = '#9a3412';
        ctx.beginPath();
        ctx.ellipse(-6 - stride, 16, 7, 4.5, -0.2, 0, Math.PI * 2);
        ctx.fill();

        // Tułów
        ctx.fillStyle = '#ea580c';
        ctx.strokeStyle = '#7c2d12';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 2, 16, 13, -0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Kremowy brzuszek
        ctx.fillStyle = '#fed7aa';
        ctx.beginPath();
        ctx.ellipse(5, 6, 9, 7, 0.1, 0, Math.PI * 2);
        ctx.fill();

        // Przednia łapka
        ctx.fillStyle = '#c2410c';
        ctx.beginPath();
        ctx.ellipse(10 + stride * 0.8, 15, 6, 4, 0.2, 0, Math.PI * 2);
        ctx.fill();

        // Głowa
        ctx.fillStyle = '#ea580c';
        ctx.strokeStyle = '#7c2d12';
        ctx.beginPath();
        ctx.arc(14, -9, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Uszka
        ctx.fillStyle = '#c2410c';
        ctx.beginPath();
        ctx.moveTo(8, -18);
        ctx.lineTo(10, -28);
        ctx.lineTo(16, -20);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(16, -18);
        ctx.lineTo(20, -27);
        ctx.lineTo(23, -16);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Policzek i nosek
        ctx.fillStyle = '#fed7aa';
        ctx.beginPath();
        ctx.ellipse(20, -6, 6, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1c1917';
        ctx.beginPath();
        ctx.arc(25, -8, 2.4, 0, Math.PI * 2);
        ctx.fill();

        // Oko z błyskiem
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(17, -11, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(18, -12, 1, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      };

      const drawHollowTree = (tx: number) => {
        const gy = H - grassHeight + 8;
        ctx.save();
        // Wielki pień dębu
        ctx.fillStyle = '#5c3a21';
        ctx.strokeStyle = '#3b2413';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.roundRect(tx, 0, 145, gy + 12, 18);
        ctx.fill();
        ctx.stroke();

        // Korona jesienna u góry
        const crownColors = ['#b45309', '#d97706', '#ea580c', '#eab308'];
        crownColors.forEach((col, idx) => {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(tx + 20 + idx * 36, 40 + (idx % 2) * 26, 72, 0, Math.PI * 2);
          ctx.fill();
        });

        // Ciepła dziupla wiewiórki!
        const hx = tx + 62;
        const hy = logBaseY() - 36;
        const glow = ctx.createRadialGradient(hx, hy, 8, hx, hy, 62);
        glow.addColorStop(0, 'rgba(253, 224, 71, 0.85)');
        glow.addColorStop(0.5, 'rgba(251, 146, 60, 0.35)');
        glow.addColorStop(1, 'rgba(251, 146, 60, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(hx, hy, 62, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#451a03';
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.ellipse(hx, hy, 28, 36, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Tabliczka "DZIUPLA"
        ctx.fillStyle = '#fef3c7';
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(hx - 48, hy - 74, 96, 26, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#78350f';
        ctx.font = '900 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🏠 DZIUPLA', hx, hy - 61);
        ctx.restore();
      };

      const squirrelFrame = (ts: number) => {
        if (!lastTs) lastTs = ts;
        const dt = Math.min(0.05, (ts - lastTs) / 1000);
        lastTs = ts;
        elapsed += dt;
        const activePlay = playing && startedRef.current;

        const diff = startedRef.current
          ? Math.max(0, Math.min(1, (durationSeconds - localTimeLeft) / durationSeconds))
          : 0;
        const runSpeed = activePlay ? 255 + diff * 95 : 85;

        if (activePlay) {
          localTimeLeft = Math.max(0, localTimeLeft - dt);
          const pctNow = Math.min(100, Math.round(diff * 100));
          if (elapsed - lastUiSync > 0.08) {
            lastUiSync = elapsed;
            setTimeLeft(localTimeLeft);
            setRacePct(pctNow);
          }
        }

        // Przesuwanie świata w lewo
        const dx = runSpeed * dt;
        scroll += dx;
        for (let i = standingTrees.length - 1; i >= 0; i--) {
          standingTrees[i].x -= dx;
          if (standingTrees[i].x + standingTrees[i].canopyR + 120 < -120) {
            standingTrees.splice(i, 1);
          }
        }
        for (let i = platforms.length - 1; i >= 0; i--) {
          platforms[i].x -= dx;
          if (platforms[i].x + platforms[i].w < -180) {
            platforms.splice(i, 1);
          }
        }
        nextSpawnX -= dx;
        for (let i = nuts.length - 1; i >= 0; i--) {
          nuts[i].x -= dx;
          if (nuts[i].x < -60 || nuts[i].collected) {
            nuts.splice(i, 1);
          }
        }

        // Dziupla pojawia się w ostatnich ~3.5 s przed końcem czasu
        if (activePlay && !hollowSpawned && localTimeLeft <= 3.5) {
          hollowSpawned = true;
          hollowX = W + 160;
          platforms.push({
            x: Math.max(nextSpawnX + 60, W - 40),
            y: logBaseY(),
            w: 520,
            h: 34,
            dy: 0,
            kind: 'hollowBridge',
            mossSeed: 0.5,
            knotSeed: 0.5,
          });
        } else if (!hollowSpawned) {
          while (nextSpawnX < W + 450) {
            spawnChunk(activePlay ? diff : 0);
          }
        } else {
          hollowX -= dx;
        }

        // Fizyka wiewiórki
        if (activePlay) {
          sq.runPhase += dt * (9 + diff * 3.5);
          if (sq.onGround) sq.coyote = 0.12;
          else sq.coyote = Math.max(0, sq.coyote - dt);

          if (sq.jumpBuffer > 0) sq.jumpBuffer = Math.max(0, sq.jumpBuffer - dt);

          // Skok lub podwójny skok!
          if (sq.jumpBuffer > 0 && (sq.coyote > 0 || sq.jumpsLeft > 0)) {
            const isDouble = sq.coyote <= 0;
            sq.vy = isDouble ? -580 : -650;
            sq.onGround = false;
            sq.coyote = 0;
            sq.jumpBuffer = 0;
            sq.jumpsLeft = isDouble ? 0 : 1;
            burst(sq.x, sq.y + SQ_FOOT, isDouble ? '#fde047' : '#d97706', 8);
          }

          const wasOnGround = sq.onGround;
          const gravity = sq.holdingJump && sq.vy < 0 ? 1180 : 1680;
          const prevBottom = sq.y + SQ_FOOT;
          sq.vy += gravity * dt;
          sq.y += sq.vy * dt;
          const newBottom = sq.y + SQ_FOOT;

          // Lądowanie i bieg po pochylonych konarach i gałęziach (one-way platform)
          sq.onGround = false;
          sq.groundAngle = 0;
          if (sq.vy >= 0) {
            for (const p of platforms) {
              if (sq.x + 18 > p.x && sq.x - 18 < p.x + p.w) {
                const surfY = platformSurfaceY(p, sq.x);
                const snapTolerance = wasOnGround ? 18 : 14;
                if (prevBottom <= surfY + snapTolerance && newBottom >= surfY - (wasOnGround ? 10 : 2)) {
                  sq.y = surfY - SQ_FOOT;
                  sq.vy = 0;
                  sq.onGround = true;
                  sq.groundAngle = Math.atan2(p.dy, p.w);
                  sq.jumpsLeft = 2;
                  break;
                }
              }
            }
          }

          // Spadek na zmarzniętą ziemię = koniec gry!
          if (sq.y + SQ_FOOT - 2 >= frozenGroundY()) {
            playing = false;
            didLose = true;
            sq.y = frozenGroundY() - SQ_FOOT + 2;
            burst(sq.x, frozenGroundY(), '#7dd3fc', 28);
            setLost(true);
            setScore(localScore);
            setNutsCount(localNuts);
            setSummary({
              score: localScore,
              caught: localNuts,
              gatesTotal: 0,
              maxCombo: localMaxCombo,
              onTrackPct: Math.round(diff * 100),
            });
            setFinished(true);
          }

          // Dotarcie do dziupli po upływie czasu = wygrana!
          if (!didLose && localTimeLeft <= 0) {
            playing = false;
            setTimeLeft(0);
            setRacePct(100);
            setLost(false);
            setScore(localScore);
            setNutsCount(localNuts);
            setSummary({
              score: localScore,
              caught: localNuts,
              gatesTotal: 0,
              maxCombo: localMaxCombo,
              onTrackPct: 100,
            });
            setFinished(true);
            burst(sq.x + 20, sq.y, '#fde047', 34);
          }
        } else {
          // Delikatna animacja oczekiwania na startowym konarze
          sq.runPhase += dt * 4;
          sq.y = logBaseY() - SQ_FOOT;
          sq.groundAngle = 0;
        }

        // Niebo (przejście od złotej jesieni do chłodnego wieczoru zbliżającej się zimy)
        const sky = ctx.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, diff > 0.6 ? '#475569' : '#0284c7');
        sky.addColorStop(0.55, diff > 0.6 ? '#94a3b8' : '#fdba74');
        sky.addColorStop(1, diff > 0.6 ? '#e2e8f0' : '#fef3c7');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);

        // Słońce jesienne
        const sx = W * 0.78;
        const sy = H * 0.22;
        const sg = ctx.createRadialGradient(sx, sy, 8, sx, sy, 120);
        sg.addColorStop(0, 'rgba(255,251,235,0.95)');
        sg.addColorStop(0.35, 'rgba(251,191,36,0.45)');
        sg.addColorStop(1, 'rgba(251,191,36,0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(sx, sy, 120, 0, Math.PI * 2);
        ctx.fill();

        // Chłód zimy nadciągający z lewej krawędzi
        const frostAlpha = 0.14 + diff * 0.26;
        const chill = ctx.createLinearGradient(0, 0, Math.min(240, W * 0.28), 0);
        chill.addColorStop(0, `rgba(186, 230, 253, ${frostAlpha})`);
        chill.addColorStop(1, 'rgba(186, 230, 253, 0)');
        ctx.fillStyle = chill;
        ctx.fillRect(0, 0, Math.min(240, W * 0.28), H);

        // Painterly foliage cluster helper — real layered autumn canopy instead of lollipop circles
        const drawLeafCloud = (
          cx: number,
          cy: number,
          rx: number,
          ry: number,
          pal: [string, string, string],
          seed: number,
          alpha = 1,
        ) => {
          ctx.save();
          ctx.globalAlpha = alpha;
          const rand = (n: number) => {
            const v = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453;
            return v - Math.floor(v);
          };
          // Dark underside depth tufts
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2 + rand(i) * 0.4;
            const dist = 0.25 + rand(i + 20) * 0.58;
            const lx = cx + Math.cos(a) * rx * dist;
            const ly = cy + ry * 0.18 + Math.sin(a) * ry * dist * 0.72;
            const r = (0.28 + rand(i + 40) * 0.24) * Math.min(rx, ry * 1.35);
            ctx.fillStyle = pal[0];
            ctx.beginPath();
            ctx.ellipse(lx, ly, r * 1.25, r * 0.9, rand(i + 55) * 0.8 - 0.4, 0, Math.PI * 2);
            ctx.fill();
          }
          // Midtone leafy mass
          for (let i = 0; i < 14; i++) {
            const a = (i / 14) * Math.PI * 2 + rand(i + 70) * 0.35;
            const dist = 0.12 + rand(i + 88) * 0.58;
            const lx = cx + Math.cos(a) * rx * dist * 0.92;
            const ly = cy - ry * 0.04 + Math.sin(a) * ry * dist * 0.68;
            const r = (0.26 + rand(i + 102) * 0.22) * Math.min(rx, ry * 1.35);
            ctx.fillStyle = pal[1];
            ctx.beginPath();
            ctx.ellipse(lx, ly, r * 1.22, r * 0.88, rand(i + 115) * 0.8 - 0.4, 0, Math.PI * 2);
            ctx.fill();
          }
          // Sunlit golden upper-right highlights
          for (let i = 0; i < 9; i++) {
            const lx = cx + (rand(i + 130) - 0.28) * rx * 0.95;
            const ly = cy - (0.1 + rand(i + 145) * 0.52) * ry;
            const r = (0.18 + rand(i + 160) * 0.16) * Math.min(rx, ry * 1.35);
            ctx.fillStyle = pal[2];
            ctx.beginPath();
            ctx.ellipse(lx, ly, r * 1.18, r * 0.78, rand(i + 175) * 0.6 - 0.3, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        };

        // Natural curved tapering bark limb helper
        const drawTaperedLimb = (
          x1: number,
          y1: number,
          cx: number,
          cy: number,
          x2: number,
          y2: number,
          w1: number,
          w2: number,
          fill: string | CanvasGradient,
        ) => {
          const steps = 6;
          const left: Array<{ x: number; y: number }> = [];
          const right: Array<{ x: number; y: number }> = [];
          for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const mt = 1 - t;
            const px = mt * mt * x1 + 2 * mt * t * cx + t * t * x2;
            const py = mt * mt * y1 + 2 * mt * t * cy + t * t * y2;
            const tx = 2 * mt * (cx - x1) + 2 * t * (x2 - cx);
            const ty = 2 * mt * (cy - y1) + 2 * t * (y2 - cy);
            const d = Math.hypot(tx, ty) || 1;
            const nx = -ty / d;
            const ny = tx / d;
            const hw = (w1 + (w2 - w1) * t) / 2;
            left.push({ x: px + nx * hw, y: py + ny * hw });
            right.push({ x: px - nx * hw, y: py - ny * hw });
          }
          ctx.fillStyle = fill;
          ctx.beginPath();
          ctx.moveTo(left[0].x, left[0].y);
          for (let i = 1; i <= steps; i++) ctx.lineTo(left[i].x, left[i].y);
          for (let i = steps; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
          ctx.closePath();
          ctx.fill();
        };

        // Dalekie drzewa w lesie (realistyczne rozgałęzione korony w jesiennej mgle)
        const bgPalettes: Array<[string, string, string]> = [
          ['#78350f', '#b45309', '#d97706'],
          ['#7c2d12', '#c2410c', '#ea580c'],
          ['#713f12', '#a16207', '#eab308'],
          ['#7f1d1d', '#b91c1c', '#f97316'],
        ];
        forestTrees.forEach((tr, idx) => {
          const factor = tr.layer === 0 ? 0.16 : 0.34;
          const tx = ((tr.x - scroll * factor) % (W + 260) + (W + 260)) % (W + 260) - 130;
          const trunkW = 20 * tr.scale;
          const trunkH = (165 + (idx % 3) * 28) * tr.scale;
          const gy = H - grassHeight + 8;
          const lean = (idx % 2 === 0 ? 1 : -1) * 14 * tr.scale;
          const alpha = tr.layer === 0 ? 0.42 : 0.72;
          const pal = bgPalettes[idx % bgPalettes.length];

          ctx.save();
          ctx.globalAlpha = alpha;
          // Zwężający się pień z wygięciem i korzeniami
          drawTaperedLimb(
            tx,
            gy + 6,
            tx + lean * 0.4,
            gy - trunkH * 0.55,
            tx + lean,
            gy - trunkH,
            trunkW * 1.15,
            trunkW * 0.36,
            tr.trunkColor === '#d6d3d1' ? '#9ca3af' : '#4a2c18',
          );
          // Dwa górne konary wchodzące w koronę
          drawTaperedLimb(
            tx + lean * 0.75,
            gy - trunkH * 0.72,
            tx + lean - 22 * tr.scale,
            gy - trunkH * 0.9,
            tx + lean - 46 * tr.scale,
            gy - trunkH * 1.05,
            trunkW * 0.38,
            trunkW * 0.12,
            tr.trunkColor === '#d6d3d1' ? '#9ca3af' : '#4a2c18',
          );
          drawTaperedLimb(
            tx + lean * 0.78,
            gy - trunkH * 0.76,
            tx + lean + 26 * tr.scale,
            gy - trunkH * 0.92,
            tx + lean + 48 * tr.scale,
            gy - trunkH * 1.02,
            trunkW * 0.34,
            trunkW * 0.1,
            tr.trunkColor === '#d6d3d1' ? '#9ca3af' : '#4a2c18',
          );
          // Naturalna, szeroka, liściasta korona
          drawLeafCloud(
            tx + lean,
            gy - trunkH * 1.02,
            74 * tr.scale,
            52 * tr.scale,
            pal,
            idx * 17.3 + 5,
            1,
          );
          ctx.restore();
        });

        // Zielono-żółta jesienna trawa w tle
        const grassGrad = ctx.createLinearGradient(0, H - grassHeight, 0, frozenGroundY());
        grassGrad.addColorStop(0, '#a3e635');
        grassGrad.addColorStop(0.55, '#ca8a04');
        grassGrad.addColorStop(1, '#4d7c0f');
        ctx.fillStyle = grassGrad;
        ctx.fillRect(0, H - grassHeight, W, grassHeight);

        // Zmarznięta ziemia na dole (strefa zagrożenia!)
        const fY = frozenGroundY();
        const iceGrad = ctx.createLinearGradient(0, fY, 0, H);
        iceGrad.addColorStop(0, '#e0f2fe');
        iceGrad.addColorStop(0.45, '#7dd3fc');
        iceGrad.addColorStop(1, '#0369a1');
        ctx.fillStyle = iceGrad;
        ctx.fillRect(0, fY, W, H - fY);

        // Kryształki / szron na krawędzi zmarzniętej ziemi
        ctx.strokeStyle = 'rgba(255,255,255,0.88)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let x = 0; x <= W + 20; x += 20) {
          const wave = Math.sin((x + scroll * 0.9) * 0.08) * 3;
          if (x === 0) ctx.moveTo(x, fY + wave);
          else ctx.lineTo(x, fY + wave);
        }
        ctx.stroke();

        // Realistyczne stojące drzewa jesienne (korzenie, zakrzywiony pień, rozłożyste konary, bujna korona)
        standingTrees.forEach((tr) => {
          const groundY = frozenGroundY() + 12;
          const tw = tr.trunkW;
          const topX = tr.x + tr.lean;
          const forkY = Math.min(H * 0.48, tr.canopyY + 120);
          const trunkGrad = ctx.createLinearGradient(tr.x - tw * 0.7, 0, tr.x + tw * 0.7, 0);
          trunkGrad.addColorStop(0, '#2b1508');
          trunkGrad.addColorStop(0.28, '#6d391c');
          trunkGrad.addColorStop(0.62, '#4e2712');
          trunkGrad.addColorStop(1, '#231006');

          ctx.save();
          // Miękki cień u podstawy pnia
          ctx.fillStyle = 'rgba(20, 30, 10, 0.28)';
          ctx.beginPath();
          ctx.ellipse(tr.x, groundY - 4, tw * 1.15, 11, 0, 0, Math.PI * 2);
          ctx.fill();

          // Główny zakrzywiony, zwężający się pień
          drawTaperedLimb(
            tr.x,
            groundY,
            tr.x + tr.lean * 0.35,
            (groundY + forkY) * 0.5,
            topX,
            forkY - 35,
            tw * 1.25,
            tw * 0.54,
            trunkGrad,
          );

          // Rozłożyste korzenie wrośnięte w trawę
          drawTaperedLimb(
            tr.x - tw * 0.22,
            groundY - 42,
            tr.x - tw * 0.56,
            groundY - 14,
            tr.x - tw * 1.05,
            groundY,
            tw * 0.46,
            tw * 0.14,
            trunkGrad,
          );
          drawTaperedLimb(
            tr.x + tw * 0.22,
            groundY - 42,
            tr.x + tw * 0.58,
            groundY - 14,
            tr.x + tw * 1.08,
            groundY,
            tw * 0.48,
            tw * 0.14,
            trunkGrad,
          );

          // Górne naturalne konary rozchodzące się na boki i w górę w koronę
          const bScale = tr.canopyR / 90;
          drawTaperedLimb(
            topX - tw * 0.12,
            forkY - 10,
            topX - 65 * bScale,
            forkY - 58 * bScale,
            topX - 135 * bScale,
            tr.canopyY + 18,
            tw * 0.4,
            tw * 0.12,
            '#4a2511',
          );
          drawTaperedLimb(
            topX + tw * 0.08,
            forkY - 16,
            topX + 68 * bScale,
            forkY - 64 * bScale,
            topX + 142 * bScale,
            tr.canopyY + 12,
            tw * 0.38,
            tw * 0.11,
            '#4a2511',
          );
          drawTaperedLimb(
            topX,
            forkY - 26,
            topX - 24 * bScale,
            forkY - 92 * bScale,
            topX - 58 * bScale,
            tr.canopyY - 24,
            tw * 0.3,
            tw * 0.08,
            '#3d1e0d',
          );
          drawTaperedLimb(
            topX + 4,
            forkY - 26,
            topX + 28 * bScale,
            forkY - 88 * bScale,
            topX + 64 * bScale,
            tr.canopyY - 18,
            tw * 0.28,
            tw * 0.08,
            '#3d1e0d',
          );

          // Faktura kory na pniu (bruzdy)
          ctx.strokeStyle = 'rgba(20, 9, 3, 0.42)';
          ctx.lineWidth = 1.9;
          ctx.lineCap = 'round';
          for (let b = -1; b <= 1; b++) {
            const bx0 = tr.x + b * tw * 0.2;
            const bx1 = topX + b * tw * 0.12;
            ctx.beginPath();
            ctx.moveTo(bx0, groundY - 24);
            ctx.quadraticCurveTo((bx0 + bx1) * 0.5 + b * 4, (groundY + forkY) * 0.5, bx1, forkY - 12);
            ctx.stroke();
          }

          // Jasne obrzeże kory od strony słońca
          ctx.strokeStyle = 'rgba(253, 186, 116, 0.22)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(tr.x + tw * 0.28, groundY - 30);
          ctx.quadraticCurveTo(
            tr.x + tr.lean * 0.35 + tw * 0.24,
            (groundY + forkY) * 0.5,
            topX + tw * 0.18,
            forkY - 16,
          );
          ctx.stroke();

          // Szeroka, naturalna, wielowarstwowa korona jesiennego drzewa
          drawLeafCloud(
            topX - 92 * bScale,
            tr.canopyY + 34,
            tr.canopyR * 0.92,
            tr.canopyR * 0.62,
            tr.palette,
            tr.seed + 11,
            0.96,
          );
          drawLeafCloud(
            topX + 94 * bScale,
            tr.canopyY + 28,
            tr.canopyR * 0.96,
            tr.canopyR * 0.66,
            tr.palette,
            tr.seed + 29,
            0.96,
          );
          drawLeafCloud(
            topX,
            tr.canopyY - 4,
            tr.canopyR * 1.25,
            tr.canopyR * 0.8,
            tr.palette,
            tr.seed + 47,
            1,
          );
          ctx.restore();
        });

        // Przewalone drzewa (korzenie na ziemi!) oraz gałęzie stojących drzew
        platforms.forEach((p) => {
          const angle = Math.atan2(p.dy, p.w);
          const len = Math.hypot(p.w, p.dy);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(angle);

          // Miękki cień pod konarem/gałęzią
          ctx.fillStyle = 'rgba(28, 25, 23, 0.22)';
          ctx.beginPath();
          ctx.roundRect(6, p.h - 2, Math.max(20, len - 12), 10, 6);
          ctx.fill();

          // Walcowaty gradient kory (jasna góra, ciemniejszy spód)
          const barkGrad = ctx.createLinearGradient(0, 0, 0, p.h);
          if (p.kind === 'branch') {
            barkGrad.addColorStop(0, '#a16207');
            barkGrad.addColorStop(0.28, '#78350f');
            barkGrad.addColorStop(0.75, '#57280b');
            barkGrad.addColorStop(1, '#3b1a06');
          } else {
            barkGrad.addColorStop(0, '#9a5b32');
            barkGrad.addColorStop(0.24, '#7c4120');
            barkGrad.addColorStop(0.68, '#542a12');
            barkGrad.addColorStop(1, '#2f1608');
          }

          if (p.kind === 'branch') {
            // Lekko zwężająca się, sękata gałąź
            const endH = Math.max(10, p.h * 0.66);
            const endOffY = (p.h - endH) * 0.35;
            ctx.fillStyle = barkGrad;
            ctx.strokeStyle = '#2d1609';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.quadraticCurveTo(len * 0.35, -2.5, len, endOffY);
            ctx.lineTo(len, endOffY + endH);
            ctx.quadraticCurveTo(len * 0.5, p.h + 2.5, 0, p.h);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Drobne odgałęzienia (gałązki boczne)
            ctx.strokeStyle = '#451a03';
            ctx.lineWidth = 3;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(len * 0.42, p.h - 2);
            ctx.lineTo(len * 0.48, p.h + 13);
            ctx.moveTo(len * 0.72, 2);
            ctx.lineTo(len * 0.8, -12);
            ctx.stroke();

            // Kora / bruzdy wzdłuż gałęzi
            ctx.strokeStyle = 'rgba(254, 215, 170, 0.22)';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(10, p.h * 0.34);
            ctx.quadraticCurveTo(len * 0.5, p.h * 0.22, len - 12, p.h * 0.42);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(28, 25, 23, 0.4)';
            ctx.beginPath();
            ctx.moveTo(18, p.h * 0.68);
            ctx.quadraticCurveTo(len * 0.55, p.h * 0.78, len - 16, p.h * 0.62);
            ctx.stroke();

            // Naturalne, gęste kiście jesiennych liści na obu końcach gałęzi
            drawLeafCloud(
              len - 10,
              -2,
              28,
              18,
              ['#9a3412', '#ea580c', '#f59e0b'],
              p.mossSeed * 100 + 3,
              0.96,
            );
            drawLeafCloud(
              14,
              -2,
              22,
              14,
              ['#92400e', '#d97706', '#eab308'],
              p.mossSeed * 100 + 19,
              0.9,
            );
          } else {
            // Powalony konar z fakturą kory, sękiem i przekrojem słojów
            ctx.fillStyle = barkGrad;
            ctx.strokeStyle = '#2b1508';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.roundRect(0, 0, len, p.h, p.h * 0.38);
            ctx.fill();
            ctx.stroke();

            // Podłużne bruzdy kory (ciemne i jasne pasma)
            const ridgeCount = Math.max(4, Math.floor(len / 48));
            for (let r = 0; r < ridgeCount; r++) {
              const rx = 18 + r * (len - 36) / Math.max(1, ridgeCount - 1);
              const ry = 6 + ((r * 7) % Math.max(6, p.h - 14));
              const rl = Math.min(40, Math.max(18, len * 0.14));
              ctx.strokeStyle = r % 2 === 0 ? 'rgba(28, 12, 4, 0.45)' : 'rgba(253, 186, 116, 0.18)';
              ctx.lineWidth = r % 2 === 0 ? 2 : 1.5;
              ctx.beginPath();
              ctx.moveTo(rx, ry);
              ctx.quadraticCurveTo(rx + rl * 0.5, ry + (r % 2 === 0 ? 2.5 : -2), Math.min(len - 12, rx + rl), ry);
              ctx.stroke();
            }

            // Sęk w korze
            if (p.kind === 'log') {
              const kx = len * p.knotSeed;
              const ky = p.h * 0.54;
              ctx.fillStyle = '#3b1c0a';
              ctx.strokeStyle = 'rgba(253, 186, 116, 0.28)';
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.ellipse(kx, ky, 10, 5.5, 0.12, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();

              // Ścięty przekrój konara z prawej strony (słoje drewna!)
              ctx.fillStyle = '#e7c9a1';
              ctx.strokeStyle = '#3b1c0a';
              ctx.lineWidth = 2.2;
              ctx.beginPath();
              ctx.ellipse(len - 4, p.h / 2, 7.5, p.h / 2 - 1, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();

              ctx.strokeStyle = '#9a6b3e';
              ctx.lineWidth = 1.1;
              ctx.beginPath();
              ctx.ellipse(len - 4, p.h / 2, 4.5, (p.h / 2 - 1) * 0.62, 0, 0, Math.PI * 2);
              ctx.stroke();
              ctx.fillStyle = '#7c4a21';
              ctx.beginPath();
              ctx.ellipse(len - 4, p.h / 2, 1.8, 3, 0, 0, Math.PI * 2);
              ctx.fill();
            }

            // Mchy i porosty na górnej krawędzi konara
            const mossStart = len * (0.14 + p.mossSeed * 0.42);
            const mossColors = ['#65a30d', '#84cc16', '#a3e635'];
            for (let m = 0; m < 4; m++) {
              ctx.fillStyle = mossColors[m % mossColors.length];
              ctx.beginPath();
              ctx.ellipse(
                mossStart + m * 14,
                2.5 + (m % 2) * 1.5,
                11 + (m % 2) * 4,
                4.2,
                0,
                0,
                Math.PI * 2,
              );
              ctx.fill();
            }

            // Bryła korzeniowa wyrwanego/przewalonego drzewa oparta o ziemię
            if (p.hasRootBall) {
              const rx = p.hasRootBall === 'left' ? 4 : len - 4;
              const dir = p.hasRootBall === 'left' ? -1 : 1;
              ctx.strokeStyle = '#3b1c0a';
              ctx.lineWidth = 5;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(rx, p.h * 0.4);
              ctx.lineTo(rx + dir * 24, p.h + 14);
              ctx.moveTo(rx, p.h * 0.6);
              ctx.lineTo(rx + dir * 28, p.h + 4);
              ctx.moveTo(rx, p.h * 0.25);
              ctx.lineTo(rx + dir * 18, -10);
              ctx.stroke();
              ctx.fillStyle = '#57361f';
              ctx.beginPath();
              ctx.ellipse(rx + dir * 6, p.h * 0.55, 13, 18, 0, 0, Math.PI * 2);
              ctx.fill();
            }

            // Drobny opadły liść leżący na konarze
            if (p.kind === 'log' && p.mossSeed > 0.35) {
              ctx.fillStyle = p.mossSeed > 0.65 ? '#ea580c' : '#eab308';
              ctx.beginPath();
              ctx.ellipse(len * 0.78, 1.5, 6.5, 3.2, 0.25, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          ctx.restore();
        });

        // Dziupla wiewiórki na mecie
        if (hollowSpawned) {
          drawHollowTree(hollowX);
        }

        // Orzechy do zbierania
        nuts.forEach((n) => {
          n.bob += 0.08;
          const ny = n.y + Math.sin(n.bob) * 5;

          ctx.save();
          if (n.golden) {
            ctx.fillStyle = 'rgba(250, 204, 21, 0.38)';
            ctx.beginPath();
            ctx.arc(n.x, ny, 22, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.font = n.golden ? '29px serif' : '25px serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(n.golden ? '🥜' : '🌰', n.x, ny);
          ctx.restore();

          if (activePlay && !n.collected && Math.hypot(n.x - sq.x, ny - sq.y) < 46) {
            n.collected = true;
            localNuts++;
            localCombo++;
            comboTimer = 2.4;
            const mult = Math.min(localCombo, 5);
            if (mult > localMaxCombo) localMaxCombo = mult;
            const gained = n.pts * mult;
            localScore += gained;
            setScore(localScore);
            setNutsCount(localNuts);
            setCombo(mult);
            burst(n.x, ny, n.golden ? '#facc15' : '#f59e0b', 14);
            addPopup(n.x, ny - 14, `+${gained}`, n.golden ? '#fde047' : '#fed7aa');
          }
        });

        if (comboTimer > 0) {
          comboTimer -= dt;
          if (comboTimer <= 0) {
            localCombo = 0;
            setCombo(0);
          }
        }

        // Wiewiórka
        drawSquirrel(sq.x, sq.y, sq.vy, sq.runPhase, sq.groundAngle);

        // Iskry / odłamki
        for (let i = sparks.length - 1; i >= 0; i--) {
          const s = sparks[i];
          s.x += s.vx;
          s.y += s.vy;
          s.life -= dt * 2.1;
          if (s.life <= 0) {
            sparks.splice(i, 1);
            continue;
          }
          ctx.globalAlpha = s.life;
          ctx.fillStyle = s.color;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }

        // Opadające jesienne liście (pod koniec z domieszką śniegu!)
        leaves.forEach((lf) => {
          lf.x += lf.vx;
          lf.y += lf.vy;
          lf.rot += lf.vrot;
          if (lf.y > H + 12) {
            lf.y = -12;
            lf.x = Math.random() * W;
            lf.isSnow = diff > 0.62 && Math.random() < (diff - 0.5) * 0.9;
          }
          if (lf.x < -12) lf.x = W + 12;

          ctx.save();
          ctx.translate(lf.x, lf.y);
          ctx.rotate(lf.rot);
          if (lf.isSnow) {
            ctx.fillStyle = 'rgba(255,255,255,0.88)';
            ctx.beginPath();
            ctx.arc(0, 0, lf.size * 0.45, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = lf.color;
            ctx.beginPath();
            ctx.ellipse(0, 0, lf.size, lf.size * 0.55, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        });

        // Floating popups
        for (let i = popups.length - 1; i >= 0; i--) {
          const pp = popups[i];
          pp.y -= 1.6;
          pp.life -= 0.025;
          if (pp.life <= 0) {
            popups.splice(i, 1);
            continue;
          }
          ctx.globalAlpha = pp.life;
          ctx.font = '900 18px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 3.5;
          ctx.strokeText(pp.text, pp.x, pp.y);
          ctx.fillStyle = pp.color;
          ctx.fillText(pp.text, pp.x, pp.y);
          ctx.globalAlpha = 1;
        }

        rafId = requestAnimationFrame(squirrelFrame);
      };

      rafId = requestAnimationFrame(squirrelFrame);

      return () => {
        cancelAnimationFrame(rafId);
        window.removeEventListener('resize', resize);
        canvas.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
      };
    }

    /* ======================================================================
       TRYB 2: ZIMA (i pozostałe) — Sterowanie płynne myszką od środka (góra/dół)
       Skye na samolocie zbiera kości 🦴, łapki 🐾, gwiazdki ⭐ + pierścienie turbo!
       ====================================================================== */
    const palette = getPaletteForEffect(game.particleEffect, category.id);
    const weighted = palette.collectibles.flatMap((it) => Array(it.weight).fill(it));

    let pointerRelY: number | null = null;
    let steerY = 0;
    const keys = new Set<string>();
    let holding = false;
    let scroll = 0;
    let lastSpawn = 0;
    let lastRingSpawn = 1.2;

    const player = {
      x: Math.min(185, W * 0.24),
      y: H * 0.46,
      vy: 0,
      tilt: 0,
      boost: 0.4,
    };

    const ambient = Array.from({ length: 95 }, (_, i) => {
      const layer = i < 42 ? 0 : i < 76 ? 1 : 2;
      return {
        x: Math.random() * W,
        y: Math.random() * H,
        r: layer === 0 ? 1.2 : layer === 1 ? 2.4 : 3.9,
        vx: layer === 0 ? -1.2 : layer === 1 ? -2.6 : -4.6,
        vy:
          palette.particleType === 'bubbles'
            ? -(layer === 0 ? 0.7 : layer === 1 ? 1.5 : 2.6)
            : layer === 0
              ? 0.7
              : layer === 1
                ? 1.5
                : 2.6,
        alpha: layer === 0 ? 0.45 : layer === 1 ? 0.72 : 0.9,
        phase: Math.random() * Math.PI * 2,
      };
    });

    const clouds = Array.from({ length: 7 }, (_, i) => ({
      x: i * (W / 5) + Math.random() * 60,
      y: 60 + Math.random() * Math.min(180, H * 0.35),
      s: 0.75 + Math.random() * 0.75,
      speed: 0.4 + Math.random() * 0.4,
    }));

    const pickups: Array<{
      x: number;
      y: number;
      speed: number;
      bob: number;
      icon: string;
      pts: number;
      color: string;
    }> = [];
    const rings: Array<{ x: number; y: number; passed: boolean }> = [];
    const sparks: Array<{
      x: number;
      y: number;
      vx: number;
      vy: number;
      life: number;
      decay: number;
      r: number;
      color: string;
    }> = [];
    const popups: Array<{ x: number; y: number; text: string; life: number }> = [];

    const spawnArc = (startX = 0) => {
      const baseY = 120 + Math.random() * Math.max(120, H - 260);
      const count = 3;
      const spec = weighted[Math.floor(Math.random() * weighted.length)];
      for (let i = 0; i < count; i++) {
        pickups.push({
          x: W + 40 + startX + i * 74,
          y: Math.max(92, Math.min(H - 102, baseY + Math.sin(i * 1.1) * 42)),
          speed: 3.6,
          bob: Math.random() * Math.PI * 2,
          ...spec,
        });
      }
    };

    const burst = (x: number, y: number, color: string, count = 16) => {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 1.6 + Math.random() * 4.8;
        sparks.push({
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          life: 1,
          decay: 0.024 + Math.random() * 0.02,
          r: 2.2 + Math.random() * 4,
          color,
        });
      }
    };

    spawnArc(-W * 0.42);
    spawnArc(-W * 0.08);

    const calcVerticalSteerRelativeToPlayer = () => {
      if (pointerRelY === null) return 0;
      const dy = pointerRelY - player.y;
      const deadzone = 10;
      if (Math.abs(dy) < deadzone) return 0;
      const range = Math.max(140, Math.min(280, H * 0.3));
      const mag = Math.min(1, (Math.abs(dy) - deadzone) / (range - deadzone));
      return Math.sign(dy) * mag;
    };

    const syncVerticalSteer = () => {
      const up = keys.has('ArrowUp') || keys.has(' ');
      const down = keys.has('ArrowDown');
      if (up && !down) {
        steerY = -1;
        holding = true;
      } else if (down && !up) {
        steerY = 1;
        holding = false;
      } else {
        steerY = calcVerticalSteerRelativeToPlayer();
        holding = steerY < -0.15;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (!playing) return;
      const rect = canvas.getBoundingClientRect();
      pointerRelY = e.clientY - rect.top;
      syncVerticalSteer();
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!playing) return;
      const rect = canvas.getBoundingClientRect();
      pointerRelY = e.clientY - rect.top;
      syncVerticalSteer();
    };
    const onPointerLeave = () => {
      pointerRelY = null;
      syncVerticalSteer();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === ' ') {
        e.preventDefault();
        keys.add(e.key);
        syncVerticalSteer();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === ' ') {
        keys.delete(e.key);
        syncVerticalSteer();
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const drawMountain = (
      offset: number,
      baseY: number,
      amp: number,
      freq: number,
      color: string,
      edgeColor: string,
    ) => {
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W + 18; x += 16) {
        const wx = x + offset;
        const y =
          baseY -
          Math.abs(Math.sin(wx * freq)) * amp -
          Math.sin(wx * freq * 2.1 + 0.9) * (amp * 0.25);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();

      ctx.beginPath();
      for (let x = 0; x <= W + 18; x += 16) {
        const wx = x + offset;
        const y =
          baseY -
          Math.abs(Math.sin(wx * freq)) * amp -
          Math.sin(wx * freq * 2.1 + 0.9) * (amp * 0.25);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = edgeColor;
      ctx.lineWidth = 4;
      ctx.stroke();
    };

    const drawForest = (offset: number, baseY: number) => {
      const sp = 48;
      const start = -(offset % sp);
      for (let x = start; x < W + sp; x += sp) {
        const idx = Math.floor((x + offset) / sp);
        const h = 28 + Math.abs(Math.sin(idx * 10.7)) * 22;
        ctx.fillStyle = palette.tree;
        ctx.beginPath();
        ctx.moveTo(x, baseY - h);
        ctx.lineTo(x - 15, baseY + 12);
        ctx.lineTo(x + 15, baseY + 12);
        ctx.closePath();
        ctx.fill();
        if (palette.particleType === 'snow') {
          ctx.fillStyle = 'rgba(241,245,249,0.78)';
          ctx.beginPath();
          ctx.moveTo(x, baseY - h);
          ctx.lineTo(x - 7, baseY - h * 0.48);
          ctx.lineTo(x + 7, baseY - h * 0.48);
          ctx.closePath();
          ctx.fill();
        }
      }
    };

    const drawHero = (x: number, y: number, tilt: number, time: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(tilt);

      if (spriteLoadedRef.current && spriteImgRef.current) {
        const size = Math.min(200, Math.max(138, W * 0.19));

        const softHalo = ctx.createRadialGradient(0, -size * 0.04, size * 0.12, 0, 0, size * 0.62);
        softHalo.addColorStop(0, 'rgba(255,255,255,0.38)');
        softHalo.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = softHalo;
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.62, 0, Math.PI * 2);
        ctx.fill();

        const flameBoost = 24 + Math.sin(time * 28) * 8 + player.boost * 64 + (holding ? 18 : 0);
        ctx.save();
        ctx.translate(-size * 0.24, size * 0.13);
        ctx.rotate(0.45);
        const bg = ctx.createLinearGradient(0, 0, -flameBoost, 0);
        bg.addColorStop(0, 'rgba(254,240,138,0.95)');
        bg.addColorStop(0.5, 'rgba(251,146,60,0.65)');
        bg.addColorStop(1, 'rgba(244,114,182,0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(-flameBoost, 0);
        ctx.lineTo(0, 10);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.shadowColor = 'rgba(15, 23, 42, 0.24)';
        ctx.shadowBlur = 18;
        ctx.shadowOffsetY = 12;
        ctx.drawImage(spriteImgRef.current, -size / 2, -size / 2, size, size);
        ctx.restore();
        ctx.restore();
        return;
      }

      // Fallback rysowany (skrzydła samolotowe, bez śmigła)
      const flame = 22 + Math.sin(time * 26) * 7 + player.boost * 42 + (holding ? 14 : 0);
      const fg = ctx.createLinearGradient(-34, 4, -34 - flame, 4);
      fg.addColorStop(0, '#fef08a');
      fg.addColorStop(0.5, '#f472b6');
      fg.addColorStop(1, 'rgba(236,72,153,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-26, -4);
      ctx.lineTo(-34 - flame, 4);
      ctx.lineTo(-26, 12);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#cbd5e1';
      ctx.strokeStyle = '#ec4899';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-28, -2);
      ctx.lineTo(18, -8);
      ctx.lineTo(8, 12);
      ctx.lineTo(-36, 16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ec4899';
      ctx.beginPath();
      ctx.ellipse(-4, 4, 24, 15, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f5cba7';
      ctx.beginPath();
      ctx.arc(16, -12, 16, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ec4899';
      ctx.beginPath();
      ctx.arc(16, -15, 16.5, Math.PI, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(22, -11, 2.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    const flightFrame = (ts: number) => {
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      elapsed += dt;
      const activePlay = playing && startedRef.current;

      if (activePlay) {
        localTimeLeft -= dt;
        if (localTimeLeft <= 0) {
          playing = false;
          holding = false;
          localTimeLeft = 0;
          burst(player.x, player.y, '#fde047', 34);
          burst(W * 0.5, H * 0.35, '#f472b6', 30);
          setTimeLeft(0);
          setScore(localScore);
          setCombo(0);
          setSummary({
            score: localScore,
            caught: localCaught,
            gatesTotal: 0,
            maxCombo: localMaxCombo,
            onTrackPct: 100,
          });
          setFinished(true);
        } else if (elapsed - lastUiSync > 0.08) {
          lastUiSync = elapsed;
          setTimeLeft(localTimeLeft);
        }
      }

      player.boost = Math.max(0, player.boost - dt * 1.4);
      const speed = (activePlay ? 3.5 : 1.1) + player.boost * 3.2;
      scroll += speed;

      // Sterowanie płynne: im dalej od gracza (góra/dół), tym szybszy manewr
      if (activePlay) {
        syncVerticalSteer();
        const targetVy = steerY * 390;
        player.vy += (targetVy - player.vy) * (1 - Math.exp(-8.5 * dt));
        player.y += player.vy * dt;
        if (player.y < 82) {
          player.y = 82;
          player.vy = Math.max(0, player.vy);
        }
        if (player.y > H - 92) {
          player.y = H - 92;
          player.vy = Math.min(0, player.vy);
        }
        player.tilt = Math.max(-0.34, Math.min(0.32, player.vy * 0.00095));
      } else {
        player.y += Math.sin(elapsed * 2) * 0.4;
      }

      // Niebo
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, palette.skyTop);
      sky.addColorStop(0.55, palette.skyMid);
      sky.addColorStop(1, palette.skyBottom);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      // Słońce
      const sunX = W * 0.8;
      const sunY = H * 0.24;
      const sg = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 140);
      sg.addColorStop(0, palette.sunCore);
      sg.addColorStop(0.3, palette.sunGlow);
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 140, 0, Math.PI * 2);
      ctx.fill();

      clouds.forEach((c) => {
        c.x -= c.speed + player.boost * 0.9;
        if (c.x < -100) c.x = W + 100;
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.scale(c.s, c.s);
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        ctx.arc(24, -8, 28, 0, Math.PI * 2);
        ctx.arc(52, 0, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      drawMountain(scroll * 0.2, H * 0.72, 92, 0.004, palette.m1, 'rgba(255,255,255,0.65)');
      drawMountain(scroll * 0.48, H * 0.8, 70, 0.0062, palette.m2, 'rgba(241,245,249,0.82)');
      drawMountain(scroll * 0.82, H * 0.89, 44, 0.0095, palette.m3, 'rgba(255,255,255,0.95)');
      drawForest(scroll * 1.05, H - 16);

      // Linie prędkości podczas turbo
      if (player.boost > 0.15) {
        ctx.strokeStyle = `rgba(255,255,255,${player.boost * 0.45})`;
        ctx.lineWidth = 2.5;
        for (let i = 0; i < 14; i++) {
          const y = (i * 71 + elapsed * 160) % H;
          const x = W - ((elapsed * 1800 + i * 260) % (W + 220));
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + 95, y);
          ctx.stroke();
        }
      }

      // Pierścienie turbo
      if (activePlay && elapsed - lastRingSpawn > 2.8) {
        lastRingSpawn = elapsed;
        rings.push({ x: W + 60, y: 120 + Math.random() * Math.max(120, H - 260), passed: false });
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        const ring = rings[i];
        ring.x -= 3.6 + player.boost * 2.2;
        ctx.save();
        ctx.strokeStyle = ring.passed ? '#fde047' : 'rgba(236,72,153,0.9)';
        ctx.lineWidth = ring.passed ? 7 : 6;
        ctx.beginPath();
        ctx.ellipse(ring.x, ring.y, 18, 56, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(ring.x, ring.y, 18, 56, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        if (!ring.passed && activePlay && Math.abs(ring.x - player.x) < 34 && Math.abs(ring.y - player.y) < 62) {
          ring.passed = true;
          player.boost = 1;
          localCaught++;
          localScore += 5;
          setScore(localScore);
          burst(ring.x, ring.y, '#fde047', 24);
          popups.push({ x: ring.x, y: ring.y - 40, text: 'TURBO +5!', life: 1 });
        }
        if (ring.x < -60) rings.splice(i, 1);
      }

      // Łuki ze smaczkami (🦴, 🐾, ⭐, 🩷)
      if (activePlay && elapsed - lastSpawn > 1.35 && pickups.length < 12) {
        spawnArc();
        lastSpawn = elapsed;
      }

      for (let i = pickups.length - 1; i >= 0; i--) {
        const p = pickups[i];
        p.x -= p.speed + player.boost * 2.4;
        p.bob += 0.08;
        const py = p.y + Math.sin(p.bob) * 6;

        ctx.fillStyle = 'rgba(255,255,255,0.34)';
        ctx.beginPath();
        ctx.arc(p.x, py, 21, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = '27px serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.icon, p.x, py + 1);

        if (activePlay && Math.hypot(p.x - (player.x + 12), py - player.y) < 64) {
          localCaught++;
          localCombo++;
          comboTimer = 2.4;
          const mult = Math.min(localCombo, 5);
          if (mult > localMaxCombo) localMaxCombo = mult;
          const gained = p.pts * mult;
          localScore += gained;
          setScore(localScore);
          setCombo(mult);
          burst(p.x, py, p.color, 14);
          popups.push({ x: p.x, y: py, text: `+${gained}`, life: 1 });
          pickups.splice(i, 1);
          continue;
        }
        if (p.x < -45) pickups.splice(i, 1);
      }

      if (comboTimer > 0) {
        comboTimer -= dt;
        if (comboTimer <= 0) {
          localCombo = 0;
          setCombo(0);
        }
      }

      drawHero(player.x, player.y, player.tilt, elapsed);

      // Subtelny wskaźnik wychylenia góra/dół od środka
      if (activePlay) {
        const barH = Math.min(180, H * 0.36);
        const barW = 8;
        const bx = 18;
        const by = H * 0.5 - barH / 2;
        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.3)';
        ctx.beginPath();
        ctx.roundRect(bx, by, barW, barH, 4);
        ctx.fill();

        const fillH = Math.abs(steerY) * (barH / 2);
        ctx.fillStyle = Math.abs(steerY) > 0.7 ? '#ec4899' : '#38bdf8';
        ctx.beginPath();
        if (steerY >= 0) {
          ctx.roundRect(bx, H * 0.5, barW, fillH, 4);
        } else {
          ctx.roundRect(bx, H * 0.5 - fillH, barW, fillH, 4);
        }
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(bx - 3, H * 0.5 - 1.5, barW + 6, 3);
        ctx.restore();
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.life -= s.decay;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = s.life;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      ambient.forEach((f) => {
        f.phase += 0.05;
        f.x += f.vx * (0.8 + player.boost * 0.65);
        f.y += f.vy + Math.sin(f.phase) * 0.4;
        if (f.x < -14) {
          f.x = W + 14;
          f.y = Math.random() * H;
        }
        if (f.y > H + 14) {
          f.y = -14;
          f.x = Math.random() * W;
        }
        if (f.y < -14) {
          f.y = H + 14;
          f.x = Math.random() * W;
        }
        if (palette.particleType === 'bubbles') {
          ctx.strokeStyle = `rgba(255,255,255,${f.alpha})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r + 1.2, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.fillStyle = `rgba(255,255,255,${f.alpha})`;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      for (let i = popups.length - 1; i >= 0; i--) {
        const pp = popups[i];
        pp.y -= 1.6;
        pp.life -= 0.025;
        if (pp.life <= 0) {
          popups.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = pp.life;
        ctx.font = '900 18px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3.5;
        ctx.strokeText(pp.text, pp.x, pp.y);
        ctx.fillStyle = '#fef08a';
        ctx.fillText(pp.text, pp.x, pp.y);
        ctx.globalAlpha = 1;
      }

      rafId = requestAnimationFrame(flightFrame);
    };

    rafId = requestAnimationFrame(flightFrame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [game.accentColor, game.particleEffect, category.id, durationSeconds, isSkiMode, isSquirrelMode, runId]);

  const progressPct =
    isSkiMode || isSquirrelMode
      ? Math.max(0, Math.min(100, racePct))
      : Math.max(0, Math.min(100, (timeLeft / durationSeconds) * 100));
  const stars = isSkiMode
    ? summary.onTrackPct >= 80
      ? '⭐⭐⭐'
      : summary.onTrackPct >= 50
        ? '⭐⭐'
        : '⭐'
    : isSquirrelMode
      ? lost
        ? '❄️'
        : summary.caught >= 25
          ? '⭐⭐⭐'
          : summary.caught >= 12
            ? '⭐⭐'
            : '⭐'
      : summary.score >= 55
        ? '⭐⭐⭐'
        : summary.score >= 25
          ? '⭐⭐'
          : '⭐';

  return (
    <div
      role="dialog"
      aria-label={`Mini-gra Easter Egg dla ${person.name} — ${category.name}`}
      className="fixed inset-0 z-50 overflow-hidden select-none bg-sky-200 no-print"
    >
      <canvas ref={canvasRef} className="block w-full h-full touch-none cursor-pointer" />

      {/* Górny HUD */}
      <div className="absolute top-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="flex items-center gap-2 pointer-events-auto">
          <span className="px-3 py-1.5 rounded-full bg-slate-900/60 backdrop-blur-md text-white text-xs sm:text-sm font-bold shadow-md">
            {person.icon} {person.name} · {category.icon} {category.name}
          </span>
          {combo >= 2 && !finished && (
            <span className="px-2.5 py-1 rounded-full bg-amber-400 text-slate-900 text-xs font-black shadow-md">
              COMBO ×{combo}
            </span>
          )}
          {offTrack && !finished && (
            <span className="px-2.5 py-1 rounded-full bg-orange-500 text-white text-xs font-black shadow-md">
              Poza trasą!
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 pointer-events-auto">
          {isSkiMode ? (
            <>
              <span className="px-3 py-1.5 rounded-full bg-slate-900/60 backdrop-blur-md text-emerald-300 font-mono text-xs sm:text-sm font-bold tabular-nums shadow-md">
                🚩 {gatesPassed}/{gatesTotal}
              </span>
              <span className="px-3 py-1.5 rounded-full bg-slate-900/60 backdrop-blur-md text-sky-200 font-mono text-xs sm:text-sm font-bold tabular-nums shadow-md">
                🏁 {racePct}%
              </span>
            </>
          ) : isSquirrelMode ? (
            <>
              <span className="px-3 py-1.5 rounded-full bg-slate-900/60 backdrop-blur-md text-amber-300 font-mono text-xs sm:text-sm font-bold tabular-nums shadow-md">
                🌰 {nutsCount}
              </span>
              <span className="px-3 py-1.5 rounded-full bg-slate-900/60 backdrop-blur-md text-orange-200 font-mono text-xs sm:text-sm font-bold tabular-nums shadow-md">
                🏠 {racePct}%
              </span>
            </>
          ) : (
            <span className="px-3 py-1.5 rounded-full bg-slate-900/60 backdrop-blur-md text-amber-300 font-mono text-xs sm:text-sm font-bold tabular-nums shadow-md">
              ⭐ {score}
            </span>
          )}
          <span
            className={`px-3 py-1.5 rounded-full backdrop-blur-md font-mono text-xs sm:text-sm font-bold tabular-nums shadow-md ${
              timeLeft <= 5 && !finished
                ? 'bg-rose-600/90 text-white'
                : 'bg-slate-900/60 text-white'
            }`}
          >
            ⏱ {timeLeft.toFixed(1)}s
          </span>
          {canRestart && !finished && (
            <button
              type="button"
              onClick={restartGame}
              title={
                allowReplay
                  ? 'Restart (podgląd bez limitu)'
                  : `Restart gry (pozostało: ${restartsLeft})`
              }
              className="px-3 py-1.5 rounded-full bg-white/90 hover:bg-white text-slate-800 text-xs font-bold shadow-md transition cursor-pointer"
            >
              {allowReplay ? '↻' : `↻ ${restartsLeft}`}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-full bg-white/90 hover:bg-white text-slate-800 text-xs font-bold shadow-md transition cursor-pointer"
          >
            ✕
          </button>
        </div>
      </div>

      {/* Subtelne podpowiedzi sterowania dla tabletu */}
      {started && !finished && isSkiMode && (
        <>
          <div className="absolute bottom-6 left-4 z-20 px-4 py-2.5 rounded-2xl bg-slate-900/35 backdrop-blur-xs text-white/90 text-sm font-black pointer-events-none">
            ◀ LEWO
          </div>
          <div className="absolute bottom-6 right-4 z-20 px-4 py-2.5 rounded-2xl bg-slate-900/35 backdrop-blur-xs text-white/90 text-sm font-black pointer-events-none">
            PRAWO ▶
          </div>
        </>
      )}

      {started && !finished && (
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20 px-4 py-1.5 rounded-full bg-slate-900/60 backdrop-blur-md text-white text-xs font-semibold whitespace-nowrap pointer-events-none shadow-md">
          {isSkiMode
            ? 'Przejeżdżaj przez bramki 🚩 · omijaj 🌲🪨❄️ · dalej od gracza = mocniejszy skręt!'
            : isSquirrelMode
              ? 'Kliknij / Spacja = skok (2× podwójny skok!) · Nie spadnij na zmarzniętą ziemię! ❄️'
              : 'Przesuwaj myszkę nad/pod postacią — im dalej od gracza, tym szybszy manewr!'}
        </div>
      )}

      {/* Obrazkowy samouczek przed startem (zero czytania!) */}
      {!started && !finished && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/35 backdrop-blur-[2px] px-4">
          <div
            className="bounce-in rounded-3xl border-4 border-white/90 bg-white/90 backdrop-blur-md shadow-2xl p-5 sm:p-6 max-w-md w-full text-center space-y-4"
          >
            <div className="text-xl sm:text-2xl font-black text-slate-800 flex items-center justify-center gap-2">
              <span>{person.icon}</span>
              <span>{category.icon}</span>
              <span>{game.name}</span>
            </div>

            {isSkiMode ? (
              <div className="rounded-2xl bg-sky-50 border-2 border-purple-200 p-4 space-y-3">
                <div className="relative h-16 flex items-center justify-center">
                  <span className="absolute top-0 left-1/2 -translate-x-1/2 text-xs font-black px-3 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-300">
                    🚩 PRZEJEDŹ PRZEZ BRAMKI
                  </span>
                  <span className="text-4xl mt-5 ee-tut-ski">⛷️</span>
                </div>
                <div className="flex items-center justify-center gap-2 text-xs font-bold text-slate-600">
                  <span className="px-2 py-1 rounded-full bg-white border border-slate-200">
                    🌲🪨 Omijaj
                  </span>
                  <span className="px-2 py-1 rounded-full bg-white border border-slate-200">
                    ❄️ Lód = ślisko
                  </span>
                  <span className="px-2 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                    ↪ Ostre zakręty
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="ee-tut-left rounded-2xl bg-purple-100 border-2 border-purple-400 py-2.5 px-2 flex flex-col items-center">
                    <span className="text-2xl font-black text-purple-700 leading-none">◀</span>
                    <span className="text-2xl">🖱️</span>
                    <span className="text-xs font-black text-purple-700 mt-0.5">DALEJ = MOCNIEJ</span>
                  </div>
                  <div className="ee-tut-right rounded-2xl bg-purple-100 border-2 border-purple-400 py-2.5 px-2 flex flex-col items-center">
                    <span className="text-2xl font-black text-purple-700 leading-none">▶</span>
                    <span className="text-2xl">🖱️</span>
                    <span className="text-xs font-black text-purple-700 mt-0.5">DALEJ = MOCNIEJ</span>
                  </div>
                </div>
              </div>
            ) : isSquirrelMode ? (
              <div className="rounded-2xl bg-amber-50 border-2 border-amber-200 p-4 space-y-3">
                <div className="flex items-center justify-center gap-3 text-4xl py-1">
                  <span>🐿️</span>
                  <span className="text-xl text-amber-600 font-black">➜</span>
                  <span>🪵</span>
                  <span className="text-xl text-amber-600 font-black">➜</span>
                  <span>🏠</span>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-bold text-slate-700">
                  <span className="px-2.5 py-1 rounded-full bg-white border border-amber-200">
                    🌰 Zbieraj orzechy
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-white border border-amber-200">
                    🖱️/Spacja = skok (2×)
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-sky-100 text-sky-800 border border-sky-300">
                    ❄️ Ziemia = koniec gry!
                  </span>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-sky-50 border-2 border-pink-200 p-3.5 flex flex-col items-center gap-1.5">
                  <div className="relative h-16 w-full flex items-center justify-center">
                    <span className="text-4xl ee-tut-bob-up">✈️</span>
                    <span className="absolute top-0 right-3 text-2xl font-black text-emerald-500">▲</span>
                  </div>
                  <div className="relative flex items-center justify-center">
                    <span className="absolute w-10 h-10 rounded-full border-2 border-pink-400 ee-tut-ring" />
                    <span className="text-3xl ee-tut-tap">👇</span>
                  </div>
                  <span className="text-xs font-black uppercase tracking-wide text-pink-600">
                    MYSZKA GÓRA / DÓŁ
                  </span>
                </div>

                <div className="rounded-2xl bg-amber-50 border-2 border-amber-200 p-3.5 flex flex-col items-center justify-between gap-1.5">
                  <div className="flex items-center justify-center gap-1.5 text-3xl h-16">
                    <span>🦴</span>
                    <span>🐾</span>
                    <span>⭐</span>
                  </div>
                  <div className="px-3 py-1 rounded-full bg-amber-100 border border-amber-300 text-amber-800 text-xs font-black">
                    + ⭕ TURBO
                  </div>
                  <span className="text-xs font-black uppercase tracking-wide text-amber-600">
                    ZBIERAJ!
                  </span>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setStarted(true)}
              className="ee-tut-play px-10 py-3.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-white text-xl font-black tracking-wide border-4 border-white cursor-pointer"
            >
              ▶ GRAJ!
            </button>
          </div>
        </div>
      )}

      {/* Pasek czasu na dole */}
      <div className="absolute bottom-0 inset-x-0 h-2 bg-black/35 pointer-events-none z-20">
        <div
          className="h-full bg-gradient-to-r from-pink-400 via-amber-300 to-sky-300 transition-[width] duration-75"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Ekran podsumowania */}
      {finished && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs px-4">
          <div
            className="bounce-in bg-white text-slate-800 rounded-3xl border-4 shadow-2xl px-7 py-6 text-center max-w-sm w-full space-y-3"
            style={{ borderColor: lost ? '#0ea5e9' : game.accentColor || '#ec4899' }}
          >
            <div className="text-3xl tracking-widest">{stars}</div>
            <div>
              <h3
                className="text-2xl font-black leading-tight"
                style={{ color: lost ? '#0284c7' : game.accentColor || '#ec4899' }}
              >
                {lost
                  ? 'Ups! Zmarznięta ziemia! ❄️'
                  : game.title || `Brawo ${person.name}!`}
              </h3>
              <p className="text-sm font-semibold text-slate-500 mt-1">
                {lost
                  ? `Wiewiórka spadła przy ${summary.onTrackPct}% drogi do dziupli. Spróbuj jeszcze raz!`
                  : game.message || `Kategoria „${category.name}” cała spakowana!`}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <div className="rounded-2xl bg-slate-100 py-2 px-1">
                <div className="text-lg font-black text-slate-800 tabular-nums">
                  {isSkiMode
                    ? `${summary.caught}/${summary.gatesTotal}`
                    : isSquirrelMode
                      ? summary.caught
                      : summary.score}
                </div>
                <div className="text-[11px] font-semibold text-slate-500">
                  {isSkiMode ? 'Bramki' : isSquirrelMode ? 'Orzechy' : 'Punkty'}
                </div>
              </div>
              <div className="rounded-2xl bg-slate-100 py-2 px-1">
                <div className="text-lg font-black text-slate-800 tabular-nums">
                  {isSkiMode
                    ? `${summary.onTrackPct}%`
                    : isSquirrelMode
                      ? summary.score
                      : summary.caught}
                </div>
                <div className="text-[11px] font-semibold text-slate-500">
                  {isSkiMode ? 'Celność' : isSquirrelMode ? 'Punkty' : 'Złapane'}
                </div>
              </div>
              <div className="rounded-2xl bg-slate-100 py-2 px-1">
                <div
                  className="text-lg font-black tabular-nums"
                  style={{ color: lost ? '#0284c7' : game.accentColor || '#ec4899' }}
                >
                  ×{summary.maxCombo}
                </div>
                <div className="text-[11px] font-semibold text-slate-500">
                  {isSkiMode ? 'Max seria' : 'Max combo'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              {canRestart ? (
                <button
                  type="button"
                  onClick={restartGame}
                  className="px-4 py-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
                >
                  {allowReplay
                    ? '↻ Zagraj ponownie (podgląd)'
                    : `↻ Zagraj ponownie (${restartsLeft} ${restartsLeft === 1 ? 'restart' : 'restarty'})`}
                </button>
              ) : isSquirrelMode ? (
              <div className="rounded-2xl bg-amber-50 border-2 border-amber-200 p-4 space-y-3">
                <div className="flex items-center justify-center gap-3 text-4xl py-1">
                  <span>🐿️</span>
                  <span className="text-xl text-amber-600 font-black">➜</span>
                  <span>🪵</span>
                  <span className="text-xl text-amber-600 font-black">➜</span>
                  <span>🏠</span>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-bold text-slate-700">
                  <span className="px-2.5 py-1 rounded-full bg-white border border-amber-200">
                    🌰 Zbieraj orzechy
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-white border border-amber-200">
                    🖱️/Spacja = skok (2×)
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-sky-100 text-sky-800 border border-sky-300">
                    ❄️ Ziemia = koniec gry!
                  </span>
                </div>
              </div>
            ) : (
                <span className="px-3 py-1.5 rounded-full bg-slate-100 text-slate-400 text-xs font-semibold">
                  Wykorzystano 3/3 restarty
                </span>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-full text-white text-sm font-bold shadow-md transition cursor-pointer hover:opacity-90"
                style={{ backgroundColor: game.accentColor || '#ec4899' }}
              >
                Wróć do pakowania ✓
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
