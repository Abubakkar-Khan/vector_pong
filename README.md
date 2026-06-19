<div align="center">

# 🎭 VECTOR PONG

**A modern reimagination of Pong — inspired by Persona 5's over-dramatic design language.**

`CURVE PHYSICS` · `3D DYNAMIC CAMERA` · `DARK/LIGHT MODE` · `MOBILE READY`

---

![Persona 5 Inspired](https://img.shields.io/badge/Design-Persona_5_Inspired-FF0000?style=for-the-badge)
![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge&logo=typescript)
![Tailwind](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=for-the-badge&logo=tailwindcss)

</div>

---

## ✦ Overview

Vector Pong takes the timeless simplicity of Pong and wraps it in Persona 5's iconic **red-black-white** aesthetic — angular typography, diagonal slash transitions, dramatic screen flashes, and a cinematic 3D camera that dynamically tracks the ball.

It's not just a game. It's a *statement*.

---

## ✦ Features

### 🎨 Persona 5 Design Language
- **Skewed UI** — All buttons, headings, and panels use `skewX(-5deg)` for that signature angular P5 look
- **Red diagonal stripes** — Decorative slash elements behind titles and transitions
- **Checkerboard background** — Subtle P5-inspired pattern across all screens
- **Button hover reveals** — Red fill slides in from the left on hover, mirroring P5's menu system
- **Impact flash** — Brief red screen flash on every paddle hit (anime-style)
- **Dramatic game over** — "FINISH" text slams in at 3× scale with red stripe reveals

### 🌓 Dark & Light Mode
Toggle between two carefully crafted themes with the button in the top-right corner:

| | Dark Mode | Light Mode |
|---|-----------|------------|
| Background | `#0A0A0A` True Black | `#F0F0F0` Warm Grey |
| Surface | `#141414` | `#FFFFFF` |
| Text | `#FAFAFA` | `#0A0A0A` |
| Accent | `#FF0000` P5 Red | `#FF0000` P5 Red |

### 🎥 3D Dynamic Camera
The game board uses **CSS 3D perspective transforms** that track the ball in real-time:
- `rotateY` — Board tilts left/right as the ball moves horizontally
- `rotateX` — Board tilts up/down as the ball moves vertically
- `scale` — Zooms in slightly as ball speed increases
- Smooth `cubic-bezier(0.25, 0, 0.25, 1)` easing for cinematic movement

### 🌀 Curve Ball Physics
- **Move your paddle while hitting the ball** to apply spin
- The ball visibly curves in mid-air with a fading red trail
- Spin decays naturally via friction (`×0.985` per frame)
- Wall bounces reduce spin by 40%
- Ball speed is clamped at 18 units to keep things playable

### 📱 Mobile Support
- Full **touch controls** with ▲/▼ buttons for both players
- Responsive canvas sizing that adapts to any screen
- Center pause button for mobile gameplay

### ⚙️ Game Settings
- **Speed slider** (0.5× to 2.0×) — adjustable from menu and pause screen
- Custom-styled red range slider matching the P5 aesthetic

---

## ✦ Controls

| Action | Keyboard | Mobile |
|--------|----------|--------|
| Player 1 Up | `W` | Left ▲ |
| Player 1 Down | `S` | Left ▼ |
| Player 2 Up | `↑` | Right ▲ |
| Player 2 Down | `↓` | Right ▼ |
| Pause / Resume | `Esc` or `P` | Center ▌▌ |
| Theme Toggle | Click ☀/☾ | Click ☀/☾ |

> **Pro tip:** To curve the ball, hold `W` or `S` as the ball hits your paddle. The faster you move, the more spin you apply.

---

## ✦ Tech Stack

| Technology | Purpose |
|------------|---------|
| **React 19** | UI framework |
| **TypeScript 5.8** | Type safety |
| **Tailwind CSS 4** | Utility-first styling |
| **Framer Motion** | Dramatic P5-style transitions and animations |
| **Vite** | Build tool and dev server |
| **Web Audio API** | Procedural sound effects |
| **CSS 3D Transforms** | Dynamic board perspective (no Three.js needed) |
| **Canvas API** | Game rendering |

---

## ✦ Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (v18 or higher)

### Installation

```bash
# Clone the repository
git clone https://github.com/YOUR_USERNAME/vector-pong.git
cd vector-pong

# Install dependencies
npm install

# Start the development server
npm run dev
```

Open **http://localhost:3000** in your browser.

### Build for Production

```bash
npm run build
```

Output will be in the `dist/` directory.

---

## ✦ Project Structure

```
vector-pong/
├── src/
│   ├── App.tsx          # Main game component (UI, physics, rendering)
│   ├── index.css        # P5 design system (themes, animations, components)
│   ├── main.tsx         # React entry point
│   └── vite-env.d.ts    # Vite type declarations
├── index.html           # HTML shell
├── server.ts            # Express dev server with Vite middleware
├── vite.config.ts       # Vite configuration
├── tsconfig.json        # TypeScript configuration
├── package.json         # Dependencies and scripts
└── .gitignore
```

---

## ✦ Design Philosophy

> *"Take your time."* — Persona 5

This project follows three core principles:

1. **Dramatic Minimalism** — Every element serves a purpose, but presents itself with maximum impact. Skewed angles, bold red accents, and theatrical transitions turn a simple game into an experience.

2. **Physics-Driven Gameplay** — The curve ball mechanic adds genuine skill depth. Reading spin, predicting arcs, and applying counter-spin transforms basic Pong into something strategic.

3. **Universal Accessibility** — Works on desktop and mobile. Light and dark modes. Responsive sizing. Touch controls. No barriers to play.

---

## ✦ License

MIT

---

<div align="center">

**VECTOR PONG** — *Looking cool, Joker.*

</div>
