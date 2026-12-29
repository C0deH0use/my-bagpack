import { useCallback, useEffect, useRef, useState } from 'react';
import type { Category, EasterEggGame, Person } from '../domain/entities';
import { getItemImageUrl } from '../lib/imageUrl';

interface EasterEggOverlayProps {
  game: EasterEggGame;
  person: Person;
  category: Category;
  /**
   * false (domyślnie dla nagrody na wyjeździe) = jednorazowa gra, brak przycisku "Zagraj ponownie".
   * true (np. podgląd w Panelu admina / tryb dev) = pozwala uruchomić grę jeszcze raz.
   */
  allowReplay?: boolean;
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
  durationSeconds = 10,
  onClose,
}: EasterEggOverlayProps) {
  const isSkiMode = game.engine === 'ski-track';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const spriteImgRef = useRef<HTMLImageElement | null>(null);
  const spriteLoadedRef = useRef(false);

  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(durationSeconds);
  const [racePct, setRacePct] = useState(0);
  const [combo, setCombo] = useState(0);
  const [offTrack, setOffTrack] = useState(false);
  const [started, setStarted] = useState(false);
  const [finished, setFinished] = useState(false);
  const [summary, setSummary] = useState({ score: 0, caught: 0, maxCombo: 1, onTrackPct: 100 });
  const [runId, setRunId] = useState(0);
  const startedRef = useRef(false);
  startedRef.current = started;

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
    setScore(0);
    setCombo(0);
    setOffTrack(false);
    setTimeLeft(durationSeconds);
    setRacePct(0);
    setStarted(false);
    setFinished(false);
    setSummary({ score: 0, caught: 0, maxCombo: 1, onTrackPct: 100 });
    setRunId((n) => n + 1);
  }, [durationSeconds]);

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
       TRYB 1: NARTY — Zjazd krętą alpejską trasą między chorągiewkami
       Sterowanie: trzymaj lewą stronę ekranu = w lewo, prawą = w prawo
       ====================================================================== */
    if (isSkiMode) {
      const TRACK_LENGTH = 2600; // spokojny zjazd ~10-12 s do METY
      let steerDir = 0; // -1 lewo, 0 prosto, 1 prawo
      const keys = new Set<string>();
      let skierX = W * 0.5;
      let skierVx = 0;
      let trackScroll = 0;
      let onTrackFrames = 0;
      let totalFrames = 0;
      let lastOffState = false;
      let starSpawnTimer = 0;

      const skiStars: Array<{ z: number; laneOffset: number; icon: string; collected: boolean }> = [];
      const snowPuffs: Array<{ x: number; y: number; vx: number; vy: number; r: number; life: number }> = [];
      const flakes = Array.from({ length: 65 }, () => ({
        x: Math.random() * W,
        y: Math.random() * H,
        r: 1.5 + Math.random() * 2.5,
        vy: 1.8 + Math.random() * 2.5,
        vx: -0.6 + Math.random() * 1.2,
      }));

      const updateSteerFromKeys = () => {
        if (keys.has('ArrowLeft') && !keys.has('ArrowRight')) steerDir = -1;
        else if (keys.has('ArrowRight') && !keys.has('ArrowLeft')) steerDir = 1;
        else if (!keys.has('ArrowLeft') && !keys.has('ArrowRight')) steerDir = 0;
      };

      const onPointerDown = (e: PointerEvent) => {
        if (!playing) return;
        steerDir = e.clientX < W / 2 ? -1 : 1;
      };
      const onPointerMove = (e: PointerEvent) => {
        if (!playing || e.buttons === 0) return;
        steerDir = e.clientX < W / 2 ? -1 : 1;
      };
      const onPointerUp = () => {
        steerDir = 0;
      };
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          keys.add(e.key);
          updateSteerFromKeys();
        }
      };
      const onKeyUp = (e: KeyboardEvent) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          keys.delete(e.key);
          updateSteerFromKeys();
        }
      };

      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);

      // Łagodniejszy, przyjazny dzieciom kształt krętej trasy
      const trackCenterAt = (worldZ: number) => {
        const amp = Math.min(W * 0.14, 115);
        return (
          W * 0.5 +
          Math.sin(worldZ * 0.0032) * amp * 0.65 +
          Math.sin(worldZ * 0.0068 + 1.1) * amp * 0.35
        );
      };

      const emitPuff = (x: number, y: number, count: number, colorBoost = false) => {
        for (let i = 0; i < count; i++) {
          snowPuffs.push({
            x,
            y,
            vx: (Math.random() - 0.5) * (colorBoost ? 6 : 4),
            vy: -1 - Math.random() * 2.5,
            r: 3 + Math.random() * 5,
            life: 1,
          });
        }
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

        const horizonY = H * 0.24;
        const skierY = H * 0.76;
        const trackHalfWidthBottom = Math.min(W * 0.27, 230);
        const speedBase = activePlay ? 235 : 65;

        // Sprawdzenie czy narciarka jest na trasie
        const skierWorldZ = trackScroll;
        const centerAtSkier = trackCenterAt(skierWorldZ);
        const distFromCenter = Math.abs(skierX - centerAtSkier);
        const isOff = activePlay && distFromCenter > trackHalfWidthBottom * 0.96;

        if (activePlay) {
          totalFrames++;
          if (!isOff) {
            onTrackFrames++;
            if (totalFrames % 14 === 0) {
              localScore += 1;
              setScore(localScore);
            }
          }
          if (isOff !== lastOffState) {
            lastOffState = isOff;
            setOffTrack(isOff);
          }
          const pctNow = Math.min(100, Math.round((trackScroll / TRACK_LENGTH) * 100));
          if (elapsed - lastUiSync > 0.08) {
            lastUiSync = elapsed;
            setRacePct(pctNow);
          }
        }

        const actualSpeed = isOff ? speedBase * 0.68 : speedBase;
        trackScroll += actualSpeed * dt;

        // Zakończenie po przekroczeniu linii METY
        if (activePlay && trackScroll >= TRACK_LENGTH) {
          playing = false;
          trackScroll = TRACK_LENGTH;
          const pct = totalFrames > 0 ? Math.round((onTrackFrames / totalFrames) * 100) : 100;
          setRacePct(100);
          setOffTrack(false);
          setScore(localScore);
          setSummary({ score: localScore, caught: localCaught, maxCombo: localMaxCombo, onTrackPct: pct });
          setFinished(true);
          emitPuff(skierX, H * 0.7, 32, true);
        }

        // Ruch narciarki lewo / prawo (płynny i przewidywalny)
        if (activePlay) {
          const accel = 820;
          if (steerDir !== 0) {
            skierVx += steerDir * accel * dt;
          } else {
            skierVx *= Math.pow(0.04, dt);
          }
          skierVx = Math.max(-360, Math.min(360, skierVx));
          skierX += skierVx * dt;
          skierX = Math.max(40, Math.min(W - 40, skierX));

          if (Math.abs(skierVx) > 85 || isOff) {
            emitPuff(skierX + (skierVx > 0 ? -12 : 12), skierY + 26, isOff ? 2 : 1);
          }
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
          const cx = W * 0.5 + (trackCenterAt(worldZ) - W * 0.5) * (0.25 + 0.75 * p);
          const hw = 18 + depth * (trackHalfWidthBottom - 18);
          leftEdge.push({ x: cx - hw, y });
          rightEdge.push({ x: cx + hw, y });
        }

        // Trasa (delikatnie błękitno-biały ubity śnieg)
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
        ctx.strokeStyle = 'rgba(148,163,184,0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i <= segments; i++) {
          const mx = (leftEdge[i].x + rightEdge[i].x) / 2;
          if (i === 0) ctx.moveTo(mx, leftEdge[i].y);
          else ctx.lineTo(mx, leftEdge[i].y);
        }
        ctx.stroke();
        ctx.restore();

        // Chorągiewki slalomu & choinki poza trasą
        const gateSpacing = 120;
        const firstGate = Math.floor(trackScroll / gateSpacing) * gateSpacing;
        for (let gz = firstGate; gz < trackScroll + 700; gz += gateSpacing) {
          const rel = (gz - trackScroll) / 650; // 0 = przy narciarce, 1 = horyzont
          if (rel < -0.15 || rel > 1) continue;
          const p = 1 - rel;
          const depth = Math.pow(Math.max(0, p), 1.85);
          const y = horizonY + depth * (H - horizonY);
          const cx = W * 0.5 + (trackCenterAt(gz) - W * 0.5) * (0.25 + 0.75 * Math.max(0, p));
          const hw = 18 + depth * (trackHalfWidthBottom - 18);
          const scale = 0.25 + depth * 0.9;
          const isRed = Math.floor(gz / gateSpacing) % 2 === 0;

          [cx - hw - 4, cx + hw + 4].forEach((fx) => {
            ctx.strokeStyle = '#475569';
            ctx.lineWidth = Math.max(1.5, 3 * scale);
            ctx.beginPath();
            ctx.moveTo(fx, y);
            ctx.lineTo(fx, y - 34 * scale);
            ctx.stroke();

            ctx.fillStyle = isRed ? '#ef4444' : '#3b82f6';
            ctx.beginPath();
            ctx.moveTo(fx, y - 34 * scale);
            ctx.lineTo(fx + 16 * scale, y - 27 * scale);
            ctx.lineTo(fx, y - 20 * scale);
            ctx.closePath();
            ctx.fill();
          });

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

        // Brama i linia METY (zbliża się z horyzontu!)
        const metaRel = (TRACK_LENGTH - trackScroll) / 650;
        if (metaRel >= -0.15 && metaRel <= 1) {
          const p = 1 - metaRel;
          const depth = Math.pow(Math.max(0, p), 1.85);
          const y = horizonY + depth * (H - horizonY);
          const cx = W * 0.5 + (trackCenterAt(TRACK_LENGTH) - W * 0.5) * (0.25 + 0.75 * Math.max(0, p));
          const hw = 18 + depth * (trackHalfWidthBottom - 18);
          const sc = 0.25 + depth * 0.9;

          // Szachownica na śniegu
          const tiles = 12;
          const tw = (hw * 2) / tiles;
          const th = Math.max(6, 18 * sc);
          for (let ti = 0; ti < tiles; ti++) {
            ctx.fillStyle = ti % 2 === 0 ? '#0f172a' : '#ffffff';
            ctx.fillRect(cx - hw + ti * tw, y - th / 2, tw, th);
          }

          // Słupy i baner META
          const postH = 88 * sc;
          ctx.fillStyle = '#9333ea';
          ctx.fillRect(cx - hw - 8 * sc, y - postH, 10 * sc, postH);
          ctx.fillRect(cx + hw - 2 * sc, y - postH, 10 * sc, postH);

          const bannerH = Math.max(14, 30 * sc);
          ctx.fillStyle = '#ec4899';
          ctx.fillRect(cx - hw - 6 * sc, y - postH, (hw * 2) + 12 * sc, bannerH);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = Math.max(1, 2.5 * sc);
          ctx.strokeRect(cx - hw - 6 * sc, y - postH, (hw * 2) + 12 * sc, bannerH);

          ctx.fillStyle = '#ffffff';
          ctx.font = `900 ${Math.max(10, Math.round(20 * sc))}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('🏁 META 🏁', cx, y - postH + bannerH / 2);
        }

        // Bonusowe gwiazdki na trasie
        starSpawnTimer += dt;
        if (activePlay && starSpawnTimer > 0.72) {
          starSpawnTimer = 0;
          skiStars.push({
            z: trackScroll + 620,
            laneOffset: (Math.random() - 0.5) * 1.15,
            icon: Math.random() > 0.35 ? '⭐' : '💜',
            collected: false,
          });
        }

        for (let i = skiStars.length - 1; i >= 0; i--) {
          const st = skiStars[i];
          const rel = (st.z - trackScroll) / 650;
          if (rel < -0.15 || st.collected) {
            skiStars.splice(i, 1);
            continue;
          }
          if (rel > 1) continue;
          const p = 1 - rel;
          const depth = Math.pow(p, 1.85);
          const y = horizonY + depth * (H - horizonY);
          const cx = W * 0.5 + (trackCenterAt(st.z) - W * 0.5) * (0.25 + 0.75 * p);
          const hw = 18 + depth * (trackHalfWidthBottom - 18);
          const sx = cx + st.laneOffset * hw * 0.7;

          ctx.font = `${Math.round(14 + depth * 22)}px serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(st.icon, sx, y - 10 * depth);

          if (activePlay && Math.abs(y - skierY) < 34 && Math.abs(sx - skierX) < 42) {
            st.collected = true;
            localCaught++;
            localCombo++;
            comboTimer = 2.2;
            const mult = Math.min(localCombo, 5);
            if (mult > localMaxCombo) localMaxCombo = mult;
            localScore += (st.icon === '💜' ? 5 : 3) * mult;
            setScore(localScore);
            setCombo(mult);
            emitPuff(sx, y - 8, 12, true);
          }
        }

        if (comboTimer > 0) {
          comboTimer -= dt;
          if (comboTimer <= 0) {
            localCombo = 0;
            setCombo(0);
          }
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
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(pf.x, pf.y, pf.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }

        // Narciarka
        drawSkiGirl(skierX, skierY, Math.max(-0.28, Math.min(0.28, skierVx * 0.00075)), isOff);

        // Ostrzeżenie, gdy lekko wyjedziesz poza trasę
        if (isOff) {
          ctx.save();
          ctx.fillStyle = 'rgba(234, 88, 12, 0.88)';
          ctx.font = 'bold 14px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('Wróć na trasę! ⛷️', W * 0.5, skierY - 68);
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

        rafId = requestAnimationFrame(skiFrame);
      };

      rafId = requestAnimationFrame(skiFrame);

      return () => {
        cancelAnimationFrame(rafId);
        window.removeEventListener('resize', resize);
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
      };
    }

    /* ======================================================================
       TRYB 2: ZIMA (i pozostałe) — Sterowanie #1: TRZYMAJ = W GÓRĘ
       Skye na samolocie zbiera kości 🦴, łapki 🐾, gwiazdki ⭐ + pierścienie turbo!
       ====================================================================== */
    const palette = getPaletteForEffect(game.particleEffect, category.id);
    const weighted = palette.collectibles.flatMap((it) => Array(it.weight).fill(it));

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

    const onPointerDown = () => {
      if (playing) holding = true;
    };
    const onPointerUp = () => {
      holding = false;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === ' ') {
        e.preventDefault();
        holding = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === ' ') {
        holding = false;
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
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
          setSummary({ score: localScore, caught: localCaught, maxCombo: localMaxCombo, onTrackPct: 100 });
          setFinished(true);
        } else if (elapsed - lastUiSync > 0.08) {
          lastUiSync = elapsed;
          setTimeLeft(localTimeLeft);
        }
      }

      player.boost = Math.max(0, player.boost - dt * 1.4);
      const speed = (activePlay ? 3.5 : 1.1) + player.boost * 3.2;
      scroll += speed;

      // Sterowanie #1: trzymaj = w górę, puść = łagodne opadanie
      if (activePlay) {
        player.vy += holding ? -1350 * dt : 980 * dt;
        player.vy = Math.max(-360, Math.min(310, player.vy));
        player.y += player.vy * dt;
        if (player.y < 82) {
          player.y = 82;
          player.vy = Math.max(0, player.vy);
        }
        if (player.y > H - 92) {
          player.y = H - 92;
          player.vy = Math.min(0, player.vy);
        }
        player.tilt = Math.max(-0.32, Math.min(0.28, player.vy * 0.00095));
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
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [game.accentColor, game.particleEffect, category.id, durationSeconds, isSkiMode, runId]);

  const progressPct = isSkiMode
    ? Math.max(0, Math.min(100, racePct))
    : Math.max(0, Math.min(100, (timeLeft / durationSeconds) * 100));
  const stars = summary.score >= 55 ? '⭐⭐⭐' : summary.score >= 25 ? '⭐⭐' : '⭐';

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
          <span className="px-3 py-1.5 rounded-full bg-slate-900/60 backdrop-blur-md text-amber-300 font-mono text-xs sm:text-sm font-bold tabular-nums shadow-md">
            ⭐ {score}
          </span>
          <span
            className={`px-3 py-1.5 rounded-full backdrop-blur-md font-mono text-xs sm:text-sm font-bold tabular-nums shadow-md ${
              !isSkiMode && timeLeft <= 3 && !finished
                ? 'bg-rose-600/90 text-white'
                : 'bg-slate-900/60 text-white'
            }`}
          >
            {isSkiMode ? `🏁 ${racePct}%` : `⏱ ${timeLeft.toFixed(1)}s`}
          </span>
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
            ? 'Trzymaj lewą / prawą stronę ekranu — trzymaj się trasy!'
            : 'Trzymaj palec gdziekolwiek = w górę · puść = w dół!'}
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
                  <span className="absolute top-0 left-1/2 -translate-x-1/2 text-xs font-black px-3 py-0.5 rounded-full bg-pink-100 text-pink-700 border border-pink-300">
                    🏁 META
                  </span>
                  <span className="text-4xl mt-5 ee-tut-ski">⛷️</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="ee-tut-left rounded-2xl bg-purple-100 border-2 border-purple-400 py-2.5 px-2 flex flex-col items-center">
                    <span className="text-2xl font-black text-purple-700 leading-none">◀</span>
                    <span className="text-2xl">👈</span>
                    <span className="text-xs font-black text-purple-700 mt-0.5">LEWO</span>
                  </div>
                  <div className="ee-tut-right rounded-2xl bg-purple-100 border-2 border-purple-400 py-2.5 px-2 flex flex-col items-center">
                    <span className="text-2xl font-black text-purple-700 leading-none">▶</span>
                    <span className="text-2xl">👉</span>
                    <span className="text-xs font-black text-purple-700 mt-0.5">PRAWO</span>
                  </div>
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
                    TRZYMAJ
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

      {/* Ekran podsumowania po 10 sekundach */}
      {finished && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs px-4">
          <div
            className="bounce-in bg-white text-slate-800 rounded-3xl border-4 shadow-2xl px-7 py-6 text-center max-w-sm w-full space-y-3"
            style={{ borderColor: game.accentColor || '#ec4899' }}
          >
            <div className="text-3xl tracking-widest">{stars}</div>
            <div>
              <h3
                className="text-2xl font-black leading-tight"
                style={{ color: game.accentColor || '#ec4899' }}
              >
                {game.title || `Brawo ${person.name}!`}
              </h3>
              <p className="text-sm font-semibold text-slate-500 mt-1">
                {game.message || `Kategoria „${category.name}” cała spakowana!`}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <div className="rounded-2xl bg-slate-100 py-2 px-1">
                <div className="text-lg font-black text-slate-800 tabular-nums">{summary.score}</div>
                <div className="text-[11px] font-semibold text-slate-500">Punkty</div>
              </div>
              <div className="rounded-2xl bg-slate-100 py-2 px-1">
                <div className="text-lg font-black text-slate-800 tabular-nums">
                  {isSkiMode ? `${summary.onTrackPct}%` : summary.caught}
                </div>
                <div className="text-[11px] font-semibold text-slate-500">
                  {isSkiMode ? 'Na trasie' : 'Złapane'}
                </div>
              </div>
              <div className="rounded-2xl bg-slate-100 py-2 px-1">
                <div
                  className="text-lg font-black tabular-nums"
                  style={{ color: game.accentColor || '#ec4899' }}
                >
                  ×{summary.maxCombo}
                </div>
                <div className="text-[11px] font-semibold text-slate-500">Max combo</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              {allowReplay && (
                <button
                  type="button"
                  onClick={restartGame}
                  className="px-4 py-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
                >
                  ↻ Zagraj ponownie (podgląd)
                </button>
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
