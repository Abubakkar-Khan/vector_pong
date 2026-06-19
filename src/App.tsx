import { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';

// ═══════════════════════════════════════
//  CONSTANTS
// ═══════════════════════════════════════
const BASE_WIDTH = 800;
const BASE_HEIGHT = 500;
const PADDLE_WIDTH = 8;
const PADDLE_HEIGHT = 80;
const BALL_SIZE = 10;
const P5_RED = '#FF0000';
const P5_WHITE = '#FAFAFA';
const P5_YELLOW = '#FFD700';
const WIN_SCORE = 7;

// ═══════════════════════════════════════
//  TYPES
// ═══════════════════════════════════════
type GameMode = 'MENU' | 'PLAYING' | 'GAME_OVER';
type Theme = 'dark' | 'light';

interface Ball {
  x: number;
  y: number;
  dx: number;
  dy: number;
  spin: number;
}

// ═══════════════════════════════════════
//  SOUND ENGINE
// ═══════════════════════════════════════
const playSound = (type: 'hit' | 'wall' | 'score' | 'menu') => {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    const now = ctx.currentTime;

    if (type === 'hit') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(200, now);
      osc.frequency.exponentialRampToValueAtTime(80, now + 0.08);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.08);
    } else if (type === 'wall') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(100, now);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.start(now);
      osc.stop(now + 0.04);
    } else if (type === 'score') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(300, now);
      osc.frequency.exponentialRampToValueAtTime(600, now + 0.3);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.start(now);
      osc.stop(now + 0.3);
    } else if (type === 'menu') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(800, now);
      gain.gain.setValueAtTime(0.02, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.start(now);
      osc.stop(now + 0.05);
    }
  } catch (e) {}
};

