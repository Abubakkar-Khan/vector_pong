import { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';

// ═══════════════════════════════════════════════════════════════
//  PERSONA 5 × VECTOR PONG — DARK MODE ONLY
// ═══════════════════════════════════════════════════════════════
const W = 800;
const H = 500;
const PW = 12;       // paddle width — THICC and visible
const PH = 90;       // paddle height — tall
const BALL_R = 7;    // ball radius
const RED = '#FF0000';
const WHITE = '#FAFAFA';
const BG = '#0A0A0A';
const WIN = 7;

type Mode = 'MENU' | 'PLAY' | 'OVER';

interface Ball { x: number; y: number; dx: number; dy: number; spin: number; }

// Sound
const snd = (t: 'hit'|'wall'|'score'|'ui') => {
  try {
    const c = new AudioContext();
    const o = c.createOscillator();
    const g = c.createGain();
    o.connect(g); g.connect(c.destination);
    const n = c.currentTime;
    if (t === 'hit') {
      o.type = 'square'; o.frequency.setValueAtTime(180, n); o.frequency.exponentialRampToValueAtTime(60, n+0.1);
      g.gain.setValueAtTime(0.08, n); g.gain.exponentialRampToValueAtTime(0.001, n+0.1);
      o.start(n); o.stop(n+0.1);
    } else if (t === 'wall') {
      o.type = 'triangle'; o.frequency.setValueAtTime(90, n);
      g.gain.setValueAtTime(0.04, n); g.gain.exponentialRampToValueAtTime(0.001, n+0.05);
      o.start(n); o.stop(n+0.05);
    } else if (t === 'score') {
      o.type = 'sawtooth'; o.frequency.setValueAtTime(250, n); o.frequency.exponentialRampToValueAtTime(500, n+0.3);
      g.gain.setValueAtTime(0.06, n); g.gain.exponentialRampToValueAtTime(0.001, n+0.3);
      o.start(n); o.stop(n+0.3);
    } else {
      o.type = 'sine'; o.frequency.setValueAtTime(900, n);
      g.gain.setValueAtTime(0.015, n); g.gain.exponentialRampToValueAtTime(0.001, n+0.04);
      o.start(n); o.stop(n+0.04);
    }
  } catch {}
};

export default function App() {
  const [mode, setMode] = useState<Mode>('MENU');
  const [sc, setSc] = useState({ l: 0, r: 0 });
  const [winner, setWinner] = useState('');
  const [cSize, setCSize] = useState({ w: W, h: H });
  const [ai, setAi] = useState(true);
  const [paused, setPaused] = useState(false);
  const [spd, setSpd] = useState(1.0);
  const [cam, setCam] = useState({ rx: 0, ry: 0, s: 1 });
  const [flash, setFlash] = useState(false);
  const [scFlash, setScFlash] = useState<null|'l'|'r'>(null);

  const cvs = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const raf = useRef(0);
  const ball = useRef<Ball>({ x: W/2, y: H/2, dx: 5, dy: 3, spin: 0 });
  const trail = useRef<{x:number;y:number}[]>([]);
  const lp = useRef(H/2);  // left paddle Y
  const rp = useRef(H/2);  // right paddle Y
  const plp = useRef(H/2); // prev left paddle Y
  const prp = useRef(H/2); // prev right paddle Y
  const keys = useRef(new Set<string>());
  const touch = useRef({ l: 0, r: 0 });

  // Responsive
  useEffect(() => {
    const obs = new ResizeObserver(() => {
      if (!box.current) return;
      const cw = box.current.clientWidth, ch = box.current.clientHeight;
      let w = Math.min(cw - 32, 900);
      let h = (H/W) * w;
      if (h > ch - 220) { h = ch - 220; w = (W/H) * h; }
      setCSize({ w: Math.max(w, 280), h: Math.max(h, 170) });
    });
    if (box.current) obs.observe(box.current);
    return () => obs.disconnect();
  }, []);

  // Keys
  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      keys.current.add(e.key);
      if ((e.key === 'Escape' || e.key === 'p') && mode === 'PLAY') setPaused(p => !p);
    };
    const ku = (e: KeyboardEvent) => keys.current.delete(e.key);
    addEventListener('keydown', kd); addEventListener('keyup', ku);
    return () => { removeEventListener('keydown', kd); removeEventListener('keyup', ku); };
  }, [mode]);

  const start = (isAi: boolean) => {
    snd('ui'); setAi(isAi); setPaused(false); setMode('PLAY');
    setSc({ l: 0, r: 0 }); setWinner(''); setScFlash(null);
    lp.current = rp.current = plp.current = prp.current = H/2;
    resetBall();
  };

  const resetBall = () => {
    trail.current = [];
    ball.current = { x: W/2, y: H/2, dx: (Math.random()>0.5?1:-1)*5, dy: (Math.random()*2-1)*3, spin: 0 };
  };

  // ═══════════════════════════════════════════
  //  GAME LOOP
  // ═══════════════════════════════════════════
  const loop = useCallback(() => {
    if (paused) return;
    const c = cvs.current; if (!c) return;
    const ctx = c.getContext('2d'); if (!ctx) return;
    const s = spd;

    // Paddle movement
    plp.current = lp.current; prp.current = rp.current;
    const ps = 8 * s;
    let lm = 0, rm = 0;
    if (keys.current.has('w') || keys.current.has('W')) lm -= ps;
    if (keys.current.has('s') || keys.current.has('S')) lm += ps;
    lm += touch.current.l * ps;
    lp.current = Math.max(PH/2, Math.min(H - PH/2, lp.current + lm));

    if (ai) {
      const b = ball.current;
      if (b.dx > 0) {
        const d = b.y - rp.current;
        const as = 5 * s;
        if (Math.abs(d) > 10) rp.current += Math.sign(d) * Math.min(as, Math.abs(d));
      }
      rp.current = Math.max(PH/2, Math.min(H - PH/2, rp.current));
    } else {
      if (keys.current.has('ArrowUp')) rm -= ps;
      if (keys.current.has('ArrowDown')) rm += ps;
      rm += touch.current.r * ps;
      rp.current = Math.max(PH/2, Math.min(H - PH/2, rp.current + rm));
    }

    // Physics
    const b = ball.current;
    b.x += b.dx * s;
    b.y += b.dy * s;
    b.dy += b.spin * 0.08 * s;
    b.spin *= 0.985;

    // Trail
    trail.current.push({ x: b.x, y: b.y });
    if (trail.current.length > 20) trail.current.shift();

    // Walls
    if (b.y <= BALL_R) { b.y = BALL_R; b.dy = Math.abs(b.dy); b.spin *= 0.5; snd('wall'); }
    if (b.y >= H - BALL_R) { b.y = H - BALL_R; b.dy = -Math.abs(b.dy); b.spin *= 0.5; snd('wall'); }

    // Left paddle hit
    const LX = 20;
    if (b.dx < 0 && b.x - BALL_R <= LX + PW && b.x + BALL_R >= LX &&
        b.y >= lp.current - PH/2 - 4 && b.y <= lp.current + PH/2 + 4) {
      b.x = LX + PW + BALL_R;
      b.dx = Math.abs(b.dx) * 1.04;
      const pv = lp.current - plp.current;
      b.spin = pv * 0.6;
      b.dy = ((b.y - lp.current) / (PH/2)) * 5 + pv * 0.3;
      const sp = Math.sqrt(b.dx*b.dx + b.dy*b.dy);
      if (sp > 16) { const r = 16/sp; b.dx *= r; b.dy *= r; }
      snd('hit'); setFlash(true); setTimeout(() => setFlash(false), 80);
    }

    // Right paddle hit
    const RX = W - 20 - PW;
    if (b.dx > 0 && b.x + BALL_R >= RX && b.x - BALL_R <= RX + PW &&
        b.y >= rp.current - PH/2 - 4 && b.y <= rp.current + PH/2 + 4) {
      b.x = RX - BALL_R;
      b.dx = -Math.abs(b.dx) * 1.04;
      const pv = rp.current - prp.current;
      b.spin = pv * 0.6;
      b.dy = ((b.y - rp.current) / (PH/2)) * 5 + pv * 0.3;
      const sp = Math.sqrt(b.dx*b.dx + b.dy*b.dy);
      if (sp > 16) { const r = 16/sp; b.dx *= r; b.dy *= r; }
      snd('hit'); setFlash(true); setTimeout(() => setFlash(false), 80);
    }

    // Score
    if (b.x < -40) {
      snd('score'); setScFlash('r'); setTimeout(() => setScFlash(null), 500);
      setSc(p => {
        const n = { ...p, r: p.r + 1 };
        if (n.r >= WIN) { setWinner(ai ? 'SYSTEM' : 'PLAYER 02'); setMode('OVER'); }
        return n;
      });
      resetBall();
    } else if (b.x > W + 40) {
      snd('score'); setScFlash('l'); setTimeout(() => setScFlash(null), 500);
      setSc(p => {
        const n = { ...p, l: p.l + 1 };
        if (n.l >= WIN) { setWinner('PLAYER 01'); setMode('OVER'); }
        return n;
      });
      resetBall();
    }

    // 3D Camera — AGGRESSIVE anime-style
    const nx = (b.x / W) * 2 - 1;
    const ny = (b.y / H) * 2 - 1;
    const bspd = Math.sqrt(b.dx*b.dx + b.dy*b.dy);
    const zoom = Math.min(0.18, (bspd - 4) * 0.02);
    setCam({
      ry: nx * 18,       // dramatic horizontal tilt
      rx: -ny * 12,      // dramatic vertical tilt
      s: 1 + zoom + Math.abs(nx) * 0.1,
    });

    draw(ctx);
    raf.current = requestAnimationFrame(loop);
  }, [paused, spd, ai]);

  // ═══════════════════════════════════════════
  //  DRAW
  // ═══════════════════════════════════════════
  const draw = useCallback((ctx: CanvasRenderingContext2D) => {
    const sx = cSize.w / W, sy = cSize.h / H;
    ctx.clearRect(0, 0, cSize.w, cSize.h);

    // Grid lines (very subtle)
    ctx.strokeStyle = 'rgba(255,0,0,0.06)';
    ctx.lineWidth = 1;
    for (let x = 0; x < cSize.w; x += 40 * sx) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, cSize.h); ctx.stroke();
    }
    for (let y = 0; y < cSize.h; y += 40 * sy) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(cSize.w, y); ctx.stroke();
    }

    // Center line
    ctx.setLineDash([14, 10]);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cSize.w/2, 0); ctx.lineTo(cSize.w/2, cSize.h); ctx.stroke();
    ctx.setLineDash([]);

    // Center circle
    ctx.strokeStyle = 'rgba(255,0,0,0.08)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cSize.w/2, cSize.h/2, 50*sx, 0, Math.PI*2); ctx.stroke();

    // Ball trail — red fading arc
    const tr = trail.current;
    if (tr.length > 1) {
      for (let i = 1; i < tr.length; i++) {
        const a = (i / tr.length);
        ctx.beginPath();
        ctx.moveTo(tr[i-1].x * sx, tr[i-1].y * sy);
        ctx.lineTo(tr[i].x * sx, tr[i].y * sy);
        ctx.strokeStyle = `rgba(255, 0, 0, ${a * 0.6})`;
        ctx.lineWidth = BALL_R * 2 * sx * a;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
    }

    // ─── LEFT PADDLE ───
    const lpx = 20 * sx;
    const lpy = (lp.current - PH/2) * sy;
    // Glow
    ctx.shadowColor = RED; ctx.shadowBlur = 20;
    ctx.fillStyle = WHITE;
    ctx.fillRect(lpx, lpy, PW * sx, PH * sy);
    ctx.shadowBlur = 0;
    // Red center line on paddle
    ctx.fillStyle = RED;
    ctx.fillRect(lpx, (lp.current - 4) * sy, PW * sx, 8 * sy);

    // ─── RIGHT PADDLE ───
    const rpx = (W - 20 - PW) * sx;
    const rpy = (rp.current - PH/2) * sy;
    ctx.shadowColor = RED; ctx.shadowBlur = 20;
    ctx.fillStyle = WHITE;
    ctx.fillRect(rpx, rpy, PW * sx, PH * sy);
    ctx.shadowBlur = 0;
    ctx.fillStyle = RED;
    ctx.fillRect(rpx, (rp.current - 4) * sy, PW * sx, 8 * sy);

    // ─── BALL ───
    const b = ball.current;
    // Outer glow
    const grd = ctx.createRadialGradient(b.x*sx, b.y*sy, 0, b.x*sx, b.y*sy, BALL_R*4*sx);
    grd.addColorStop(0, 'rgba(255,0,0,0.4)');
    grd.addColorStop(1, 'rgba(255,0,0,0)');
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.arc(b.x*sx, b.y*sy, BALL_R*4*sx, 0, Math.PI*2); ctx.fill();
    // Ball body
    ctx.shadowColor = RED; ctx.shadowBlur = 15;
    ctx.fillStyle = WHITE;
    ctx.beginPath(); ctx.arc(b.x*sx, b.y*sy, BALL_R*sx, 0, Math.PI*2); ctx.fill();
    ctx.shadowBlur = 0;
  }, [cSize]);

  useEffect(() => {
    if (mode === 'PLAY') raf.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf.current);
  }, [mode, loop]);

  // ═══════════════════════════════════════════
  //  RENDER
  // ═══════════════════════════════════════════
  return (
    <div ref={box} className="relative w-screen h-screen flex flex-col items-center justify-center overflow-hidden p5-checker" style={{ background: BG }}>

      {/* IMPACT FLASH */}
      {flash && <div className="fixed inset-0 z-[60] pointer-events-none" style={{ background: RED, opacity: 0.25 }} />}

      {/* ═══ HUD ═══ */}
      {mode === 'PLAY' && (
        <div className="absolute top-0 left-0 w-full z-20 pointer-events-none px-6 pt-5 md:px-10 md:pt-8">
          <div className="flex justify-between items-start">
            {/* P1 */}
            <div className="flex flex-col" style={{ transform: 'skewX(-8deg)' }}>
              <span className="text-[10px] md:text-xs font-mono tracking-[0.3em] text-white/40">PLAYER_01</span>
              <span className="text-5xl md:text-7xl font-black leading-none mt-1" style={{ color: scFlash === 'l' ? RED : WHITE, transition: 'color 0.2s' }}>
                {String(sc.l).padStart(2,'0')}
              </span>
            </div>

            {/* Center info */}
            <div className="flex flex-col items-center gap-2 mt-2">
              <span className="text-[9px] font-mono tracking-[0.3em]" style={{ color: RED }}>
                {paused ? '▌▌ SYSTEM HOLD' : `FIRST TO ${WIN}`}
              </span>
              <div className="flex gap-[3px]">
                {Array.from({length:WIN}).map((_,i) => (
                  <div key={`L${i}`} style={{ width: 8, height: 8, background: i < sc.l ? RED : 'rgba(255,255,255,0.1)' }} />
                ))}
                <div style={{ width: 1, height: 8, background: 'rgba(255,255,255,0.1)', margin: '0 4px' }} />
                {Array.from({length:WIN}).map((_,i) => (
                  <div key={`R${i}`} style={{ width: 8, height: 8, background: i < sc.r ? RED : 'rgba(255,255,255,0.1)' }} />
                ))}
              </div>
            </div>

            {/* P2 / AI */}
            <div className="flex flex-col items-end" style={{ transform: 'skewX(-8deg)' }}>
              <span className="text-[10px] md:text-xs font-mono tracking-[0.3em] text-white/40">{ai ? 'SYS_AI' : 'PLAYER_02'}</span>
              <span className="text-5xl md:text-7xl font-black leading-none mt-1" style={{ color: scFlash === 'r' ? RED : WHITE, transition: 'color 0.2s' }}>
                {String(sc.r).padStart(2,'0')}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ═══ PAUSE ═══ */}
      <AnimatePresence>
        {paused && mode === 'PLAY' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(10,10,10,0.92)' }}>
            {/* Red slash */}
            <div className="absolute" style={{ width: '250%', height: 100, background: RED, opacity: 0.08, transform: 'skewX(-20deg) rotate(-5deg)', top: '28%', left: '-70%' }} />

            <motion.div initial={{ x: -100, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ type: 'spring', damping: 18 }}
              className="flex flex-col items-center gap-6 w-full max-w-sm px-6">
              <h2 className="text-5xl font-black tracking-tight uppercase" style={{ transform: 'skewX(-8deg)' }}>HOLD</h2>

              <div className="w-full p-4" style={{ border: '1px solid rgba(255,255,255,0.1)', background: '#141414' }}>
                <div className="flex justify-between mb-2">
                  <span className="text-[10px] font-mono tracking-widest" style={{ color: RED }}>SPEED</span>
                  <span className="text-[10px] font-mono" style={{ color: RED }}>{spd.toFixed(1)}×</span>
                </div>
                <input type="range" min="0.5" max="2.0" step="0.1" value={spd} onChange={e => setSpd(+e.target.value)} />
              </div>

              <div className="flex flex-col gap-2 w-full">
                <button onClick={() => { setPaused(false); snd('ui'); }} className="p5-btn-red w-full"><span>RESUME</span></button>
                <button onClick={() => { setPaused(false); setMode('MENU'); snd('ui'); }} className="p5-btn w-full"><span>QUIT</span></button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ═══ MENU ═══ */}
      <AnimatePresence mode="wait">
        {mode === 'MENU' && (
          <motion.div key="menu" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, x: -300 }}
            transition={{ duration: 0.3 }} className="flex flex-col items-center z-30 w-full max-w-lg px-6">

            {/* Decorative slashes */}
            <div className="fixed" style={{ width: '250%', height: 80, background: RED, opacity: 0.06, transform: 'skewX(-20deg) rotate(-3deg)', top: '12%', left: '-70%' }} />
            <div className="fixed" style={{ width: '250%', height: 40, background: RED, opacity: 0.04, transform: 'skewX(-20deg) rotate(-3deg)', top: '78%', left: '-50%' }} />

            {/* Title */}
            <motion.div initial={{ x: -300, opacity: 0 }} animate={{ x: 0, opacity: 1 }}
              transition={{ type: 'spring', damping: 14, delay: 0.05 }} className="relative mb-14 w-full">
              {/* Red block behind text */}
              <div className="absolute" style={{ width: 420, height: 80, background: RED, opacity: 0.12, transform: 'skewX(-20deg)', top: 5, left: -40 }} />
              <h1 className="text-8xl md:text-9xl font-black uppercase leading-none relative" style={{ transform: 'skewX(-8deg)' }}>
                VECTOR
              </h1>
              <div className="flex items-center gap-3 mt-2 relative">
                <div style={{ width: 50, height: 4, background: RED }} />
                <span className="text-xs font-mono tracking-[0.4em] uppercase" style={{ color: RED }}>PONG // P5</span>
              </div>
            </motion.div>

            {/* Buttons */}
            <motion.div initial={{ x: 200, opacity: 0 }} animate={{ x: 0, opacity: 1 }}
              transition={{ type: 'spring', damping: 14, delay: 0.15 }} className="w-full flex flex-col gap-3" style={{ maxWidth: 360 }}>

              <span className="text-[10px] font-mono tracking-[0.3em] text-white/30 mb-1">SELECT MODE ───</span>

              <button onClick={() => start(true)} className="p5-btn-red w-full">
                <span className="flex justify-between w-full"><span>VS SYSTEM</span><span className="text-xs opacity-60">1P</span></span>
              </button>
              <button onClick={() => start(false)} className="p5-btn w-full">
                <span className="flex justify-between w-full"><span>VS LOCAL</span><span className="text-xs opacity-60">2P</span></span>
              </button>
            </motion.div>

            {/* Speed */}
            <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.3 }}
              className="w-full mt-8 p-4" style={{ maxWidth: 360, border: '1px solid rgba(255,255,255,0.08)', background: '#111' }}>
              <div className="flex justify-between mb-2">
                <span className="text-[10px] font-mono tracking-[0.2em] text-white/30">GAME SPEED</span>
                <span className="text-[10px] font-mono" style={{ color: RED }}>{spd.toFixed(1)}×</span>
              </div>
              <input type="range" min="0.5" max="2.0" step="0.1" value={spd} onChange={e => setSpd(+e.target.value)} />
            </motion.div>

            {/* Controls */}
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.45 }} className="mt-8 text-center">
              <p className="text-[10px] font-mono tracking-widest text-white/25">P1: W/S &nbsp;│&nbsp; P2: ↑/↓ &nbsp;│&nbsp; PAUSE: ESC</p>
              <p className="text-[9px] font-mono tracking-widest mt-2" style={{ color: RED }}>★ MOVE PADDLE ON HIT TO CURVE ★</p>
            </motion.div>
          </motion.div>
        )}

        {/* ═══ GAME OVER ═══ */}
        {mode === 'OVER' && (
          <motion.div key="over" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: BG }}>

            {/* Dramatic red slashes */}
            <motion.div initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.25 }}
              className="absolute" style={{ width: '300%', height: 200, background: RED, opacity: 0.1, transform: 'skewX(-20deg) rotate(-5deg)', top: '20%', left: '-100%', transformOrigin: 'left' }} />
            <motion.div initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.25, delay: 0.1 }}
              className="absolute" style={{ width: '300%', height: 60, background: RED, opacity: 0.06, transform: 'skewX(-20deg) rotate(-5deg)', top: '65%', left: '-80%', transformOrigin: 'right' }} />

            <div className="flex flex-col items-center gap-8 z-10 px-6">
              <motion.h2 initial={{ scale: 4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', damping: 10, delay: 0.15 }}
                className="text-7xl md:text-9xl font-black uppercase tracking-tighter"
                style={{ color: RED, transform: 'skewX(-8deg)', textShadow: '0 0 60px rgba(255,0,0,0.4)' }}>
                FINISH
              </motion.h2>

              <motion.div initial={{ y: 50, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.35 }}
                className="text-center p-8" style={{ border: `3px solid ${RED}`, minWidth: 280, background: '#111' }}>
                <span className="text-[10px] font-mono tracking-[0.4em] text-white/40 block mb-3">WINNER</span>
                <span className="text-3xl md:text-4xl font-black uppercase tracking-tight" style={{ color: RED }}>{winner}</span>
                <div className="mt-4 text-2xl font-mono font-bold text-white/80">
                  {String(sc.l).padStart(2,'0')} — {String(sc.r).padStart(2,'0')}
                </div>
              </motion.div>

              <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.5 }}>
                <button onClick={() => { setMode('MENU'); snd('ui'); }} className="p5-btn-red" style={{ minWidth: 280 }}>
                  <span>RETURN</span>
                </button>
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ═══ 3D GAME BOARD ═══ */}
      <div className={`w-full flex-1 flex items-center justify-center transition-opacity duration-200 ${mode === 'PLAY' ? 'opacity-100' : 'opacity-0 pointer-events-none absolute'}`}>
        <div className="board-perspective">
          <div className="board-3d relative" style={{
            transform: `rotateX(${cam.rx}deg) rotateY(${cam.ry}deg) scale(${cam.s})`,
            width: cSize.w, height: cSize.h,
          }}>
            {/* Board frame */}
            <div className="absolute inset-0" style={{
              border: '2px solid rgba(255,255,255,0.12)',
              boxShadow: `0 0 60px rgba(255,0,0,0.06), inset 0 0 80px rgba(0,0,0,0.3)`,
              background: '#0D0D0D',
            }} />
            {/* Red corner marks */}
            <div className="absolute top-0 left-0 w-5 h-5" style={{ borderTop: `2px solid ${RED}`, borderLeft: `2px solid ${RED}` }} />
            <div className="absolute top-0 right-0 w-5 h-5" style={{ borderTop: `2px solid ${RED}`, borderRight: `2px solid ${RED}` }} />
            <div className="absolute bottom-0 left-0 w-5 h-5" style={{ borderBottom: `2px solid ${RED}`, borderLeft: `2px solid ${RED}` }} />
            <div className="absolute bottom-0 right-0 w-5 h-5" style={{ borderBottom: `2px solid ${RED}`, borderRight: `2px solid ${RED}` }} />

            <canvas ref={cvs} width={cSize.w} height={cSize.h} className="block relative z-10" />
          </div>
        </div>

        {/* Mobile Controls */}
        <div className="md:hidden fixed bottom-0 left-0 right-0 h-32 flex z-30" style={{ background: BG, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          <div className="flex-1 flex flex-col">
            <button className="touch-btn flex-1"
              onPointerDown={e => { e.preventDefault(); touch.current.l = -1; }}
              onPointerUp={e => { e.preventDefault(); touch.current.l = 0; }}
              onPointerLeave={e => { e.preventDefault(); touch.current.l = 0; }}>▲</button>
            <button className="touch-btn flex-1" style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}
              onPointerDown={e => { e.preventDefault(); touch.current.l = 1; }}
              onPointerUp={e => { e.preventDefault(); touch.current.l = 0; }}
              onPointerLeave={e => { e.preventDefault(); touch.current.l = 0; }}>▼</button>
          </div>
          <button className="w-14 flex items-center justify-center text-xs font-mono" style={{ background: '#111', borderLeft: '1px solid rgba(255,255,255,0.08)', borderRight: '1px solid rgba(255,255,255,0.08)', color: RED }}
            onClick={() => setPaused(p => !p)}>▌▌</button>
          <div className="flex-1 flex flex-col" style={{ opacity: ai ? 0.25 : 1 }}>
            <button className="touch-btn flex-1" disabled={ai}
              onPointerDown={e => { e.preventDefault(); if(!ai) touch.current.r = -1; }}
              onPointerUp={e => { e.preventDefault(); touch.current.r = 0; }}
              onPointerLeave={e => { e.preventDefault(); touch.current.r = 0; }}>▲</button>
            <button className="touch-btn flex-1" style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }} disabled={ai}
              onPointerDown={e => { e.preventDefault(); if(!ai) touch.current.r = 1; }}
              onPointerUp={e => { e.preventDefault(); touch.current.r = 0; }}
              onPointerLeave={e => { e.preventDefault(); touch.current.r = 0; }}>▼</button>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="fixed bottom-3 left-5 text-[9px] font-mono tracking-[0.2em] text-white/15 pointer-events-none z-10">CURVE // ACTIVE</div>
      <div className="fixed bottom-3 right-5 text-[9px] font-mono tracking-[0.2em] pointer-events-none z-10" style={{ color: RED, opacity: 0.4 }}>VECTOR P5</div>
    </div>
  );
}