// ═══════════════════════════════════════
//  MAIN COMPONENT
// ═══════════════════════════════════════
export default function App() {
  // --- State ---
  const [mode, setMode] = useState<GameMode>('MENU');
  const [theme, setTheme] = useState<Theme>('dark');
  const [scores, setScores] = useState({ left: 0, right: 0 });
  const [winner, setWinner] = useState<string | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: BASE_WIDTH, height: BASE_HEIGHT });
  const [isAI, setIsAI] = useState(true);
  const [isPaused, setIsPaused] = useState(false);
  const [gameSpeed, setGameSpeed] = useState(1.0);
  const [boardTransform, setBoardTransform] = useState({ rx: 0, ry: 0, scale: 1 });
  const [impactFlash, setImpactFlash] = useState(false);
  const [scoreFlash, setScoreFlash] = useState<'left' | 'right' | null>(null);
  const [lastScorer, setLastScorer] = useState<string | null>(null);

  // --- Refs ---
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const gameLoopRef = useRef<number>(0);
  const ballRef = useRef<Ball>({ x: 400, y: 250, dx: 6, dy: 3, spin: 0 });
  const ballTrail = useRef<{ x: number; y: number }[]>([]);
  const leftPaddleY = useRef(250);
  const rightPaddleY = useRef(250);
  const prevLeftPaddleY = useRef(250);
  const prevRightPaddleY = useRef(250);
  const keysPressed = useRef<Set<string>>(new Set());
  const touchState = useRef<{ leftDir: number; rightDir: number }>({ leftDir: 0, rightDir: 0 });

  // --- Theme ---
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(t => t === 'dark' ? 'light' : 'dark');
    playSound('menu');
  };

  const isDark = theme === 'dark';

  // --- Responsive ---
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      if (containerRef.current) {
        const cw = containerRef.current.clientWidth;
        const ch = containerRef.current.clientHeight;
        const padding = 48;
        const maxW = Math.min(cw - padding, 900);
        const maxH = ch - 200;
        let w = maxW;
        let h = (BASE_HEIGHT / BASE_WIDTH) * w;
        if (h > maxH) { h = maxH; w = (BASE_WIDTH / BASE_HEIGHT) * h; }
        setCanvasSize({ width: Math.max(w, 300), height: Math.max(h, 180) });
      }
    });
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  // --- Input ---
  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      keysPressed.current.add(e.key);
      if (e.key === 'Escape' || e.key === 'p') {
        if (mode === 'PLAYING') setIsPaused(p => !p);
      }
    };
    const ku = (e: KeyboardEvent) => keysPressed.current.delete(e.key);
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    return () => { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); };
  }, [mode]);

  // --- Paddle Movement ---
  const updatePaddles = useCallback(() => {
    const spd = 10 * gameSpeed;
    prevLeftPaddleY.current = leftPaddleY.current;
    prevRightPaddleY.current = rightPaddleY.current;

    // Left paddle (Player 1: W/S + touch)
    let leftMove = 0;
    if (keysPressed.current.has('w') || keysPressed.current.has('W')) leftMove -= spd;
    if (keysPressed.current.has('s') || keysPressed.current.has('S')) leftMove += spd;
    leftMove += touchState.current.leftDir * spd;
    leftPaddleY.current = Math.max(PADDLE_HEIGHT / 2, Math.min(BASE_HEIGHT - PADDLE_HEIGHT / 2, leftPaddleY.current + leftMove));

    // Right paddle (AI or Player 2: Arrows + touch)
    if (isAI) {
      const ball = ballRef.current;
      // Only track when ball is heading towards AI
      if (ball.dx > 0) {
        const diff = ball.y - rightPaddleY.current;
        const aiSpd = 5.5 * gameSpeed;
        if (Math.abs(diff) > 8) {
          rightPaddleY.current += Math.sign(diff) * Math.min(aiSpd, Math.abs(diff));
        }
      }
      rightPaddleY.current = Math.max(PADDLE_HEIGHT / 2, Math.min(BASE_HEIGHT - PADDLE_HEIGHT / 2, rightPaddleY.current));
    } else {
      let rightMove = 0;
      if (keysPressed.current.has('ArrowUp')) rightMove -= spd;
      if (keysPressed.current.has('ArrowDown')) rightMove += spd;
      rightMove += touchState.current.rightDir * spd;
      rightPaddleY.current = Math.max(PADDLE_HEIGHT / 2, Math.min(BASE_HEIGHT - PADDLE_HEIGHT / 2, rightPaddleY.current + rightMove));
    }
  }, [isAI, gameSpeed]);

  // --- Start Game ---
  const startGame = (aiMode: boolean) => {
    playSound('menu');
    setIsAI(aiMode);
    setIsPaused(false);
    setMode('PLAYING');
    setScores({ left: 0, right: 0 });
    setWinner(null);
    setLastScorer(null);
    leftPaddleY.current = 250;
    rightPaddleY.current = 250;
    resetBall();
  };

  // --- Reset Ball ---
  const resetBall = () => {
    ballTrail.current = [];
    ballRef.current = {
      x: BASE_WIDTH / 2,
      y: BASE_HEIGHT / 2,
      dx: (Math.random() > 0.5 ? 1 : -1) * 5,
      dy: (Math.random() * 2 - 1) * 3,
      spin: 0,
    };
  };

  // --- Impact Effect ---
  const triggerImpact = () => {
    setImpactFlash(true);
    setTimeout(() => setImpactFlash(false), 100);
  };

  // --- 3D Camera ---
  const updateCamera = useCallback(() => {
    const ball = ballRef.current;
    const nx = (ball.x / BASE_WIDTH) * 2 - 1; // -1 to 1
    const ny = (ball.y / BASE_HEIGHT) * 2 - 1;
    const speed = Math.sqrt(ball.dx * ball.dx + ball.dy * ball.dy);
    const zoom = Math.min(0.12, (speed - 5) * 0.015);

    setBoardTransform({
      ry: nx * 8,
      rx: -ny * 5,
      scale: 1 + zoom + Math.abs(nx) * 0.06,
    });
  }, []);

  // ═══════════════════════════════════════
  //  GAME LOOP
  // ═══════════════════════════════════════
  const gameLoop = useCallback(() => {
    if (isPaused) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    updatePaddles();
    const ball = ballRef.current;
    const sm = gameSpeed;

    // Physics
    ball.x += ball.dx * sm;
    ball.y += ball.dy * sm;
    ball.dy += ball.spin * 0.08 * sm;
    ball.spin *= 0.985;

    // Trail
    ballTrail.current.push({ x: ball.x, y: ball.y });
    if (ballTrail.current.length > 18) ballTrail.current.shift();

    // Wall bounce
    if (ball.y <= BALL_SIZE / 2) {
      ball.y = BALL_SIZE / 2;
      ball.dy = Math.abs(ball.dy);
      ball.spin *= 0.6;
      playSound('wall');
    }
    if (ball.y >= BASE_HEIGHT - BALL_SIZE / 2) {
      ball.y = BASE_HEIGHT - BALL_SIZE / 2;
      ball.dy = -Math.abs(ball.dy);
      ball.spin *= 0.6;
      playSound('wall');
    }

    // Left paddle collision
    const lx = 18;
    if (ball.x - BALL_SIZE / 2 <= lx + PADDLE_WIDTH && ball.x > lx && ball.y >= leftPaddleY.current - PADDLE_HEIGHT / 2 - 4 && ball.y <= leftPaddleY.current + PADDLE_HEIGHT / 2 + 4) {
      ball.x = lx + PADDLE_WIDTH + BALL_SIZE / 2;
      const speed = Math.sqrt(ball.dx * ball.dx + ball.dy * ball.dy);
      ball.dx = Math.abs(ball.dx) * 1.04;
      // Curve: paddle velocity -> spin
      const pVel = leftPaddleY.current - prevLeftPaddleY.current;
      ball.spin = pVel * 0.6;
      ball.dy = ((ball.y - leftPaddleY.current) / (PADDLE_HEIGHT / 2)) * 5 + pVel * 0.25;
      // Clamp speed
      const newSpeed = Math.sqrt(ball.dx * ball.dx + ball.dy * ball.dy);
      if (newSpeed > 18) { const r = 18 / newSpeed; ball.dx *= r; ball.dy *= r; }
      playSound('hit');
      triggerImpact();
    }

    // Right paddle collision
    const rx = BASE_WIDTH - 18 - PADDLE_WIDTH;
    if (ball.x + BALL_SIZE / 2 >= rx && ball.x < rx + PADDLE_WIDTH && ball.y >= rightPaddleY.current - PADDLE_HEIGHT / 2 - 4 && ball.y <= rightPaddleY.current + PADDLE_HEIGHT / 2 + 4) {
      ball.x = rx - BALL_SIZE / 2;
      ball.dx = -Math.abs(ball.dx) * 1.04;
      const pVel = rightPaddleY.current - prevRightPaddleY.current;
      ball.spin = pVel * 0.6;
      ball.dy = ((ball.y - rightPaddleY.current) / (PADDLE_HEIGHT / 2)) * 5 + pVel * 0.25;
      const newSpeed = Math.sqrt(ball.dx * ball.dx + ball.dy * ball.dy);
      if (newSpeed > 18) { const r = 18 / newSpeed; ball.dx *= r; ball.dy *= r; }
      playSound('hit');
      triggerImpact();
    }

    // Scoring
    if (ball.x < -30) {
      playSound('score');
      setScoreFlash('right');
      setLastScorer(isAI ? 'SYS' : 'P2');
      setTimeout(() => setScoreFlash(null), 400);
      setScores(s => {
        const ns = { ...s, right: s.right + 1 };
        if (ns.right >= WIN_SCORE) {
          setWinner(isAI ? 'SYSTEM' : 'PLAYER 02');
          setMode('GAME_OVER');
        }
        return ns;
      });
      resetBall();
    } else if (ball.x > BASE_WIDTH + 30) {
      playSound('score');
      setScoreFlash('left');
      setLastScorer('P1');
      setTimeout(() => setScoreFlash(null), 400);
      setScores(s => {
        const ns = { ...s, left: s.left + 1 };
        if (ns.left >= WIN_SCORE) {
          setWinner('PLAYER 01');
          setMode('GAME_OVER');
        }
        return ns;
      });
      resetBall();
    }

    updateCamera();
    draw(ctx);
    gameLoopRef.current = requestAnimationFrame(gameLoop);
  }, [isPaused, gameSpeed, isAI, updatePaddles, updateCamera]);

  // ═══════════════════════════════════════
  //  CANVAS RENDERING
  // ═══════════════════════════════════════
  const draw = useCallback((ctx: CanvasRenderingContext2D) => {
    const sx = canvasSize.width / BASE_WIDTH;
    const sy = canvasSize.height / BASE_HEIGHT;

    ctx.clearRect(0, 0, canvasSize.width, canvasSize.height);

    // Center line
    ctx.setLineDash([12, 8]);
    ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(canvasSize.width / 2, 0);
    ctx.lineTo(canvasSize.width / 2, canvasSize.height);
    ctx.stroke();
    ctx.setLineDash([]);

    // Center circle
    ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(canvasSize.width / 2, canvasSize.height / 2, 60 * sx, 0, Math.PI * 2);
    ctx.stroke();

    // Ball trail (curved path visualization)
    if (ballTrail.current.length > 1) {
      for (let i = 1; i < ballTrail.current.length; i++) {
        const alpha = i / ballTrail.current.length;
        ctx.beginPath();
        ctx.moveTo(ballTrail.current[i - 1].x * sx, ballTrail.current[i - 1].y * sy);
        ctx.lineTo(ballTrail.current[i].x * sx, ballTrail.current[i].y * sy);
        ctx.strokeStyle = `rgba(255, 0, 0, ${alpha * 0.5})`;
        ctx.lineWidth = BALL_SIZE * sx * alpha;
        ctx.lineCap = 'round';
        ctx.stroke();
      }
    }

    // Left paddle
    const lpx = 18 * sx;
    const lpy = (leftPaddleY.current - PADDLE_HEIGHT / 2) * sy;
    ctx.fillStyle = isDark ? P5_WHITE : '#0A0A0A';
    ctx.fillRect(lpx, lpy, PADDLE_WIDTH * sx, PADDLE_HEIGHT * sy);
    // Red accent line on paddle
    ctx.fillStyle = P5_RED;
    ctx.fillRect(lpx, (leftPaddleY.current - 3) * sy, PADDLE_WIDTH * sx, 6 * sy);

    // Right paddle
    const rpx = (BASE_WIDTH - 18 - PADDLE_WIDTH) * sx;
    const rpy = (rightPaddleY.current - PADDLE_HEIGHT / 2) * sy;
    ctx.fillStyle = isDark ? P5_WHITE : '#0A0A0A';
    ctx.fillRect(rpx, rpy, PADDLE_WIDTH * sx, PADDLE_HEIGHT * sy);
    ctx.fillStyle = P5_RED;
    ctx.fillRect(rpx, (rightPaddleY.current - 3) * sy, PADDLE_WIDTH * sx, 6 * sy);

    // Ball glow
    const ball = ballRef.current;
    const grd = ctx.createRadialGradient(
      ball.x * sx, ball.y * sy, 0,
      ball.x * sx, ball.y * sy, BALL_SIZE * 3 * sx
    );
    grd.addColorStop(0, 'rgba(255, 0, 0, 0.3)');
    grd.addColorStop(1, 'rgba(255, 0, 0, 0)');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(ball.x * sx, ball.y * sy, BALL_SIZE * 3 * sx, 0, Math.PI * 2);
    ctx.fill();

    // Ball (square for P5 style)
    ctx.save();
    ctx.translate(ball.x * sx, ball.y * sy);
    ctx.rotate(Math.atan2(ball.dy, ball.dx));
    ctx.fillStyle = P5_RED;
    ctx.fillRect(-BALL_SIZE / 2 * sx, -BALL_SIZE / 2 * sy, BALL_SIZE * sx, BALL_SIZE * sy);
    ctx.restore();
  }, [canvasSize, isDark]);

  // --- Game Loop Effect ---
  useEffect(() => {
    if (mode === 'PLAYING') {
      gameLoopRef.current = requestAnimationFrame(gameLoop);
    }
    return () => cancelAnimationFrame(gameLoopRef.current);
  }, [mode, gameLoop]);

  // ═══════════════════════════════════════
  //  RENDER
  // ═══════════════════════════════════════
  return (
    <div ref={containerRef} className="relative w-screen h-screen flex flex-col items-center justify-center overflow-hidden p5-checker" style={{ background: 'var(--bg-primary)' }}>
      
      {/* Theme Toggle - Always Visible */}
      <button onClick={toggleTheme} className="theme-toggle fixed top-4 right-4 z-[60]" aria-label="Toggle theme">
        <span style={{ transform: 'skewX(5deg)', display: 'inline-block' }}>{isDark ? '☀' : '☾'}</span>
      </button>

      {/* ═══ IMPACT FLASH ═══ */}
      <AnimatePresence>
        {impactFlash && (
          <motion.div
            initial={{ opacity: 0.6 }}
            animate={{ opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.1 }}
            className="fixed inset-0 z-[55] pointer-events-none"
            style={{ background: P5_RED }}
          />
        )}
      </AnimatePresence>

      {/* ═══ HUD ═══ */}
      {mode === 'PLAYING' && (
        <div className="absolute top-0 left-0 w-full z-20 pointer-events-none">
          <div className="flex justify-between items-start p-6 md:p-8">
            {/* Left Score */}
            <motion.div
              className="flex flex-col"
              animate={scoreFlash === 'left' ? { scale: [1, 1.3, 1] } : {}}
              transition={{ duration: 0.3 }}
            >
              <span className="text-[10px] md:text-xs font-mono tracking-[0.3em] uppercase" style={{ color: 'var(--text-secondary)' }}>
                PLAYER_01
              </span>
              <span className="text-5xl md:text-7xl font-black leading-none mt-1 score-display" style={{ color: scoreFlash === 'left' ? P5_RED : 'var(--text-primary)' }}>
                {String(scores.left).padStart(2, '0')}
              </span>
            </motion.div>

            {/* Center */}
            <div className="flex flex-col items-center gap-1 mt-2">
              <span className="text-[9px] font-mono tracking-[0.3em] uppercase" style={{ color: P5_RED }}>
                {isPaused ? '▌▌ PAUSED' : lastScorer ? `${lastScorer} SCORED` : `FIRST TO ${WIN_SCORE}`}
              </span>
              <div className="flex gap-1">
                {Array.from({ length: WIN_SCORE }).map((_, i) => (
                  <div key={`l${i}`} className="w-2 h-2" style={{ background: i < scores.left ? P5_RED : 'var(--border-color)' }} />
                ))}
                <div className="w-px h-2 mx-1" style={{ background: 'var(--border-color)' }} />
                {Array.from({ length: WIN_SCORE }).map((_, i) => (
                  <div key={`r${i}`} className="w-2 h-2" style={{ background: i < scores.right ? P5_RED : 'var(--border-color)' }} />
                ))}
              </div>
            </div>

            {/* Right Score */}
            <motion.div
              className="flex flex-col items-end"
              animate={scoreFlash === 'right' ? { scale: [1, 1.3, 1] } : {}}
              transition={{ duration: 0.3 }}
            >
              <span className="text-[10px] md:text-xs font-mono tracking-[0.3em] uppercase" style={{ color: 'var(--text-secondary)' }}>
                {isAI ? 'SYS_AI' : 'PLAYER_02'}
              </span>
              <span className="text-5xl md:text-7xl font-black leading-none mt-1 score-display" style={{ color: scoreFlash === 'right' ? P5_RED : 'var(--text-primary)' }}>
                {String(scores.right).padStart(2, '0')}
              </span>
            </motion.div>
          </div>
        </div>
      )}

      {/* ═══ PAUSE OVERLAY ═══ */}
      <AnimatePresence>
        {isPaused && mode === 'PLAYING' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center"
            style={{ background: isDark ? 'rgba(10,10,10,0.92)' : 'rgba(240,240,240,0.92)' }}
          >
            {/* Red diagonal stripe */}
            <div className="p5-stripe" style={{ width: '200%', height: 120, top: '30%', left: '-50%', opacity: 0.15 }} />

            <motion.div
              initial={{ x: -100, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ type: 'spring', damping: 20 }}
              className="flex flex-col items-center gap-8 w-full max-w-md px-6"
            >
              <div className="relative">
                <div className="p5-stripe" style={{ width: 300, height: 60, top: '50%', left: '50%', marginLeft: -150, marginTop: -30, opacity: 0.2 }} />
                <h2 className="text-5xl md:text-6xl font-black tracking-tighter uppercase relative" style={{ transform: 'skewX(-5deg)' }}>
                  PAUSED
                </h2>
              </div>

              <div className="w-full flex flex-col gap-2 px-4" style={{ maxWidth: 320 }}>
                <div className="flex flex-col gap-1 mb-4 p-4" style={{ border: `1px solid var(--border-color)`, background: 'var(--bg-surface)' }}>
                  <div className="flex justify-between">
                    <span className="text-[10px] font-mono tracking-widest uppercase" style={{ color: P5_RED }}>SPEED</span>
                    <span className="text-[10px] font-mono" style={{ color: P5_RED }}>{gameSpeed.toFixed(1)}×</span>
                  </div>
                  <input
                    type="range" min="0.5" max="2.0" step="0.1"
                    value={gameSpeed}
                    onChange={e => setGameSpeed(parseFloat(e.target.value))}
                  />
                </div>
                <button onClick={() => { setIsPaused(false); playSound('menu'); }} className="p5-btn-primary w-full">
                  <span>RESUME</span>
                </button>
                <button onClick={() => { setIsPaused(false); setMode('MENU'); playSound('menu'); }} className="p5-btn w-full">
                  <span>QUIT TO MENU</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ═══ MAIN MENU ═══ */}
      <AnimatePresence mode="wait">
        {mode === 'MENU' && (
          <motion.div
            key="menu"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, x: -200 }}
            transition={{ duration: 0.4 }}
            className="flex flex-col items-center z-30 w-full max-w-lg px-6"
          >
            {/* Decorative diagonal stripes */}
            <div className="p5-stripe" style={{ width: '200%', height: 80, position: 'fixed', top: '15%', left: '-50%', opacity: 0.08 }} />
            <div className="p5-stripe" style={{ width: '200%', height: 40, position: 'fixed', top: '75%', left: '-30%', opacity: 0.05 }} />

            {/* Title */}
            <motion.div
              initial={{ x: -200, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ type: 'spring', damping: 15, delay: 0.1 }}
              className="relative mb-12 w-full"
            >
              <div className="p5-stripe" style={{ width: 400, height: 70, top: 15, left: -30, opacity: 0.2 }} />
              <h1 className="text-7xl md:text-8xl font-black uppercase leading-none relative" style={{ transform: 'skewX(-5deg)' }}>
                VECTOR
              </h1>
              <div className="flex items-center gap-3 mt-3 relative">
                <div style={{ width: 40, height: 3, background: P5_RED }} />
                <span className="text-xs font-mono tracking-[0.3em] uppercase" style={{ color: P5_RED }}>
                  PONG REIMAGINED
                </span>
              </div>
            </motion.div>

            {/* Mode Select */}
            <motion.div
              initial={{ x: 200, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ type: 'spring', damping: 15, delay: 0.2 }}
              className="w-full flex flex-col gap-3"
              style={{ maxWidth: 380 }}
            >
              <span className="text-[10px] font-mono tracking-[0.3em] uppercase mb-2" style={{ color: 'var(--text-secondary)' }}>
                ─── SELECT MODE
              </span>

              <button onClick={() => startGame(true)} className="p5-btn-primary w-full">
                <span className="flex justify-between w-full">
                  <span>VS SYSTEM</span>
                  <span className="opacity-60 text-xs">1P</span>
                </span>
              </button>

              <button onClick={() => startGame(false)} className="p5-btn w-full">
                <span className="flex justify-between w-full">
                  <span>VS LOCAL</span>
                  <span className="opacity-60 text-xs">2P</span>
                </span>
              </button>
            </motion.div>

            {/* Speed Slider */}
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.35 }}
              className="w-full mt-8 p-4"
              style={{ maxWidth: 380, border: `1px solid var(--border-color)`, background: 'var(--bg-surface)' }}
            >
              <div className="flex justify-between mb-2">
                <span className="text-[10px] font-mono tracking-[0.2em] uppercase" style={{ color: 'var(--text-secondary)' }}>GAME SPEED</span>
                <span className="text-[10px] font-mono" style={{ color: P5_RED }}>{gameSpeed.toFixed(1)}×</span>
              </div>
              <input
                type="range" min="0.5" max="2.0" step="0.1"
                value={gameSpeed}
                onChange={e => setGameSpeed(parseFloat(e.target.value))}
              />
            </motion.div>

            {/* Controls Info */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5 }}
              className="mt-8 text-center"
            >
              <p className="text-[10px] font-mono tracking-widest uppercase" style={{ color: 'var(--text-secondary)' }}>
                P1: W/S &nbsp;│&nbsp; P2: ↑/↓ &nbsp;│&nbsp; PAUSE: ESC
              </p>
              <p className="text-[9px] font-mono tracking-widest mt-2" style={{ color: P5_RED }}>
                ★ CURVE THE BALL BY MOVING PADDLE ON HIT ★
              </p>
            </motion.div>
          </motion.div>
        )}

        {/* ═══ GAME OVER ═══ */}
        {mode === 'GAME_OVER' && (
          <motion.div
            key="game_over"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center"
            style={{ background: 'var(--bg-primary)' }}
          >
            {/* Dramatic red stripes */}
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.3, ease: 'easeOut' }}
              className="p5-stripe" style={{ width: '200%', height: 200, top: '25%', left: '-50%', opacity: 0.15 }}
            />
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.3, delay: 0.1 }}
              className="p5-stripe" style={{ width: '200%', height: 80, top: '60%', left: '-30%', opacity: 0.1 }}
            />

            <div className="flex flex-col items-center gap-8 z-10 px-6">
              <motion.div
                initial={{ scale: 3, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', damping: 12, delay: 0.2 }}
                className="relative"
              >
                <h2 className="text-6xl md:text-8xl font-black uppercase tracking-tighter" style={{ transform: 'skewX(-5deg)', color: P5_RED }}>
                  FINISH
                </h2>
              </motion.div>

              <motion.div
                initial={{ y: 40, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.4 }}
                className="text-center p-8"
                style={{ border: `2px solid ${P5_RED}`, minWidth: 280, background: 'var(--bg-surface)' }}
              >
                <span className="text-[10px] font-mono tracking-[0.3em] uppercase block mb-3" style={{ color: 'var(--text-secondary)' }}>
                  WINNER
                </span>
                <span className="text-3xl md:text-4xl font-black uppercase tracking-tight" style={{ color: P5_RED }}>
                  {winner}
                </span>
                <div className="mt-4 text-xl font-mono font-bold" style={{ color: 'var(--text-primary)' }}>
                  {String(scores.left).padStart(2, '0')} — {String(scores.right).padStart(2, '0')}
                </div>
              </motion.div>

              <motion.div
                initial={{ y: 30, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.6 }}
              >
                <button onClick={() => { setMode('MENU'); playSound('menu'); }} className="p5-btn-primary" style={{ minWidth: 280 }}>
                  <span>RETURN TO MENU</span>
                </button>
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ═══ 3D GAME BOARD ═══ */}
      <div className={`w-full flex-1 flex items-center justify-center transition-opacity duration-300 ${mode === 'PLAYING' ? 'opacity-100' : 'opacity-0 pointer-events-none absolute'}`}>
        <div className="board-perspective">
          <div
            className="board-3d relative"
            style={{
              transform: `rotateX(${boardTransform.rx}deg) rotateY(${boardTransform.ry}deg) scale(${boardTransform.scale})`,
              width: canvasSize.width,
              height: canvasSize.height,
            }}
          >
            {/* Board border with red accent */}
            <div className="absolute inset-0" style={{
              border: `2px solid var(--border-color)`,
              boxShadow: `0 0 40px rgba(255,0,0,0.05), inset 0 0 60px rgba(0,0,0,0.1)`,
              background: 'var(--board-bg)',
            }} />

            {/* Red corner accents */}
            <div className="absolute top-0 left-0 w-4 h-4" style={{ borderTop: `2px solid ${P5_RED}`, borderLeft: `2px solid ${P5_RED}` }} />
            <div className="absolute top-0 right-0 w-4 h-4" style={{ borderTop: `2px solid ${P5_RED}`, borderRight: `2px solid ${P5_RED}` }} />
            <div className="absolute bottom-0 left-0 w-4 h-4" style={{ borderBottom: `2px solid ${P5_RED}`, borderLeft: `2px solid ${P5_RED}` }} />
            <div className="absolute bottom-0 right-0 w-4 h-4" style={{ borderBottom: `2px solid ${P5_RED}`, borderRight: `2px solid ${P5_RED}` }} />

            <canvas
              ref={canvasRef}
              width={canvasSize.width}
              height={canvasSize.height}
              className="block relative z-10"
            />
          </div>
        </div>

        {/* Mobile Touch Controls */}
        <div className="md:hidden fixed bottom-0 left-0 right-0 h-36 flex z-30" style={{ background: 'var(--bg-primary)' }}>
          {/* Left Player Controls */}
          <div className="flex-1 flex flex-col border-r" style={{ borderColor: 'var(--border-color)' }}>
            <button
              className="touch-btn flex-1"
              onPointerDown={e => { e.preventDefault(); touchState.current.leftDir = -1; }}
              onPointerUp={e => { e.preventDefault(); touchState.current.leftDir = 0; }}
              onPointerLeave={e => { e.preventDefault(); touchState.current.leftDir = 0; }}
            >▲</button>
            <button
              className="touch-btn flex-1 border-t"
              style={{ borderColor: 'var(--border-color)' }}
              onPointerDown={e => { e.preventDefault(); touchState.current.leftDir = 1; }}
              onPointerUp={e => { e.preventDefault(); touchState.current.leftDir = 0; }}
              onPointerLeave={e => { e.preventDefault(); touchState.current.leftDir = 0; }}
            >▼</button>
          </div>
          
          {/* Pause */}
          <button
            className="w-16 flex items-center justify-center text-xs font-mono tracking-widest"
            style={{ background: 'var(--bg-surface)', borderLeft: `1px solid var(--border-color)`, borderRight: `1px solid var(--border-color)`, color: P5_RED }}
            onClick={() => setIsPaused(p => !p)}
          >▌▌</button>
          
          {/* Right Player Controls (or disabled if AI) */}
          <div className="flex-1 flex flex-col">
            <button
              className="touch-btn flex-1"
              style={{ opacity: isAI ? 0.3 : 1 }}
              disabled={isAI}
              onPointerDown={e => { e.preventDefault(); if (!isAI) touchState.current.rightDir = -1; }}
              onPointerUp={e => { e.preventDefault(); touchState.current.rightDir = 0; }}
              onPointerLeave={e => { e.preventDefault(); touchState.current.rightDir = 0; }}
            >▲</button>
            <button
              className="touch-btn flex-1 border-t"
              style={{ borderColor: 'var(--border-color)', opacity: isAI ? 0.3 : 1 }}
              disabled={isAI}
              onPointerDown={e => { e.preventDefault(); if (!isAI) touchState.current.rightDir = 1; }}
              onPointerUp={e => { e.preventDefault(); touchState.current.rightDir = 0; }}
              onPointerLeave={e => { e.preventDefault(); touchState.current.rightDir = 0; }}
            >▼</button>
          </div>
        </div>
      </div>

      {/* ═══ FOOTER ═══ */}
      <div className="fixed bottom-4 left-4 text-[9px] font-mono tracking-[0.2em] uppercase pointer-events-none z-10" style={{ color: 'var(--text-secondary)' }}>
        CURVE_PHYSICS :: {mode === 'PLAYING' ? 'ACTIVE' : 'STANDBY'}
      </div>
      <div className="fixed bottom-4 right-16 text-[9px] font-mono tracking-[0.2em] uppercase pointer-events-none z-10" style={{ color: P5_RED }}>
        VECTOR // P5
      </div>
    </div>
  );
}
