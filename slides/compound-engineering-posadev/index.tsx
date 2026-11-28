import type { Page, SlideMeta, SlideTransition } from '@open-slide/core';
import { Step, Steps } from '@open-slide/core';
import { type CSSProperties, useRef, useState } from 'react';
import iconFont from './assets/icons.woff2';
import imgDemoPoster from './assets/demo-poster.png';
import imgSpeaker from './assets/speaker.jpg';
import imgQrPresentacion from './assets/qr-presentacion.png';
import imgQrLinkedin from './assets/qr-linkedin.png';
import imgQrX from './assets/qr-x.png';
import imgDemo from './assets/demo.mp4';
import imgBusFactor from './assets/bus-factor.png';

// Ported 1:1 from a Claude Slides artifact (https://claude.ai/artifact/RdJ9kyd2NkG1HREKbnHP9h).
// Markup keeps the artifact's inline styles; BASE_CSS reproduces that runtime's element defaults.

const FONT_HREFS: string[] = [
  'https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap',
  'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@300..700&display=swap',
  'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400..700&display=swap',
  'https://fonts.googleapis.com/css2?family=Jersey+15&display=swap',
];

const BASE_CSS = `
.osa { position: relative; width: 100%; height: 100%; box-sizing: border-box; overflow: hidden; display: flex; flex-direction: column; }
.osa * { box-sizing: border-box; margin: 0; }
.osa div { display: flex; flex-direction: column; }
.osa h1 { font-size: 96px; font-weight: 600; line-height: 1.1; }
.osa h2 { font-size: 64px; font-weight: 600; line-height: 1.15; }
.osa h3 { font-size: 44px; font-weight: 600; line-height: 1.2; }
.osa p, .osa li { font-size: 32px; font-weight: 400; line-height: 1.4; }
.osa ul, .osa ol { padding-left: 1.2em; }
.osa img, .osa svg { display: block; flex-shrink: 0; }
.osa a { color: inherit; text-decoration: none; }
.osa hr { border: 0; }
.osa table { border-collapse: collapse; }
.osa th, .osa td { padding: 0.35em 0.6em; border: 1px solid currentColor; text-align: left; }
.osa [data-osd-step] { position: absolute; inset: 0; pointer-events: none; }
.osa [data-fx] { transition: translate 380ms cubic-bezier(0.2, 0.7, 0.2, 1), scale 380ms cubic-bezier(0.34, 1.56, 0.64, 1); }
.osa [data-osd-step='pending'] > [data-fx='rise'] { translate: 0 48px; }
.osa [data-osd-step='pending'] > [data-fx='pop'] { scale: 0.5; }
@media (prefers-reduced-motion: reduce) { .osa [data-fx] { transition: none; } }
@font-face { font-family: 'mc-anthropicons'; src: url('${iconFont}') format('woff2'); font-display: block; }
`;

if (typeof document !== 'undefined') {
  FONT_HREFS.forEach((href, i) => {
    const id = `osa-font-${i}`;
    if (document.getElementById(id)) return;
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = href;
    document.head.appendChild(link);
  });
  if (!document.getElementById('osa-base')) {
    const style = document.createElement('style');
    style.id = 'osa-base';
    style.textContent = BASE_CSS;
    document.head.appendChild(style);
  }
}

// The artifact's <x-embed>: a small live page in a sandboxed iframe.
const Embed = ({ html, box }: { html: string; box: Record<string, string> }) => (
  <iframe
    title="Embed"
    srcDoc={html}
    sandbox="allow-scripts"
    style={{ position: 'absolute', border: 0, pointerEvents: 'none', colorScheme: 'normal', ...box }}
  />
);

// The artifact's <x-shape>: each kind fills its box; block arrows put the head in the last 40%.
const SHAPES: Record<string, string> = {
  'arrow-right': '0,30 60,30 60,0 100,50 60,100 60,70 0,70',
  'arrow-left': '100,30 40,30 40,0 0,50 40,100 40,70 100,70',
  'arrow-down': '30,0 70,0 70,60 100,60 50,100 0,60 30,60',
  'arrow-up': '30,100 70,100 70,40 100,40 50,0 0,40 30,40',
  diamond: '50,0 100,50 50,100 0,50',
};
const Shape = ({
  kind,
  color,
  width,
  height,
  alignSelf,
}: {
  kind: string;
  color: string;
  width: number;
  height: number;
  alignSelf?: 'center';
}) => {
  if (kind === 'ellipse' || kind === 'rect' || kind === 'rounded' || kind === 'line') {
    const radius = kind === 'ellipse' ? '50%' : kind === 'rounded' ? 16 : 0;
    const h = kind === 'line' ? 2 : height;
    return (
      <span
        style={{
          display: 'block',
          flexShrink: 0,
          width,
          height: h,
          background: color,
          borderRadius: radius,
          alignSelf,
        }}
      />
    );
  }
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
      style={{ alignSelf }}
    >
      <polygon points={SHAPES[kind] ?? SHAPES['arrow-right']} fill={color} />
    </svg>
  );
};

// The artifact's <x-connector>, in its host's coordinates. elbow = across, down, across; hv/vh = one bend.
const Connector = ({
  x1,
  y1,
  x2,
  y2,
  route,
  head,
  color,
  stroke,
  dashed,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  route: string;
  head: string;
  color: string;
  stroke: number;
  dashed: boolean;
}) => {
  const size = stroke * 5;
  const pts: [number, number][] =
    route === 'elbow'
      ? [
          [x1, y1],
          [(x1 + x2) / 2, y1],
          [(x1 + x2) / 2, y2],
          [x2, y2],
        ]
      : route === 'hv'
        ? [
            [x1, y1],
            [x2, y1],
            [x2, y2],
          ]
        : route === 'vh'
          ? [
              [x1, y1],
              [x1, y2],
              [x2, y2],
            ]
          : [
              [x1, y1],
              [x2, y2],
            ];
  const arrow = (tip: [number, number], from: [number, number]) => {
    const len = Math.hypot(tip[0] - from[0], tip[1] - from[1]) || 1;
    const ux = (tip[0] - from[0]) / len;
    const uy = (tip[1] - from[1]) / len;
    const bx = tip[0] - ux * size;
    const by = tip[1] - uy * size;
    const w = size * 0.6;
    return `${tip[0]},${tip[1]} ${bx - uy * w},${by + ux * w} ${bx + uy * w},${by - ux * w}`;
  };
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ');
  const n = pts.length;
  return (
    <svg
      aria-hidden="true"
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: '100%',
        height: '100%',
        overflow: 'visible',
        pointerEvents: 'none',
      }}
    >
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeDasharray={dashed ? `${stroke * 3} ${stroke * 2}` : undefined}
      />
      {head !== 'none' && <polygon points={arrow(pts[n - 1], pts[n - 2])} fill={color} />}
      {head === 'both' && <polygon points={arrow(pts[0], pts[1])} fill={color} />}
    </svg>
  );
};

// The artifact's <x-icon>: one glyph of its icon font, drawn the way its runtime draws it.
const Icon = ({ char, color, size }: { char: string; color: string; size: number }) => (
  <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
    <text
      x="50"
      y="54"
      textAnchor="middle"
      dominantBaseline="central"
      fontFamily="mc-anthropicons"
      fontSize="90"
      textRendering="geometricPrecision"
      fill={color}
    >
      {char}
    </text>
  </svg>
);

// The artifact's click-to-play clip: the still stays up until clicked; a click pauses and resumes.
const Clip = ({ src, poster, label, style }: { src: string; poster: string; label: string; style: CSSProperties }) => {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const toggle = () => {
    const v = video.current;
    if (!v) return;
    if (v.paused) v.play();
    else v.pause();
  };
  return (
    <button
      type="button"
      aria-label={`${playing ? 'Pausar' : 'Reproducir'} video: ${label}`}
      onClick={(e) => {
        e.stopPropagation();
        toggle();
      }}
      style={{
        position: 'relative',
        display: 'block',
        flexShrink: 0,
        padding: 0,
        border: 0,
        background: 'none',
        cursor: 'pointer',
      }}
    >
      <video
        ref={video}
        src={src}
        poster={poster}
        muted
        loop
        playsInline
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        style={{ display: 'block', ...style }}
      />
      {!playing && (
        <svg
          aria-hidden="true"
          width="96"
          height="96"
          viewBox="0 0 96 96"
          style={{ position: 'absolute', left: '50%', top: '50%', translate: '-50% -50%' }}
        >
          <circle cx="48" cy="48" r="48" fill="rgba(0,0,0,0.6)" />
          <polygon points="38,28 70,48 38,68" fill="#fff" />
        </svg>
      )}
    </button>
  );
};

const EASE_OUT = 'cubic-bezier(0, 0, 0.2, 1)';
const EASE_IN = 'cubic-bezier(0.4, 0, 1, 1)';

export const transition: SlideTransition = {
  duration: 240,
  // Held exit + opacity-only enter, so the morphing elements carry all the motion (open-slide morph rules).
  exit: { duration: 240, easing: EASE_IN, keyframes: [{ opacity: 1 }, { opacity: 1 }] },
  enter: { duration: 240, easing: EASE_OUT, keyframes: [{ opacity: 0 }, { opacity: 1 }] },
  morph: { duration: 480, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' },
};

const EMBED_COVER =
  "<!doctype html><html><head><meta charset=\"utf-8\"></head><body style=\"margin:0;overflow:hidden\"><canvas id=\"c\" style=\"display:block;width:100vw;height:100vh\"></canvas><script>const c=document.getElementById('c'),g=c.getContext('2d');let W=1,H=1,D=1;function rs(){D=devicePixelRatio||1;W=innerWidth;H=innerHeight;c.width=W*D;c.height=H*D;}rs();addEventListener('resize',rs);const BW=520,BH=428,CX=300,CY=214,N=520,K=11.5,PX=10,GA=Math.PI*(3-Math.sqrt(5));const T0=performance.now()/1000-0;function f(){const t=performance.now()/1000-T0,s=Math.min(W/BW,H/BH);g.setTransform(D*s,0,0,D*s,D*(W-BW*s)/2,D*(H-BH*s)/2);g.clearRect(-50,-50,BW+100,BH+100);const n=Math.min(N,Math.floor(4*t+0.35*t*t));const rot=t*0.012;for(let i=0;n>i;i++){const r=K*Math.sqrt(i+1),a=i*GA+rot;const x=Math.round((CX+r*Math.cos(a))/PX)*PX,y=Math.round((CY+r*Math.sin(a))/PX)*PX;if(x<0||y<0||x>BW||y>BH)continue;const age=n-i;g.fillStyle=age<8?'#0a0a0a':(i%13===0?'#7a0428':'#fef6e8');const z=PX-2+(i%21===0?4:0);g.fillRect(x-z/2,y-z/2,z,z);}requestAnimationFrame(f);}requestAnimationFrame(f);</script></body></html>";
const EMBED_CLOSE =
  "<!doctype html><html><head><meta charset=\"utf-8\"></head><body style=\"margin:0;overflow:hidden\"><canvas id=\"c\" style=\"display:block;width:100vw;height:100vh\"></canvas><script>const c=document.getElementById('c'),g=c.getContext('2d');let W=1,H=1,D=1;function rs(){D=devicePixelRatio||1;W=innerWidth;H=innerHeight;c.width=W*D;c.height=H*D;}rs();addEventListener('resize',rs);const BW=760,BH=960,CX=380,CY=480,N=700,K=12.5,PX=12,GA=Math.PI*(3-Math.sqrt(5));const T0=performance.now()/1000-60;function f(){const t=performance.now()/1000-T0,s=Math.min(W/BW,H/BH);g.setTransform(D*s,0,0,D*s,D*(W-BW*s)/2,D*(H-BH*s)/2);g.clearRect(-50,-50,BW+100,BH+100);const n=Math.min(N,Math.floor(4*t+0.35*t*t));const rot=t*0.012;for(let i=0;n>i;i++){const r=K*Math.sqrt(i+1),a=i*GA+rot;const x=Math.round((CX+r*Math.cos(a))/PX)*PX,y=Math.round((CY+r*Math.sin(a))/PX)*PX;if(x<0||y<0||x>BW||y>BH)continue;const age=n-i;g.fillStyle=age<8?'#ff0a55':(i%13===0?'#ffa8c5':'#fef6e8');const z=PX-2+(i%21===0?4:0);g.fillRect(x-z/2,y-z/2,z,z);}requestAnimationFrame(f);}requestAnimationFrame(f);</script></body></html>";

const CoverSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#0e5c3a',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '96px 76px 64px 64px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <svg
      aria-label={'Fondo verde con copos y árboles pixelados'}
      width={'1920'}
      height={'1080'}
      viewBox={'0 0 1920 1080'}
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '1080px' }}
      shapeRendering={'crispEdges'}
    >
      <defs>
        <pattern x={'0'} y={'0'} width={'240'} height={'240'} patternUnits={'userSpaceOnUse'}>
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'54'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'165'} y={'130'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'150'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'180'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'160'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'120'} y={'40'} width={'4'} height={'4'} fill={'#0b4f32'} />
          <rect x={'60'} y={'170'} width={'4'} height={'4'} fill={'#0b4f32'} />
          <rect x={'220'} y={'80'} width={'4'} height={'4'} fill={'#5e1a2c'} />
        </pattern>
      </defs>
      <rect width={'1920'} height={'1080'} fill={'#0e5c3a'} />
      <rect width={'1920'} height={'1080'} fill={'url(#pat-cover)'} />
    </svg>
    <div
      style={{
        position: 'relative',
        flex: '1',
        display: 'flex',
        flexDirection: 'column',
        background: '#fef6e8',
        border: '4px solid #0a0a0a',
        boxShadow: '12px 12px 0 #0a0a0a',
      }}
    >
      <div
        style={{
          height: '52px',
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          padding: '0 18px',
          borderBottom: '4px solid #0a0a0a',
          background: 'repeating-linear-gradient(180deg, #fef6e8 0px, #fef6e8 5px, #0a0a0a 5px, #0a0a0a 8px)',
        }}
      >
        <div style={{ width: '30px', height: '30px', background: '#fef6e8', border: '4px solid #0a0a0a' }}></div>
        <div style={{ flex: '1' }}></div>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            fontWeight: '400',
            color: '#0a0a0a',
            background: '#fef6e8',
            padding: '0 22px',
          }}
        >
          {'compound_engineering.conf'}
        </p>
        <div style={{ flex: '1' }}></div>
        <div style={{ width: '30px', height: '30px', background: '#fef6e8', border: '4px solid #0a0a0a' }}></div>
      </div>
      <div style={{ flex: '1', display: 'flex', flexDirection: 'column', padding: '36px 64px', gap: '26px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '20px' }}>
          <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              color: '#0a0a0a',
              fontWeight: '400',
            }}
          >
            {'Sáb 28 Noviembre 2026'}
          </p>
          <div style={{ width: '56px', height: '4px', background: '#0a0a0a' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              color: '#0a0a0a',
              fontWeight: '400',
            }}
          >
            {'Holiday Inn Guadalajara Expo'}
          </p>
          <div style={{ width: '56px', height: '4px', background: '#0a0a0a' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              color: '#0a0a0a',
              fontWeight: '400',
            }}
          >
            {'5:00 PM · 45 min'}
          </p>
        </div>
        <div
          style={{
            height: '440px',
            justifyContent: 'center',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            padding: '52px 56px',
            border: '4px solid #0a0a0a',
            boxShadow: '12px 12px 0 #0a0a0a',
            background: 'repeating-linear-gradient(180deg, #ff0a55 0px, #ff0a55 5px, #f2074f 5px, #f2074f 8px)',
          }}
        >
          <p
            style={{
              fontFamily: "'Press Start 2P', 'Courier New', monospace",
              fontSize: '88px',
              fontWeight: '400',
              lineHeight: '1.2',
              color: '#fef6e8',
              textShadow: '6px 6px 0 #7a0428',
            }}
          >
            {'COMPOUND'}
          </p>
          <p
            style={{
              fontFamily: "'Press Start 2P', 'Courier New', monospace",
              fontSize: '88px',
              fontWeight: '400',
              lineHeight: '1.2',
              color: '#fef6e8',
              textShadow: '6px 6px 0 #7a0428',
            }}
          >
            {'ENGINEERING'}
          </p>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '40px',
              color: '#fef6e8',
              letterSpacing: '12px',
              padding: '20px 0 0 0',
              fontWeight: '400',
            }}
          >
            {'sesiones.compound()'}
          </p>
        </div>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '36px',
            color: '#c20842',
            fontWeight: '400',
          }}
        >
          {'// Más allá del vibe coding: construyendo software que aprende de cada sesión.'}
        </p>
        <div style={{ display: 'flex', flexDirection: 'row', border: '4px solid #0a0a0a', background: '#fef6e8' }}>
          <div
            style={{
              flex: '1',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              padding: '26px 30px',
              borderRight: '4px solid #0a0a0a',
            }}
          >
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '27px',
                color: '#c20842',
                fontWeight: '400',
                letterSpacing: '2px',
              }}
            >
              {'QUIÉN'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '34px',
                color: '#0a0a0a',
                fontWeight: '700',
              }}
            >
              {'Ivan Galaviz'}
            </p>
            <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#0a0a0a' }}>
              {'Senior SWE · Netflix'}
            </p>
          </div>
          <div
            style={{
              flex: '1',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              padding: '26px 30px',
              borderRight: '4px solid #0a0a0a',
            }}
          >
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '27px',
                color: '#c20842',
                fontWeight: '400',
                letterSpacing: '2px',
              }}
            >
              {'DÓNDE'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '34px',
                color: '#0a0a0a',
                fontWeight: '700',
              }}
            >
              {'Posadev 2026'}
            </p>
            <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#0a0a0a' }}>
              {'Guadalajara, Jal.'}
            </p>
          </div>
          <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '8px', padding: '26px 30px' }}>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '27px',
                color: '#c20842',
                fontWeight: '400',
                letterSpacing: '2px',
              }}
            >
              {'FORMATO'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '34px',
                color: '#0a0a0a',
                fontWeight: '700',
              }}
            >
              {'Charla + Q&A'}
            </p>
            <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#0a0a0a' }}>
              {'compound.md · v2'}
            </p>
          </div>
        </div>
      </div>
    </div>
    <Embed html={EMBED_COVER} box={{ left: '1248px', top: '252px', width: '520px', height: '428px' }} />
    <div
      style={{
        position: 'absolute',
        left: '0',
        top: '0',
        width: '1920px',
        height: '52px',
        background: '#fef6e8',
        borderBottom: '4px solid #0a0a0a',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '4px',
        padding: '0 28px',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 24px 0 12px',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Problema'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Idea'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Lo que hicimos'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'A escala'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Cierre'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '0 20px',
        }}
      >
        {'Posadev 2026'}
      </p>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#fef6e8',
          background: '#c20842',
          padding: '2px 14px',
        }}
      >
        {'01 / 35'}
      </p>
    </div>
  </div>
);

const SpeakerSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div style={{ position: 'relative', flex: '1', display: 'flex', flexDirection: 'column', gap: '32px' }}>
      <div
        style={{
          flex: '1',
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          gap: '104px',
          padding: '0 0 0 24px',
        }}
      >
        <div
          style={{
            width: '560px',
            height: '560px',
            border: '3px solid #0a0a0a',
            boxShadow: '16px 16px 0 #ff0a55',
            background: '#f6e9cf',
          }}
        >
          <img
            src={imgSpeaker}
            alt={'Foto de Ivan Galaviz'}
            style={{ width: '552px', height: '552px', objectFit: 'cover' }}
          />
        </div>
        <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '28px' }}>
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
            <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '29px',
                fontWeight: '400',
                letterSpacing: '3px',
                color: '#c20842',
              }}
            >
              {'QUIÉN HABLA'}
            </p>
          </div>
          <h2
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '148px',
              fontWeight: '400',
              lineHeight: '1.08',
              color: '#0a0a0a',
            }}
          >
            {'Ivan'}
            <br />
            {'Galaviz'}
          </h2>
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '28px',
              color: '#fef6e8',
              background: '#0a0a0a',
              padding: '6px 16px',
              alignSelf: 'flex-start',
            }}
          >
            {'Senior Software Engineer · Netflix'}
          </p>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0px',
              background: '#f6e9cf',
              border: '3px solid #0a0a0a',
              boxShadow: '6px 6px 0 #0a0a0a',
              padding: '28px 36px',
              margin: '16px 0 0 0',
            }}
          >
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '38px',
                color: '#0a0a0a',
                lineHeight: '1.3',
                fontStyle: 'italic',
              }}
            >
              {'“Me obsesiona una pregunta: ¿quién mantendrá el código que los agentes generan hoy?”'}
            </p>
          </div>
        </div>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ about_me.vcf'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      ></p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'02 / 35'}
      </p>
    </div>
  </div>
);

const HookSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#0e5c3a',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '0',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <svg
      aria-label={'Fondo verde con copos y árboles pixelados'}
      width={'1920'}
      height={'1080'}
      viewBox={'0 0 1920 1080'}
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '1080px' }}
      shapeRendering={'crispEdges'}
    >
      <defs>
        <pattern x={'0'} y={'0'} width={'240'} height={'240'} patternUnits={'userSpaceOnUse'}>
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'54'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'165'} y={'130'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'150'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'180'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'160'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'120'} y={'40'} width={'4'} height={'4'} fill={'#0b4f32'} />
          <rect x={'60'} y={'170'} width={'4'} height={'4'} fill={'#0b4f32'} />
          <rect x={'220'} y={'80'} width={'4'} height={'4'} fill={'#5e1a2c'} />
        </pattern>
      </defs>
      <rect width={'1920'} height={'1080'} fill={'#0e5c3a'} />
      <rect width={'1920'} height={'1080'} fill={'url(#pat-hook)'} />
    </svg>
    <div
      style={{
        position: 'absolute',
        left: '64px',
        top: '96px',
        width: '1780px',
        height: '470px',
        display: 'flex',
        flexDirection: 'column',
        background: '#0a0a0a',
        border: '4px solid #0a0a0a',
        boxShadow: '12px 12px 0 #0a0a0a',
      }}
    >
      <div
        style={{
          height: '52px',
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          padding: '0 18px',
          borderBottom: '4px solid #0a0a0a',
          background: 'repeating-linear-gradient(180deg, #fef6e8 0px, #fef6e8 5px, #0a0a0a 5px, #0a0a0a 8px)',
        }}
      >
        <div style={{ width: '30px', height: '30px', background: '#fef6e8', border: '4px solid #0a0a0a' }}></div>
        <div style={{ flex: '1' }}></div>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            fontWeight: '400',
            color: '#0a0a0a',
            background: '#fef6e8',
            padding: '0 22px',
          }}
        >
          {'zsh — ~/backend — mayo'}
        </p>
        <div style={{ flex: '1' }}></div>
        <div style={{ width: '30px', height: '30px', background: '#fef6e8', border: '4px solid #0a0a0a' }}></div>
      </div>
      <div style={{ flex: '1', display: 'flex', flexDirection: 'column', padding: '44px 56px', gap: '8px' }}>
        <p
          style={{
            fontFamily: "'JetBrains Mono', 'Courier New', monospace",
            fontSize: '34px',
            color: '#fef6e8',
            lineHeight: '1.5',
          }}
        >
          <span style={{ color: '#ff0a55' }}>{'sesión 1 · día 1'}</span>
          {' los smoke tests truenan por falta de memoria'}
        </p>
        <p
          style={{
            fontFamily: "'JetBrains Mono', 'Courier New', monospace",
            fontSize: '34px',
            color: '#8c8c8c',
            lineHeight: '1.5',
          }}
        >
          {' … parche a medias …'}
        </p>
        <p
          style={{
            fontFamily: "'JetBrains Mono', 'Courier New', monospace",
            fontSize: '34px',
            color: '#fef6e8',
            lineHeight: '1.5',
          }}
        >
          <span style={{ color: '#ff0a55' }}>{'sesión 2'}</span>
          {' otro intento'}
        </p>
        <p
          style={{
            fontFamily: "'JetBrains Mono', 'Courier New', monospace",
            fontSize: '34px',
            color: '#fef6e8',
            lineHeight: '1.5',
          }}
        >
          <span style={{ color: '#ff0a55' }}>{'sesión 3'}</span>
          {' otro intento'}
        </p>
        <p
          style={{
            fontFamily: "'JetBrains Mono', 'Courier New', monospace",
            fontSize: '34px',
            color: '#17e8be',
            lineHeight: '1.5',
          }}
        >
          <span style={{ color: '#ff0a55' }}>{'sesión 4 · día 7'}</span>
          {' yo: “eso ya lo intentamos varias veces”'}
        </p>
      </div>
    </div>
    <Steps>
      <Step duration={380}>
        <div
          data-fx="rise"
          style={{
            position: 'absolute',
            left: '180px',
            top: '640px',
            width: '1560px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            padding: '40px 56px',
            border: '4px solid #0a0a0a',
            boxShadow: '12px 12px 0 #0a0a0a',
            background: 'repeating-linear-gradient(180deg, #ff0a55 0px, #ff0a55 5px, #f2074f 5px, #f2074f 8px)',
          }}
        >
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '90px',
              fontWeight: '400',
              lineHeight: '1.1',
              color: '#fef6e8',
              textShadow: '6px 6px 0 #7a0428',
            }}
          >
            {'Yo ya hacía compound engineering.'}
          </p>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '72px',
              color: '#0a0a0a',
              fontWeight: '400',
              lineHeight: '1.1',
            }}
          >
            {'O eso creía.'}
          </p>
        </div>
      </Step>
    </Steps>
    <div
      style={{
        position: 'absolute',
        left: '0',
        top: '0',
        width: '1920px',
        height: '52px',
        background: '#fef6e8',
        borderBottom: '4px solid #0a0a0a',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '4px',
        padding: '0 28px',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 24px 0 12px',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#fef6e8',
          background: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Problema'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Idea'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Lo que hicimos'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'A escala'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Cierre'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '0 20px',
        }}
      >
        {'Posadev 2026'}
      </p>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#fef6e8',
          background: '#c20842',
          padding: '2px 14px',
        }}
      >
        {'03 / 35'}
      </p>
    </div>
  </div>
);

const DiffSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div style={{ position: 'relative', flex: '1', display: 'flex', flexDirection: 'column', gap: '32px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              fontWeight: '400',
              letterSpacing: '3px',
              color: '#c20842',
            }}
          >
            {'DEUDA DE CONTEXTO'}
          </p>
        </div>
        <h2
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '72px',
            fontWeight: '400',
            lineHeight: '1.08',
            color: '#0a0a0a',
          }}
        >
          {'Lo que el diff no guarda'}
        </h2>
      </div>
      <div style={{ flex: '1', display: 'flex', flexDirection: 'row', gap: '40px', alignItems: 'stretch' }}>
        <div
          style={{
            width: '600px',
            display: 'flex',
            flexDirection: 'column',
            gap: '26px',
            background: '#f6e9cf',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
            padding: '44px 48px',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              color: '#0e5c3a',
              fontWeight: '400',
              letterSpacing: '3px',
            }}
          >
            {'EL DIFF GUARDA'}
          </p>
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '56px',
              color: '#0e5c3a',
              fontWeight: '700',
            }}
          >
            {'+ código'}
          </p>
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '56px',
              color: '#0e5c3a',
              fontWeight: '700',
            }}
          >
            {'+ archivos'}
          </p>
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '56px',
              color: '#0e5c3a',
              fontWeight: '700',
            }}
          >
            {'+ pruebas'}
          </p>
        </div>
        <div
          style={{
            flex: '1',
            display: 'flex',
            flexDirection: 'column',
            gap: '30px',
            background: '#0a0a0a',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #ff0a55',
            padding: '44px 48px',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              color: '#ff0a55',
              fontWeight: '400',
              letterSpacing: '3px',
            }}
          >
            {'LA SESIÓN SE LLEVÓ'}
          </p>
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '40px',
              color: '#fef6e8',
              lineHeight: '1.3',
              textDecoration: 'line-through #ff0a55',
            }}
          >
            {'por qué elegimos una opción y no otra'}
          </p>
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '40px',
              color: '#fef6e8',
              lineHeight: '1.3',
              textDecoration: 'line-through #ff0a55',
            }}
          >
            {'los enfoques que descartamos, y por qué'}
          </p>
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '40px',
              color: '#fef6e8',
              lineHeight: '1.3',
              textDecoration: 'line-through #ff0a55',
            }}
          >
            {'el caso límite que casi rompe producción'}
          </p>
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '40px',
              color: '#fef6e8',
              lineHeight: '1.3',
              textDecoration: 'line-through #ff0a55',
            }}
          >
            {'la convención que el agente adivinó mal tres veces'}
          </p>
        </div>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ sesion.patch'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      >
        {'Problema'}
      </p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#ff0a55' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'04 / 35'}
      </p>
    </div>
  </div>
);

const FirstDaySlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div
      style={{
        position: 'relative',
        flex: '1',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '0',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              fontWeight: '400',
              letterSpacing: '3px',
              color: '#c20842',
            }}
          >
            {'EL MODELO MENTAL'}
          </p>
        </div>
        <h2
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '81px',
            fontWeight: '400',
            lineHeight: '1.08',
            color: '#0a0a0a',
            width: '1500px',
          }}
        >
          {'Cada sesión nueva es el primer día de alguien brillante'}
        </h2>
      </div>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '56px', alignItems: 'flex-end' }}>
        <div style={{ width: '420px', display: 'flex', flexDirection: 'column', gap: '12px', padding: '0 0 70px' }}>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              color: '#c20842',
              fontWeight: '400',
              letterSpacing: '3px',
            }}
          >
            {'SIN MEMORIA'}
          </p>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '49px',
              color: '#0a0a0a',
              lineHeight: '1.15',
              fontWeight: '400',
            }}
          >
            {'Sabe programar. No sabe nada de tu repo.'}
          </p>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', flex: '1' }}>
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'flex-end', padding: '0 0 16px' }}>
            <div
              style={{
                flex: '1',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '16px',
              }}
            >
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '27px',
                  color: '#c20842',
                  fontWeight: '400',
                  letterSpacing: '2px',
                }}
              >
                {'LUN'}
              </p>
              <svg
                aria-label={'Bola de nieve pixelada'}
                width={'96'}
                height={'96'}
                viewBox={'0 0 96 96'}
                style={{ width: '96px', height: '96px' }}
                shapeRendering={'crispEdges'}
              >
                <g>
                  <rect x={'24'} y={'0'} width={'48'} height={'12'} fill={'#24392f'} />
                  <rect x={'12'} y={'12'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'36'} y={'12'} width={'24'} height={'12'} fill={'#93ae9f'} />
                  <rect x={'60'} y={'12'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'0'} y={'24'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'24'} y={'24'} width={'48'} height={'12'} fill={'#93ae9f'} />
                  <rect x={'72'} y={'24'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'0'} y={'36'} width={'12'} height={'12'} fill={'#24392f'} />
                  <rect x={'12'} y={'36'} width={'72'} height={'12'} fill={'#93ae9f'} />
                  <rect x={'84'} y={'36'} width={'12'} height={'12'} fill={'#24392f'} />
                  <rect x={'0'} y={'48'} width={'12'} height={'12'} fill={'#24392f'} />
                  <rect x={'12'} y={'48'} width={'60'} height={'12'} fill={'#93ae9f'} />
                  <rect x={'72'} y={'48'} width={'12'} height={'12'} fill={'#7f9d8d'} />
                  <rect x={'84'} y={'48'} width={'12'} height={'12'} fill={'#24392f'} />
                  <rect x={'0'} y={'60'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'24'} y={'60'} width={'36'} height={'12'} fill={'#93ae9f'} />
                  <rect x={'60'} y={'60'} width={'12'} height={'12'} fill={'#7f9d8d'} />
                  <rect x={'72'} y={'60'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'12'} y={'72'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'36'} y={'72'} width={'12'} height={'12'} fill={'#93ae9f'} />
                  <rect x={'48'} y={'72'} width={'12'} height={'12'} fill={'#7f9d8d'} />
                  <rect x={'60'} y={'72'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'24'} y={'84'} width={'48'} height={'12'} fill={'#24392f'} />
                </g>
              </svg>
            </div>
            <div
              style={{
                flex: '1',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '16px',
              }}
            >
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '27px',
                  color: '#c20842',
                  fontWeight: '400',
                  letterSpacing: '2px',
                }}
              >
                {'MAR'}
              </p>
              <svg
                aria-label={'Bola de nieve pixelada'}
                width={'96'}
                height={'96'}
                viewBox={'0 0 96 96'}
                style={{ width: '96px', height: '96px' }}
                shapeRendering={'crispEdges'}
              >
                <g>
                  <rect x={'24'} y={'0'} width={'48'} height={'12'} fill={'#24392f'} />
                  <rect x={'12'} y={'12'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'36'} y={'12'} width={'24'} height={'12'} fill={'#93ae9f'} />
                  <rect x={'60'} y={'12'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'0'} y={'24'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'24'} y={'24'} width={'48'} height={'12'} fill={'#93ae9f'} />
                  <rect x={'72'} y={'24'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'0'} y={'36'} width={'12'} height={'12'} fill={'#24392f'} />
                  <rect x={'12'} y={'36'} width={'72'} height={'12'} fill={'#93ae9f'} />
                  <rect x={'84'} y={'36'} width={'12'} height={'12'} fill={'#24392f'} />
                  <rect x={'0'} y={'48'} width={'12'} height={'12'} fill={'#24392f'} />
                  <rect x={'12'} y={'48'} width={'60'} height={'12'} fill={'#93ae9f'} />
                  <rect x={'72'} y={'48'} width={'12'} height={'12'} fill={'#7f9d8d'} />
                  <rect x={'84'} y={'48'} width={'12'} height={'12'} fill={'#24392f'} />
                  <rect x={'0'} y={'60'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'24'} y={'60'} width={'36'} height={'12'} fill={'#93ae9f'} />
                  <rect x={'60'} y={'60'} width={'12'} height={'12'} fill={'#7f9d8d'} />
                  <rect x={'72'} y={'60'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'12'} y={'72'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'36'} y={'72'} width={'12'} height={'12'} fill={'#93ae9f'} />
                  <rect x={'48'} y={'72'} width={'12'} height={'12'} fill={'#7f9d8d'} />
                  <rect x={'60'} y={'72'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'24'} y={'84'} width={'48'} height={'12'} fill={'#24392f'} />
                </g>
              </svg>
            </div>
            <div
              style={{
                flex: '1',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '16px',
              }}
            >
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '27px',
                  color: '#c20842',
                  fontWeight: '400',
                  letterSpacing: '2px',
                }}
              >
                {'MIÉ'}
              </p>
              <svg
                aria-label={'Bola de nieve pixelada'}
                width={'96'}
                height={'96'}
                viewBox={'0 0 96 96'}
                style={{ width: '96px', height: '96px' }}
                shapeRendering={'crispEdges'}
              >
                <g>
                  <rect x={'24'} y={'0'} width={'48'} height={'12'} fill={'#24392f'} />
                  <rect x={'12'} y={'12'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'36'} y={'12'} width={'24'} height={'12'} fill={'#93ae9f'} />
                  <rect x={'60'} y={'12'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'0'} y={'24'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'24'} y={'24'} width={'48'} height={'12'} fill={'#93ae9f'} />
                  <rect x={'72'} y={'24'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'0'} y={'36'} width={'12'} height={'12'} fill={'#24392f'} />
                  <rect x={'12'} y={'36'} width={'72'} height={'12'} fill={'#93ae9f'} />
                  <rect x={'84'} y={'36'} width={'12'} height={'12'} fill={'#24392f'} />
                  <rect x={'0'} y={'48'} width={'12'} height={'12'} fill={'#24392f'} />
                  <rect x={'12'} y={'48'} width={'60'} height={'12'} fill={'#93ae9f'} />
                  <rect x={'72'} y={'48'} width={'12'} height={'12'} fill={'#7f9d8d'} />
                  <rect x={'84'} y={'48'} width={'12'} height={'12'} fill={'#24392f'} />
                  <rect x={'0'} y={'60'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'24'} y={'60'} width={'36'} height={'12'} fill={'#93ae9f'} />
                  <rect x={'60'} y={'60'} width={'12'} height={'12'} fill={'#7f9d8d'} />
                  <rect x={'72'} y={'60'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'12'} y={'72'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'36'} y={'72'} width={'12'} height={'12'} fill={'#93ae9f'} />
                  <rect x={'48'} y={'72'} width={'12'} height={'12'} fill={'#7f9d8d'} />
                  <rect x={'60'} y={'72'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'24'} y={'84'} width={'48'} height={'12'} fill={'#24392f'} />
                </g>
              </svg>
            </div>
            <div
              style={{
                flex: '1',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '16px',
              }}
            >
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '27px',
                  color: '#c20842',
                  fontWeight: '400',
                  letterSpacing: '2px',
                }}
              >
                {'JUE'}
              </p>
              <svg
                aria-label={'Bola de nieve pixelada'}
                width={'96'}
                height={'96'}
                viewBox={'0 0 96 96'}
                style={{ width: '96px', height: '96px' }}
                shapeRendering={'crispEdges'}
              >
                <g>
                  <rect x={'24'} y={'0'} width={'48'} height={'12'} fill={'#24392f'} />
                  <rect x={'12'} y={'12'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'36'} y={'12'} width={'24'} height={'12'} fill={'#93ae9f'} />
                  <rect x={'60'} y={'12'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'0'} y={'24'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'24'} y={'24'} width={'48'} height={'12'} fill={'#93ae9f'} />
                  <rect x={'72'} y={'24'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'0'} y={'36'} width={'12'} height={'12'} fill={'#24392f'} />
                  <rect x={'12'} y={'36'} width={'72'} height={'12'} fill={'#93ae9f'} />
                  <rect x={'84'} y={'36'} width={'12'} height={'12'} fill={'#24392f'} />
                  <rect x={'0'} y={'48'} width={'12'} height={'12'} fill={'#24392f'} />
                  <rect x={'12'} y={'48'} width={'60'} height={'12'} fill={'#93ae9f'} />
                  <rect x={'72'} y={'48'} width={'12'} height={'12'} fill={'#7f9d8d'} />
                  <rect x={'84'} y={'48'} width={'12'} height={'12'} fill={'#24392f'} />
                  <rect x={'0'} y={'60'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'24'} y={'60'} width={'36'} height={'12'} fill={'#93ae9f'} />
                  <rect x={'60'} y={'60'} width={'12'} height={'12'} fill={'#7f9d8d'} />
                  <rect x={'72'} y={'60'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'12'} y={'72'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'36'} y={'72'} width={'12'} height={'12'} fill={'#93ae9f'} />
                  <rect x={'48'} y={'72'} width={'12'} height={'12'} fill={'#7f9d8d'} />
                  <rect x={'60'} y={'72'} width={'24'} height={'12'} fill={'#24392f'} />
                  <rect x={'24'} y={'84'} width={'48'} height={'12'} fill={'#24392f'} />
                </g>
              </svg>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'row', borderTop: '4px solid #0a0a0a', padding: '18px 0 0' }}>
            <div style={{ flex: '1' }}>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '34px',
                  color: '#0a0a0a',
                  textAlign: 'center',
                  fontWeight: '400',
                }}
              >
                {'de cero'}
              </p>
            </div>
            <div style={{ flex: '1' }}>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '34px',
                  color: '#0a0a0a',
                  textAlign: 'center',
                  fontWeight: '400',
                }}
              >
                {'de cero'}
              </p>
            </div>
            <div style={{ flex: '1' }}>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '34px',
                  color: '#0a0a0a',
                  textAlign: 'center',
                  fontWeight: '400',
                }}
              >
                {'de cero'}
              </p>
            </div>
            <div style={{ flex: '1' }}>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '34px',
                  color: '#0a0a0a',
                  textAlign: 'center',
                  fontWeight: '400',
                }}
              >
                {'de cero'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ primer_dia.txt'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      >
        {'Problema'}
      </p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#ff0a55' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'05 / 35'}
      </p>
    </div>
  </div>
);

const BusFactorSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div style={{ position: 'relative', flex: '1', display: 'flex', flexDirection: 'column', gap: '32px' }}>
      <div style={{ flex: '1', display: 'flex', flexDirection: 'row', gap: '72px' }}>
        <div
          style={{
            width: '760px',
            display: 'flex',
            background: '#F7F3DD',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
          }}
        >
          <img
            src={imgBusFactor}
            alt={
              'Ilustración del bus factor: una persona atropellada por un autobús y otra que exclama que nadie más sabía la contraseña'
            }
            style={{ width: '752px', height: '690px', objectFit: 'contain' }}
          />
        </div>
        <div style={{ flex: '1', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '36px' }}>
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
            <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '29px',
                fontWeight: '400',
                letterSpacing: '3px',
                color: '#c20842',
              }}
            >
              {'RIESGO'}
            </p>
          </div>
          <h2
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '81px',
              fontWeight: '400',
              lineHeight: '1.08',
              color: '#0a0a0a',
            }}
          >
            {'Tu bus factor ya no es solo una persona.'}
          </h2>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0px',
              background: '#c20842',
              border: '3px solid #0a0a0a',
              boxShadow: '6px 6px 0 #0a0a0a',
              padding: '28px 36px',
            }}
          >
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '45px',
                color: '#fef6e8',
                lineHeight: '1.2',
                fontWeight: '400',
              }}
            >
              {'Es cada sesión que cerraste sin guardar nada.'}
            </p>
          </div>
          <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#0a0a0a' }}>
            {'Ilustración: Sketchplanations'}
          </p>
        </div>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ bus_factor.gif'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      >
        {'Problema'}
      </p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#ff0a55' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'06 / 35'}
      </p>
    </div>
  </div>
);

const MultiplierSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#0e5c3a',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '0',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <svg
      aria-label={'Fondo verde con copos y árboles pixelados'}
      width={'1920'}
      height={'1080'}
      viewBox={'0 0 1920 1080'}
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '1080px' }}
      shapeRendering={'crispEdges'}
    >
      <defs>
        <pattern x={'0'} y={'0'} width={'240'} height={'240'} patternUnits={'userSpaceOnUse'}>
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'54'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'165'} y={'130'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'150'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'180'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'160'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'120'} y={'40'} width={'4'} height={'4'} fill={'#0b4f32'} />
          <rect x={'60'} y={'170'} width={'4'} height={'4'} fill={'#0b4f32'} />
          <rect x={'220'} y={'80'} width={'4'} height={'4'} fill={'#5e1a2c'} />
        </pattern>
      </defs>
      <rect width={'1920'} height={'1080'} fill={'#0e5c3a'} />
      <rect width={'1920'} height={'1080'} fill={'url(#pat-multiplier)'} />
    </svg>
    <div
      style={{
        position: 'absolute',
        left: '120px',
        top: '150px',
        width: '1640px',
        height: '470px',
        display: 'flex',
        flexDirection: 'column',
        gap: '28px',
        padding: '60px 72px',
        border: '4px solid #0a0a0a',
        boxShadow: '12px 12px 0 #0a0a0a',
        background: 'repeating-linear-gradient(180deg, #ff0a55 0px, #ff0a55 5px, #f2074f 5px, #f2074f 8px)',
      }}
    >
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '31px',
          color: '#0a0a0a',
          fontWeight: '400',
          letterSpacing: '4px',
        }}
      >
        {'EL RIESGO SE MULTIPLICA'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '125px',
          fontWeight: '400',
          lineHeight: '1.1',
          color: '#fef6e8',
          textShadow: '6px 6px 0 #7a0428',
        }}
      >
        {'Los agentes te hacen'}
        <br />
        {'más rápido.'}
      </p>
    </div>
    <Steps>
      <Step duration={380}>
        <div
          data-fx="rise"
          style={{
            position: 'absolute',
            left: '240px',
            top: '680px',
            width: '1520px',
            padding: '40px 56px',
            background: '#0a0a0a',
            border: '4px solid #0a0a0a',
            boxShadow: '12px 12px 0 #ff0a55',
          }}
        >
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '90px',
              color: '#fef6e8',
              fontWeight: '400',
              lineHeight: '1.1',
            }}
          >
            {'Sin memoria, también '}
            <span style={{ color: '#ff0a55' }}>{'olvidas'}</span>
            {' más rápido.'}
          </p>
        </div>
      </Step>
    </Steps>
    <div
      style={{
        position: 'absolute',
        left: '0',
        top: '0',
        width: '1920px',
        height: '52px',
        background: '#fef6e8',
        borderBottom: '4px solid #0a0a0a',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '4px',
        padding: '0 28px',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 24px 0 12px',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#fef6e8',
          background: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Problema'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Idea'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Lo que hicimos'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'A escala'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Cierre'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '0 20px',
        }}
      >
        {'Posadev 2026'}
      </p>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#fef6e8',
          background: '#c20842',
          padding: '2px 14px',
        }}
      >
        {'07 / 35'}
      </p>
    </div>
  </div>
);

const DivIdeaSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#0e5c3a',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '96px 76px 64px 64px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <svg
      aria-label={'Fondo verde con copos y árboles pixelados'}
      width={'1920'}
      height={'1080'}
      viewBox={'0 0 1920 1080'}
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '1080px' }}
      shapeRendering={'crispEdges'}
    >
      <defs>
        <pattern x={'0'} y={'0'} width={'240'} height={'240'} patternUnits={'userSpaceOnUse'}>
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'54'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'165'} y={'130'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'150'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'180'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'160'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'120'} y={'40'} width={'4'} height={'4'} fill={'#0b4f32'} />
          <rect x={'60'} y={'170'} width={'4'} height={'4'} fill={'#0b4f32'} />
          <rect x={'220'} y={'80'} width={'4'} height={'4'} fill={'#5e1a2c'} />
        </pattern>
      </defs>
      <rect width={'1920'} height={'1080'} fill={'#0e5c3a'} />
      <rect width={'1920'} height={'1080'} fill={'url(#pat-div-idea)'} />
    </svg>
    <div
      style={{
        position: 'absolute',
        left: '140px',
        top: '300px',
        width: '1180px',
        display: 'flex',
        flexDirection: 'column',
        background: '#fef6e8',
        border: '4px solid #0a0a0a',
        boxShadow: '12px 12px 0 #0a0a0a',
      }}
    >
      <div
        style={{
          height: '52px',
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          padding: '0 18px',
          borderBottom: '4px solid #0a0a0a',
          background: 'repeating-linear-gradient(180deg, #fef6e8 0px, #fef6e8 5px, #0a0a0a 5px, #0a0a0a 8px)',
        }}
      >
        <div style={{ width: '30px', height: '30px', background: '#fef6e8', border: '4px solid #0a0a0a' }}></div>
        <div style={{ flex: '1' }}></div>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            fontWeight: '400',
            color: '#0a0a0a',
            background: '#fef6e8',
            padding: '0 22px',
          }}
        >
          {'Copiando…'}
        </p>
        <div style={{ flex: '1' }}></div>
        <div style={{ width: '30px', height: '30px', background: '#fef6e8', border: '4px solid #0a0a0a' }}></div>
      </div>
      <div style={{ flex: '1', display: 'flex', flexDirection: 'column', padding: '56px 64px', gap: '44px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'flex-start', gap: '48px' }}>
          <p
            style={{
              fontFamily: "'Press Start 2P', 'Courier New', monospace",
              fontSize: '120px',
              color: '#ff0a55',
              lineHeight: '1',
              textShadow: '8px 8px 0 #0a0a0a',
            }}
          >
            {'01'}
          </p>
          <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <h2
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '99px',
                fontWeight: '400',
                lineHeight: '1',
                color: '#0a0a0a',
              }}
            >
              {'La idea'}
            </h2>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '32px',
                color: '#0a0a0a',
                lineHeight: '1.35',
              }}
            >
              {'El interés compuesto, aplicado a la ingeniería.'}
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'row', gap: '10px' }}>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#ff0a55' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#ff0a55' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#ff0a55' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#fef6e8' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#fef6e8' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#fef6e8' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#fef6e8' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#fef6e8' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#fef6e8' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#fef6e8' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#fef6e8' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#fef6e8' }}></div>
        </div>
        <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '26px', color: '#0a0a0a' }}>
          {'Copiando sabiduría al repo… acto 1 de 4'}
        </p>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '1480px',
        top: '130px',
        width: '340px',
        height: '860px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
        <svg
          aria-label={'Carpeta'}
          width={'72'}
          height={'54'}
          viewBox={'0 0 72 54'}
          style={{ width: '72px', height: '54px' }}
          shapeRendering={'crispEdges'}
        >
          <rect x={'6'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
        </svg>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            fontWeight: '400',
            color: '#fef6e8',
            background: '#0a0a0a',
            padding: '2px 12px',
          }}
        >
          {'Problema'}
        </p>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
        <svg
          aria-label={'Carpeta'}
          width={'72'}
          height={'54'}
          viewBox={'0 0 72 54'}
          style={{ width: '72px', height: '54px' }}
          shapeRendering={'crispEdges'}
        >
          <rect x={'6'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'12'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'18'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'24'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'30'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'36'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'42'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'48'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'54'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'60'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'66'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'12'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'18'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'24'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'30'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'36'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'42'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'48'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'54'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'60'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'66'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'12'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'18'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'24'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'30'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'36'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'48'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'54'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'60'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'66'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'12'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'18'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'24'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'36'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'48'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'60'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'66'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'12'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'18'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'24'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'30'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'54'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'60'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'66'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
        </svg>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            fontWeight: '400',
            color: '#0a0a0a',
            background: '#fef6e8',
            padding: '2px 12px',
          }}
        >
          {'Idea'}
        </p>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
        <svg
          aria-label={'Carpeta'}
          width={'72'}
          height={'54'}
          viewBox={'0 0 72 54'}
          style={{ width: '72px', height: '54px' }}
          shapeRendering={'crispEdges'}
        >
          <rect x={'6'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
        </svg>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            fontWeight: '400',
            color: '#fef6e8',
            background: '#0a0a0a',
            padding: '2px 12px',
          }}
        >
          {'Lo que hicimos'}
        </p>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
        <svg
          aria-label={'Carpeta'}
          width={'72'}
          height={'54'}
          viewBox={'0 0 72 54'}
          style={{ width: '72px', height: '54px' }}
          shapeRendering={'crispEdges'}
        >
          <rect x={'6'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
        </svg>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            fontWeight: '400',
            color: '#fef6e8',
            background: '#0a0a0a',
            padding: '2px 12px',
          }}
        >
          {'A escala'}
        </p>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
        <svg
          aria-label={'Carpeta'}
          width={'72'}
          height={'54'}
          viewBox={'0 0 72 54'}
          style={{ width: '72px', height: '54px' }}
          shapeRendering={'crispEdges'}
        >
          <rect x={'6'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
        </svg>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            fontWeight: '400',
            color: '#fef6e8',
            background: '#0a0a0a',
            padding: '2px 12px',
          }}
        >
          {'Cierre'}
        </p>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '0',
        top: '0',
        width: '1920px',
        height: '52px',
        background: '#fef6e8',
        borderBottom: '4px solid #0a0a0a',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '4px',
        padding: '0 28px',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 24px 0 12px',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Problema'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#fef6e8',
          background: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Idea'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Lo que hicimos'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'A escala'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Cierre'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '0 20px',
        }}
      >
        {'Posadev 2026'}
      </p>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#fef6e8',
          background: '#c20842',
          padding: '2px 14px',
        }}
      >
        {'08 / 35'}
      </p>
    </div>
  </div>
);

const QuestionSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#0e5c3a',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '0',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <svg
      aria-label={'Fondo verde con copos y árboles pixelados'}
      width={'1920'}
      height={'1080'}
      viewBox={'0 0 1920 1080'}
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '1080px' }}
      shapeRendering={'crispEdges'}
    >
      <defs>
        <pattern x={'0'} y={'0'} width={'240'} height={'240'} patternUnits={'userSpaceOnUse'}>
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'54'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'165'} y={'130'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'150'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'180'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'160'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'120'} y={'40'} width={'4'} height={'4'} fill={'#0b4f32'} />
          <rect x={'60'} y={'170'} width={'4'} height={'4'} fill={'#0b4f32'} />
          <rect x={'220'} y={'80'} width={'4'} height={'4'} fill={'#5e1a2c'} />
        </pattern>
      </defs>
      <rect width={'1920'} height={'1080'} fill={'#0e5c3a'} />
      <rect width={'1920'} height={'1080'} fill={'url(#pat-question)'} />
    </svg>
    <div
      style={{
        position: 'absolute',
        left: '120px',
        top: '170px',
        width: '1640px',
        height: '780px',
        display: 'flex',
        flexDirection: 'column',
        gap: '0px',
        padding: '80px 88px',
        border: '4px solid #0a0a0a',
        boxShadow: '12px 12px 0 #0a0a0a',
        background: 'repeating-linear-gradient(180deg, #ff0a55 0px, #ff0a55 5px, #f2074f 5px, #f2074f 8px)',
      }}
    >
      <div style={{ flex: '1', display: 'flex', flexDirection: 'row', gap: '56px' }}>
        <div style={{ flex: '1', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '44px' }}>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '31px',
              color: '#0a0a0a',
              letterSpacing: '4px',
            }}
          >
            {'LA PREGUNTA CENTRAL'}
          </p>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '150px',
              fontWeight: '400',
              lineHeight: '1.02',
              color: '#fef6e8',
              textShadow: '6px 6px 0 #7a0428',
            }}
          >
            {'¿Y si cada tarea'}
            <br />
            {'hiciera más fácil'}
            <br />
            {'la siguiente?'}
          </p>
        </div>
        <div
          style={{ width: '440px', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: '24px' }}
        >
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '31px',
              color: '#0a0a0a',
              letterSpacing: '3px',
            }}
          >
            {'ESFUERZO POR TAREA'}
          </p>
          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'flex-end',
              gap: '24px',
              borderBottom: '4px solid #0a0a0a',
              padding: '0 0 0 4px',
            }}
          >
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '14px',
              }}
            >
              <div
                style={{
                  width: '64px',
                  height: '380px',
                  background: '#fef6e8',
                  border: '4px solid #0a0a0a',
                  boxShadow: '6px 6px 0 #7a0428',
                }}
              ></div>
              <p
                style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '20px', color: '#0a0a0a' }}
              >
                {'T1'}
              </p>
            </div>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '14px',
              }}
            >
              <div
                style={{
                  width: '64px',
                  height: '300px',
                  background: '#fef6e8',
                  border: '4px solid #0a0a0a',
                  boxShadow: '6px 6px 0 #7a0428',
                }}
              ></div>
              <p
                style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '20px', color: '#0a0a0a' }}
              >
                {'T2'}
              </p>
            </div>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '14px',
              }}
            >
              <div
                style={{
                  width: '64px',
                  height: '228px',
                  background: '#fef6e8',
                  border: '4px solid #0a0a0a',
                  boxShadow: '6px 6px 0 #7a0428',
                }}
              ></div>
              <p
                style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '20px', color: '#0a0a0a' }}
              >
                {'T3'}
              </p>
            </div>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '14px',
              }}
            >
              <div
                style={{
                  width: '64px',
                  height: '168px',
                  background: '#fef6e8',
                  border: '4px solid #0a0a0a',
                  boxShadow: '6px 6px 0 #7a0428',
                }}
              ></div>
              <p
                style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '20px', color: '#0a0a0a' }}
              >
                {'T4'}
              </p>
            </div>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '14px',
              }}
            >
              <div
                style={{
                  width: '64px',
                  height: '120px',
                  background: '#fef6e8',
                  border: '4px solid #0a0a0a',
                  boxShadow: '6px 6px 0 #7a0428',
                }}
              ></div>
              <p
                style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '20px', color: '#0a0a0a' }}
              >
                {'T5'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '0',
        top: '0',
        width: '1920px',
        height: '52px',
        background: '#fef6e8',
        borderBottom: '4px solid #0a0a0a',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '4px',
        padding: '0 28px',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 24px 0 12px',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Problema'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#fef6e8',
          background: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Idea'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Lo que hicimos'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'A escala'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Cierre'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '0 20px',
        }}
      >
        {'Posadev 2026'}
      </p>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#fef6e8',
          background: '#c20842',
          padding: '2px 14px',
        }}
      >
        {'09 / 35'}
      </p>
    </div>
  </div>
);

const DefinitionSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div style={{ position: 'relative', flex: '1', display: 'flex', flexDirection: 'column', gap: '32px' }}></div>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '120px',
        width: '820px',
        display: 'flex',
        flexDirection: 'column',
        gap: '36px',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
        <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '29px',
            fontWeight: '400',
            letterSpacing: '3px',
            color: '#c20842',
          }}
        >
          {'LA IDEA'}
        </p>
      </div>
      <h2
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '125px',
          fontWeight: '400',
          lineHeight: '1',
          color: '#0a0a0a',
        }}
      >
        {'Compound'}
        <br />
        {'Engineering'}
      </h2>
      <p
        style={{
          fontFamily: "'Space Grotesk', Arial, sans-serif",
          fontSize: '44px',
          color: '#0a0a0a',
          lineHeight: '1.3',
          fontWeight: '500',
        }}
      >
        {'Cada tarea debe hacer '}
        <b style={{ color: '#c20842' }}>{'más fácil'}</b>
        {' la siguiente.'}
      </p>
    </div>
    <svg
      aria-label={'Anillo pixelado del ciclo'}
      width={'660'}
      height={'660'}
      viewBox={'0 0 660 660'}
      style={{ position: 'absolute', left: '1020px', top: '190px', width: '660px', height: '660px' }}
      shapeRendering={'crispEdges'}
    >
      <rect x={'240'} y={'20'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'260'} y={'20'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'300'} y={'20'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'320'} y={'20'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'360'} y={'20'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'380'} y={'20'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'220'} y={'40'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'240'} y={'40'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'400'} y={'40'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'420'} y={'40'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'160'} y={'60'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'460'} y={'60'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'140'} y={'80'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'500'} y={'80'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'120'} y={'100'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'520'} y={'100'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'100'} y={'120'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'80'} y={'140'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'560'} y={'140'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'60'} y={'160'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'580'} y={'160'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'580'} y={'180'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'600'} y={'200'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'40'} y={'220'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'600'} y={'220'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'20'} y={'240'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'40'} y={'240'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'620'} y={'240'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'20'} y={'260'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'620'} y={'260'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'20'} y={'300'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'620'} y={'300'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'20'} y={'320'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'620'} y={'320'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'20'} y={'360'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'620'} y={'360'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'20'} y={'380'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'620'} y={'380'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'40'} y={'400'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'600'} y={'400'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'40'} y={'420'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'600'} y={'440'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'60'} y={'460'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'580'} y={'460'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'580'} y={'480'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'80'} y={'500'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'560'} y={'500'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'100'} y={'520'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'540'} y={'520'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'520'} y={'540'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'140'} y={'560'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'500'} y={'560'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'160'} y={'580'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'180'} y={'580'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'460'} y={'580'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'480'} y={'580'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'200'} y={'600'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'220'} y={'600'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'400'} y={'600'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'440'} y={'600'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'240'} y={'620'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'260'} y={'620'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'300'} y={'620'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'320'} y={'620'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'360'} y={'620'} width={'20'} height={'20'} fill={'#0a0a0a'} />
      <rect x={'380'} y={'620'} width={'20'} height={'20'} fill={'#0a0a0a'} />
    </svg>
    <p
      style={{
        fontFamily: "'Jersey 15', 'Courier New', monospace",
        fontSize: '54px',
        color: '#c20842',
        position: 'absolute',
        left: '1200px',
        top: '472px',
        width: '300px',
        textAlign: 'center',
        fontWeight: '400',
      }}
    >
      {'tu repo'}
    </p>
    <p
      style={{
        fontFamily: "'JetBrains Mono', 'Courier New', monospace",
        fontSize: '26px',
        color: '#0a0a0a',
        position: 'absolute',
        left: '1200px',
        top: '536px',
        width: '300px',
        textAlign: 'center',
      }}
    >
      {'+ inteligente'}
    </p>
    <p
      style={{
        position: 'absolute',
        left: '1220px',
        top: '182px',
        width: '260px',
        fontFamily: "'Jersey 15', 'Courier New', monospace",
        fontSize: '40px',
        fontWeight: '400',
        textAlign: 'center',
        color: '#0a0a0a',
        background: '#fef6e8',
        border: '3px solid #0a0a0a',
        boxShadow: '6px 6px 0 #0a0a0a',
        padding: '14px 10px',
      }}
    >
      {'Planear'}
    </p>
    <p
      style={{
        position: 'absolute',
        left: '1500px',
        top: '482px',
        width: '260px',
        fontFamily: "'Jersey 15', 'Courier New', monospace",
        fontSize: '40px',
        fontWeight: '400',
        textAlign: 'center',
        color: '#0a0a0a',
        background: '#fef6e8',
        border: '3px solid #0a0a0a',
        boxShadow: '6px 6px 0 #0a0a0a',
        padding: '14px 10px',
      }}
    >
      {'Trabajar'}
    </p>
    <p
      style={{
        position: 'absolute',
        left: '1220px',
        top: '782px',
        width: '260px',
        fontFamily: "'Jersey 15', 'Courier New', monospace",
        fontSize: '40px',
        fontWeight: '400',
        textAlign: 'center',
        color: '#0a0a0a',
        background: '#fef6e8',
        border: '3px solid #0a0a0a',
        boxShadow: '6px 6px 0 #0a0a0a',
        padding: '14px 10px',
      }}
    >
      {'Revisar'}
    </p>
    <Steps>
      <Step duration={380}>
        <p
          data-fx="pop"
          style={{
            position: 'absolute',
            left: '940px',
            top: '482px',
            width: '260px',
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '40px',
            fontWeight: '400',
            textAlign: 'center',
            color: '#0a0a0a',
            background: '#ff0a55',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
            padding: '14px 10px',
          }}
        >
          {'Compound'}
        </p>
      </Step>
    </Steps>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ compound.app'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      >
        {'Idea'}
      </p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#ff0a55' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'10 / 35'}
      </p>
    </div>
  </div>
);

const MathSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div
      style={{
        position: 'relative',
        flex: '1',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '0',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              fontWeight: '400',
              letterSpacing: '3px',
              color: '#c20842',
            }}
          >
            {'LA BOLA DE NIEVE'}
          </p>
        </div>
        <h2
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '81px',
            fontWeight: '400',
            lineHeight: '1.08',
            color: '#0a0a0a',
          }}
        >
          {'Cada vuelta del ciclo deja una capa'}
        </h2>
      </div>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '56px', alignItems: 'flex-end' }}>
        <div style={{ width: '420px', display: 'flex', flexDirection: 'column', gap: '12px', padding: '0 0 70px' }}>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              color: '#c20842',
              fontWeight: '400',
              letterSpacing: '3px',
            }}
          >
            {'CON COMPOUND'}
          </p>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '49px',
              color: '#0a0a0a',
              lineHeight: '1.15',
              fontWeight: '400',
            }}
          >
            {'Cada sesión llega sabiendo más.'}
          </p>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', flex: '1' }}>
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'flex-end', padding: '0 0 16px' }}>
            <div
              style={{
                flex: '1',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '16px',
              }}
            >
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '27px',
                  color: '#c20842',
                  fontWeight: '400',
                  letterSpacing: '2px',
                }}
              >
                {'LUN'}
              </p>
              <svg
                aria-label={'Bola de nieve pixelada'}
                width={'72'}
                height={'72'}
                viewBox={'0 0 72 72'}
                style={{ width: '72px', height: '72px' }}
                shapeRendering={'crispEdges'}
              >
                <g>
                  <rect x={'24'} y={'0'} width={'24'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'12'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'24'} y={'12'} width={'24'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'48'} y={'12'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'0'} y={'24'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'24'} width={'48'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'60'} y={'24'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'0'} y={'36'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'36'} width={'36'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'48'} y={'36'} width={'12'} height={'12'} fill={'#d9c7a4'} />
                  <rect x={'60'} y={'36'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'48'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'24'} y={'48'} width={'12'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'36'} y={'48'} width={'12'} height={'12'} fill={'#d9c7a4'} />
                  <rect x={'48'} y={'48'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'24'} y={'60'} width={'24'} height={'12'} fill={'#0a0a0a'} />
                </g>
              </svg>
            </div>
            <div
              style={{
                flex: '1',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '16px',
              }}
            >
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '27px',
                  color: '#c20842',
                  fontWeight: '400',
                  letterSpacing: '2px',
                }}
              >
                {'MAR'}
              </p>
              <svg
                aria-label={'Bola de nieve pixelada'}
                width={'120'}
                height={'120'}
                viewBox={'0 0 120 120'}
                style={{ width: '120px', height: '120px' }}
                shapeRendering={'crispEdges'}
              >
                <g>
                  <rect x={'36'} y={'0'} width={'48'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'24'} y={'12'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'36'} y={'12'} width={'48'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'84'} y={'12'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'24'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'24'} y={'24'} width={'12'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'36'} y={'24'} width={'12'} height={'12'} fill={'#ffffff'} />
                  <rect x={'48'} y={'24'} width={'48'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'96'} y={'24'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'0'} y={'36'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'36'} width={'12'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'24'} y={'36'} width={'12'} height={'12'} fill={'#ffffff'} />
                  <rect x={'36'} y={'36'} width={'72'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'108'} y={'36'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'0'} y={'48'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'48'} width={'84'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'96'} y={'48'} width={'12'} height={'12'} fill={'#d9c7a4'} />
                  <rect x={'108'} y={'48'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'0'} y={'60'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'60'} width={'72'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'84'} y={'60'} width={'24'} height={'12'} fill={'#d9c7a4'} />
                  <rect x={'108'} y={'60'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'0'} y={'72'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'72'} width={'60'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'72'} y={'72'} width={'36'} height={'12'} fill={'#d9c7a4'} />
                  <rect x={'108'} y={'72'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'84'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'24'} y={'84'} width={'36'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'60'} y={'84'} width={'36'} height={'12'} fill={'#d9c7a4'} />
                  <rect x={'96'} y={'84'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'24'} y={'96'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'36'} y={'96'} width={'12'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'48'} y={'96'} width={'36'} height={'12'} fill={'#d9c7a4'} />
                  <rect x={'84'} y={'96'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'36'} y={'108'} width={'48'} height={'12'} fill={'#0a0a0a'} />
                </g>
              </svg>
            </div>
            <div
              style={{
                flex: '1',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '16px',
              }}
            >
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '27px',
                  color: '#c20842',
                  fontWeight: '400',
                  letterSpacing: '2px',
                }}
              >
                {'MIÉ'}
              </p>
              <svg
                aria-label={'Bola de nieve pixelada'}
                width={'180'}
                height={'180'}
                viewBox={'0 0 180 180'}
                style={{ width: '180px', height: '180px' }}
                shapeRendering={'crispEdges'}
              >
                <g>
                  <rect x={'60'} y={'0'} width={'60'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'36'} y={'12'} width={'24'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'60'} y={'12'} width={'60'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'120'} y={'12'} width={'24'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'24'} y={'24'} width={'24'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'48'} y={'24'} width={'36'} height={'12'} fill={'#ffffff'} />
                  <rect x={'84'} y={'24'} width={'48'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'132'} y={'24'} width={'24'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'36'} width={'24'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'36'} y={'36'} width={'36'} height={'12'} fill={'#ffffff'} />
                  <rect x={'72'} y={'36'} width={'72'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'144'} y={'36'} width={'24'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'48'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'24'} y={'48'} width={'36'} height={'12'} fill={'#ffffff'} />
                  <rect x={'60'} y={'48'} width={'96'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'156'} y={'48'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'0'} y={'60'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'60'} width={'12'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'24'} y={'60'} width={'24'} height={'12'} fill={'#ffffff'} />
                  <rect x={'48'} y={'60'} width={'120'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'168'} y={'60'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'0'} y={'72'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'72'} width={'12'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'24'} y={'72'} width={'12'} height={'12'} fill={'#ffffff'} />
                  <rect x={'36'} y={'72'} width={'120'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'156'} y={'72'} width={'12'} height={'12'} fill={'#d9c7a4'} />
                  <rect x={'168'} y={'72'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'0'} y={'84'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'84'} width={'132'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'144'} y={'84'} width={'24'} height={'12'} fill={'#d9c7a4'} />
                  <rect x={'168'} y={'84'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'0'} y={'96'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'96'} width={'120'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'132'} y={'96'} width={'36'} height={'12'} fill={'#d9c7a4'} />
                  <rect x={'168'} y={'96'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'0'} y={'108'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'108'} width={'108'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'120'} y={'108'} width={'48'} height={'12'} fill={'#d9c7a4'} />
                  <rect x={'168'} y={'108'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'120'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'24'} y={'120'} width={'84'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'108'} y={'120'} width={'48'} height={'12'} fill={'#d9c7a4'} />
                  <rect x={'156'} y={'120'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'132'} width={'24'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'36'} y={'132'} width={'60'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'96'} y={'132'} width={'48'} height={'12'} fill={'#d9c7a4'} />
                  <rect x={'144'} y={'132'} width={'24'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'24'} y={'144'} width={'24'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'48'} y={'144'} width={'36'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'84'} y={'144'} width={'48'} height={'12'} fill={'#d9c7a4'} />
                  <rect x={'132'} y={'144'} width={'24'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'36'} y={'156'} width={'24'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'60'} y={'156'} width={'12'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'72'} y={'156'} width={'48'} height={'12'} fill={'#d9c7a4'} />
                  <rect x={'120'} y={'156'} width={'24'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'60'} y={'168'} width={'60'} height={'12'} fill={'#0a0a0a'} />
                </g>
              </svg>
            </div>
            <div
              style={{
                flex: '1',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '16px',
              }}
            >
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '27px',
                  color: '#c20842',
                  fontWeight: '400',
                  letterSpacing: '2px',
                }}
              >
                {'JUE'}
              </p>
              <svg
                aria-label={'Bola de nieve pixelada'}
                width={'252'}
                height={'252'}
                viewBox={'0 0 252 252'}
                style={{ width: '252px', height: '252px' }}
                shapeRendering={'crispEdges'}
              >
                <g>
                  <rect x={'96'} y={'0'} width={'60'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'60'} y={'12'} width={'36'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'96'} y={'12'} width={'60'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'156'} y={'12'} width={'36'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'48'} y={'24'} width={'24'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'72'} y={'24'} width={'60'} height={'12'} fill={'#ffffff'} />
                  <rect x={'132'} y={'24'} width={'48'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'180'} y={'24'} width={'24'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'36'} y={'36'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'48'} y={'36'} width={'12'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'60'} y={'36'} width={'60'} height={'12'} fill={'#ffffff'} />
                  <rect x={'120'} y={'36'} width={'84'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'204'} y={'36'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'24'} y={'48'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'36'} y={'48'} width={'12'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'48'} y={'48'} width={'60'} height={'12'} fill={'#ffffff'} />
                  <rect x={'108'} y={'48'} width={'108'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'216'} y={'48'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'60'} width={'24'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'36'} y={'60'} width={'60'} height={'12'} fill={'#ffffff'} />
                  <rect x={'96'} y={'60'} width={'120'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'216'} y={'60'} width={'24'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'72'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'24'} y={'72'} width={'60'} height={'12'} fill={'#ffffff'} />
                  <rect x={'84'} y={'72'} width={'144'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'228'} y={'72'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'84'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'24'} y={'84'} width={'48'} height={'12'} fill={'#ffffff'} />
                  <rect x={'72'} y={'84'} width={'156'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'228'} y={'84'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'0'} y={'96'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'96'} width={'12'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'24'} y={'96'} width={'36'} height={'12'} fill={'#ffffff'} />
                  <rect x={'60'} y={'96'} width={'156'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'216'} y={'96'} width={'24'} height={'12'} fill={'#d9c7a4'} />
                  <rect x={'240'} y={'96'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'0'} y={'108'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'108'} width={'12'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'24'} y={'108'} width={'24'} height={'12'} fill={'#ffffff'} />
                  <rect x={'48'} y={'108'} width={'156'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'204'} y={'108'} width={'36'} height={'12'} fill={'#d9c7a4'} />
                  <rect x={'240'} y={'108'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'0'} y={'120'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'120'} width={'12'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'24'} y={'120'} width={'12'} height={'12'} fill={'#ffffff'} />
                  <rect x={'36'} y={'120'} width={'156'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'192'} y={'120'} width={'48'} height={'12'} fill={'#d9c7a4'} />
                  <rect x={'240'} y={'120'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'0'} y={'132'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'132'} width={'168'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'180'} y={'132'} width={'60'} height={'12'} fill={'#d9c7a4'} />
                  <rect x={'240'} y={'132'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'0'} y={'144'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'144'} width={'156'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'168'} y={'144'} width={'72'} height={'12'} fill={'#d9c7a4'} />
                  <rect x={'240'} y={'144'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'156'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'24'} y={'156'} width={'132'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'156'} y={'156'} width={'72'} height={'12'} fill={'#d9c7a4'} />
                  <rect x={'228'} y={'156'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'168'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'24'} y={'168'} width={'120'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'144'} y={'168'} width={'84'} height={'12'} fill={'#d9c7a4'} />
                  <rect x={'228'} y={'168'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'12'} y={'180'} width={'24'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'36'} y={'180'} width={'96'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'132'} y={'180'} width={'84'} height={'12'} fill={'#d9c7a4'} />
                  <rect x={'216'} y={'180'} width={'24'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'24'} y={'192'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'36'} y={'192'} width={'84'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'120'} y={'192'} width={'96'} height={'12'} fill={'#d9c7a4'} />
                  <rect x={'216'} y={'192'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'36'} y={'204'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'48'} y={'204'} width={'60'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'108'} y={'204'} width={'96'} height={'12'} fill={'#d9c7a4'} />
                  <rect x={'204'} y={'204'} width={'12'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'48'} y={'216'} width={'24'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'72'} y={'216'} width={'24'} height={'12'} fill={'#fef6e8'} />
                  <rect x={'96'} y={'216'} width={'84'} height={'12'} fill={'#d9c7a4'} />
                  <rect x={'180'} y={'216'} width={'24'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'60'} y={'228'} width={'36'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'96'} y={'228'} width={'60'} height={'12'} fill={'#d9c7a4'} />
                  <rect x={'156'} y={'228'} width={'36'} height={'12'} fill={'#0a0a0a'} />
                  <rect x={'96'} y={'240'} width={'60'} height={'12'} fill={'#0a0a0a'} />
                </g>
              </svg>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'row', borderTop: '4px solid #0a0a0a', padding: '18px 0 0' }}>
            <div style={{ flex: '1' }}>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '34px',
                  color: '#0a0a0a',
                  textAlign: 'center',
                  fontWeight: '400',
                }}
              >
                {'nada todavía'}
              </p>
            </div>
            <div style={{ flex: '1' }}>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '34px',
                  color: '#0a0a0a',
                  textAlign: 'center',
                  fontWeight: '400',
                }}
              >
                {'+ AGENTS.md'}
              </p>
            </div>
            <div style={{ flex: '1' }}>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '34px',
                  color: '#0a0a0a',
                  textAlign: 'center',
                  fontWeight: '400',
                }}
              >
                {'+ skills'}
              </p>
            </div>
            <div style={{ flex: '1' }}>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '34px',
                  color: '#0a0a0a',
                  textAlign: 'center',
                  fontWeight: '400',
                }}
              >
                {'+ tests y ADRs'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ bola_de_nieve.gif'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      >
        {'Idea'}
      </p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#ff0a55' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'11 / 35'}
      </p>
    </div>
  </div>
);

const ClaudeLoopSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div style={{ position: 'relative', flex: '1', display: 'flex', flexDirection: 'column', gap: '32px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              fontWeight: '400',
              letterSpacing: '3px',
              color: '#c20842',
            }}
          >
            {'EL CICLO'}
          </p>
        </div>
        <h2
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '72px',
            fontWeight: '400',
            lineHeight: '1.08',
            color: '#0a0a0a',
          }}
        >
          {'Cuatro fases, con lo que ya tienes'}
        </h2>
      </div>
    </div>
    <Steps>
      <Step duration={380}>
        <div data-fx="rise" style={{ position: 'absolute', left: '128px', top: '300px', width: '380px' }}>
          <div
            style={{
              height: '520px',
              display: 'flex',
              flexDirection: 'column',
              gap: '18px',
              background: '#f6e9cf',
              border: '3px solid #0a0a0a',
              boxShadow: '6px 6px 0 #0a0a0a',
              padding: '30px 30px',
            }}
          >
            <div
              style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
            >
              <p
                style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '28px', color: '#c20842' }}
              >
                {'01'}
              </p>
              <Icon char={'\uf14f'} color={'#0a0a0a'} size={40} />
            </div>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '52px',
                color: '#0a0a0a',
                fontWeight: '400',
              }}
            >
              {'Planear'}
            </p>
            <p
              style={{
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                fontSize: '28px',
                color: '#fef6e8',
                background: '#0a0a0a',
                padding: '6px 16px',
                alignSelf: 'flex-start',
              }}
            >
              {'shift+tab'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '28px',
                color: '#0a0a0a',
                lineHeight: '1.35',
                flex: '1',
              }}
            >
              {'Plan mode: investiga sin tocar nada'}
            </p>
            <div
              style={{
                borderTop: '3px solid #0a0a0a',
                padding: '16px 0 0',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '27px',
                  color: '#0a0a0a',
                  fontWeight: '400',
                  letterSpacing: '2px',
                }}
              >
                {'DEJA'}
              </p>
              <p
                style={{
                  fontFamily: "'Space Grotesk', Arial, sans-serif",
                  fontSize: '30px',
                  color: '#0a0a0a',
                  fontWeight: '700',
                }}
              >
                {'un plan revisable'}
              </p>
            </div>
          </div>
        </div>
      </Step>
    </Steps>
    <Steps>
      <Step duration={380}>
        <div data-fx="rise" style={{ position: 'absolute', left: '556px', top: '300px', width: '380px' }}>
          <div
            style={{
              height: '520px',
              display: 'flex',
              flexDirection: 'column',
              gap: '18px',
              background: '#f6e9cf',
              border: '3px solid #0a0a0a',
              boxShadow: '6px 6px 0 #0a0a0a',
              padding: '30px 30px',
            }}
          >
            <div
              style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
            >
              <p
                style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '28px', color: '#c20842' }}
              >
                {'02'}
              </p>
              <Icon char={'\uf14f'} color={'#0a0a0a'} size={40} />
            </div>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '52px',
                color: '#0a0a0a',
                fontWeight: '400',
              }}
            >
              {'Trabajar'}
            </p>
            <p
              style={{
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                fontSize: '28px',
                color: '#fef6e8',
                background: '#0a0a0a',
                padding: '6px 16px',
                alignSelf: 'flex-start',
              }}
            >
              {'subagentes'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '28px',
                color: '#0a0a0a',
                lineHeight: '1.35',
                flex: '1',
              }}
            >
              {'Ejecuta con contexto aislado'}
            </p>
            <div
              style={{
                borderTop: '3px solid #0a0a0a',
                padding: '16px 0 0',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '27px',
                  color: '#0a0a0a',
                  fontWeight: '400',
                  letterSpacing: '2px',
                }}
              >
                {'DEJA'}
              </p>
              <p
                style={{
                  fontFamily: "'Space Grotesk', Arial, sans-serif",
                  fontSize: '30px',
                  color: '#0a0a0a',
                  fontWeight: '700',
                }}
              >
                {'código y pruebas'}
              </p>
            </div>
          </div>
        </div>
        <div data-fx="rise" style={{ position: 'absolute', left: '514px', top: '551px', width: '36px' }}>
          <Shape kind={'arrow-right'} color={'#0a0a0a'} width={36} height={18} />
        </div>
      </Step>
    </Steps>
    <Steps>
      <Step duration={380}>
        <div data-fx="rise" style={{ position: 'absolute', left: '984px', top: '300px', width: '380px' }}>
          <div
            style={{
              height: '520px',
              display: 'flex',
              flexDirection: 'column',
              gap: '18px',
              background: '#f6e9cf',
              border: '3px solid #0a0a0a',
              boxShadow: '6px 6px 0 #0a0a0a',
              padding: '30px 30px',
            }}
          >
            <div
              style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
            >
              <p
                style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '28px', color: '#c20842' }}
              >
                {'03'}
              </p>
              <Icon char={'\uf184'} color={'#0a0a0a'} size={40} />
            </div>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '52px',
                color: '#0a0a0a',
                fontWeight: '400',
              }}
            >
              {'Revisar'}
            </p>
            <p
              style={{
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                fontSize: '28px',
                color: '#fef6e8',
                background: '#0a0a0a',
                padding: '6px 16px',
                alignSelf: 'flex-start',
              }}
            >
              {'/code-review'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '28px',
                color: '#0a0a0a',
                lineHeight: '1.35',
                flex: '1',
              }}
            >
              {'Escepticismo antes del PR'}
            </p>
            <div
              style={{
                borderTop: '3px solid #0a0a0a',
                padding: '16px 0 0',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '27px',
                  color: '#0a0a0a',
                  fontWeight: '400',
                  letterSpacing: '2px',
                }}
              >
                {'DEJA'}
              </p>
              <p
                style={{
                  fontFamily: "'Space Grotesk', Arial, sans-serif",
                  fontSize: '30px',
                  color: '#0a0a0a',
                  fontWeight: '700',
                }}
              >
                {'hallazgos resueltos'}
              </p>
            </div>
          </div>
        </div>
        <div data-fx="rise" style={{ position: 'absolute', left: '942px', top: '551px', width: '36px' }}>
          <Shape kind={'arrow-right'} color={'#0a0a0a'} width={36} height={18} />
        </div>
      </Step>
    </Steps>
    <Steps>
      <Step duration={380}>
        <div data-fx="rise" style={{ position: 'absolute', left: '1412px', top: '300px', width: '380px' }}>
          <div
            style={{
              height: '520px',
              display: 'flex',
              flexDirection: 'column',
              gap: '18px',
              background: '#ff0a55',
              border: '3px solid #0a0a0a',
              boxShadow: '6px 6px 0 #0a0a0a',
              padding: '30px 30px',
            }}
          >
            <div
              style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
            >
              <p
                style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '28px', color: '#0a0a0a' }}
              >
                {'04'}
              </p>
              <Icon char={'\uf199'} color={'#0a0a0a'} size={40} />
            </div>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '52px',
                color: '#0a0a0a',
                fontWeight: '400',
              }}
            >
              {'Compound'}
            </p>
            <p
              style={{
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                fontSize: '28px',
                color: '#fef6e8',
                background: '#0a0a0a',
                padding: '6px 16px',
                alignSelf: 'flex-start',
              }}
            >
              {'CLAUDE.md'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '28px',
                color: '#0a0a0a',
                lineHeight: '1.35',
                flex: '1',
              }}
            >
              {'Guarda lo aprendido'}
            </p>
            <div
              style={{
                borderTop: '3px solid #0a0a0a',
                padding: '16px 0 0',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '27px',
                  color: '#0a0a0a',
                  fontWeight: '400',
                  letterSpacing: '2px',
                }}
              >
                {'DEJA'}
              </p>
              <p
                style={{
                  fontFamily: "'Space Grotesk', Arial, sans-serif",
                  fontSize: '30px',
                  color: '#0a0a0a',
                  fontWeight: '700',
                }}
              >
                {'memoria para la próxima'}
              </p>
            </div>
          </div>
        </div>
        <div data-fx="rise" style={{ position: 'absolute', left: '1370px', top: '551px', width: '36px' }}>
          <Shape kind={'arrow-right'} color={'#0a0a0a'} width={36} height={18} />
        </div>
      </Step>
    </Steps>
    <div style={{ position: 'absolute', left: '128px', top: '860px', width: '1664px' }}>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '26px', color: '#0a0a0a' }}>
        {'Mismo ciclo en Codex (AGENTS.md), Cursor (rules) y Devin (knowledge)'}
      </p>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ ciclo.app'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      >
        {'Idea'}
      </p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#ff0a55' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'12 / 35'}
      </p>
    </div>
  </div>
);

const CompoundSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div style={{ position: 'relative', flex: '1', display: 'flex', flexDirection: 'column', gap: '28px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              fontWeight: '400',
              letterSpacing: '3px',
              color: '#c20842',
            }}
          >
            {'04 · COMPOUND'}
          </p>
        </div>
        <h2
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '72px',
            fontWeight: '400',
            lineHeight: '1.08',
            color: '#0a0a0a',
          }}
        >
          {'Cada lección se vuelve un artefacto'}
        </h2>
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '64px 470px 380px 260px 1fr',
          borderLeft: '3px solid #0a0a0a',
          borderTop: '3px solid #0a0a0a',
        }}
      >
        <div
          style={{
            background: '#8c8c8c',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '30px',
              fontWeight: '400',
              color: '#0a0a0a',
              textAlign: 'left',
            }}
          ></p>
        </div>
        <div
          style={{
            background: '#dcdcdc',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '27px',
              fontWeight: '400',
              color: '#0a0a0a',
              textAlign: 'center',
            }}
          >
            {'A'}
          </p>
        </div>
        <div
          style={{
            background: '#dcdcdc',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '27px',
              fontWeight: '400',
              color: '#0a0a0a',
              textAlign: 'center',
            }}
          >
            {'B'}
          </p>
        </div>
        <div
          style={{
            background: '#dcdcdc',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '27px',
              fontWeight: '400',
              color: '#0a0a0a',
              textAlign: 'center',
            }}
          >
            {'C'}
          </p>
        </div>
        <div
          style={{
            background: '#dcdcdc',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '27px',
              fontWeight: '400',
              color: '#0a0a0a',
              textAlign: 'center',
            }}
          >
            {'D'}
          </p>
        </div>
        <div
          style={{
            background: '#dcdcdc',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '27px',
              fontWeight: '400',
              color: '#0a0a0a',
              textAlign: 'center',
            }}
          >
            {'1'}
          </p>
        </div>
        <div
          style={{
            background: '#0a0a0a',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '27px',
              fontWeight: '400',
              color: '#fef6e8',
              textAlign: 'left',
            }}
          >
            {'LO QUE APRENDISTE'}
          </p>
        </div>
        <div
          style={{
            background: '#0a0a0a',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '27px',
              fontWeight: '400',
              color: '#fef6e8',
              textAlign: 'left',
            }}
          >
            {'SE VUELVE'}
          </p>
        </div>
        <div
          style={{
            background: '#0a0a0a',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '27px',
              fontWeight: '400',
              color: '#fef6e8',
              textAlign: 'left',
            }}
          >
            {'ACTÚA'}
          </p>
        </div>
        <div
          style={{
            background: '#0a0a0a',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '27px',
              fontWeight: '400',
              color: '#fef6e8',
              textAlign: 'left',
            }}
          >
            {'VIVE EN'}
          </p>
        </div>
        <div
          style={{
            background: '#dcdcdc',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '27px',
              fontWeight: '400',
              color: '#0a0a0a',
              textAlign: 'center',
            }}
          >
            {'2'}
          </p>
        </div>
        <div
          style={{
            background: '#f6e9cf',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '30px',
              fontWeight: '400',
              color: '#0a0a0a',
              textAlign: 'left',
            }}
          >
            {'Un bug que regresa'}
          </p>
        </div>
        <div
          style={{
            background: '#f6e9cf',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '40px',
              fontWeight: '400',
              color: '#c20842',
              textAlign: 'left',
            }}
          >
            {'Un test de regresión'}
          </p>
        </div>
        <div
          style={{
            background: '#f6e9cf',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '24px',
              fontWeight: '400',
              color: '#0a0a0a',
              textAlign: 'left',
            }}
          >
            {'en cada cambio'}
          </p>
        </div>
        <div
          style={{
            background: '#f6e9cf',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '26px',
              fontWeight: '700',
              color: '#0a0a0a',
              textAlign: 'left',
            }}
          >
            {'tests/'}
          </p>
        </div>
        <div
          style={{
            background: '#dcdcdc',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '27px',
              fontWeight: '400',
              color: '#0a0a0a',
              textAlign: 'center',
            }}
          >
            {'3'}
          </p>
        </div>
        <div
          style={{
            background: '#f6e9cf',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '30px',
              fontWeight: '400',
              color: '#0a0a0a',
              textAlign: 'left',
            }}
          >
            {'Un hallazgo de revisión'}
          </p>
        </div>
        <div
          style={{
            background: '#f6e9cf',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '40px',
              fontWeight: '400',
              color: '#c20842',
              textAlign: 'left',
            }}
          >
            {'Una regla'}
          </p>
        </div>
        <div
          style={{
            background: '#f6e9cf',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '24px',
              fontWeight: '400',
              color: '#0a0a0a',
              textAlign: 'left',
            }}
          >
            {'siempre'}
          </p>
        </div>
        <div
          style={{
            background: '#f6e9cf',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '26px',
              fontWeight: '700',
              color: '#0a0a0a',
              textAlign: 'left',
            }}
          >
            {'CLAUDE.md'}
          </p>
        </div>
        <div
          style={{
            background: '#dcdcdc',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '27px',
              fontWeight: '400',
              color: '#0a0a0a',
              textAlign: 'center',
            }}
          >
            {'4'}
          </p>
        </div>
        <div
          style={{
            background: '#f6e9cf',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '30px',
              fontWeight: '400',
              color: '#0a0a0a',
              textAlign: 'left',
            }}
          >
            {'Un procedimiento que repites'}
          </p>
        </div>
        <div
          style={{
            background: '#f6e9cf',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '40px',
              fontWeight: '400',
              color: '#c20842',
              textAlign: 'left',
            }}
          >
            {'Una skill'}
          </p>
        </div>
        <div
          style={{
            background: '#f6e9cf',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '24px',
              fontWeight: '400',
              color: '#0a0a0a',
              textAlign: 'left',
            }}
          >
            {'bajo demanda'}
          </p>
        </div>
        <div
          style={{
            background: '#f6e9cf',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '26px',
              fontWeight: '700',
              color: '#0a0a0a',
              textAlign: 'left',
            }}
          >
            {'.claude/skills/'}
          </p>
        </div>
        <div
          style={{
            background: '#dcdcdc',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '27px',
              fontWeight: '400',
              color: '#0a0a0a',
              textAlign: 'center',
            }}
          >
            {'5'}
          </p>
        </div>
        <div
          style={{
            background: '#f6e9cf',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '30px',
              fontWeight: '400',
              color: '#0a0a0a',
              textAlign: 'left',
            }}
          >
            {'Una regla que no puede fallar'}
          </p>
        </div>
        <div
          style={{
            background: '#f6e9cf',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '40px',
              fontWeight: '400',
              color: '#c20842',
              textAlign: 'left',
            }}
          >
            {'Un hook'}
          </p>
        </div>
        <div
          style={{
            background: '#f6e9cf',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '24px',
              fontWeight: '400',
              color: '#0a0a0a',
              textAlign: 'left',
            }}
          >
            {'en cada evento'}
          </p>
        </div>
        <div
          style={{
            background: '#f6e9cf',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '26px',
              fontWeight: '700',
              color: '#0a0a0a',
              textAlign: 'left',
            }}
          >
            {'settings.json'}
          </p>
        </div>
        <div
          style={{
            background: '#dcdcdc',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '27px',
              fontWeight: '400',
              color: '#0a0a0a',
              textAlign: 'center',
            }}
          >
            {'6'}
          </p>
        </div>
        <div
          style={{
            background: '#f6e9cf',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '30px',
              fontWeight: '400',
              color: '#0a0a0a',
              textAlign: 'left',
            }}
          >
            {'Una decisión costosa'}
          </p>
        </div>
        <div
          style={{
            background: '#f6e9cf',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '40px',
              fontWeight: '400',
              color: '#c20842',
              textAlign: 'left',
            }}
          >
            {'Un ADR'}
          </p>
        </div>
        <div
          style={{
            background: '#f6e9cf',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '24px',
              fontWeight: '400',
              color: '#0a0a0a',
              textAlign: 'left',
            }}
          >
            {'al decidir'}
          </p>
        </div>
        <div
          style={{
            background: '#f6e9cf',
            borderRight: '3px solid #0a0a0a',
            borderBottom: '3px solid #0a0a0a',
            padding: '12px 20px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '26px',
              fontWeight: '700',
              color: '#0a0a0a',
              textAlign: 'left',
            }}
          >
            {'docs/adr/'}
          </p>
        </div>
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          gap: '28px',
          background: '#0a0a0a',
          padding: '18px 32px',
        }}
      >
        <p style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '26px', color: '#ff0a55' }}>
          {'OJO'}
        </p>
        <p style={{ fontFamily: "'Space Grotesk', Arial, sans-serif", fontSize: '30px', color: '#fef6e8' }}>
          {'Si cada sesión agrega algo, la memoria también crece. Lo resolvemos en «A escala».'}
        </p>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ artefactos.xls'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      >
        {'Idea'}
      </p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#ff0a55' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'13 / 35'}
      </p>
    </div>
  </div>
);

const AdrTemplateSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div style={{ position: 'relative', flex: '1', display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              fontWeight: '400',
              letterSpacing: '3px',
              color: '#c20842',
            }}
          >
            {'TEMPLATE · LLÉVATELO'}
          </p>
        </div>
        <h2
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '63px',
            fontWeight: '400',
            lineHeight: '1.08',
            color: '#0a0a0a',
          }}
        >
          {'Qué es un ADR y qué poner en él'}
        </h2>
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          gap: '28px',
          background: '#f6e9cf',
          border: '3px solid #0a0a0a',
          borderLeft: '12px solid #ff0a55',
          padding: '12px 28px',
        }}
      >
        <div style={{ width: '430px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '45px',
              color: '#0a0a0a',
              fontWeight: '400',
              lineHeight: '1',
            }}
          >
            {'ADR'}
          </p>
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '24px',
              color: '#c20842',
              lineHeight: '1.2',
            }}
          >
            {'Architecture Decision Record'}
          </p>
        </div>
        <p
          style={{
            fontFamily: "'Space Grotesk', Arial, sans-serif",
            fontSize: '28px',
            color: '#0a0a0a',
            flex: '1',
            lineHeight: '1.35',
          }}
        >
          {'Un archivo corto en el repo que registra '}
          <b>{'una'}</b>
          {
            ' decisión importante: su contexto, las opciones y sus consecuencias. No se edita: si la decisión cambia, un ADR nuevo lo reemplaza.'
          }
        </p>
      </div>
      <div style={{ flex: '1', display: 'flex', flexDirection: 'row', gap: '56px', alignItems: 'flex-start' }}>
        <div
          style={{
            width: '900px',
            display: 'flex',
            flexDirection: 'column',
            background: '#0a0a0a',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
          }}
        >
          <div
            style={{
              height: '44px',
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: '8px',
              padding: '0 18px',
              background: '#2a2a2a',
            }}
          >
            <p
              style={{
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                fontSize: '24px',
                color: '#fef6e8',
                flex: '1',
              }}
            >
              {'docs/adr/template.md'}
            </p>
            <div style={{ width: '12px', height: '12px', background: '#ff0a55' }}></div>
            <div style={{ width: '12px', height: '12px', background: '#f6e9cf' }}></div>
            <div style={{ width: '12px', height: '12px', background: '#8c8c8c' }}></div>
          </div>
          <div style={{ flex: '1', display: 'flex', flexDirection: 'column', padding: '18px 28px', gap: '0px' }}>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '20px' }}>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#8c8c8c',
                  width: '40px',
                  textAlign: 'right',
                  lineHeight: '1.25',
                }}
              >
                {' 1'}
              </p>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#8c8c8c',
                  flex: '1',
                  lineHeight: '1.25',
                }}
              >
                {'---'}
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '20px' }}>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#8c8c8c',
                  width: '40px',
                  textAlign: 'right',
                  lineHeight: '1.25',
                }}
              >
                {' 2'}
              </p>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#fef6e8',
                  flex: '1',
                  lineHeight: '1.25',
                }}
              >
                <span style={{ color: '#17e8be' }}>{'status:'}</span>
                {' proposed '}
                <span style={{ color: '#8c8c8c' }}>{'# → accepted → superseded'}</span>
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '20px' }}>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#8c8c8c',
                  width: '40px',
                  textAlign: 'right',
                  lineHeight: '1.25',
                }}
              >
                {' 3'}
              </p>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#fef6e8',
                  flex: '1',
                  lineHeight: '1.25',
                }}
              >
                <span style={{ color: '#17e8be' }}>{'date:'}</span>
                {' 2026-11-28'}
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '20px' }}>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#8c8c8c',
                  width: '40px',
                  textAlign: 'right',
                  lineHeight: '1.25',
                }}
              >
                {' 4'}
              </p>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#fef6e8',
                  flex: '1',
                  lineHeight: '1.25',
                }}
              >
                <span style={{ color: '#17e8be' }}>{'summary:'}</span>
                {' una línea para el índice'}
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '20px' }}>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#8c8c8c',
                  width: '40px',
                  textAlign: 'right',
                  lineHeight: '1.25',
                }}
              >
                {' 5'}
              </p>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#fef6e8',
                  flex: '1',
                  lineHeight: '1.25',
                }}
              >
                <span style={{ color: '#17e8be' }}>{'scope:'}</span>
                {' services/api/rate-limit'}
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '20px' }}>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#8c8c8c',
                  width: '40px',
                  textAlign: 'right',
                  lineHeight: '1.25',
                }}
              >
                {' 6'}
              </p>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#fef6e8',
                  flex: '1',
                  lineHeight: '1.25',
                }}
              >
                <span style={{ color: '#17e8be' }}>{'proposed-by:'}</span>
                {' agent:claude-code'}
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '20px' }}>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#8c8c8c',
                  width: '40px',
                  textAlign: 'right',
                  lineHeight: '1.25',
                }}
              >
                {' 7'}
              </p>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#fef6e8',
                  flex: '1',
                  lineHeight: '1.25',
                }}
              >
                <span style={{ color: '#17e8be' }}>{'decided-by:'}</span>
                {' @ivan'}
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '20px' }}>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#8c8c8c',
                  width: '40px',
                  textAlign: 'right',
                  lineHeight: '1.25',
                }}
              >
                {' 8'}
              </p>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#fef6e8',
                  flex: '1',
                  lineHeight: '1.25',
                }}
              >
                <span style={{ color: '#17e8be' }}>{'review-by:'}</span>
                {' 2027-05-28'}
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '20px' }}>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#8c8c8c',
                  width: '40px',
                  textAlign: 'right',
                  lineHeight: '1.25',
                }}
              >
                {' 9'}
              </p>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#fef6e8',
                  flex: '1',
                  lineHeight: '1.25',
                }}
              >
                <span style={{ color: '#17e8be' }}>{'supersedes:'}</span>
                {' —'}
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '20px' }}>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#8c8c8c',
                  width: '40px',
                  textAlign: 'right',
                  lineHeight: '1.25',
                }}
              >
                {'10'}
              </p>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#8c8c8c',
                  flex: '1',
                  lineHeight: '1.25',
                }}
              >
                {'---'}
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '20px' }}>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#8c8c8c',
                  width: '40px',
                  textAlign: 'right',
                  lineHeight: '1.25',
                }}
              >
                {'11'}
              </p>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#fef6e8',
                  flex: '1',
                  lineHeight: '1.25',
                }}
              >
                <span style={{ color: '#ff0a55' }}>{'# Título: la decisión, no el problema'}</span>
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '20px' }}>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#8c8c8c',
                  width: '40px',
                  textAlign: 'right',
                  lineHeight: '1.25',
                }}
              >
                {'12'}
              </p>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#fef6e8',
                  flex: '1',
                  lineHeight: '1.25',
                }}
              >
                <span style={{ color: '#ff0a55' }}>{'## Contexto y problema'}</span>
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '20px' }}>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#8c8c8c',
                  width: '40px',
                  textAlign: 'right',
                  lineHeight: '1.25',
                }}
              >
                {'13'}
              </p>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#fef6e8',
                  flex: '1',
                  lineHeight: '1.25',
                }}
              >
                <span style={{ color: '#ff0a55' }}>{'## Opciones consideradas'}</span>
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '20px' }}>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#8c8c8c',
                  width: '40px',
                  textAlign: 'right',
                  lineHeight: '1.25',
                }}
              >
                {'14'}
              </p>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#fef6e8',
                  flex: '1',
                  lineHeight: '1.25',
                }}
              >
                <span style={{ color: '#ff0a55' }}>{'## Decisión'}</span>
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '20px' }}>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#8c8c8c',
                  width: '40px',
                  textAlign: 'right',
                  lineHeight: '1.25',
                }}
              >
                {'15'}
              </p>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#fef6e8',
                  flex: '1',
                  lineHeight: '1.25',
                }}
              >
                <span style={{ color: '#ff0a55' }}>{'## Consecuencias'}</span>{' '}
                <span style={{ color: '#8c8c8c' }}>{'# + y −'}</span>
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '20px' }}>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#8c8c8c',
                  width: '40px',
                  textAlign: 'right',
                  lineHeight: '1.25',
                }}
              >
                {'16'}
              </p>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#fef6e8',
                  flex: '1',
                  lineHeight: '1.25',
                }}
              >
                <span style={{ color: '#ff0a55' }}>{'## Confirmación'}</span>{' '}
                <span style={{ color: '#8c8c8c' }}>{'# cómo se verifica'}</span>
              </p>
            </div>
          </div>
        </div>
        <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '22px' }}>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              borderLeft: '8px solid #ff0a55',
              padding: '4px 0 4px 20px',
            }}
          >
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '34px',
                color: '#0a0a0a',
                fontWeight: '400',
              }}
            >
              {'Frontmatter'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '26px',
                color: '#0a0a0a',
                lineHeight: '1.3',
              }}
            >
              {'Lo que un agente necesita para filtrar sin abrir el archivo.'}
            </p>
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              borderLeft: '8px solid #ff0a55',
              padding: '4px 0 4px 20px',
            }}
          >
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '34px',
                color: '#0a0a0a',
                fontWeight: '400',
              }}
            >
              {'Contexto'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '26px',
                color: '#0a0a0a',
                lineHeight: '1.3',
              }}
            >
              {'Las fuerzas y restricciones. Todavía no la solución.'}
            </p>
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              borderLeft: '8px solid #ff0a55',
              padding: '4px 0 4px 20px',
            }}
          >
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '34px',
                color: '#0a0a0a',
                fontWeight: '400',
              }}
            >
              {'Opciones'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '26px',
                color: '#0a0a0a',
                lineHeight: '1.3',
              }}
            >
              {'Mínimo dos, cada una con su porqué no.'}
            </p>
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              borderLeft: '8px solid #ff0a55',
              padding: '4px 0 4px 20px',
            }}
          >
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '34px',
                color: '#0a0a0a',
                fontWeight: '400',
              }}
            >
              {'Decisión'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '26px',
                color: '#0a0a0a',
                lineHeight: '1.3',
              }}
            >
              {'Una frase en voz activa: “Usamos X porque Y”.'}
            </p>
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              borderLeft: '8px solid #ff0a55',
              padding: '4px 0 4px 20px',
            }}
          >
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '34px',
                color: '#0a0a0a',
                fontWeight: '400',
              }}
            >
              {'Confirmación'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '26px',
                color: '#0a0a0a',
                lineHeight: '1.3',
              }}
            >
              {'El test, lint o check que la hace cumplir.'}
            </p>
          </div>
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '24px',
              color: '#c20842',
              fontWeight: '700',
            }}
          >
            {'Base: MADR 4 + campos para la era de agentes'}
          </p>
        </div>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ adr-template.md'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      >
        {'Idea'}
      </p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#ff0a55' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'14 / 35'}
      </p>
    </div>
  </div>
);

const DivHicimosSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#0e5c3a',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '96px 76px 64px 64px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <svg
      aria-label={'Fondo verde con copos y árboles pixelados'}
      width={'1920'}
      height={'1080'}
      viewBox={'0 0 1920 1080'}
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '1080px' }}
      shapeRendering={'crispEdges'}
    >
      <defs>
        <pattern x={'0'} y={'0'} width={'240'} height={'240'} patternUnits={'userSpaceOnUse'}>
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'54'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'165'} y={'130'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'150'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'180'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'160'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'120'} y={'40'} width={'4'} height={'4'} fill={'#0b4f32'} />
          <rect x={'60'} y={'170'} width={'4'} height={'4'} fill={'#0b4f32'} />
          <rect x={'220'} y={'80'} width={'4'} height={'4'} fill={'#5e1a2c'} />
        </pattern>
      </defs>
      <rect width={'1920'} height={'1080'} fill={'#0e5c3a'} />
      <rect width={'1920'} height={'1080'} fill={'url(#pat-div-hicimos)'} />
    </svg>
    <div
      style={{
        position: 'absolute',
        left: '140px',
        top: '300px',
        width: '1180px',
        display: 'flex',
        flexDirection: 'column',
        background: '#fef6e8',
        border: '4px solid #0a0a0a',
        boxShadow: '12px 12px 0 #0a0a0a',
      }}
    >
      <div
        style={{
          height: '52px',
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          padding: '0 18px',
          borderBottom: '4px solid #0a0a0a',
          background: 'repeating-linear-gradient(180deg, #fef6e8 0px, #fef6e8 5px, #0a0a0a 5px, #0a0a0a 8px)',
        }}
      >
        <div style={{ width: '30px', height: '30px', background: '#fef6e8', border: '4px solid #0a0a0a' }}></div>
        <div style={{ flex: '1' }}></div>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            fontWeight: '400',
            color: '#0a0a0a',
            background: '#fef6e8',
            padding: '0 22px',
          }}
        >
          {'Copiando…'}
        </p>
        <div style={{ flex: '1' }}></div>
        <div style={{ width: '30px', height: '30px', background: '#fef6e8', border: '4px solid #0a0a0a' }}></div>
      </div>
      <div style={{ flex: '1', display: 'flex', flexDirection: 'column', padding: '56px 64px', gap: '44px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'flex-start', gap: '48px' }}>
          <p
            style={{
              fontFamily: "'Press Start 2P', 'Courier New', monospace",
              fontSize: '120px',
              color: '#ff0a55',
              lineHeight: '1',
              textShadow: '8px 8px 0 #0a0a0a',
            }}
          >
            {'02'}
          </p>
          <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <h2
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '99px',
                fontWeight: '400',
                lineHeight: '1',
                color: '#0a0a0a',
              }}
            >
              {'Lo que hicimos'}
            </h2>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '32px',
                color: '#0a0a0a',
                lineHeight: '1.35',
              }}
            >
              {'Una app interna de Netflix: 11 semanas, 83 sesiones con agentes.'}
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'row', gap: '10px' }}>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#ff0a55' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#ff0a55' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#ff0a55' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#ff0a55' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#ff0a55' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#ff0a55' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#fef6e8' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#fef6e8' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#fef6e8' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#fef6e8' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#fef6e8' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#fef6e8' }}></div>
        </div>
        <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '26px', color: '#0a0a0a' }}>
          {'Copiando sabiduría al repo… acto 2 de 4'}
        </p>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '1480px',
        top: '130px',
        width: '340px',
        height: '860px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
        <svg
          aria-label={'Carpeta'}
          width={'72'}
          height={'54'}
          viewBox={'0 0 72 54'}
          style={{ width: '72px', height: '54px' }}
          shapeRendering={'crispEdges'}
        >
          <rect x={'6'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
        </svg>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            fontWeight: '400',
            color: '#fef6e8',
            background: '#0a0a0a',
            padding: '2px 12px',
          }}
        >
          {'Problema'}
        </p>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
        <svg
          aria-label={'Carpeta'}
          width={'72'}
          height={'54'}
          viewBox={'0 0 72 54'}
          style={{ width: '72px', height: '54px' }}
          shapeRendering={'crispEdges'}
        >
          <rect x={'6'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
        </svg>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            fontWeight: '400',
            color: '#fef6e8',
            background: '#0a0a0a',
            padding: '2px 12px',
          }}
        >
          {'Idea'}
        </p>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
        <svg
          aria-label={'Carpeta'}
          width={'72'}
          height={'54'}
          viewBox={'0 0 72 54'}
          style={{ width: '72px', height: '54px' }}
          shapeRendering={'crispEdges'}
        >
          <rect x={'6'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'12'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'18'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'24'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'30'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'36'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'42'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'48'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'54'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'60'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'66'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'12'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'18'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'24'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'30'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'36'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'42'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'48'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'54'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'60'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'66'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'12'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'18'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'24'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'30'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'36'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'48'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'54'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'60'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'66'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'12'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'18'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'24'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'36'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'48'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'60'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'66'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'12'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'18'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'24'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'30'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'54'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'60'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'66'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
        </svg>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            fontWeight: '400',
            color: '#0a0a0a',
            background: '#fef6e8',
            padding: '2px 12px',
          }}
        >
          {'Lo que hicimos'}
        </p>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
        <svg
          aria-label={'Carpeta'}
          width={'72'}
          height={'54'}
          viewBox={'0 0 72 54'}
          style={{ width: '72px', height: '54px' }}
          shapeRendering={'crispEdges'}
        >
          <rect x={'6'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
        </svg>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            fontWeight: '400',
            color: '#fef6e8',
            background: '#0a0a0a',
            padding: '2px 12px',
          }}
        >
          {'A escala'}
        </p>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
        <svg
          aria-label={'Carpeta'}
          width={'72'}
          height={'54'}
          viewBox={'0 0 72 54'}
          style={{ width: '72px', height: '54px' }}
          shapeRendering={'crispEdges'}
        >
          <rect x={'6'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
        </svg>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            fontWeight: '400',
            color: '#fef6e8',
            background: '#0a0a0a',
            padding: '2px 12px',
          }}
        >
          {'Cierre'}
        </p>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '0',
        top: '0',
        width: '1920px',
        height: '52px',
        background: '#fef6e8',
        borderBottom: '4px solid #0a0a0a',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '4px',
        padding: '0 28px',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 24px 0 12px',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Problema'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Idea'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#fef6e8',
          background: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Lo que hicimos'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'A escala'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Cierre'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '0 20px',
        }}
      >
        {'Posadev 2026'}
      </p>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#fef6e8',
          background: '#c20842',
          padding: '2px 14px',
        }}
      >
        {'15 / 35'}
      </p>
    </div>
  </div>
);

const CaseDataSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div style={{ position: 'relative', flex: '1', display: 'flex', flexDirection: 'column', gap: '26px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              fontWeight: '400',
              letterSpacing: '3px',
              color: '#c20842',
            }}
          >
            {'EL DATO'}
          </p>
        </div>
        <h2
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '72px',
            fontWeight: '400',
            lineHeight: '1.08',
            color: '#0a0a0a',
          }}
        >
          {'La memoria existía. El agente no la veía.'}
        </h2>
      </div>
      <p
        style={{
          fontFamily: "'Space Grotesk', Arial, sans-serif",
          fontSize: '30px',
          color: '#0a0a0a',
          lineHeight: '1.4',
        }}
      >
        {
          'Backend Java de 6 años (9 módulos, ~600 clases). El mismo fallo de tests se atacó en 4 sesiones en 7 días. La solución ya estaba escrita en un ADR, pero en el archivo de memoria de '
        }
        <b>{'otra'}</b>
        {' herramienta: el agente nunca lo leyó.'}
      </p>
      <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '28px', height: '330px' }}>
        <div
          style={{
            flex: '1',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            gap: '14px',
            background: '#0a0a0a',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
            padding: '32px',
          }}
        >
          <p
            style={{
              fontFamily: "'Press Start 2P', 'Courier New', monospace",
              fontSize: '96px',
              color: '#ff0a55',
              lineHeight: '1',
            }}
          >
            {'0/20'}
          </p>
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '28px',
              color: '#ff0a55',
              textAlign: 'center',
              lineHeight: '1.3',
            }}
          >
            {'sesiones con la memoria cargada'}
          </p>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '26px',
              color: '#0a0a0a',
              background: '#ff0a55',
              padding: '6px 16px',
            }}
          >
            {'un symlink'}
          </p>
          <Shape kind={'arrow-right'} color={'#0a0a0a'} width={80} height={40} />
        </div>
        <div
          style={{
            flex: '1',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            gap: '14px',
            background: '#ff0a55',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
            padding: '32px',
          }}
        >
          <p
            style={{
              fontFamily: "'Press Start 2P', 'Courier New', monospace",
              fontSize: '96px',
              color: '#0a0a0a',
              lineHeight: '1',
            }}
          >
            {'56/63'}
          </p>
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '28px',
              color: '#0a0a0a',
              textAlign: 'center',
              lineHeight: '1.3',
            }}
          >
            {'sesiones con la memoria cargada después'}
          </p>
        </div>
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          gap: '20px',
          background: '#f6e9cf',
          border: '3px solid #0a0a0a',
          borderLeft: '12px solid #ff0a55',
          padding: '18px 28px',
        }}
      >
        <Icon char={'\uf199'} color={'#0a0a0a'} size={44} />
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '36px',
            color: '#0a0a0a',
            fontWeight: '400',
            flex: '1',
          }}
        >
          {'La documentación que generes tiene que ser visible para los agentes que trabajan en el repo.'}
        </p>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ caso_real.log'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      >
        {'Lo que hicimos'}
      </p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#ff0a55' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'16 / 35'}
      </p>
    </div>
  </div>
);

const CaseTriedSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div style={{ position: 'relative', flex: '1', display: 'flex', flexDirection: 'column', gap: '26px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              fontWeight: '400',
              letterSpacing: '3px',
              color: '#c20842',
            }}
          >
            {'EXPERIMENTOS'}
          </p>
        </div>
        <h2
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '72px',
            fontWeight: '400',
            lineHeight: '1.08',
            color: '#0a0a0a',
          }}
        >
          {'Lo que intentamos, incluido lo que falló'}
        </h2>
      </div>
      <div style={{ flex: '1', display: 'flex', flexDirection: 'row', gap: '32px' }}>
        <div
          style={{
            flex: '1',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
            background: '#f6e9cf',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
            padding: '28px 30px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '29px',
                color: '#0a0a0a',
                fontWeight: '400',
                letterSpacing: '2px',
              }}
            >
              {'INTENTO 1'}
            </p>
            <Icon char={'\uf105'} color={'#c20842'} size={44} />
          </div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '38px',
              color: '#c20842',
              fontWeight: '400',
            }}
          >
            {'No funcionó'}
          </p>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '34px',
              color: '#0a0a0a',
              fontWeight: '400',
              lineHeight: '1.2',
            }}
          >
            {'Memoria en el archivo equivocado'}
          </p>
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '26px',
              color: '#0a0a0a',
              lineHeight: '1.35',
            }}
          >
            {'La escribí en CLAUDE.md; Codex solo lee AGENTS.md.'}
          </p>
        </div>
        <div
          style={{
            flex: '1',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
            background: '#f6e9cf',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
            padding: '28px 30px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '29px',
                color: '#0a0a0a',
                fontWeight: '400',
                letterSpacing: '2px',
              }}
            >
              {'INTENTO 2'}
            </p>
            <Icon char={'\uf105'} color={'#c20842'} size={44} />
          </div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '38px',
              color: '#c20842',
              fontWeight: '400',
            }}
          >
            {'No funcionó'}
          </p>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '34px',
              color: '#0a0a0a',
              fontWeight: '400',
              lineHeight: '1.2',
            }}
          >
            {'ADRs sin filtro'}
          </p>
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '26px',
              color: '#0a0a0a',
              lineHeight: '1.35',
            }}
          >
            {'El agente generó uno innecesario que borré. Ahora le pido que pregunte ante cualquier ambigüedad.'}
          </p>
        </div>
        <div
          style={{
            flex: '1',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
            background: '#ff0a55',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
            padding: '28px 30px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '29px',
                color: '#0a0a0a',
                fontWeight: '400',
                letterSpacing: '2px',
              }}
            >
              {'INTENTO 3'}
            </p>
            <Icon char={'\uf184'} color={'#0a0a0a'} size={44} />
          </div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '38px',
              color: '#0a0a0a',
              fontWeight: '400',
            }}
          >
            {'Funcionó'}
          </p>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '34px',
              color: '#0a0a0a',
              fontWeight: '400',
              lineHeight: '1.2',
            }}
          >
            {'Un AGENTS.md corto como índice'}
          </p>
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '26px',
              color: '#0a0a0a',
              lineHeight: '1.35',
            }}
          >
            {
              'De 19 a 52 líneas, apunta a 16 ADRs. Una regla nueva cada vez que corrijo al agente; el ADR cambia en el mismo PR que el código.'
            }
          </p>
        </div>
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          gap: '24px',
          border: '3px dashed #0a0a0a',
          padding: '16px 24px',
        }}
      >
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            color: '#0a0a0a',
            fontWeight: '400',
            letterSpacing: '2px',
          }}
        >
          {'RESTRICCIONES'}
        </p>
        <p
          style={{
            fontFamily: "'Space Grotesk', Arial, sans-serif",
            fontSize: '26px',
            color: '#0a0a0a',
            flex: '1',
            lineHeight: '1.3',
          }}
        >
          {
            'Un dev impulsando la práctica en un equipo de 10 · dos herramientas de agente · repo heredado de 2020 · entregas semanales con revisión con IA en cada PR'
          }
        </p>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ experimentos.log'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      >
        {'Lo que hicimos'}
      </p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#ff0a55' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'17 / 35'}
      </p>
    </div>
  </div>
);

const CaseValidationSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div style={{ position: 'relative', flex: '1', display: 'flex', flexDirection: 'column', gap: '32px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              fontWeight: '400',
              letterSpacing: '3px',
              color: '#c20842',
            }}
          >
            {'VALIDACIÓN'}
          </p>
        </div>
        <h2
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '72px',
            fontWeight: '400',
            lineHeight: '1.08',
            color: '#0a0a0a',
          }}
        >
          {'Cómo supimos que funcionaba'}
        </h2>
      </div>
      <div style={{ flex: '1', display: 'flex', flexDirection: 'row', gap: '48px', alignItems: 'center' }}>
        <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '22px' }}>
          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'flex-start',
              gap: '20px',
              borderTop: '3px solid #0a0a0a',
              padding: '16px 0 0',
            }}
          >
            <Icon char={'\uf184'} color={'#0e5c3a'} size={44} />
            <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '34px',
                  color: '#0a0a0a',
                  fontWeight: '400',
                }}
              >
                {'Una regla nueva cambió el comportamiento'}
              </p>
              <p
                style={{
                  fontFamily: "'Space Grotesk', Arial, sans-serif",
                  fontSize: '26px',
                  color: '#0a0a0a',
                  lineHeight: '1.35',
                }}
              >
                {'Revisar los hooks antes de hacer commit: 1 de 53 sesiones antes de la regla, 6 de 20 después.'}
              </p>
            </div>
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'flex-start',
              gap: '20px',
              borderTop: '3px solid #0a0a0a',
              padding: '16px 0 0',
            }}
          >
            <Icon char={'\uf184'} color={'#0e5c3a'} size={44} />
            <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '34px',
                  color: '#0a0a0a',
                  fontWeight: '400',
                }}
              >
                {'Las re-explicaciones bajaron'}
              </p>
              <p
                style={{
                  fontFamily: "'Space Grotesk', Arial, sans-serif",
                  fontSize: '26px',
                  color: '#0a0a0a',
                  lineHeight: '1.35',
                }}
              >
                {'De 7 a 5 y luego a 0 por periodo, aunque había más sesiones.'}
              </p>
            </div>
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'flex-start',
              gap: '20px',
              borderTop: '3px solid #0a0a0a',
              padding: '16px 0 0',
            }}
          >
            <Icon char={'\uf184'} color={'#0e5c3a'} size={44} />
            <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '34px',
                  color: '#0a0a0a',
                  fontWeight: '400',
                }}
              >
                {'El agente aplicó ADRs por su cuenta'}
              </p>
              <p
                style={{
                  fontFamily: "'Space Grotesk', Arial, sans-serif",
                  fontSize: '26px',
                  color: '#0a0a0a',
                  lineHeight: '1.35',
                }}
              >
                {'Un índice, la semántica de envío en un diseño, y una revisión de ADRs desactualizados.'}
              </p>
            </div>
          </div>
        </div>
        <div
          style={{
            width: '700px',
            display: 'flex',
            flexDirection: 'column',
            gap: '18px',
            background: '#ff0a55',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
            padding: '36px 40px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
            <Icon char={'\uf199'} color={'#0a0a0a'} size={44} />
            <p style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '26px', color: '#0a0a0a' }}>
              {'PRUEBA DE FUEGO'}
            </p>
          </div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '43px',
              color: '#0a0a0a',
              fontWeight: '400',
              lineHeight: '1.2',
            }}
          >
            {'Pedí “agregar orden por fecha”.'}
          </p>
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '28px',
              color: '#0a0a0a',
              lineHeight: '1.4',
            }}
          >
            {
              'El agente citó el ADR 0008 (“toda nueva dimensión de orden lleva índice”) e incluyó la migración del índice a la primera, sin que yo lo pidiera.'
            }
          </p>
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '28px',
              color: '#0a0a0a',
              fontStyle: 'italic',
              fontWeight: '600',
            }}
          >
            {'Yo ya no me acordaba de esa regla.'}
          </p>
        </div>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ validacion.log'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      >
        {'Lo que hicimos'}
      </p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#ff0a55' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'18 / 35'}
      </p>
    </div>
  </div>
);

const CaseDemoSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div style={{ position: 'relative', flex: '1', display: 'flex', flexDirection: 'column', gap: '32px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              fontWeight: '400',
              letterSpacing: '3px',
              color: '#c20842',
            }}
          >
            {'DEMO'}
          </p>
        </div>
        <h2
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '72px',
            fontWeight: '400',
            lineHeight: '1.08',
            color: '#0a0a0a',
          }}
        >
          {'Una corrección se vuelve una regla'}
        </h2>
      </div>
      <div style={{ flex: '1', display: 'flex', flexDirection: 'row', gap: '56px', alignItems: 'center' }}>
        <Clip
          src={imgDemo}
          poster={imgDemoPoster}
          label={
            'Recreación animada de una sesión con un agente: arregla el build, se le corrige, revierte y escribe una regla en AGENTS.md'
          }
          style={{
            width: '1040px',
            height: '585px',
            objectFit: 'contain',
            background: '#0a0a0a',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #ff0a55',
          }}
        />
        <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '26px' }}>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              color: '#c20842',
              fontWeight: '400',
              letterSpacing: '2px',
            }}
          >
            {'FÍJATE EN'}
          </p>
          <div style={{ display: 'flex', flexDirection: 'row', gap: '18px', alignItems: 'baseline' }}>
            <p
              style={{
                fontFamily: "'Press Start 2P', 'Courier New', monospace",
                fontSize: '30px',
                color: '#c20842',
                width: '44px',
              }}
            >
              {'1'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '30px',
                color: '#0a0a0a',
                flex: '1',
                lineHeight: '1.3',
              }}
            >
              {'El agente arregla el build.'}
            </p>
          </div>
          <div style={{ display: 'flex', flexDirection: 'row', gap: '18px', alignItems: 'baseline' }}>
            <p
              style={{
                fontFamily: "'Press Start 2P', 'Courier New', monospace",
                fontSize: '30px',
                color: '#c20842',
                width: '44px',
              }}
            >
              {'2'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '30px',
                color: '#0a0a0a',
                flex: '1',
                lineHeight: '1.3',
              }}
            >
              {'Para que arranque, parcha la configuración local.'}
            </p>
          </div>
          <div style={{ display: 'flex', flexDirection: 'row', gap: '18px', alignItems: 'baseline' }}>
            <p
              style={{
                fontFamily: "'Press Start 2P', 'Courier New', monospace",
                fontSize: '30px',
                color: '#c20842',
                width: '44px',
              }}
            >
              {'3'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '30px',
                color: '#0a0a0a',
                flex: '1',
                lineHeight: '1.3',
              }}
            >
              {'Lo corrijo: “corre con el perfil de test”.'}
            </p>
          </div>
          <div style={{ display: 'flex', flexDirection: 'row', gap: '18px', alignItems: 'baseline' }}>
            <p
              style={{
                fontFamily: "'Press Start 2P', 'Courier New', monospace",
                fontSize: '30px',
                color: '#c20842',
                width: '44px',
              }}
            >
              {'4'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '30px',
                color: '#0a0a0a',
                flex: '1',
                lineHeight: '1.3',
              }}
            >
              {'Revierte, escribe la regla en AGENTS.md y la valida.'}
            </p>
          </div>
        </div>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ demo.mov'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      >
        {'Lo que hicimos'}
      </p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#ff0a55' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'19 / 35'}
      </p>
    </div>
  </div>
);

const DivEscalaSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#0e5c3a',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '96px 76px 64px 64px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <svg
      aria-label={'Fondo verde con copos y árboles pixelados'}
      width={'1920'}
      height={'1080'}
      viewBox={'0 0 1920 1080'}
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '1080px' }}
      shapeRendering={'crispEdges'}
    >
      <defs>
        <pattern x={'0'} y={'0'} width={'240'} height={'240'} patternUnits={'userSpaceOnUse'}>
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'54'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'165'} y={'130'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'150'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'180'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'160'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'120'} y={'40'} width={'4'} height={'4'} fill={'#0b4f32'} />
          <rect x={'60'} y={'170'} width={'4'} height={'4'} fill={'#0b4f32'} />
          <rect x={'220'} y={'80'} width={'4'} height={'4'} fill={'#5e1a2c'} />
        </pattern>
      </defs>
      <rect width={'1920'} height={'1080'} fill={'#0e5c3a'} />
      <rect width={'1920'} height={'1080'} fill={'url(#pat-div-escala)'} />
    </svg>
    <div
      style={{
        position: 'absolute',
        left: '140px',
        top: '300px',
        width: '1180px',
        display: 'flex',
        flexDirection: 'column',
        background: '#fef6e8',
        border: '4px solid #0a0a0a',
        boxShadow: '12px 12px 0 #0a0a0a',
      }}
    >
      <div
        style={{
          height: '52px',
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          padding: '0 18px',
          borderBottom: '4px solid #0a0a0a',
          background: 'repeating-linear-gradient(180deg, #fef6e8 0px, #fef6e8 5px, #0a0a0a 5px, #0a0a0a 8px)',
        }}
      >
        <div style={{ width: '30px', height: '30px', background: '#fef6e8', border: '4px solid #0a0a0a' }}></div>
        <div style={{ flex: '1' }}></div>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            fontWeight: '400',
            color: '#0a0a0a',
            background: '#fef6e8',
            padding: '0 22px',
          }}
        >
          {'Copiando…'}
        </p>
        <div style={{ flex: '1' }}></div>
        <div style={{ width: '30px', height: '30px', background: '#fef6e8', border: '4px solid #0a0a0a' }}></div>
      </div>
      <div style={{ flex: '1', display: 'flex', flexDirection: 'column', padding: '56px 64px', gap: '44px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'flex-start', gap: '48px' }}>
          <p
            style={{
              fontFamily: "'Press Start 2P', 'Courier New', monospace",
              fontSize: '120px',
              color: '#ff0a55',
              lineHeight: '1',
              textShadow: '8px 8px 0 #0a0a0a',
            }}
          >
            {'03'}
          </p>
          <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <h2
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '99px',
                fontWeight: '400',
                lineHeight: '1',
                color: '#0a0a0a',
              }}
            >
              {'A escala'}
            </h2>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '32px',
                color: '#0a0a0a',
                lineHeight: '1.35',
              }}
            >
              {'Lo que siempre me preguntan en el Q&A.'}
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'row', gap: '10px' }}>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#ff0a55' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#ff0a55' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#ff0a55' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#ff0a55' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#ff0a55' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#ff0a55' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#ff0a55' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#ff0a55' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#ff0a55' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#fef6e8' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#fef6e8' }}></div>
          <div style={{ width: '66px', height: '40px', border: '4px solid #0a0a0a', background: '#fef6e8' }}></div>
        </div>
        <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '26px', color: '#0a0a0a' }}>
          {'Copiando sabiduría al repo… acto 3 de 4'}
        </p>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '1480px',
        top: '130px',
        width: '340px',
        height: '860px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
        <svg
          aria-label={'Carpeta'}
          width={'72'}
          height={'54'}
          viewBox={'0 0 72 54'}
          style={{ width: '72px', height: '54px' }}
          shapeRendering={'crispEdges'}
        >
          <rect x={'6'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
        </svg>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            fontWeight: '400',
            color: '#fef6e8',
            background: '#0a0a0a',
            padding: '2px 12px',
          }}
        >
          {'Problema'}
        </p>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
        <svg
          aria-label={'Carpeta'}
          width={'72'}
          height={'54'}
          viewBox={'0 0 72 54'}
          style={{ width: '72px', height: '54px' }}
          shapeRendering={'crispEdges'}
        >
          <rect x={'6'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
        </svg>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            fontWeight: '400',
            color: '#fef6e8',
            background: '#0a0a0a',
            padding: '2px 12px',
          }}
        >
          {'Idea'}
        </p>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
        <svg
          aria-label={'Carpeta'}
          width={'72'}
          height={'54'}
          viewBox={'0 0 72 54'}
          style={{ width: '72px', height: '54px' }}
          shapeRendering={'crispEdges'}
        >
          <rect x={'6'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
        </svg>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            fontWeight: '400',
            color: '#fef6e8',
            background: '#0a0a0a',
            padding: '2px 12px',
          }}
        >
          {'Lo que hicimos'}
        </p>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
        <svg
          aria-label={'Carpeta'}
          width={'72'}
          height={'54'}
          viewBox={'0 0 72 54'}
          style={{ width: '72px', height: '54px' }}
          shapeRendering={'crispEdges'}
        >
          <rect x={'6'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'12'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'18'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'24'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'30'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'36'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'42'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'48'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'54'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'60'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'66'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'12'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'18'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'24'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'30'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'36'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'42'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'48'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'54'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'60'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'66'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'12'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'18'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'24'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'30'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'36'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'48'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'54'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'60'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'66'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'12'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'18'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'24'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'36'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'48'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'60'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'66'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'12'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'18'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'24'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'30'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'54'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'60'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'66'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
        </svg>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            fontWeight: '400',
            color: '#0a0a0a',
            background: '#fef6e8',
            padding: '2px 12px',
          }}
        >
          {'A escala'}
        </p>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
        <svg
          aria-label={'Carpeta'}
          width={'72'}
          height={'54'}
          viewBox={'0 0 72 54'}
          style={{ width: '72px', height: '54px' }}
          shapeRendering={'crispEdges'}
        >
          <rect x={'6'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
        </svg>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            fontWeight: '400',
            color: '#fef6e8',
            background: '#0a0a0a',
            padding: '2px 12px',
          }}
        >
          {'Cierre'}
        </p>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '0',
        top: '0',
        width: '1920px',
        height: '52px',
        background: '#fef6e8',
        borderBottom: '4px solid #0a0a0a',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '4px',
        padding: '0 28px',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 24px 0 12px',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Problema'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Idea'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Lo que hicimos'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#fef6e8',
          background: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'A escala'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Cierre'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '0 20px',
        }}
      >
        {'Posadev 2026'}
      </p>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#fef6e8',
          background: '#c20842',
          padding: '2px 14px',
        }}
      >
        {'20 / 35'}
      </p>
    </div>
  </div>
);

const HarnessLandscapeSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div style={{ position: 'relative', flex: '1', display: 'flex', flexDirection: 'column', gap: '26px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              fontWeight: '400',
              letterSpacing: '3px',
              color: '#c20842',
            }}
          >
            {'ESTADO DEL ARTE · NOV 2026'}
          </p>
        </div>
        <h2
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '72px',
            fontWeight: '400',
            lineHeight: '1.08',
            color: '#0a0a0a',
          }}
        >
          {'Los harnesses ya aprenden por proyecto'}
        </h2>
      </div>
      <div style={{ flex: '1', display: 'flex', flexDirection: 'row', gap: '36px' }}>
        <div
          style={{
            flex: '1',
            display: 'flex',
            flexDirection: 'column',
            background: '#f6e9cf',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
          }}
        >
          <div
            style={{
              height: '44px',
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: '8px',
              padding: '0 18px',
              background: '#0a0a0a',
            }}
          >
            <p
              style={{
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                fontSize: '24px',
                color: '#fef6e8',
                flex: '1',
              }}
            >
              {'chatgpt_projects.app'}
            </p>
            <div style={{ width: '12px', height: '12px', background: '#ff0a55' }}></div>
            <div style={{ width: '12px', height: '12px', background: '#f6e9cf' }}></div>
            <div style={{ width: '12px', height: '12px', background: '#8c8c8c' }}></div>
          </div>
          <div style={{ flex: '1', display: 'flex', flexDirection: 'column', padding: '26px 28px', gap: '18px' }}>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '38px',
                color: '#0a0a0a',
                fontWeight: '400',
              }}
            >
              {'ChatGPT · Projects'}
            </p>
            <p
              style={{
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                fontSize: '24px',
                color: '#fef6e8',
                background: '#0a0a0a',
                padding: '6px 16px',
                alignSelf: 'flex-start',
              }}
            >
              {'Project-only memory'}
            </p>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '14px' }}>
              <div style={{ width: '12px', height: '12px', background: '#ff0a55', margin: '12px 0 0' }}></div>
              <p
                style={{
                  fontFamily: "'Space Grotesk', Arial, sans-serif",
                  fontSize: '26px',
                  color: '#0a0a0a',
                  flex: '1',
                  lineHeight: '1.35',
                }}
              >
                {'Los chats de un proyecto usan otros chats de ese mismo proyecto.'}
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '14px' }}>
              <div style={{ width: '12px', height: '12px', background: '#ff0a55', margin: '12px 0 0' }}></div>
              <p
                style={{
                  fontFamily: "'Space Grotesk', Arial, sans-serif",
                  fontSize: '26px',
                  color: '#0a0a0a',
                  flex: '1',
                  lineHeight: '1.35',
                }}
              >
                {'No usan tu memoria de fuera del proyecto.'}
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '14px' }}>
              <div style={{ width: '12px', height: '12px', background: '#ff0a55', margin: '12px 0 0' }}></div>
              <p
                style={{
                  fontFamily: "'Space Grotesk', Arial, sans-serif",
                  fontSize: '26px',
                  color: '#0a0a0a',
                  flex: '1',
                  lineHeight: '1.35',
                }}
              >
                {'En proyectos compartidos se activa sola.'}
              </p>
            </div>
          </div>
        </div>
        <div
          style={{
            flex: '1',
            display: 'flex',
            flexDirection: 'column',
            background: '#f6e9cf',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
          }}
        >
          <div
            style={{
              height: '44px',
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: '8px',
              padding: '0 18px',
              background: '#0a0a0a',
            }}
          >
            <p
              style={{
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                fontSize: '24px',
                color: '#fef6e8',
                flex: '1',
              }}
            >
              {'devin_knowledge.app'}
            </p>
            <div style={{ width: '12px', height: '12px', background: '#ff0a55' }}></div>
            <div style={{ width: '12px', height: '12px', background: '#f6e9cf' }}></div>
            <div style={{ width: '12px', height: '12px', background: '#8c8c8c' }}></div>
          </div>
          <div style={{ flex: '1', display: 'flex', flexDirection: 'column', padding: '26px 28px', gap: '18px' }}>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '38px',
                color: '#0a0a0a',
                fontWeight: '400',
              }}
            >
              {'Devin · Knowledge'}
            </p>
            <p
              style={{
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                fontSize: '24px',
                color: '#fef6e8',
                background: '#0a0a0a',
                padding: '6px 16px',
                alignSelf: 'flex-start',
              }}
            >
              {'Sugerido desde tu feedback'}
            </p>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '14px' }}>
              <div style={{ width: '12px', height: '12px', background: '#ff0a55', margin: '12px 0 0' }}></div>
              <p
                style={{
                  fontFamily: "'Space Grotesk', Arial, sans-serif",
                  fontSize: '26px',
                  color: '#0a0a0a',
                  flex: '1',
                  lineHeight: '1.35',
                }}
              >
                {'Propone qué recordar a partir de tus correcciones; tú editas o descartas.'}
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '14px' }}>
              <div style={{ width: '12px', height: '12px', background: '#ff0a55', margin: '12px 0 0' }}></div>
              <p
                style={{
                  fontFamily: "'Space Grotesk', Arial, sans-serif",
                  fontSize: '26px',
                  color: '#0a0a0a',
                  flex: '1',
                  lineHeight: '1.35',
                }}
              >
                {'Cada nota se fija a un repo, a todos o a ninguno.'}
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '14px' }}>
              <div style={{ width: '12px', height: '12px', background: '#ff0a55', margin: '12px 0 0' }}></div>
              <p
                style={{
                  fontFamily: "'Space Grotesk', Arial, sans-serif",
                  fontSize: '26px',
                  color: '#0a0a0a',
                  flex: '1',
                  lineHeight: '1.35',
                }}
              >
                {'Hoy está migrando Knowledge a skills.'}
              </p>
            </div>
          </div>
        </div>
        <div
          style={{
            flex: '1',
            display: 'flex',
            flexDirection: 'column',
            background: '#f6e9cf',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
          }}
        >
          <div
            style={{
              height: '44px',
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: '8px',
              padding: '0 18px',
              background: '#0a0a0a',
            }}
          >
            <p
              style={{
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                fontSize: '24px',
                color: '#fef6e8',
                flex: '1',
              }}
            >
              {'claude_code.app'}
            </p>
            <div style={{ width: '12px', height: '12px', background: '#ff0a55' }}></div>
            <div style={{ width: '12px', height: '12px', background: '#f6e9cf' }}></div>
            <div style={{ width: '12px', height: '12px', background: '#8c8c8c' }}></div>
          </div>
          <div style={{ flex: '1', display: 'flex', flexDirection: 'column', padding: '26px 28px', gap: '18px' }}>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '38px',
                color: '#0a0a0a',
                fontWeight: '400',
              }}
            >
              {'Claude Code · auto memory'}
            </p>
            <p
              style={{
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                fontSize: '24px',
                color: '#fef6e8',
                background: '#0a0a0a',
                padding: '6px 16px',
                alignSelf: 'flex-start',
              }}
            >
              {'Notas por repositorio'}
            </p>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '14px' }}>
              <div style={{ width: '12px', height: '12px', background: '#ff0a55', margin: '12px 0 0' }}></div>
              <p
                style={{
                  fontFamily: "'Space Grotesk', Arial, sans-serif",
                  fontSize: '26px',
                  color: '#0a0a0a',
                  flex: '1',
                  lineHeight: '1.35',
                }}
              >
                {'Claude escribe sus propias notas; una carpeta por repo de git.'}
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '14px' }}>
              <div style={{ width: '12px', height: '12px', background: '#ff0a55', margin: '12px 0 0' }}></div>
              <p
                style={{
                  fontFamily: "'Space Grotesk', Arial, sans-serif",
                  fontSize: '26px',
                  color: '#0a0a0a',
                  flex: '1',
                  lineHeight: '1.35',
                }}
              >
                {'Al iniciar carga solo las primeras 200 líneas o 25 KB del índice MEMORY.md.'}
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '14px' }}>
              <div style={{ width: '12px', height: '12px', background: '#ff0a55', margin: '12px 0 0' }}></div>
              <p
                style={{
                  fontFamily: "'Space Grotesk', Arial, sans-serif",
                  fontSize: '26px',
                  color: '#0a0a0a',
                  flex: '1',
                  lineHeight: '1.35',
                }}
              >
                {'Vive en tu máquina: no se comparte con el equipo.'}
              </p>
            </div>
          </div>
        </div>
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          gap: '28px',
          background: '#ff0a55',
          border: '3px solid #0a0a0a',
          padding: '16px 28px',
        }}
      >
        <p style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '24px', color: '#0a0a0a' }}>
          {'EL PATRÓN'}
        </p>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '34px',
            color: '#0a0a0a',
            fontWeight: '400',
          }}
        >
          {'Capturar sin pedirlo → acotar al proyecto → cargar poco y buscar el resto'}
        </p>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ memoria_por_proyecto.sys'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      >
        {'A escala'}
      </p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#ff0a55' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'21 / 35'}
      </p>
    </div>
  </div>
);

const HarnessLoopSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div style={{ position: 'relative', flex: '1', display: 'flex', flexDirection: 'column', gap: '32px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              fontWeight: '400',
              letterSpacing: '3px',
              color: '#c20842',
            }}
          >
            {'SI CONSTRUYES UN HARNESS'}
          </p>
        </div>
        <h2
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '72px',
            fontWeight: '400',
            lineHeight: '1.08',
            color: '#0a0a0a',
          }}
        >
          {'Compound automático'}
        </h2>
      </div>
    </div>
    <Steps>
      <Step duration={380}>
        <div data-fx="rise" style={{ position: 'absolute', left: '128px', top: '290px', width: '296px' }}>
          <div
            style={{
              height: '460px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              background: '#f6e9cf',
              border: '3px solid #0a0a0a',
              boxShadow: '6px 6px 0 #0a0a0a',
              padding: '24px 22px',
            }}
          >
            <div
              style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
            >
              <p
                style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '30px', color: '#c20842' }}
              >
                {'1'}
              </p>
              <Icon char={'\uf14f'} color={'#0a0a0a'} size={38} />
            </div>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '43px',
                color: '#0a0a0a',
                fontWeight: '400',
              }}
            >
              {'Captura'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '26px',
                color: '#0a0a0a',
                lineHeight: '1.35',
                flex: '1',
              }}
            >
              {'Al cerrar o compactar la sesión, guarda el transcript.'}
            </p>
            <p
              style={{
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                fontSize: '24px',
                color: '#fef6e8',
                background: '#0a0a0a',
                padding: '6px 16px',
                alignSelf: 'flex-start',
              }}
            >
              {'SessionEnd'}
            </p>
          </div>
        </div>
      </Step>
    </Steps>
    <Steps>
      <Step duration={380}>
        <div data-fx="rise" style={{ position: 'absolute', left: '470px', top: '290px', width: '296px' }}>
          <div
            style={{
              height: '460px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              background: '#f6e9cf',
              border: '3px solid #0a0a0a',
              boxShadow: '6px 6px 0 #0a0a0a',
              padding: '24px 22px',
            }}
          >
            <div
              style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
            >
              <p
                style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '30px', color: '#c20842' }}
              >
                {'2'}
              </p>
              <Icon char={'\uf14f'} color={'#0a0a0a'} size={38} />
            </div>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '43px',
                color: '#0a0a0a',
                fontWeight: '400',
              }}
            >
              {'Destila'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '26px',
                color: '#0a0a0a',
                lineHeight: '1.35',
                flex: '1',
              }}
            >
              {'Otro agente responde: ¿qué aprendimos?'}
            </p>
            <p
              style={{
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                fontSize: '24px',
                color: '#fef6e8',
                background: '#0a0a0a',
                padding: '6px 16px',
                alignSelf: 'flex-start',
              }}
            >
              {'commit · PR'}
            </p>
          </div>
        </div>
        <div data-fx="rise" style={{ position: 'absolute', left: '431px', top: '512px', width: '32px' }}>
          <Shape kind={'arrow-right'} color={'#0a0a0a'} width={32} height={16} />
        </div>
      </Step>
    </Steps>
    <Steps>
      <Step duration={380}>
        <div data-fx="rise" style={{ position: 'absolute', left: '812px', top: '290px', width: '296px' }}>
          <div
            style={{
              height: '460px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              background: '#f6e9cf',
              border: '3px solid #0a0a0a',
              boxShadow: '6px 6px 0 #0a0a0a',
              padding: '24px 22px',
            }}
          >
            <div
              style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
            >
              <p
                style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '30px', color: '#c20842' }}
              >
                {'3'}
              </p>
              <Icon char={'\uf14f'} color={'#0a0a0a'} size={38} />
            </div>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '43px',
                color: '#0a0a0a',
                fontWeight: '400',
              }}
            >
              {'Clasifica'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '26px',
                color: '#0a0a0a',
                lineHeight: '1.35',
                flex: '1',
              }}
            >
              {'¿Regla, skill, test, ADR o nota?'}
            </p>
            <p
              style={{
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                fontSize: '24px',
                color: '#fef6e8',
                background: '#0a0a0a',
                padding: '6px 16px',
                alignSelf: 'flex-start',
              }}
            >
              {'router'}
            </p>
          </div>
        </div>
        <div data-fx="rise" style={{ position: 'absolute', left: '773px', top: '512px', width: '32px' }}>
          <Shape kind={'arrow-right'} color={'#0a0a0a'} width={32} height={16} />
        </div>
      </Step>
    </Steps>
    <Steps>
      <Step duration={380}>
        <div data-fx="rise" style={{ position: 'absolute', left: '1154px', top: '290px', width: '296px' }}>
          <div
            style={{
              height: '460px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              background: '#0e5c3a',
              border: '3px solid #0a0a0a',
              boxShadow: '6px 6px 0 #0a0a0a',
              padding: '24px 22px',
            }}
          >
            <div
              style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
            >
              <p
                style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '30px', color: '#fef6e8' }}
              >
                {'4'}
              </p>
              <Icon char={'\uf108'} color={'#fef6e8'} size={38} />
            </div>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '43px',
                color: '#fef6e8',
                fontWeight: '400',
              }}
            >
              {'Aprueba'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '26px',
                color: '#fef6e8',
                lineHeight: '1.35',
                flex: '1',
              }}
            >
              {'Llega como diff; una persona decide.'}
            </p>
            <p
              style={{
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                fontSize: '24px',
                color: '#fef6e8',
                background: '#0a0a0a',
                padding: '6px 16px',
                alignSelf: 'flex-start',
              }}
            >
              {'PR'}
            </p>
          </div>
        </div>
        <div data-fx="rise" style={{ position: 'absolute', left: '1115px', top: '512px', width: '32px' }}>
          <Shape kind={'arrow-right'} color={'#0a0a0a'} width={32} height={16} />
        </div>
      </Step>
    </Steps>
    <Steps>
      <Step duration={380}>
        <div data-fx="rise" style={{ position: 'absolute', left: '1496px', top: '290px', width: '296px' }}>
          <div
            style={{
              height: '460px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              background: '#ff0a55',
              border: '3px solid #0a0a0a',
              boxShadow: '6px 6px 0 #0a0a0a',
              padding: '24px 22px',
            }}
          >
            <div
              style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
            >
              <p
                style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '30px', color: '#0a0a0a' }}
              >
                {'5'}
              </p>
              <Icon char={'\uf199'} color={'#0a0a0a'} size={38} />
            </div>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '43px',
                color: '#0a0a0a',
                fontWeight: '400',
              }}
            >
              {'Consolida'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '26px',
                color: '#0a0a0a',
                lineHeight: '1.35',
                flex: '1',
              }}
            >
              {'De noche: fusiona, resuelve, poda.'}
            </p>
            <p
              style={{
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                fontSize: '24px',
                color: '#fef6e8',
                background: '#0a0a0a',
                padding: '6px 16px',
                alignSelf: 'flex-start',
              }}
            >
              {'cron'}
            </p>
          </div>
        </div>
        <div data-fx="rise" style={{ position: 'absolute', left: '1457px', top: '512px', width: '32px' }}>
          <Shape kind={'arrow-right'} color={'#0a0a0a'} width={32} height={16} />
        </div>
      </Step>
    </Steps>
    <Steps>
      <Step duration={380}>
        <div data-fx="rise" style={{ position: 'absolute', left: '128px', top: '800px', width: '1664px' }}>
          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: '22px',
              background: '#0a0a0a',
              padding: '20px 28px',
              boxShadow: '6px 6px 0 #ff0a55',
            }}
          >
            <Shape kind={'arrow-left'} color={'#ff0a55'} width={56} height={28} />
            <p style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '30px', color: '#ff0a55' }}>
              {'6'}
            </p>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '40px',
                color: '#fef6e8',
                fontWeight: '400',
              }}
            >
              {'Carga'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '28px',
                color: '#fef6e8',
                flex: '1',
              }}
            >
              {'En la siguiente sesión: el índice del proyecto, y lo demás bajo demanda.'}
            </p>
            <p
              style={{
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                fontSize: '24px',
                color: '#0a0a0a',
                background: '#ff0a55',
                padding: '6px 16px',
              }}
            >
              {'SessionStart'}
            </p>
          </div>
        </div>
      </Step>
    </Steps>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ harness.pipeline'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      >
        {'A escala'}
      </p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#ff0a55' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'22 / 35'}
      </p>
    </div>
  </div>
);

const MemoryScopesSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div style={{ position: 'relative', flex: '1', display: 'flex', flexDirection: 'column', gap: '26px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              fontWeight: '400',
              letterSpacing: '3px',
              color: '#c20842',
            }}
          >
            {'POR PROYECTO, NO POR USUARIO'}
          </p>
        </div>
        <h2
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '72px',
            fontWeight: '400',
            lineHeight: '1.08',
            color: '#0a0a0a',
          }}
        >
          {'Tres alcances de memoria'}
        </h2>
      </div>
      <div style={{ flex: '1', display: 'flex', flexDirection: 'row', gap: '48px' }}>
        <div style={{ width: '820px', display: 'flex', flexDirection: 'column' }}>
          <div
            style={{
              flex: '1',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              background: '#f6e9cf',
              border: '3px solid #0a0a0a',
              padding: '26px 30px',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'baseline', gap: '18px' }}>
              <p
                style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '30px', color: '#0a0a0a' }}
              >
                {'ORG'}
              </p>
            </div>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '28px',
                color: '#0a0a0a',
                lineHeight: '1.3',
              }}
            >
              {'Estándares de toda la empresa: seguridad, estilo, plataforma.'}
            </p>
            <div
              style={{
                flex: '1',
                display: 'flex',
                flexDirection: 'column',
                gap: '14px',
                background: '#ff0a55',
                border: '3px solid #0a0a0a',
                padding: '26px 30px',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'baseline', gap: '18px' }}>
                <p
                  style={{
                    fontFamily: "'Press Start 2P', 'Courier New', monospace",
                    fontSize: '30px',
                    color: '#0a0a0a',
                  }}
                >
                  {'PROYECTO'}
                </p>
              </div>
              <p
                style={{
                  fontFamily: "'Space Grotesk', Arial, sans-serif",
                  fontSize: '28px',
                  color: '#0a0a0a',
                  lineHeight: '1.3',
                }}
              >
                {'Decisiones, glosario, convenciones, quién es quién.'}
              </p>
              <div
                style={{
                  flex: '1',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '14px',
                  background: '#fef6e8',
                  border: '3px solid #0a0a0a',
                  padding: '26px 30px',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'baseline', gap: '18px' }}>
                  <p
                    style={{
                      fontFamily: "'Press Start 2P', 'Courier New', monospace",
                      fontSize: '30px',
                      color: '#0a0a0a',
                    }}
                  >
                    {'SESIÓN'}
                  </p>
                </div>
                <p
                  style={{
                    fontFamily: "'Space Grotesk', Arial, sans-serif",
                    fontSize: '28px',
                    color: '#0a0a0a',
                    lineHeight: '1.3',
                  }}
                >
                  {'Lo de hoy. Efímero: se consolida o se olvida.'}
                </p>
              </div>
            </div>
          </div>
        </div>
        <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div
            style={{
              flex: '1',
              display: 'flex',
              flexDirection: 'column',
              background: '#0a0a0a',
              border: '3px solid #0a0a0a',
              boxShadow: '6px 6px 0 #0a0a0a',
            }}
          >
            <div
              style={{
                height: '44px',
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                gap: '8px',
                padding: '0 18px',
                background: '#2a2a2a',
              }}
            >
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#fef6e8',
                  flex: '1',
                }}
              >
                {'tree'}
              </p>
              <div style={{ width: '12px', height: '12px', background: '#ff0a55' }}></div>
              <div style={{ width: '12px', height: '12px', background: '#f6e9cf' }}></div>
              <div style={{ width: '12px', height: '12px', background: '#8c8c8c' }}></div>
            </div>
            <div style={{ flex: '1', display: 'flex', flexDirection: 'column', padding: '24px 28px', gap: '0px' }}>
              <div style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between', gap: '12px' }}>
                <p
                  style={{
                    fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                    fontSize: '25px',
                    color: '#fef6e8',
                    lineHeight: '1.55',
                  }}
                >
                  {'~/.harness/'}
                </p>
                <p
                  style={{
                    fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                    fontSize: '24px',
                    color: '#17e8be',
                  }}
                ></p>
              </div>
              <div style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between', gap: '12px' }}>
                <p
                  style={{
                    fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                    fontSize: '25px',
                    color: '#fef6e8',
                    lineHeight: '1.55',
                  }}
                >
                  {'├─ org/AGENTS.md'}
                </p>
                <p
                  style={{
                    fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                    fontSize: '24px',
                    color: '#17e8be',
                  }}
                >
                  {'toda la empresa'}
                </p>
              </div>
              <div style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between', gap: '12px' }}>
                <p
                  style={{
                    fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                    fontSize: '25px',
                    color: '#fef6e8',
                    lineHeight: '1.55',
                  }}
                >
                  {'└─ projects/'}
                </p>
                <p
                  style={{
                    fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                    fontSize: '24px',
                    color: '#17e8be',
                  }}
                ></p>
              </div>
              <div style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between', gap: '12px' }}>
                <p
                  style={{
                    fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                    fontSize: '25px',
                    color: '#ff0a55',
                    lineHeight: '1.55',
                  }}
                >
                  {' └─ pagos-api/'}
                </p>
                <p
                  style={{
                    fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                    fontSize: '24px',
                    color: '#17e8be',
                  }}
                ></p>
              </div>
              <div style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between', gap: '12px' }}>
                <p
                  style={{
                    fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                    fontSize: '25px',
                    color: '#fef6e8',
                    lineHeight: '1.55',
                  }}
                >
                  {' ├─ MEMORY.md'}
                </p>
                <p
                  style={{
                    fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                    fontSize: '24px',
                    color: '#17e8be',
                  }}
                >
                  {'índice ≤ 200 líneas'}
                </p>
              </div>
              <div style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between', gap: '12px' }}>
                <p
                  style={{
                    fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                    fontSize: '25px',
                    color: '#fef6e8',
                    lineHeight: '1.55',
                  }}
                >
                  {' ├─ decisions/'}
                </p>
                <p
                  style={{
                    fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                    fontSize: '24px',
                    color: '#17e8be',
                  }}
                >
                  {'ADRs'}
                </p>
              </div>
              <div style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between', gap: '12px' }}>
                <p
                  style={{
                    fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                    fontSize: '25px',
                    color: '#fef6e8',
                    lineHeight: '1.55',
                  }}
                >
                  {' ├─ glossary.md'}
                </p>
                <p
                  style={{
                    fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                    fontSize: '24px',
                    color: '#17e8be',
                  }}
                ></p>
              </div>
              <div style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between', gap: '12px' }}>
                <p
                  style={{
                    fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                    fontSize: '25px',
                    color: '#fef6e8',
                    lineHeight: '1.55',
                  }}
                >
                  {' └─ sessions/'}
                </p>
                <p
                  style={{
                    fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                    fontSize: '24px',
                    color: '#17e8be',
                  }}
                >
                  {'se consolida'}
                </p>
              </div>
              <div style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between', gap: '12px' }}>
                <p
                  style={{
                    fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                    fontSize: '25px',
                    color: '#8c8c8c',
                    lineHeight: '1.55',
                  }}
                >
                  {' └─ 2026-11-28.md'}
                </p>
                <p
                  style={{
                    fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                    fontSize: '24px',
                    color: '#17e8be',
                  }}
                ></p>
              </div>
            </div>
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0px',
              background: '#f6e9cf',
              border: '3px solid #0a0a0a',
              boxShadow: '6px 6px 0 #0a0a0a',
              padding: '20px 26px',
            }}
          >
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '28px',
                color: '#0a0a0a',
                lineHeight: '1.35',
              }}
            >
              <b>{'Promoción, no copia.'}</b>
              {' Sesión → proyecto si se repite. Proyecto → org solo con revisión.'}
            </p>
          </div>
        </div>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ alcances.cfg'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      >
        {'A escala'}
      </p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#ff0a55' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'23 / 35'}
      </p>
    </div>
  </div>
);

const IndexGrowthSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div style={{ position: 'relative', flex: '1', display: 'flex', flexDirection: 'column', gap: '28px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              fontWeight: '400',
              letterSpacing: '3px',
              color: '#c20842',
            }}
          >
            {'EL PROBLEMA DEL ÉXITO'}
          </p>
        </div>
        <h2
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '72px',
            fontWeight: '400',
            lineHeight: '1.08',
            color: '#0a0a0a',
          }}
        >
          {'El índice también tiene interés compuesto'}
        </h2>
      </div>
      <div style={{ flex: '1', display: 'flex', flexDirection: 'row', gap: '72px', alignItems: 'center' }}>
        <div style={{ position: 'relative', width: '860px', height: '540px' }}>
          <svg
            aria-label={'Barras del tamaño del índice que crecen cada mes y cruzan el límite de 200 líneas'}
            width={'860'}
            height={'480'}
            viewBox={'0 0 860 480'}
            style={{ position: 'absolute', left: '0', top: '0', width: '860px', height: '480px' }}
            shapeRendering={'crispEdges'}
          >
            <rect x={'0'} y={'466'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'0'} y={'452'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'0'} y={'438'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'73'} y={'466'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'73'} y={'452'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'73'} y={'438'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'73'} y={'424'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'147'} y={'466'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'147'} y={'452'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'147'} y={'438'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'147'} y={'424'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'147'} y={'410'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'147'} y={'396'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'220'} y={'466'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'220'} y={'452'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'220'} y={'438'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'220'} y={'424'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'220'} y={'410'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'220'} y={'396'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'220'} y={'382'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'220'} y={'368'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'294'} y={'466'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'294'} y={'452'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'294'} y={'438'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'294'} y={'424'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'294'} y={'410'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'294'} y={'396'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'294'} y={'382'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'294'} y={'368'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'294'} y={'354'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'294'} y={'340'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'367'} y={'466'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'367'} y={'452'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'367'} y={'438'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'367'} y={'424'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'367'} y={'410'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'367'} y={'396'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'367'} y={'382'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'367'} y={'368'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'367'} y={'354'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'367'} y={'340'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'367'} y={'326'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'367'} y={'312'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'441'} y={'466'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'441'} y={'452'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'441'} y={'438'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'441'} y={'424'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'441'} y={'410'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'441'} y={'396'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'441'} y={'382'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'441'} y={'368'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'441'} y={'354'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'441'} y={'340'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'441'} y={'326'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'441'} y={'312'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'441'} y={'298'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'441'} y={'284'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'514'} y={'466'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'514'} y={'452'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'514'} y={'438'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'514'} y={'424'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'514'} y={'410'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'514'} y={'396'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'514'} y={'382'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'514'} y={'368'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'514'} y={'354'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'514'} y={'340'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'514'} y={'326'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'514'} y={'312'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'514'} y={'298'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'514'} y={'284'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'514'} y={'270'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'514'} y={'256'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'514'} y={'242'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'588'} y={'466'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'588'} y={'452'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'588'} y={'438'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'588'} y={'424'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'588'} y={'410'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'588'} y={'396'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'588'} y={'382'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'588'} y={'368'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'588'} y={'354'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'588'} y={'340'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'588'} y={'326'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'588'} y={'312'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'588'} y={'298'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'588'} y={'284'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'588'} y={'270'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'588'} y={'256'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'588'} y={'242'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'588'} y={'228'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'588'} y={'214'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'588'} y={'200'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'661'} y={'466'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'661'} y={'452'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'661'} y={'438'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'661'} y={'424'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'661'} y={'410'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'661'} y={'396'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'661'} y={'382'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'661'} y={'368'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'661'} y={'354'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'661'} y={'340'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'661'} y={'326'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'661'} y={'312'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'661'} y={'298'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'661'} y={'284'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'661'} y={'270'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'661'} y={'256'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'661'} y={'242'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'661'} y={'228'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'661'} y={'214'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'661'} y={'200'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'661'} y={'186'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'661'} y={'172'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'661'} y={'158'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'735'} y={'466'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'735'} y={'452'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'735'} y={'438'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'735'} y={'424'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'735'} y={'410'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'735'} y={'396'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'735'} y={'382'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'735'} y={'368'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'735'} y={'354'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'735'} y={'340'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'735'} y={'326'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'735'} y={'312'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'735'} y={'298'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'735'} y={'284'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'735'} y={'270'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'735'} y={'256'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'735'} y={'242'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'735'} y={'228'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'735'} y={'214'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'735'} y={'200'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'735'} y={'186'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'735'} y={'172'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'735'} y={'158'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'735'} y={'144'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'735'} y={'130'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'735'} y={'116'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'735'} y={'102'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'808'} y={'466'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'808'} y={'452'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'808'} y={'438'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'808'} y={'424'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'808'} y={'410'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'808'} y={'396'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'808'} y={'382'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'808'} y={'368'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'808'} y={'354'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'808'} y={'340'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'808'} y={'326'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'808'} y={'312'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'808'} y={'298'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'808'} y={'284'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'808'} y={'270'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'808'} y={'256'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'808'} y={'242'} width={'52'} height={'11'} fill={'#0a0a0a'} />
            <rect x={'808'} y={'228'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'808'} y={'214'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'808'} y={'200'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'808'} y={'186'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'808'} y={'172'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'808'} y={'158'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'808'} y={'144'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'808'} y={'130'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'808'} y={'116'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'808'} y={'102'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'808'} y={'88'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'808'} y={'74'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'808'} y={'60'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'808'} y={'46'} width={'52'} height={'11'} fill={'#ff0a55'} />
            <rect x={'0'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'26'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'52'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'78'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'104'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'130'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'156'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'182'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'208'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'234'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'260'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'286'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'312'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'338'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'364'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'390'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'416'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'442'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'468'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'494'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'520'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'546'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'572'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'598'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'624'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'650'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'676'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'702'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'728'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'754'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'780'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'806'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'832'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
            <rect x={'858'} y={'234'} width={'16'} height={'4'} fill={'#c20842'} />
          </svg>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              color: '#c20842',
              position: 'absolute',
              left: '0',
              top: '188px',
              width: '300px',
              fontWeight: '400',
              background: '#fef6e8',
              padding: '0 8px 0 0',
            }}
          >
            {'200 líneas · 25 KB'}
          </p>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              color: '#ff0a55',
              position: 'absolute',
              left: '330px',
              top: '40px',
              width: '300px',
              fontWeight: '400',
              textAlign: 'right',
            }}
          >
            {'no se carga →'}
          </p>
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '24px',
              color: '#0a0a0a',
              position: 'absolute',
              left: '0',
              top: '496px',
              width: '140px',
            }}
          >
            {'mes 1'}
          </p>
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '24px',
              color: '#0a0a0a',
              position: 'absolute',
              left: '720px',
              top: '496px',
              width: '140px',
              textAlign: 'right',
            }}
          >
            {'mes 12'}
          </p>
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '24px',
              color: '#8c8c8c',
              position: 'absolute',
              left: '280px',
              top: '496px',
              width: '300px',
              textAlign: 'center',
            }}
          >
            {'curva ilustrativa'}
          </p>
        </div>
        <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '22px' }}>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
              borderTop: '4px solid #0a0a0a',
              padding: '16px 0 0',
            }}
          >
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '29px',
                color: '#c20842',
                fontWeight: '400',
                letterSpacing: '1px',
              }}
            >
              {'Claude Code'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '28px',
                color: '#0a0a0a',
                lineHeight: '1.3',
              }}
            >
              {'Su auto memory carga solo las primeras 200 líneas o 25 KB de MEMORY.md al iniciar.'}
            </p>
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
              borderTop: '4px solid #0a0a0a',
              padding: '16px 0 0',
            }}
          >
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '29px',
                color: '#c20842',
                fontWeight: '400',
                letterSpacing: '1px',
              }}
            >
              {'Thoughtworks Radar'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '28px',
                color: '#0a0a0a',
                lineHeight: '1.3',
              }}
            >
              {
                'Marca el “agent instruction bloat” como algo a evitar: los archivos de contexto crecen hasta contradecirse.'
              }
            </p>
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
              borderTop: '4px solid #0a0a0a',
              padding: '16px 0 0',
            }}
          >
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '29px',
                color: '#c20842',
                fontWeight: '400',
                letterSpacing: '1px',
              }}
            >
              {'ETH Zürich'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '28px',
                color: '#0a0a0a',
                lineHeight: '1.3',
              }}
            >
              {
                'Los AGENTS.md generados por un LLM bajaron el éxito en 5 de 8 configuraciones y subieron el costo ~20%.'
              }
            </p>
          </div>
        </div>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ MEMORY.md — 358 líneas'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      >
        {'A escala'}
      </p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#ff0a55' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'24 / 35'}
      </p>
    </div>
  </div>
);

const IndexTiersSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div style={{ position: 'relative', flex: '1', display: 'flex', flexDirection: 'column', gap: '32px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              fontWeight: '400',
              letterSpacing: '3px',
              color: '#c20842',
            }}
          >
            {'LA SOLUCIÓN'}
          </p>
        </div>
        <h2
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '72px',
            fontWeight: '400',
            lineHeight: '1.08',
            color: '#0a0a0a',
          }}
        >
          {'Un índice de índices'}
        </h2>
      </div>
    </div>
    <Steps>
      <Step duration={380}>
        <div data-fx="rise" style={{ position: 'absolute', left: '128px', top: '280px', width: '1664px' }}>
          <div
            style={{
              height: '170px',
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'stretch',
              border: '3px solid #0a0a0a',
              background: '#ff0a55',
              boxShadow: '6px 6px 0 #0a0a0a',
            }}
          >
            <div
              style={{
                width: '260px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                gap: '8px',
                padding: '20px 24px',
                borderRight: '3px solid #0a0a0a',
              }}
            >
              <p
                style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '26px', color: '#0a0a0a' }}
              >
                {'N0'}
              </p>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '29px',
                  color: '#0a0a0a',
                  fontWeight: '400',
                }}
              >
                {'SIEMPRE'}
              </p>
            </div>
            <div
              style={{
                flex: '1',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                gap: '14px',
                padding: '20px 28px',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'row', gap: '12px' }}>
                <p
                  style={{
                    fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                    fontSize: '24px',
                    color: '#fef6e8',
                    background: '#0a0a0a',
                    padding: '6px 16px',
                  }}
                >
                  {'AGENTS.md'}
                </p>
                <p
                  style={{
                    fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                    fontSize: '24px',
                    color: '#fef6e8',
                    background: '#0a0a0a',
                    padding: '6px 16px',
                  }}
                >
                  {'CLAUDE.md'}
                </p>
              </div>
              <p
                style={{
                  fontFamily: "'Space Grotesk', Arial, sans-serif",
                  fontSize: '28px',
                  color: '#0a0a0a',
                  lineHeight: '1.3',
                }}
              >
                {'≤ 200 líneas: qué es, reglas duras, mapa.'}
              </p>
            </div>
          </div>
        </div>
      </Step>
    </Steps>
    <Steps>
      <Step duration={380}>
        <div data-fx="rise" style={{ position: 'absolute', left: '128px', top: '490px', width: '1664px' }}>
          <div
            style={{
              height: '170px',
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'stretch',
              border: '3px solid #0a0a0a',
              background: '#f6e9cf',
              boxShadow: '6px 6px 0 #0a0a0a',
            }}
          >
            <div
              style={{
                width: '260px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                gap: '8px',
                padding: '20px 24px',
                borderRight: '3px solid #0a0a0a',
              }}
            >
              <p
                style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '26px', color: '#0a0a0a' }}
              >
                {'N1'}
              </p>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '29px',
                  color: '#0a0a0a',
                  fontWeight: '400',
                }}
              >
                {'AL ENTRAR'}
              </p>
            </div>
            <div
              style={{
                flex: '1',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                gap: '14px',
                padding: '20px 28px',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'row', gap: '12px' }}>
                <p
                  style={{
                    fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                    fontSize: '24px',
                    color: '#fef6e8',
                    background: '#0a0a0a',
                    padding: '6px 16px',
                  }}
                >
                  {'docs/adr/INDEX.md'}
                </p>
                <p
                  style={{
                    fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                    fontSize: '24px',
                    color: '#fef6e8',
                    background: '#0a0a0a',
                    padding: '6px 16px',
                  }}
                >
                  {'services/pagos/AGENTS.md'}
                </p>
              </div>
              <p
                style={{
                  fontFamily: "'Space Grotesk', Arial, sans-serif",
                  fontSize: '28px',
                  color: '#0a0a0a',
                  lineHeight: '1.3',
                }}
              >
                {'Una línea por documento: título, estado, summary.'}
              </p>
            </div>
          </div>
        </div>
        <div data-fx="rise" style={{ position: 'absolute', left: '246px', top: '452px', width: '24px' }}>
          <Shape kind={'arrow-down'} color={'#0a0a0a'} width={24} height={34} />
        </div>
      </Step>
    </Steps>
    <Steps>
      <Step duration={380}>
        <div data-fx="rise" style={{ position: 'absolute', left: '128px', top: '700px', width: '1664px' }}>
          <div
            style={{
              height: '170px',
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'stretch',
              border: '3px solid #0a0a0a',
              background: '#fef6e8',
              boxShadow: '6px 6px 0 #0a0a0a',
            }}
          >
            <div
              style={{
                width: '260px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                gap: '8px',
                padding: '20px 24px',
                borderRight: '3px solid #0a0a0a',
              }}
            >
              <p
                style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '26px', color: '#0a0a0a' }}
              >
                {'N2'}
              </p>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '29px',
                  color: '#0a0a0a',
                  fontWeight: '400',
                }}
              >
                {'SI LO TOCA'}
              </p>
            </div>
            <div
              style={{
                flex: '1',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                gap: '14px',
                padding: '20px 28px',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'row', gap: '12px' }}>
                <p
                  style={{
                    fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                    fontSize: '24px',
                    color: '#0a0a0a',
                    background: '#f6e9cf',
                    padding: '6px 16px',
                  }}
                >
                  {'0001.md'}
                </p>
                <p
                  style={{
                    fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                    fontSize: '24px',
                    color: '#0a0a0a',
                    background: '#f6e9cf',
                    padding: '6px 16px',
                  }}
                >
                  {'…'}
                </p>
                <p
                  style={{
                    fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                    fontSize: '24px',
                    color: '#0a0a0a',
                    background: '#f6e9cf',
                    padding: '6px 16px',
                  }}
                >
                  {'0347.md'}
                </p>
              </div>
              <p
                style={{
                  fontFamily: "'Space Grotesk', Arial, sans-serif",
                  fontSize: '28px',
                  color: '#0a0a0a',
                  lineHeight: '1.3',
                }}
              >
                {'El documento completo, solo si la tarea lo necesita.'}
              </p>
            </div>
          </div>
        </div>
        <div data-fx="rise" style={{ position: 'absolute', left: '246px', top: '662px', width: '24px' }}>
          <Shape kind={'arrow-down'} color={'#0a0a0a'} width={24} height={34} />
        </div>
      </Step>
    </Steps>
    <div style={{ position: 'absolute', left: '128px', top: '905px', width: '1664px' }}>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '26px', color: '#5f5a52' }}>
        {'Lo demás, en el apéndice: índices generados, archivo y consolidación.'}
      </p>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ INDEX.md'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      >
        {'A escala'}
      </p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#ff0a55' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'25 / 35'}
      </p>
    </div>
  </div>
);

const AuditPipelineSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div style={{ position: 'relative', flex: '1', display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              fontWeight: '400',
              letterSpacing: '3px',
              color: '#c20842',
            }}
          >
            {'SOFTWARE FACTORIES'}
          </p>
        </div>
        <h2
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '72px',
            fontWeight: '400',
            lineHeight: '1.08',
            color: '#0a0a0a',
          }}
        >
          {'¿Quién audita al que escribe la memoria?'}
        </h2>
      </div>
      <div style={{ flex: '1', display: 'flex', flexDirection: 'row', gap: '14px', alignItems: 'stretch' }}>
        <div
          style={{
            flex: '1',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            background: '#f6e9cf',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
            padding: '26px 26px',
          }}
        >
          <p style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '28px', color: '#c20842' }}>
            {'01'}
          </p>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '43px',
              color: '#0a0a0a',
              fontWeight: '400',
            }}
          >
            {'Agente propone'}
          </p>
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '26px',
              color: '#0a0a0a',
              lineHeight: '1.35',
              flex: '1',
            }}
          >
            {'Escribe el ADR con estado proposed y proposed-by: agent.'}
          </p>
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '24px',
              color: '#fef6e8',
              background: '#0a0a0a',
              padding: '6px 16px',
              alignSelf: 'flex-start',
            }}
          >
            {'status: proposed'}
          </p>
        </div>
        <Shape kind={'arrow-right'} color={'#0a0a0a'} width={34} height={17} alignSelf="center" />
        <div
          style={{
            flex: '1',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            background: '#f6e9cf',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
            padding: '26px 26px',
          }}
        >
          <p style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '28px', color: '#c20842' }}>
            {'02'}
          </p>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '43px',
              color: '#0a0a0a',
              fontWeight: '400',
            }}
          >
            {'CI valida'}
          </p>
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '26px',
              color: '#0a0a0a',
              lineHeight: '1.35',
              flex: '1',
            }}
          >
            {'Template completo, links vivos, sin choques con ADRs vigentes y con una Confirmación ejecutable.'}
          </p>
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '24px',
              color: '#fef6e8',
              background: '#0a0a0a',
              padding: '6px 16px',
              alignSelf: 'flex-start',
            }}
          >
            {'status: lint'}
          </p>
        </div>
        <Shape kind={'arrow-right'} color={'#0a0a0a'} width={34} height={17} alignSelf="center" />
        <div
          style={{
            flex: '1',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            background: '#f6e9cf',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
            padding: '26px 26px',
          }}
        >
          <p style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '28px', color: '#c20842' }}>
            {'03'}
          </p>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '43px',
              color: '#0a0a0a',
              fontWeight: '400',
            }}
          >
            {'Auditor'}
          </p>
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '26px',
              color: '#0a0a0a',
              lineHeight: '1.35',
              flex: '1',
            }}
          >
            {'Otro modelo, con contexto limpio: ¿el código cumple lo que dice? ¿Siguen vigentes sus supuestos?'}
          </p>
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '24px',
              color: '#fef6e8',
              background: '#0a0a0a',
              padding: '6px 16px',
              alignSelf: 'flex-start',
            }}
          >
            {'status: review'}
          </p>
        </div>
        <Shape kind={'arrow-right'} color={'#0a0a0a'} width={34} height={17} alignSelf="center" />
        <div
          style={{
            flex: '1',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            background: '#0e5c3a',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
            padding: '26px 26px',
          }}
        >
          <p style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '28px', color: '#fef6e8' }}>
            {'04'}
          </p>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '43px',
              color: '#fef6e8',
              fontWeight: '400',
            }}
          >
            {'Persona decide'}
          </p>
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '26px',
              color: '#fef6e8',
              lineHeight: '1.35',
              flex: '1',
            }}
          >
            {'Solo donde el riesgo lo pide (ver la matriz).'}
          </p>
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '24px',
              color: '#fef6e8',
              background: '#0a0a0a',
              padding: '6px 16px',
              alignSelf: 'flex-start',
            }}
          >
            {'status: accepted'}
          </p>
        </div>
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          gap: '28px',
          background: '#0a0a0a',
          padding: '20px 32px',
          boxShadow: '6px 6px 0 #ff0a55',
        }}
      >
        <p style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '24px', color: '#ff0a55' }}>
          {'EN MI CASO'}
        </p>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '34px',
            color: '#fef6e8',
            fontWeight: '400',
            flex: '1',
            lineHeight: '1.3',
          }}
        >
          {
            'El ADR innecesario del intento 2 lo encontré y lo borré a mano. Este flujo pone filtros antes de que llegue a una persona.'
          }
        </p>
      </div>
      <p
        style={{
          fontFamily: "'Space Grotesk', Arial, sans-serif",
          fontSize: '26px',
          color: '#0a0a0a',
          lineHeight: '1.35',
        }}
      >
        {
          'Un estudio con 980 ADRs de 109 proyectos encontró que los LLMs sí ayudan a detectar violaciones: el auditor filtra, no juzga.'
        }
      </p>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ confianza.pipeline'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      >
        {'A escala'}
      </p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#ff0a55' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'26 / 35'}
      </p>
    </div>
  </div>
);

const AuditMatrixSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div style={{ position: 'relative', flex: '1', display: 'flex', flexDirection: 'column', gap: '32px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              fontWeight: '400',
              letterSpacing: '3px',
              color: '#c20842',
            }}
          >
            {'SOFTWARE FACTORIES'}
          </p>
        </div>
        <h2
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '72px',
            fontWeight: '400',
            lineHeight: '1.08',
            color: '#0a0a0a',
          }}
        >
          {'¿Dónde revisa una persona?'}
        </h2>
      </div>
    </div>
    <Steps>
      <Step duration={380}>
        <div data-fx="rise" style={{ position: 'absolute', left: '288px', top: '580px', width: '520px' }}>
          <div
            style={{
              height: '270px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              background: '#fef6e8',
              border: '3px solid #0a0a0a',
              padding: '24px 28px',
            }}
          >
            <div
              style={{
                display: 'flex',
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: '12px',
              }}
            >
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '40px',
                  color: '#0a0a0a',
                  fontWeight: '400',
                  lineHeight: '1.1',
                  flex: '1',
                }}
              >
                {'Acepta con CI + auditor'}
              </p>
            </div>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '26px',
                color: '#0a0a0a',
                lineHeight: '1.35',
              }}
            >
              {'Si pasa los checks y el auditor, entra solo. Si falla, un revert lo deshace.'}
            </p>
          </div>
        </div>
      </Step>
    </Steps>
    <Steps>
      <Step duration={380}>
        <div data-fx="rise" style={{ position: 'absolute', left: '288px', top: '290px', width: '520px' }}>
          <div
            style={{
              height: '270px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              background: '#f6e9cf',
              border: '3px solid #0a0a0a',
              padding: '24px 28px',
            }}
          >
            <div
              style={{
                display: 'flex',
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: '12px',
              }}
            >
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '40px',
                  color: '#0a0a0a',
                  fontWeight: '400',
                  lineHeight: '1.1',
                  flex: '1',
                }}
              >
                {'Revisa la Confirmación'}
              </p>
              <Icon char={'\uf184'} color={'#0a0a0a'} size={40} />
            </div>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '26px',
                color: '#0a0a0a',
                lineHeight: '1.35',
              }}
            >
              {'No leas la prosa: revisa que el test sea correcto.'}
            </p>
          </div>
        </div>
      </Step>
    </Steps>
    <Steps>
      <Step duration={380}>
        <div data-fx="rise" style={{ position: 'absolute', left: '828px', top: '580px', width: '520px' }}>
          <div
            style={{
              height: '270px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              background: '#f6e9cf',
              border: '3px solid #0a0a0a',
              padding: '24px 28px',
            }}
          >
            <div
              style={{
                display: 'flex',
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: '12px',
              }}
            >
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '40px',
                  color: '#0a0a0a',
                  fontWeight: '400',
                  lineHeight: '1.1',
                  flex: '1',
                }}
              >
                {'Una persona aprueba'}
              </p>
              <Icon char={'\uf108'} color={'#0a0a0a'} size={40} />
            </div>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '26px',
                color: '#0a0a0a',
                lineHeight: '1.35',
              }}
            >
              {'El auditor resume riesgos y alternativas.'}
            </p>
          </div>
        </div>
      </Step>
    </Steps>
    <Steps>
      <Step duration={380}>
        <div data-fx="rise" style={{ position: 'absolute', left: '828px', top: '290px', width: '520px' }}>
          <div
            style={{
              height: '270px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              background: '#0e5c3a',
              border: '3px solid #0a0a0a',
              padding: '24px 28px',
            }}
          >
            <div
              style={{
                display: 'flex',
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: '12px',
              }}
            >
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '40px',
                  color: '#fef6e8',
                  fontWeight: '400',
                  lineHeight: '1.1',
                  flex: '1',
                }}
              >
                {'Siempre una persona'}
              </p>
              <Icon char={'\uf108'} color={'#fef6e8'} size={40} />
            </div>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '26px',
                color: '#fef6e8',
                lineHeight: '1.35',
              }}
            >
              {'Lo que no se deshace con un revert.'}
            </p>
            <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#fef6e8' }}>
              {'auth · datos · dinero · contratos'}
            </p>
          </div>
        </div>
      </Step>
    </Steps>
    <div style={{ position: 'absolute', left: '128px', top: '300px', width: '140px' }}>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          fontWeight: '400',
          textAlign: 'right',
        }}
      >
        {'TODO EL SISTEMA'}
      </p>
    </div>
    <div style={{ position: 'absolute', left: '128px', top: '780px', width: '140px' }}>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          fontWeight: '400',
          textAlign: 'right',
        }}
      >
        {'UN MÓDULO'}
      </p>
    </div>
    <div style={{ position: 'absolute', left: '288px', top: '864px', width: '1060px' }}>
      <div style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between' }}>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            color: '#0a0a0a',
            fontWeight: '400',
          }}
        >
          {'SE REVIERTE FÁCIL'}
        </p>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            color: '#0a0a0a',
            fontWeight: '400',
          }}
        >
          {'NO HAY VUELTA ATRÁS'}
        </p>
      </div>
    </div>
    <Steps>
      <Step duration={380}>
        <div data-fx="rise" style={{ position: 'absolute', left: '1388px', top: '290px', width: '404px' }}>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '18px',
              background: '#0a0a0a',
              border: '3px solid #0a0a0a',
              boxShadow: '6px 6px 0 #0e5c3a',
              padding: '28px 30px',
            }}
          >
            <Icon char={'\uf108'} color={'#fef6e8'} size={48} />
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '29px',
                color: '#ff0a55',
                fontWeight: '400',
                letterSpacing: '2px',
              }}
            >
              {'Regla de oro'}
            </p>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '43px',
                color: '#fef6e8',
                fontWeight: '400',
                lineHeight: '1.2',
              }}
            >
              {'Un agente propone. Solo una persona acepta.'}
            </p>
            <p
              style={{
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                fontSize: '24px',
                color: '#0a0a0a',
                background: '#fef6e8',
                padding: '6px 16px',
              }}
            >
              {'CODEOWNERS · docs/adr/'}
            </p>
          </div>
        </div>
      </Step>
    </Steps>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ triage.xls'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      >
        {'A escala'}
      </p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#ff0a55' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'27 / 35'}
      </p>
    </div>
  </div>
);

const MicroArchSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div style={{ position: 'relative', flex: '1', display: 'flex', flexDirection: 'column', gap: '32px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              fontWeight: '400',
              letterSpacing: '3px',
              color: '#c20842',
            }}
          >
            {'DE MONOLITO A MICROSERVICIOS'}
          </p>
        </div>
        <h2
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '72px',
            fontWeight: '400',
            lineHeight: '1.08',
            color: '#0a0a0a',
          }}
        >
          {'Un servicio de manuales'}
        </h2>
      </div>
    </div>
    <Steps>
      <Step duration={380}>
        <div data-fx="rise" style={{ position: 'absolute', left: '128px', top: '290px', width: '470px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
                background: '#f6e9cf',
                border: '3px solid #0a0a0a',
                boxShadow: '6px 6px 0 #0a0a0a',
                padding: '18px 24px',
              }}
            >
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '36px',
                  color: '#0a0a0a',
                  fontWeight: '400',
                }}
              >
                {'pagos-api/'}
              </p>
              <p
                style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#0a0a0a' }}
              >
                {'ADRs · AGENTS.md · contrato'}
              </p>
            </div>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
                background: '#f6e9cf',
                border: '3px solid #0a0a0a',
                boxShadow: '6px 6px 0 #0a0a0a',
                padding: '18px 24px',
              }}
            >
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '36px',
                  color: '#0a0a0a',
                  fontWeight: '400',
                }}
              >
                {'usuarios-api/'}
              </p>
              <p
                style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#0a0a0a' }}
              >
                {'ADRs · AGENTS.md · contrato'}
              </p>
            </div>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
                background: '#f6e9cf',
                border: '3px solid #0a0a0a',
                boxShadow: '6px 6px 0 #0a0a0a',
                padding: '18px 24px',
              }}
            >
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '36px',
                  color: '#0a0a0a',
                  fontWeight: '400',
                }}
              >
                {'envios-api/'}
              </p>
              <p
                style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#0a0a0a' }}
              >
                {'ADRs · AGENTS.md · contrato'}
              </p>
            </div>
            <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
              {'la verdad vive junto al código'}
            </p>
          </div>
        </div>
      </Step>
    </Steps>
    <Steps>
      <Step duration={380}>
        <div data-fx="rise" style={{ position: 'absolute', left: '628px', top: '330px', width: '640px' }}>
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '18px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '27px',
                  color: '#c20842',
                  fontWeight: '400',
                }}
              >
                {'CI publica'}
              </p>
              <Shape kind={'arrow-right'} color={'#0a0a0a'} width={64} height={32} />
            </div>
            <div style={{ flex: '1' }}>
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '16px',
                  background: '#ff0a55',
                  border: '3px solid #0a0a0a',
                  boxShadow: '6px 6px 0 #0a0a0a',
                  padding: '30px 32px',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
                  <Icon char={'\uf199'} color={'#0a0a0a'} size={48} />
                  <p
                    style={{
                      fontFamily: "'Jersey 15', 'Courier New', monospace",
                      fontSize: '43px',
                      color: '#0a0a0a',
                      fontWeight: '400',
                    }}
                  >
                    {'manuales.svc'}
                  </p>
                </div>
                <p
                  style={{
                    fontFamily: "'Space Grotesk', Arial, sans-serif",
                    fontSize: '28px',
                    color: '#0a0a0a',
                    lineHeight: '1.3',
                  }}
                >
                  {'Catálogo y dueños'}
                </p>
                <p
                  style={{
                    fontFamily: "'Space Grotesk', Arial, sans-serif",
                    fontSize: '28px',
                    color: '#0a0a0a',
                    lineHeight: '1.3',
                  }}
                >
                  {'ADRs vigentes + índice'}
                </p>
                <p
                  style={{
                    fontFamily: "'Space Grotesk', Arial, sans-serif",
                    fontSize: '28px',
                    color: '#0a0a0a',
                    lineHeight: '1.3',
                  }}
                >
                  {'Contratos y búsqueda'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </Step>
    </Steps>
    <Steps>
      <Step duration={380}>
        <div data-fx="rise" style={{ position: 'absolute', left: '1298px', top: '290px', width: '494px' }}>
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '18px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
              <p
                style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '24px', color: '#c20842' }}
              >
                {'MCP'}
              </p>
              <Shape kind={'arrow-right'} color={'#0a0a0a'} width={64} height={32} />
            </div>
            <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '22px' }}>
              <Icon char={'\uf14f'} color={'#0a0a0a'} size={44} />
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '34px',
                  color: '#fef6e8',
                  background: '#0a0a0a',
                  padding: '16px 24px',
                  fontWeight: '400',
                  boxShadow: '6px 6px 0 #ff0a55',
                }}
              >
                {'Claude Code'}
              </p>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '34px',
                  color: '#fef6e8',
                  background: '#0a0a0a',
                  padding: '16px 24px',
                  fontWeight: '400',
                  boxShadow: '6px 6px 0 #ff0a55',
                }}
              >
                {'Codex'}
              </p>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '34px',
                  color: '#fef6e8',
                  background: '#0a0a0a',
                  padding: '16px 24px',
                  fontWeight: '400',
                  boxShadow: '6px 6px 0 #ff0a55',
                }}
              >
                {'Cursor · Devin'}
              </p>
              <p
                style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}
              >
                {'en cualquier repo'}
              </p>
            </div>
          </div>
        </div>
      </Step>
    </Steps>
    <div style={{ position: 'absolute', left: '128px', top: '880px', width: '1664px' }}>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '26px', color: '#5f5a52' }}>
        {'Ya existe la pieza: Backstage y Red Hat Developer Hub exponen su catálogo y docs como herramientas MCP.'}
      </p>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ arquitectura.drw'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      >
        {'A escala'}
      </p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#ff0a55' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'28 / 35'}
      </p>
    </div>
  </div>
);

const DivCierreSlide: Page = () => (
  <div className="osa" style={{ background: '#0e5c3a' }}>
    <svg
      xmlns={'http://www.w3.org/2000/svg'}
      viewBox={'0 0 1920 1080'}
      shapeRendering={'crispEdges'}
      aria-label={'Fondo verde con copos y árboles pixelados'}
      style={{ position: 'absolute', top: '0', left: '0', width: '1920px', height: '1080px' }}
    >
      <defs>
        <pattern x={'0'} y={'0'} width={'240'} height={'240'} patternUnits={'userSpaceOnUse'}>
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'54'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'165'} y={'130'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'150'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'180'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'160'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'120'} y={'40'} width={'4'} height={'4'} fill={'#0b4f32'} />
          <rect x={'60'} y={'170'} width={'4'} height={'4'} fill={'#0b4f32'} />
          <rect x={'220'} y={'80'} width={'4'} height={'4'} fill={'#5e1a2c'} />
        </pattern>
      </defs>
      <rect width={'1920'} height={'1080'} fill={'#0e5c3a'} />
      <rect width={'1920'} height={'1080'} fill={'url(#pat-div-cierre)'} />
    </svg>
    <div
      style={{
        position: 'absolute',
        top: '300px',
        left: '140px',
        width: '1180px',
        display: 'flex',
        flexDirection: 'column',
        background: '#fef6e8',
        border: '4px solid #0a0a0a',
        boxShadow: '12px 12px 0 #0a0a0a',
      }}
    >
      <div
        style={{
          height: '52px',
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          padding: '0 18px',
          background: 'repeating-linear-gradient(180deg, #fef6e8 0, #fef6e8 5px, #0a0a0a 5px, #0a0a0a 8px)',
          borderBottom: '4px solid #0a0a0a',
        }}
      >
        <div
          style={{
            width: '30px',
            height: '30px',
            display: 'flex',
            flexDirection: 'column',
            background: '#fef6e8',
            border: '4px solid #0a0a0a',
          }}
        ></div>
        <div style={{ flex: '1' }}></div>
        <p
          style={{
            padding: '0 22px',
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            fontWeight: '400',
            color: '#0a0a0a',
            background: '#fef6e8',
          }}
        >
          {'Copiando…'}
        </p>
        <div style={{ flex: '1' }}></div>
        <div
          style={{
            width: '30px',
            height: '30px',
            display: 'flex',
            flexDirection: 'column',
            background: '#fef6e8',
            border: '4px solid #0a0a0a',
          }}
        ></div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '44px', flex: '1', padding: '56px 64px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', gap: '48px', alignItems: 'start' }}>
          <p
            style={{
              fontFamily: "'Press Start 2P', 'Courier New', monospace",
              fontSize: '120px',
              lineHeight: '1',
              color: '#ff0a55',
              textShadow: '8px 8px 0 #0a0a0a',
            }}
          >
            {'04'}
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', flex: '1' }}>
            <h2
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '99px',
                fontWeight: '400',
                lineHeight: '1',
                color: '#0a0a0a',
              }}
            >
              {'Cierre'}
            </h2>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '32px',
                lineHeight: '1.35',
                color: '#0a0a0a',
              }}
            >
              {'Qué cambió y qué aprendimos.'}
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'row', gap: '10px' }}>
          <div
            style={{
              width: '66px',
              height: '40px',
              display: 'flex',
              flexDirection: 'column',
              background: '#ff0a55',
              border: '4px solid #0a0a0a',
            }}
          ></div>
          <div
            style={{
              width: '66px',
              height: '40px',
              display: 'flex',
              flexDirection: 'column',
              background: '#ff0a55',
              border: '4px solid #0a0a0a',
            }}
          ></div>
          <div
            style={{
              width: '66px',
              height: '40px',
              display: 'flex',
              flexDirection: 'column',
              background: '#ff0a55',
              border: '4px solid #0a0a0a',
            }}
          ></div>
          <div
            style={{
              width: '66px',
              height: '40px',
              display: 'flex',
              flexDirection: 'column',
              background: '#ff0a55',
              border: '4px solid #0a0a0a',
            }}
          ></div>
          <div
            style={{
              width: '66px',
              height: '40px',
              display: 'flex',
              flexDirection: 'column',
              background: '#ff0a55',
              border: '4px solid #0a0a0a',
            }}
          ></div>
          <div
            style={{
              width: '66px',
              height: '40px',
              display: 'flex',
              flexDirection: 'column',
              background: '#ff0a55',
              border: '4px solid #0a0a0a',
            }}
          ></div>
          <div
            style={{
              width: '66px',
              height: '40px',
              display: 'flex',
              flexDirection: 'column',
              background: '#ff0a55',
              border: '4px solid #0a0a0a',
            }}
          ></div>
          <div
            style={{
              width: '66px',
              height: '40px',
              display: 'flex',
              flexDirection: 'column',
              background: '#ff0a55',
              border: '4px solid #0a0a0a',
            }}
          ></div>
          <div
            style={{
              width: '66px',
              height: '40px',
              display: 'flex',
              flexDirection: 'column',
              background: '#ff0a55',
              border: '4px solid #0a0a0a',
            }}
          ></div>
          <div
            style={{
              width: '66px',
              height: '40px',
              display: 'flex',
              flexDirection: 'column',
              background: '#ff0a55',
              border: '4px solid #0a0a0a',
            }}
          ></div>
          <div
            style={{
              width: '66px',
              height: '40px',
              display: 'flex',
              flexDirection: 'column',
              background: '#ff0a55',
              border: '4px solid #0a0a0a',
            }}
          ></div>
          <div
            style={{
              width: '66px',
              height: '40px',
              display: 'flex',
              flexDirection: 'column',
              background: '#ff0a55',
              border: '4px solid #0a0a0a',
            }}
          ></div>
        </div>
        <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '26px', color: '#0a0a0a' }}>
          {'Copiando sabiduría al repo… acto 4 de 4'}
        </p>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        top: '130px',
        left: '1480px',
        width: '340px',
        height: '860px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'center' }}>
        <svg
          xmlns={'http://www.w3.org/2000/svg'}
          viewBox={'0 0 72 54'}
          shapeRendering={'crispEdges'}
          aria-label={'Carpeta'}
          style={{ width: '72px', height: '54px' }}
        >
          <rect x={'6'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
        </svg>
        <p
          style={{
            padding: '2px 12px',
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            fontWeight: '400',
            color: '#fef6e8',
            background: '#0a0a0a',
          }}
        >
          {'Problema'}
        </p>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'center' }}>
        <svg
          xmlns={'http://www.w3.org/2000/svg'}
          viewBox={'0 0 72 54'}
          shapeRendering={'crispEdges'}
          aria-label={'Carpeta'}
          style={{ width: '72px', height: '54px' }}
        >
          <rect x={'6'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
        </svg>
        <p
          style={{
            padding: '2px 12px',
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            fontWeight: '400',
            color: '#fef6e8',
            background: '#0a0a0a',
          }}
        >
          {'Idea'}
        </p>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'center' }}>
        <svg
          xmlns={'http://www.w3.org/2000/svg'}
          viewBox={'0 0 72 54'}
          shapeRendering={'crispEdges'}
          aria-label={'Carpeta'}
          style={{ width: '72px', height: '54px' }}
        >
          <rect x={'6'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
        </svg>
        <p
          style={{
            padding: '2px 12px',
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            fontWeight: '400',
            color: '#fef6e8',
            background: '#0a0a0a',
          }}
        >
          {'Lo que hicimos'}
        </p>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'center' }}>
        <svg
          xmlns={'http://www.w3.org/2000/svg'}
          viewBox={'0 0 72 54'}
          shapeRendering={'crispEdges'}
          aria-label={'Carpeta'}
          style={{ width: '72px', height: '54px' }}
        >
          <rect x={'6'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'18'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'24'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'30'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'36'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'12'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'18'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'24'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'30'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'54'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'60'} y={'42'} width={'6'} height={'6'} fill={'#fef6e8'} />
          <rect x={'66'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
        </svg>
        <p
          style={{
            padding: '2px 12px',
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            fontWeight: '400',
            color: '#fef6e8',
            background: '#0a0a0a',
          }}
        >
          {'A escala'}
        </p>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'center' }}>
        <svg
          xmlns={'http://www.w3.org/2000/svg'}
          viewBox={'0 0 72 54'}
          shapeRendering={'crispEdges'}
          aria-label={'Carpeta'}
          style={{ width: '72px', height: '54px' }}
        >
          <rect x={'6'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'0'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'6'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'12'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'12'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'18'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'24'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'30'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'36'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'42'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'48'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'54'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'60'} y={'18'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'66'} y={'18'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'12'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'18'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'24'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'30'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'36'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'42'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'48'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'54'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'60'} y={'24'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'66'} y={'24'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'12'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'18'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'24'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'30'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'36'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'48'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'54'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'60'} y={'30'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'66'} y={'30'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'12'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'18'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'24'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'36'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'48'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'60'} y={'36'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'66'} y={'36'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'12'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'18'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'24'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'30'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'54'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'60'} y={'42'} width={'6'} height={'6'} fill={'#ff0a55'} />
          <rect x={'66'} y={'42'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'0'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'6'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'12'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'18'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'24'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'36'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'48'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'60'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
          <rect x={'66'} y={'48'} width={'6'} height={'6'} fill={'#0a0a0a'} />
        </svg>
        <p
          style={{
            padding: '2px 12px',
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            fontWeight: '400',
            color: '#0a0a0a',
            background: '#fef6e8',
          }}
        >
          {'Cierre'}
        </p>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        top: '0',
        left: '0',
        width: '1920px',
        height: '52px',
        display: 'flex',
        flexDirection: 'row',
        gap: '4px',
        alignItems: 'center',
        padding: '0 28px',
        background: '#fef6e8',
        borderBottom: '4px solid #0a0a0a',
      }}
    >
      <svg
        xmlns={'http://www.w3.org/2000/svg'}
        viewBox={'0 0 28 28'}
        shapeRendering={'crispEdges'}
        aria-label={'Árbol pixelado'}
        style={{ width: '28px', height: '28px' }}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          padding: '0 24px 0 12px',
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p
        style={{
          padding: '2px 14px',
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
        }}
      >
        {'Problema'}
      </p>
      <p
        style={{
          padding: '2px 14px',
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
        }}
      >
        {'Idea'}
      </p>
      <p
        style={{
          padding: '2px 14px',
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
        }}
      >
        {'Lo que hicimos'}
      </p>
      <p
        style={{
          padding: '2px 14px',
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
        }}
      >
        {'A escala'}
      </p>
      <p
        style={{
          padding: '2px 14px',
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#fef6e8',
          background: '#0a0a0a',
        }}
      >
        {'Cierre'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          padding: '0 20px',
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
        }}
      >
        {'Posadev 2026'}
      </p>
      <p
        style={{
          padding: '2px 14px',
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#fef6e8',
          background: '#c20842',
        }}
      >
        {'29 / 35'}
      </p>
    </div>
  </div>
);

const ResultsSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div style={{ position: 'relative', flex: '1', display: 'flex', flexDirection: 'column', gap: '32px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              fontWeight: '400',
              letterSpacing: '3px',
              color: '#c20842',
            }}
          >
            {'RESULTADOS'}
          </p>
        </div>
        <h2
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '72px',
            fontWeight: '400',
            lineHeight: '1.08',
            color: '#0a0a0a',
          }}
        >
          {'Ya no tuve que repetirlo'}
        </h2>
      </div>
    </div>
    <div style={{ position: 'absolute', left: '128px', top: '300px', width: '920px', height: '420px' }}>
      <svg
        aria-label={'Barras: re-explicaciones por semana, de 3 y 4 al inicio a 0 desde junio'}
        width={'920'}
        height={'420'}
        viewBox={'0 0 920 420'}
        style={{ width: '920px', height: '420px' }}
        shapeRendering={'crispEdges'}
      >
        <rect x={'0'} y={'350'} width={'50'} height={'62'} fill={'#0a0a0a'} />
        <rect x={'0'} y={'280'} width={'50'} height={'62'} fill={'#0a0a0a'} />
        <rect x={'0'} y={'210'} width={'50'} height={'62'} fill={'#0a0a0a'} />
        <rect x={'79'} y={'350'} width={'50'} height={'62'} fill={'#0a0a0a'} />
        <rect x={'79'} y={'280'} width={'50'} height={'62'} fill={'#0a0a0a'} />
        <rect x={'79'} y={'210'} width={'50'} height={'62'} fill={'#0a0a0a'} />
        <rect x={'79'} y={'140'} width={'50'} height={'62'} fill={'#0a0a0a'} />
        <rect x={'158'} y={'350'} width={'50'} height={'62'} fill={'#0a0a0a'} />
        <rect x={'237'} y={'350'} width={'50'} height={'62'} fill={'#0a0a0a'} />
        <rect x={'237'} y={'280'} width={'50'} height={'62'} fill={'#0a0a0a'} />
        <rect x={'237'} y={'210'} width={'50'} height={'62'} fill={'#0a0a0a'} />
        <rect x={'475'} y={'350'} width={'50'} height={'62'} fill={'#0a0a0a'} />
        <rect x={'142'} y={'0'} width={'5'} height={'14'} fill={'#0e5c3a'} />
        <rect x={'142'} y={'24'} width={'5'} height={'14'} fill={'#0e5c3a'} />
        <rect x={'142'} y={'48'} width={'5'} height={'14'} fill={'#0e5c3a'} />
        <rect x={'142'} y={'72'} width={'5'} height={'14'} fill={'#0e5c3a'} />
        <rect x={'142'} y={'96'} width={'5'} height={'14'} fill={'#0e5c3a'} />
        <rect x={'142'} y={'120'} width={'5'} height={'14'} fill={'#0e5c3a'} />
        <rect x={'142'} y={'144'} width={'5'} height={'14'} fill={'#0e5c3a'} />
        <rect x={'142'} y={'168'} width={'5'} height={'14'} fill={'#0e5c3a'} />
        <rect x={'142'} y={'192'} width={'5'} height={'14'} fill={'#0e5c3a'} />
        <rect x={'142'} y={'216'} width={'5'} height={'14'} fill={'#0e5c3a'} />
        <rect x={'142'} y={'240'} width={'5'} height={'14'} fill={'#0e5c3a'} />
        <rect x={'142'} y={'264'} width={'5'} height={'14'} fill={'#0e5c3a'} />
        <rect x={'142'} y={'288'} width={'5'} height={'14'} fill={'#0e5c3a'} />
        <rect x={'142'} y={'312'} width={'5'} height={'14'} fill={'#0e5c3a'} />
        <rect x={'142'} y={'336'} width={'5'} height={'14'} fill={'#0e5c3a'} />
        <rect x={'142'} y={'360'} width={'5'} height={'14'} fill={'#0e5c3a'} />
        <rect x={'142'} y={'384'} width={'5'} height={'14'} fill={'#0e5c3a'} />
        <rect x={'142'} y={'408'} width={'5'} height={'14'} fill={'#0e5c3a'} />
      </svg>
    </div>
    <Steps>
      <Step duration={380}>
        <div
          data-fx="fade"
          style={{ position: 'absolute', left: '128px', top: '300px', width: '920px', height: '420px' }}
        >
          <svg
            aria-label={'Línea: ADRs en el repo, de 4 a 16'}
            width={'920'}
            height={'420'}
            viewBox={'0 0 920 420'}
            style={{ width: '920px', height: '420px' }}
          >
            <path
              d={'M25 325 L104 325 L183 278 L262 278 L341 182 L420 88 L500 88 L579 64 L658 64 L737 40 L816 40 L895 40'}
              fill={'none'}
              stroke={'#ff0a55'}
              strokeWidth={'8'}
              strokeLinejoin={'miter'}
            />
            <rect x={'16'} y={'316'} width={'18'} height={'18'} fill={'#ff0a55'} stroke={'#0a0a0a'} strokeWidth={'3'} />
            <rect x={'95'} y={'316'} width={'18'} height={'18'} fill={'#ff0a55'} stroke={'#0a0a0a'} strokeWidth={'3'} />
            <rect
              x={'174'}
              y={'269'}
              width={'18'}
              height={'18'}
              fill={'#ff0a55'}
              stroke={'#0a0a0a'}
              strokeWidth={'3'}
            />
            <rect
              x={'253'}
              y={'269'}
              width={'18'}
              height={'18'}
              fill={'#ff0a55'}
              stroke={'#0a0a0a'}
              strokeWidth={'3'}
            />
            <rect
              x={'332'}
              y={'173'}
              width={'18'}
              height={'18'}
              fill={'#ff0a55'}
              stroke={'#0a0a0a'}
              strokeWidth={'3'}
            />
            <rect x={'411'} y={'79'} width={'18'} height={'18'} fill={'#ff0a55'} stroke={'#0a0a0a'} strokeWidth={'3'} />
            <rect x={'491'} y={'79'} width={'18'} height={'18'} fill={'#ff0a55'} stroke={'#0a0a0a'} strokeWidth={'3'} />
            <rect x={'570'} y={'55'} width={'18'} height={'18'} fill={'#ff0a55'} stroke={'#0a0a0a'} strokeWidth={'3'} />
            <rect x={'649'} y={'55'} width={'18'} height={'18'} fill={'#ff0a55'} stroke={'#0a0a0a'} strokeWidth={'3'} />
            <rect x={'728'} y={'31'} width={'18'} height={'18'} fill={'#ff0a55'} stroke={'#0a0a0a'} strokeWidth={'3'} />
            <rect x={'807'} y={'31'} width={'18'} height={'18'} fill={'#ff0a55'} stroke={'#0a0a0a'} strokeWidth={'3'} />
            <rect x={'886'} y={'31'} width={'18'} height={'18'} fill={'#ff0a55'} stroke={'#0a0a0a'} strokeWidth={'3'} />
          </svg>
        </div>
        <div data-fx="fade" style={{ position: 'absolute', left: '598px', top: '236px', width: '450px' }}>
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '12px' }}>
            <div style={{ width: '22px', height: '22px', background: '#ff0a55', border: '3px solid #0a0a0a' }}></div>
            <p style={{ fontFamily: "'Space Grotesk', Arial, sans-serif", fontSize: '24px', color: '#0a0a0a' }}>
              {'ADRs en el repo (4 → 16)'}
            </p>
          </div>
        </div>
      </Step>
    </Steps>
    <div style={{ position: 'absolute', left: '128px', top: '734px', width: '920px' }}>
      <div style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between' }}>
        <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#0a0a0a' }}>
          {'mediados de mayo'}
        </p>
        <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#0a0a0a' }}>
          {'fin de julio'}
        </p>
      </div>
    </div>
    <div style={{ position: 'absolute', left: '284px', top: '292px', width: '330px' }}>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0e5c3a',
          fontWeight: '400',
          lineHeight: '1.2',
        }}
      >
        {'26 may: el agente ve la memoria'}
      </p>
    </div>
    <div style={{ position: 'absolute', left: '128px', top: '236px', width: '520px' }}>
      <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '12px' }}>
        <div style={{ width: '22px', height: '22px', background: '#0a0a0a' }}></div>
        <p style={{ fontFamily: "'Space Grotesk', Arial, sans-serif", fontSize: '24px', color: '#0a0a0a' }}>
          {'re-explicaciones por semana'}
        </p>
      </div>
    </div>
    <div style={{ position: 'absolute', left: '128px', top: '774px', width: '920px' }}>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'Conteos pequeños (0–4 por semana): es un patrón, no estadística.'}
      </p>
    </div>
    <Steps>
      <Step duration={380}>
        <div data-fx="rise" style={{ position: 'absolute', left: '1118px', top: '250px', width: '674px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '26px' }}>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                borderTop: '3px solid #0a0a0a',
                padding: '18px 0 0',
              }}
            >
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '72px',
                  color: '#c20842',
                  fontWeight: '400',
                  lineHeight: '1',
                }}
              >
                {'3,3 → 0'}
              </p>
              <p
                style={{
                  fontFamily: "'Space Grotesk', Arial, sans-serif",
                  fontSize: '26px',
                  color: '#0a0a0a',
                  lineHeight: '1.3',
                }}
              >
                {
                  'Re-explicaciones entre sesiones por cada 100 mensajes: antes de que el agente viera la memoria vs. el último mes.'
                }
              </p>
              <p
                style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}
              >
                {'muestra pequeña'}
              </p>
            </div>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                borderTop: '3px solid #0a0a0a',
                padding: '18px 0 0',
              }}
            >
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '72px',
                  color: '#c20842',
                  fontWeight: '400',
                  lineHeight: '1',
                }}
              >
                {'33% → 73%'}
              </p>
              <p
                style={{
                  fontFamily: "'Space Grotesk', Arial, sans-serif",
                  fontSize: '26px',
                  color: '#0a0a0a',
                  lineHeight: '1.3',
                }}
              >
                {'Sesiones en las que el agente consultó la memoria del repo.'}
              </p>
              <p
                style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}
              >
                {'sin contar la carga automática'}
              </p>
            </div>
            <div
              style={{
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                gap: '16px',
                background: '#ff0a55',
                border: '3px solid #0a0a0a',
                padding: '16px 20px',
              }}
            >
              <p
                style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '22px', color: '#0a0a0a' }}
              >
                {'Y DESPUÉS'}
              </p>
              <p
                style={{
                  fontFamily: "'Space Grotesk', Arial, sans-serif",
                  fontSize: '24px',
                  color: '#0a0a0a',
                  flex: '1',
                  lineHeight: '1.3',
                }}
              >
                {'Los 16 ADRs se volvieron un borrador de wiki para el equipo en ~25 min.'}
              </p>
            </div>
          </div>
        </div>
      </Step>
    </Steps>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ resultados.csv'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      >
        {'Cierre'}
      </p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#ff0a55' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'30 / 35'}
      </p>
    </div>
  </div>
);

const UnchangedSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div style={{ position: 'relative', flex: '1', display: 'flex', flexDirection: 'column', gap: '32px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              fontWeight: '400',
              letterSpacing: '3px',
              color: '#c20842',
            }}
          >
            {'HONESTIDAD'}
          </p>
        </div>
        <h2
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '72px',
            fontWeight: '400',
            lineHeight: '1.08',
            color: '#0a0a0a',
          }}
        >
          {'Lo que no cambió'}
        </h2>
      </div>
      <div style={{ flex: '1', display: 'flex', flexDirection: 'row', gap: '36px' }}>
        <div
          style={{
            flex: '1',
            display: 'flex',
            flexDirection: 'column',
            gap: '18px',
            background: '#f6e9cf',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
            padding: '34px 36px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '29px',
                color: '#0a0a0a',
                fontWeight: '400',
                letterSpacing: '2px',
              }}
            >
              {'LOS ERRORES'}
            </p>
            <Icon char={'\uf184'} color={'#0a0a0a'} size={44} />
          </div>
          <p
            style={{
              fontFamily: "'Press Start 2P', 'Courier New', monospace",
              fontSize: '110px',
              color: '#c20842',
              lineHeight: '1',
            }}
          >
            {'~2'}
          </p>
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '30px',
              color: '#0a0a0a',
              lineHeight: '1.35',
            }}
          >
            {'correcciones por cada 100 mensajes, igual en los tres periodos.'}
          </p>
          <div style={{ flex: '1' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '38px',
              color: '#0a0a0a',
              fontWeight: '400',
              lineHeight: '1.2',
            }}
          >
            {'La memoria quita contexto repetido, no errores de razonamiento.'}
          </p>
        </div>
        <div
          style={{
            flex: '1',
            display: 'flex',
            flexDirection: 'column',
            gap: '18px',
            background: '#f6e9cf',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
            padding: '34px 36px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '29px',
                color: '#0a0a0a',
                fontWeight: '400',
                letterSpacing: '2px',
              }}
            >
              {'LA ADOPCIÓN'}
            </p>
            <Icon char={'\uf108'} color={'#0a0a0a'} size={44} />
          </div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '43px',
              color: '#0a0a0a',
              fontWeight: '400',
              lineHeight: '1.2',
            }}
          >
            {'Ha sido difícil que el equipo la adopte: casi toda la memoria la mantuve yo.'}
          </p>
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '28px',
              color: '#0a0a0a',
              lineHeight: '1.35',
            }}
          >
            {'Un hábito de una sola persona tiene bus factor de uno.'}
          </p>
          <div style={{ flex: '1' }}></div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              background: '#0e5c3a',
              border: '3px solid #0a0a0a',
              padding: '22px 26px',
            }}
          >
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '27px',
                color: '#fef6e8',
                fontWeight: '400',
                letterSpacing: '2px',
              }}
            >
              {'LA SOLUCIÓN'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '28px',
                color: '#fef6e8',
                lineHeight: '1.35',
              }}
            >
              {'Automatizarlo con reglas y hooks, para que nadie tenga que acordarse de mantener la documentación.'}
            </p>
          </div>
        </div>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ lo_que_no_cambio.txt'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      >
        {'Cierre'}
      </p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#ff0a55' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'31 / 35'}
      </p>
    </div>
  </div>
);

const LessonsSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div style={{ position: 'relative', flex: '1', display: 'flex', flexDirection: 'column', gap: '32px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              fontWeight: '400',
              letterSpacing: '3px',
              color: '#c20842',
            }}
          >
            {'LECCIONES'}
          </p>
        </div>
        <h2
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '72px',
            fontWeight: '400',
            lineHeight: '1.08',
            color: '#0a0a0a',
          }}
        >
          {'Tres cosas para buscar después'}
        </h2>
      </div>
      <div style={{ flex: '1', display: 'flex', flexDirection: 'row', gap: '36px', alignItems: 'stretch' }}>
        <div
          style={{
            flex: '1',
            display: 'flex',
            flexDirection: 'column',
            gap: '22px',
            background: '#ff0a55',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
            padding: '36px 34px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <p style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '32px', color: '#0a0a0a' }}>
              {'01'}
            </p>
            <Icon char={'\uf199'} color={'#0a0a0a'} size={52} />
          </div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '52px',
              color: '#0a0a0a',
              fontWeight: '400',
              lineHeight: '1.15',
            }}
          >
            {'La memoria que el agente no lee es documentación.'}
          </p>
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '28px',
              color: '#0a0a0a',
              lineHeight: '1.35',
            }}
          >
            {'Hazla visible para cualquier herramienta del equipo.'}
          </p>
        </div>
        <div
          style={{
            flex: '1',
            display: 'flex',
            flexDirection: 'column',
            gap: '22px',
            background: '#0e5c3a',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
            padding: '36px 34px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <p style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '32px', color: '#fef6e8' }}>
              {'02'}
            </p>
            <Icon char={'\uf108'} color={'#fef6e8'} size={52} />
          </div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '52px',
              color: '#fef6e8',
              fontWeight: '400',
              lineHeight: '1.15',
            }}
          >
            {'Un agente propone. Una persona acepta.'}
          </p>
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '28px',
              color: '#fef6e8',
              lineHeight: '1.35',
            }}
          >
            {'La revisión humana va donde está el riesgo.'}
          </p>
        </div>
        <div
          style={{
            flex: '1',
            display: 'flex',
            flexDirection: 'column',
            gap: '22px',
            background: '#f6e9cf',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
            padding: '36px 34px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <p style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '32px', color: '#0a0a0a' }}>
              {'03'}
            </p>
            <Icon char={'\uf184'} color={'#0a0a0a'} size={52} />
          </div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '52px',
              color: '#0a0a0a',
              fontWeight: '400',
              lineHeight: '1.15',
            }}
          >
            {'La memoria quita repetición, no errores.'}
          </p>
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '28px',
              color: '#0a0a0a',
              lineHeight: '1.35',
            }}
          >
            {'Lo importante merece un test o un hook.'}
          </p>
        </div>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ lecciones.md'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      >
        {'Cierre'}
      </p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#0a0a0a' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#ff0a55' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'32 / 35'}
      </p>
    </div>
  </div>
);

const StealSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#0e5c3a',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '96px 76px 64px 64px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <svg
      aria-label={'Fondo verde con copos y árboles pixelados'}
      width={'1920'}
      height={'1080'}
      viewBox={'0 0 1920 1080'}
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '1080px' }}
      shapeRendering={'crispEdges'}
    >
      <defs>
        <pattern x={'0'} y={'0'} width={'240'} height={'240'} patternUnits={'userSpaceOnUse'}>
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'54'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'165'} y={'130'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'150'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'180'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'160'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'120'} y={'40'} width={'4'} height={'4'} fill={'#0b4f32'} />
          <rect x={'60'} y={'170'} width={'4'} height={'4'} fill={'#0b4f32'} />
          <rect x={'220'} y={'80'} width={'4'} height={'4'} fill={'#5e1a2c'} />
        </pattern>
      </defs>
      <rect width={'1920'} height={'1080'} fill={'#0e5c3a'} />
      <rect width={'1920'} height={'1080'} fill={'url(#pat-steal)'} />
    </svg>
    <div
      style={{
        position: 'relative',
        flex: '1',
        display: 'flex',
        flexDirection: 'column',
        background: '#fef6e8',
        border: '4px solid #0a0a0a',
        boxShadow: '12px 12px 0 #0a0a0a',
      }}
    >
      <div
        style={{
          height: '52px',
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          padding: '0 18px',
          borderBottom: '4px solid #0a0a0a',
          background: 'repeating-linear-gradient(180deg, #fef6e8 0px, #fef6e8 5px, #0a0a0a 5px, #0a0a0a 8px)',
        }}
      >
        <div style={{ width: '30px', height: '30px', background: '#fef6e8', border: '4px solid #0a0a0a' }}></div>
        <div style={{ flex: '1' }}></div>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            fontWeight: '400',
            color: '#0a0a0a',
            background: '#fef6e8',
            padding: '0 22px',
          }}
        >
          {'compound.prompt — copia y pega'}
        </p>
        <div style={{ flex: '1' }}></div>
        <div style={{ width: '30px', height: '30px', background: '#fef6e8', border: '4px solid #0a0a0a' }}></div>
      </div>
      <div style={{ flex: '1', display: 'flex', flexDirection: 'column', padding: '44px 64px', gap: '32px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
            <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '29px',
                fontWeight: '400',
                letterSpacing: '3px',
                color: '#c20842',
              }}
            >
              {'PARA LLEVAR · TÓMALE FOTO'}
            </p>
          </div>
          <h2
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '72px',
              fontWeight: '400',
              lineHeight: '1.08',
              color: '#0a0a0a',
            }}
          >
            {'El prompt que cierra cada sesión'}
          </h2>
        </div>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            background: '#0a0a0a',
            border: '4px solid #0a0a0a',
            boxShadow: '12px 12px 0 #0a0a0a',
          }}
        >
          <div
            style={{
              height: '52px',
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              padding: '0 18px',
              borderBottom: '4px solid #0a0a0a',
              background: 'repeating-linear-gradient(180deg, #fef6e8 0px, #fef6e8 5px, #0a0a0a 5px, #0a0a0a 8px)',
            }}
          >
            <div style={{ width: '30px', height: '30px', background: '#fef6e8', border: '4px solid #0a0a0a' }}></div>
            <div style={{ flex: '1' }}></div>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '27px',
                fontWeight: '400',
                color: '#0a0a0a',
                background: '#fef6e8',
                padding: '0 22px',
              }}
            >
              {'compound.prompt'}
            </p>
            <div style={{ flex: '1' }}></div>
            <div style={{ width: '30px', height: '30px', background: '#fef6e8', border: '4px solid #0a0a0a' }}></div>
          </div>
          <div style={{ flex: '1', display: 'flex', flexDirection: 'column', padding: '44px 56px', gap: '24px' }}>
            <p
              style={{
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                fontSize: '40px',
                color: '#fef6e8',
                lineHeight: '1.5',
              }}
            >
              <span style={{ color: '#ff0a55' }}>{'>'}</span>
              {' Antes de cerrar: ¿qué aprendimos en esta sesión que la próxima debería saber?'}
            </p>
            <p
              style={{
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                fontSize: '40px',
                color: '#dcdcdc',
                lineHeight: '1.5',
              }}
            >
              {'Propón dónde guardarlo (CLAUDE.md, una skill, un hook, un test o un ADR) y hazlo.'}
            </p>
          </div>
        </div>
        <div
          style={{
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            gap: '40px',
            padding: '28px 44px',
            border: '4px solid #0a0a0a',
            boxShadow: '10px 10px 0 #0a0a0a',
            background: 'repeating-linear-gradient(180deg, #ff0a55 0px, #ff0a55 5px, #f2074f 5px, #f2074f 8px)',
          }}
        >
          <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <p style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '24px', color: '#0a0a0a' }}>
              {'MEJOR AÚN'}
            </p>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '54px',
                fontWeight: '400',
                lineHeight: '1.15',
                color: '#fef6e8',
                textShadow: '6px 6px 0 #7a0428',
              }}
            >
              {'Conviértelo en tu skill /compound.'}
            </p>
          </div>
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '26px',
              color: '#fef6e8',
              background: '#0a0a0a',
              padding: '6px 16px',
            }}
          >
            {'.claude/skills/compound/'}
          </p>
        </div>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '0',
        top: '0',
        width: '1920px',
        height: '52px',
        background: '#fef6e8',
        borderBottom: '4px solid #0a0a0a',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '4px',
        padding: '0 28px',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 24px 0 12px',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Problema'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Idea'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Lo que hicimos'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'A escala'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#fef6e8',
          background: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Cierre'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '0 20px',
        }}
      >
        {'Posadev 2026'}
      </p>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#fef6e8',
          background: '#c20842',
          padding: '2px 14px',
        }}
      >
        {'33 / 35'}
      </p>
    </div>
  </div>
);

const CloseSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#0e5c3a',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '0',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <svg
      aria-label={'Fondo verde con copos y árboles pixelados'}
      width={'1920'}
      height={'1080'}
      viewBox={'0 0 1920 1080'}
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '1080px' }}
      shapeRendering={'crispEdges'}
    >
      <defs>
        <pattern x={'0'} y={'0'} width={'240'} height={'240'} patternUnits={'userSpaceOnUse'}>
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'54'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'165'} y={'130'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'150'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'180'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'160'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'120'} y={'40'} width={'4'} height={'4'} fill={'#0b4f32'} />
          <rect x={'60'} y={'170'} width={'4'} height={'4'} fill={'#0b4f32'} />
          <rect x={'220'} y={'80'} width={'4'} height={'4'} fill={'#5e1a2c'} />
        </pattern>
      </defs>
      <rect width={'1920'} height={'1080'} fill={'#0e5c3a'} />
      <rect width={'1920'} height={'1080'} fill={'url(#pat-close)'} />
    </svg>
    <Embed html={EMBED_CLOSE} box={{ left: '1130px', top: '90px', width: '760px', height: '960px' }} />
    <div
      style={{
        position: 'absolute',
        left: '96px',
        top: '190px',
        width: '1000px',
        height: '740px',
        display: 'flex',
        flexDirection: 'column',
        gap: '28px',
        padding: '60px 64px',
        border: '4px solid #0a0a0a',
        boxShadow: '12px 12px 0 #0a0a0a',
        background: 'repeating-linear-gradient(180deg, #ff0a55 0px, #ff0a55 5px, #f2074f 5px, #f2074f 8px)',
      }}
    >
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '90px',
          fontWeight: '400',
          lineHeight: '1.1',
          color: '#fef6e8',
          textShadow: '6px 6px 0 #7a0428',
        }}
      >
        {'Que cada sesión deje tu repo más inteligente que antes.'}
      </p>
      <p
        style={{
          fontFamily: "'Space Grotesk', Arial, sans-serif",
          fontSize: '30px',
          color: '#0a0a0a',
          fontWeight: '600',
          fontStyle: 'italic',
          padding: '16px 0 0',
        }}
      >
        {'En estas épocas de fin de año, les deseo:'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '38px',
          color: '#0a0a0a',
          lineHeight: '1.45',
          fontWeight: '400',
        }}
      >
        {'Menos contexto desechable.'}
        <br />
        {'Menor bus factor.'}
        <br />
        {'Mejor siguiente cambio.'}
      </p>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '0',
        top: '0',
        width: '1920px',
        height: '52px',
        background: '#fef6e8',
        borderBottom: '4px solid #0a0a0a',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '4px',
        padding: '0 28px',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 24px 0 12px',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Problema'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Idea'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Lo que hicimos'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'A escala'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#fef6e8',
          background: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Cierre'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '0 20px',
        }}
      >
        {'Posadev 2026'}
      </p>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#fef6e8',
          background: '#c20842',
          padding: '2px 14px',
        }}
      >
        {'34 / 35'}
      </p>
    </div>
  </div>
);

const OutroSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#0e5c3a',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '96px 76px 64px 64px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <svg
      aria-label={'Fondo verde con copos y árboles pixelados'}
      width={'1920'}
      height={'1080'}
      viewBox={'0 0 1920 1080'}
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '1080px' }}
      shapeRendering={'crispEdges'}
    >
      <defs>
        <pattern x={'0'} y={'0'} width={'240'} height={'240'} patternUnits={'userSpaceOnUse'}>
          <rect x={'42'} y={'30'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'30'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'54'} y={'36'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'36'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'48'} y={'42'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'30'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'54'} y={'48'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'42'} y={'54'} width={'6'} height={'6'} fill={'#0b4f32'} />
          <rect x={'165'} y={'130'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'135'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'140'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'145'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'150'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'150'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'155'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'160'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'170'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'175'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'180'} y={'155'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'165'} y={'160'} width={'5'} height={'5'} fill={'#5e1a2c'} />
          <rect x={'120'} y={'40'} width={'4'} height={'4'} fill={'#0b4f32'} />
          <rect x={'60'} y={'170'} width={'4'} height={'4'} fill={'#0b4f32'} />
          <rect x={'220'} y={'80'} width={'4'} height={'4'} fill={'#5e1a2c'} />
        </pattern>
      </defs>
      <rect width={'1920'} height={'1080'} fill={'#0e5c3a'} />
      <rect width={'1920'} height={'1080'} fill={'url(#pat-outro)'} />
    </svg>
    <div
      style={{
        position: 'relative',
        flex: '1',
        display: 'flex',
        flexDirection: 'column',
        background: '#fef6e8',
        border: '4px solid #0a0a0a',
        boxShadow: '12px 12px 0 #0a0a0a',
      }}
    >
      <div
        style={{
          height: '52px',
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          padding: '0 18px',
          borderBottom: '4px solid #0a0a0a',
          background: 'repeating-linear-gradient(180deg, #fef6e8 0px, #fef6e8 5px, #0a0a0a 5px, #0a0a0a 8px)',
        }}
      >
        <div style={{ width: '30px', height: '30px', background: '#fef6e8', border: '4px solid #0a0a0a' }}></div>
        <div style={{ flex: '1' }}></div>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '27px',
            fontWeight: '400',
            color: '#0a0a0a',
            background: '#fef6e8',
            padding: '0 22px',
          }}
        >
          {'preguntas.txt'}
        </p>
        <div style={{ flex: '1' }}></div>
        <div style={{ width: '30px', height: '30px', background: '#fef6e8', border: '4px solid #0a0a0a' }}></div>
      </div>
      <div style={{ flex: '1', display: 'flex', flexDirection: 'column', padding: '34px 64px', gap: '30px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
              <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '29px',
                  fontWeight: '400',
                  letterSpacing: '3px',
                  color: '#c20842',
                }}
              >
                {'GRACIAS, POSADEV'}
              </p>
            </div>
            <h2
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '99px',
                fontWeight: '400',
                lineHeight: '1',
                color: '#0a0a0a',
              }}
            >
              {'¿Preguntas'}
              <span style={{ color: '#ff0a55' }}>{'?'}</span>
            </h2>
          </div>
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '24px',
              color: '#0a0a0a',
              textAlign: 'right',
              width: '560px',
            }}
          >
            {'Concepto original: '}
            <a href={'https://every.to/guides/compound-engineering'} target="_blank" rel="noreferrer">
              <span style={{ color: '#c20842' }}>{'Compound Engineering, de Every'}</span>
            </a>
          </p>
        </div>
        <div style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between' }}>
          <div
            style={{
              width: '500px',
              display: 'flex',
              flexDirection: 'column',
              background: '#fef6e8',
              border: '4px solid #0a0a0a',
              boxShadow: '10px 10px 0 #0a0a0a',
            }}
          >
            <div
              style={{
                height: '44px',
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                padding: '0 18px',
                borderBottom: '4px solid #0a0a0a',
                background: 'repeating-linear-gradient(180deg, #fef6e8 0px, #fef6e8 5px, #0a0a0a 5px, #0a0a0a 8px)',
              }}
            >
              <div style={{ width: '24px', height: '24px', background: '#fef6e8', border: '4px solid #0a0a0a' }}></div>
              <div style={{ flex: '1' }}></div>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '27px',
                  fontWeight: '400',
                  color: '#0a0a0a',
                  background: '#fef6e8',
                  padding: '0 22px',
                }}
              >
                {'presentacion.url'}
              </p>
              <div style={{ flex: '1' }}></div>
              <div style={{ width: '24px', height: '24px', background: '#fef6e8', border: '4px solid #0a0a0a' }}></div>
            </div>
            <div style={{ flex: '1', display: 'flex', flexDirection: 'column', padding: '20px 20px', gap: '14px' }}>
              <div style={{ display: 'flex', flexDirection: 'row', justifyContent: 'center', background: '#ffffff' }}>
                <img
                  src={imgQrPresentacion}
                  alt={'Código QR de la presentación en ivanovishado.dev'}
                  style={{ width: '420px', height: '420px', objectFit: 'contain' }}
                />
              </div>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '31px',
                  color: '#c20842',
                  fontWeight: '400',
                  textAlign: 'center',
                  letterSpacing: '2px',
                }}
              >
                {'PRESENTACIÓN'}
              </p>
            </div>
          </div>
          <div
            style={{
              width: '500px',
              display: 'flex',
              flexDirection: 'column',
              background: '#fef6e8',
              border: '4px solid #0a0a0a',
              boxShadow: '10px 10px 0 #0a0a0a',
            }}
          >
            <div
              style={{
                height: '44px',
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                padding: '0 18px',
                borderBottom: '4px solid #0a0a0a',
                background: 'repeating-linear-gradient(180deg, #fef6e8 0px, #fef6e8 5px, #0a0a0a 5px, #0a0a0a 8px)',
              }}
            >
              <div style={{ width: '24px', height: '24px', background: '#fef6e8', border: '4px solid #0a0a0a' }}></div>
              <div style={{ flex: '1' }}></div>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '27px',
                  fontWeight: '400',
                  color: '#0a0a0a',
                  background: '#fef6e8',
                  padding: '0 22px',
                }}
              >
                {'linkedin.url'}
              </p>
              <div style={{ flex: '1' }}></div>
              <div style={{ width: '24px', height: '24px', background: '#fef6e8', border: '4px solid #0a0a0a' }}></div>
            </div>
            <div style={{ flex: '1', display: 'flex', flexDirection: 'column', padding: '20px 20px', gap: '14px' }}>
              <div style={{ display: 'flex', flexDirection: 'row', justifyContent: 'center', background: '#ffffff' }}>
                <img
                  src={imgQrLinkedin}
                  alt={'Código QR del perfil de LinkedIn'}
                  style={{ width: '420px', height: '420px', objectFit: 'contain' }}
                />
              </div>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '31px',
                  color: '#c20842',
                  fontWeight: '400',
                  textAlign: 'center',
                  letterSpacing: '2px',
                }}
              >
                {'LINKEDIN'}
              </p>
            </div>
          </div>
          <div
            style={{
              width: '500px',
              display: 'flex',
              flexDirection: 'column',
              background: '#fef6e8',
              border: '4px solid #0a0a0a',
              boxShadow: '10px 10px 0 #0a0a0a',
            }}
          >
            <div
              style={{
                height: '44px',
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                padding: '0 18px',
                borderBottom: '4px solid #0a0a0a',
                background: 'repeating-linear-gradient(180deg, #fef6e8 0px, #fef6e8 5px, #0a0a0a 5px, #0a0a0a 8px)',
              }}
            >
              <div style={{ width: '24px', height: '24px', background: '#fef6e8', border: '4px solid #0a0a0a' }}></div>
              <div style={{ flex: '1' }}></div>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '27px',
                  fontWeight: '400',
                  color: '#0a0a0a',
                  background: '#fef6e8',
                  padding: '0 22px',
                }}
              >
                {'x.url'}
              </p>
              <div style={{ flex: '1' }}></div>
              <div style={{ width: '24px', height: '24px', background: '#fef6e8', border: '4px solid #0a0a0a' }}></div>
            </div>
            <div style={{ flex: '1', display: 'flex', flexDirection: 'column', padding: '20px 20px', gap: '14px' }}>
              <div style={{ display: 'flex', flexDirection: 'row', justifyContent: 'center', background: '#ffffff' }}>
                <img
                  src={imgQrX}
                  alt={'Código QR del perfil de X @ivanovishado'}
                  style={{ width: '420px', height: '420px', objectFit: 'contain' }}
                />
              </div>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '31px',
                  color: '#c20842',
                  fontWeight: '400',
                  textAlign: 'center',
                  letterSpacing: '2px',
                }}
              >
                {'X · @IVANOVISHADO'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '0',
        top: '0',
        width: '1920px',
        height: '52px',
        background: '#fef6e8',
        borderBottom: '4px solid #0a0a0a',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '4px',
        padding: '0 28px',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 24px 0 12px',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Problema'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Idea'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Lo que hicimos'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'A escala'}
      </p>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#fef6e8',
          background: '#0a0a0a',
          padding: '2px 14px',
        }}
      >
        {'Cierre'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          color: '#0a0a0a',
          padding: '0 20px',
        }}
      >
        {'Posadev 2026'}
      </p>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#fef6e8',
          background: '#c20842',
          padding: '2px 14px',
        }}
      >
        {'35 / 35'}
      </p>
    </div>
  </div>
);

const ApendiceSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div style={{ position: 'relative', flex: '1', display: 'flex', flexDirection: 'column', gap: '32px' }}>
      <div style={{ flex: '1', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '28px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              fontWeight: '400',
              letterSpacing: '3px',
              color: '#c20842',
            }}
          >
            {'SOLO PARA EL Q&A'}
          </p>
        </div>
        <h2
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '134px',
            fontWeight: '400',
            lineHeight: '1.08',
            color: '#0a0a0a',
          }}
        >
          {'Apéndice'}
        </h2>
        <p
          style={{
            fontFamily: "'Space Grotesk', Arial, sans-serif",
            fontSize: '32px',
            color: '#0a0a0a',
            lineHeight: '1.4',
            width: '1300px',
          }}
        >
          {
            'Respuestas a las preguntas que siempre salen: ADR de ejemplo, panorama de harnesses, alcances de memoria, mantenimiento de índices, pipeline de auditoría, API del servicio de manuales, plan de la semana y el caso anterior.'
          }
        </p>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ apendice.zip'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      ></p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'A·01'}
      </p>
    </div>
  </div>
);

const AdrExampleSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div style={{ position: 'relative', flex: '1', display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              fontWeight: '400',
              letterSpacing: '3px',
              color: '#c20842',
            }}
          >
            {'EJEMPLO ILUSTRATIVO'}
          </p>
        </div>
        <h2
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '63px',
            fontWeight: '400',
            lineHeight: '1.08',
            color: '#0a0a0a',
          }}
        >
          {'Un buen ADR cabe en una pantalla'}
        </h2>
      </div>
      <div style={{ flex: '1', display: 'flex', flexDirection: 'row', gap: '56px' }}>
        <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '43px',
              color: '#0a0a0a',
              fontWeight: '400',
              lineHeight: '1.15',
            }}
          >
            {'0007 · Limitamos requests por API key, no por IP'}
          </p>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
              background: '#f6e9cf',
              border: '3px solid #0a0a0a',
              padding: '18px 24px',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'row', gap: '16px' }}>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#c20842',
                  width: '190px',
                  fontWeight: '700',
                }}
              >
                {'status'}
              </p>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#0a0a0a',
                  flex: '1',
                }}
              >
                {'accepted'}
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '16px' }}>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#c20842',
                  width: '190px',
                  fontWeight: '700',
                }}
              >
                {'summary'}
              </p>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#0a0a0a',
                  flex: '1',
                }}
              >
                {'Rate limit por API key, no por IP; 429 + Retry-After'}
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '16px' }}>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#c20842',
                  width: '190px',
                  fontWeight: '700',
                }}
              >
                {'scope'}
              </p>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#0a0a0a',
                  flex: '1',
                }}
              >
                {'api/middleware/rate-limit'}
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '16px' }}>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#c20842',
                  width: '190px',
                  fontWeight: '700',
                }}
              >
                {'proposed-by'}
              </p>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#0a0a0a',
                  flex: '1',
                }}
              >
                {'agent:claude-code · decided-by: @ivan'}
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'row', gap: '16px' }}>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#c20842',
                  width: '190px',
                  fontWeight: '700',
                }}
              >
                {'confirmation'}
              </p>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '24px',
                  color: '#0a0a0a',
                  flex: '1',
                }}
              >
                {'tests/rate-limit/isolation.test.ts'}
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '34px',
                color: '#0a0a0a',
                fontWeight: '400',
              }}
            >
              {'Contexto'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '26px',
                color: '#0a0a0a',
                lineHeight: '1.35',
              }}
            >
              {'Muchos clientes salen por la misma IP (NAT corporativo). Un límite por IP castiga a todos por uno.'}
            </p>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '34px',
                color: '#0a0a0a',
                fontWeight: '400',
              }}
            >
              {'Opciones'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '26px',
                color: '#0a0a0a',
                lineHeight: '1.35',
              }}
            >
              {'1 · por IP 2 · por API key 3 · límite global'}
            </p>
          </div>
        </div>
        <div style={{ width: '640px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '34px',
                color: '#0a0a0a',
                fontWeight: '400',
              }}
            >
              {'Decisión'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '26px',
                color: '#0a0a0a',
                lineHeight: '1.35',
              }}
            >
              {'Usamos la opción 2, por API key. Sin key, usamos la IP real del cliente que reporta el edge.'}
            </p>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '34px',
                color: '#0a0a0a',
                fontWeight: '400',
              }}
            >
              {'Consecuencias'}
            </p>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '26px',
                color: '#0a0a0a',
                lineHeight: '1.35',
              }}
            >
              {'+ un cliente ruidoso no afecta a los demás'}
              <br />
              {'− el edge debe propagar la key'}
            </p>
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0px',
              background: '#ff0a55',
              border: '3px solid #0a0a0a',
              boxShadow: '6px 6px 0 #0a0a0a',
              padding: '20px 26px',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '34px',
                  color: '#0a0a0a',
                  fontWeight: '400',
                }}
              >
                {'Confirmación'}
              </p>
              <p
                style={{
                  fontFamily: "'Space Grotesk', Arial, sans-serif",
                  fontSize: '26px',
                  color: '#0a0a0a',
                  lineHeight: '1.35',
                }}
              >
                {'Un test: 50 requests del cliente A no bloquean al cliente B.'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ docs/adr/0007-rate-limit-por-api-key.md'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      ></p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'A·02'}
      </p>
    </div>
  </div>
);

const IndexHygieneSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div style={{ position: 'relative', flex: '1', display: 'flex', flexDirection: 'column', gap: '26px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              fontWeight: '400',
              letterSpacing: '3px',
              color: '#c20842',
            }}
          >
            {'SOLUCIONES 2–5'}
          </p>
        </div>
        <h2
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '72px',
            fontWeight: '400',
            lineHeight: '1.08',
            color: '#0a0a0a',
          }}
        >
          {'Que el índice se mantenga solo'}
        </h2>
      </div>
      <div style={{ flex: '1', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '28px' }}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            background: '#f6e9cf',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
            padding: '26px 30px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '20px' }}>
            <p style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '30px', color: '#c20842' }}>
              {'2'}
            </p>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '43px',
                color: '#0a0a0a',
                fontWeight: '400',
              }}
            >
              {'Generado, no escrito'}
            </p>
          </div>
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '27px',
              color: '#0a0a0a',
              lineHeight: '1.35',
              flex: '1',
            }}
          >
            {'El índice sale del frontmatter. Un script en CI lo regenera y falla si alguien lo editó a mano.'}
          </p>
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '24px',
              color: '#fef6e8',
              background: '#0a0a0a',
              padding: '6px 16px',
              alignSelf: 'flex-start',
            }}
          >
            {'make index'}
          </p>
        </div>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            background: '#f6e9cf',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
            padding: '26px 30px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '20px' }}>
            <p style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '30px', color: '#c20842' }}>
              {'3'}
            </p>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '43px',
                color: '#0a0a0a',
                fontWeight: '400',
              }}
            >
              {'Solo lo vigente'}
            </p>
          </div>
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '27px',
              color: '#0a0a0a',
              lineHeight: '1.35',
              flex: '1',
            }}
          >
            {'Los ADRs reemplazados o deprecados se van a archive/. El historial sigue en git, no en el índice.'}
          </p>
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '24px',
              color: '#fef6e8',
              background: '#0a0a0a',
              padding: '6px 16px',
              alignSelf: 'flex-start',
            }}
          >
            {'archive/'}
          </p>
        </div>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            background: '#f6e9cf',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
            padding: '26px 30px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '20px' }}>
            <p style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '30px', color: '#c20842' }}>
              {'4'}
            </p>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '43px',
                color: '#0a0a0a',
                fontWeight: '400',
              }}
            >
              {'Consolidación periódica'}
            </p>
          </div>
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '27px',
              color: '#0a0a0a',
              lineHeight: '1.35',
              flex: '1',
            }}
          >
            {'Un job fusiona duplicados, resuelve contradicciones y borra lo que ya no aplica. Como dormir.'}
          </p>
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '24px',
              color: '#fef6e8',
              background: '#0a0a0a',
              padding: '6px 16px',
              alignSelf: 'flex-start',
            }}
          >
            {'cron nocturno'}
          </p>
        </div>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            background: '#f6e9cf',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
            padding: '26px 30px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '20px' }}>
            <p style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '30px', color: '#c20842' }}>
              {'5'}
            </p>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '43px',
                color: '#0a0a0a',
                fontWeight: '400',
              }}
            >
              {'Buscar en vez de cargar'}
            </p>
          </div>
          <p
            style={{
              fontFamily: "'Space Grotesk', Arial, sans-serif",
              fontSize: '27px',
              color: '#0a0a0a',
              lineHeight: '1.35',
              flex: '1',
            }}
          >
            {
              'El índice dice dónde está algo, no qué dice. Lo demás se encuentra con grep, búsqueda o una herramienta MCP.'
            }
          </p>
          <p
            style={{
              fontFamily: "'JetBrains Mono', 'Courier New', monospace",
              fontSize: '24px',
              color: '#fef6e8',
              background: '#0a0a0a',
              padding: '6px 16px',
              alignSelf: 'flex-start',
            }}
          >
            {'grep · MCP'}
          </p>
        </div>
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          gap: '28px',
          background: '#ff0a55',
          border: '3px solid #0a0a0a',
          padding: '16px 28px',
        }}
      >
        <p style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '24px', color: '#0a0a0a' }}>
          {'REGLA'}
        </p>
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '34px',
            color: '#0a0a0a',
            fontWeight: '400',
          }}
        >
          {'Si el índice raíz pasa de 200 líneas, algo tiene que bajar un nivel.'}
        </p>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ mantenimiento.sh'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      ></p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'A·03'}
      </p>
    </div>
  </div>
);

const MicroApiSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div style={{ position: 'relative', flex: '1', display: 'flex', flexDirection: 'column', gap: '26px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              fontWeight: '400',
              letterSpacing: '3px',
              color: '#c20842',
            }}
          >
            {'LA API DEL MANUAL'}
          </p>
        </div>
        <h2
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '72px',
            fontWeight: '400',
            lineHeight: '1.08',
            color: '#0a0a0a',
          }}
        >
          {'Seis herramientas y cuatro reglas'}
        </h2>
      </div>
      <div style={{ flex: '1', display: 'flex', flexDirection: 'row', gap: '56px' }}>
        <div
          style={{
            width: '780px',
            display: 'flex',
            flexDirection: 'column',
            background: '#0a0a0a',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
          }}
        >
          <div
            style={{
              height: '44px',
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: '8px',
              padding: '0 18px',
              background: '#2a2a2a',
            }}
          >
            <p
              style={{
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                fontSize: '24px',
                color: '#fef6e8',
                flex: '1',
              }}
            >
              {'manuales.mcp'}
            </p>
            <div style={{ width: '12px', height: '12px', background: '#ff0a55' }}></div>
            <div style={{ width: '12px', height: '12px', background: '#f6e9cf' }}></div>
            <div style={{ width: '12px', height: '12px', background: '#8c8c8c' }}></div>
          </div>
          <div style={{ flex: '1', display: 'flex', flexDirection: 'column', padding: '26px 32px', gap: '14px' }}>
            <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#8c8c8c' }}>
              {'# herramientas MCP de manuales.svc'}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '30px',
                  color: '#17e8be',
                  fontWeight: '700',
                }}
              >
                {'search_decisions'}
              </p>
              <p
                style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#fef6e8' }}
              >
                {'(query, service?, status="accepted")'}
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '30px',
                  color: '#17e8be',
                  fontWeight: '700',
                }}
              >
                {'get_service_manual'}
              </p>
              <p
                style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#fef6e8' }}
              >
                {'(service) → 1 pantalla + links'}
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '30px',
                  color: '#17e8be',
                  fontWeight: '700',
                }}
              >
                {'get_contract'}
              </p>
              <p
                style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#fef6e8' }}
              >
                {'(service, version?)'}
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '30px',
                  color: '#17e8be',
                  fontWeight: '700',
                }}
              >
                {'who_owns'}
              </p>
              <p
                style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#fef6e8' }}
              >
                {'(service)'}
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '30px',
                  color: '#17e8be',
                  fontWeight: '700',
                }}
              >
                {'dependencies'}
              </p>
              <p
                style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#fef6e8' }}
              >
                {'(service) → upstream · downstream'}
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <p
                style={{
                  fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                  fontSize: '30px',
                  color: '#17e8be',
                  fontWeight: '700',
                }}
              >
                {'propose_decision'}
              </p>
              <p
                style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#fef6e8' }}
              >
                {'(service, adr_md) → abre un PR'}
              </p>
            </div>
          </div>
        </div>
        <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              gap: '20px',
              borderTop: '4px solid #0a0a0a',
              padding: '16px 0 0',
            }}
          >
            <p
              style={{
                fontFamily: "'Press Start 2P', 'Courier New', monospace",
                fontSize: '26px',
                color: '#c20842',
                width: '40px',
              }}
            >
              {'1'}
            </p>
            <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '36px',
                  color: '#0a0a0a',
                  fontWeight: '400',
                }}
              >
                {'La verdad vive junto al código'}
              </p>
              <p
                style={{
                  fontFamily: "'Space Grotesk', Arial, sans-serif",
                  fontSize: '26px',
                  color: '#0a0a0a',
                  lineHeight: '1.3',
                }}
              >
                {'Cada repo es dueño de sus ADRs. El servicio solo indexa y sirve.'}
              </p>
            </div>
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              gap: '20px',
              borderTop: '4px solid #0a0a0a',
              padding: '16px 0 0',
            }}
          >
            <p
              style={{
                fontFamily: "'Press Start 2P', 'Courier New', monospace",
                fontSize: '26px',
                color: '#c20842',
                width: '40px',
              }}
            >
              {'2'}
            </p>
            <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '36px',
                  color: '#0a0a0a',
                  fontWeight: '400',
                }}
              >
                {'Local para internals, plataforma para contratos'}
              </p>
              <p
                style={{
                  fontFamily: "'Space Grotesk', Arial, sans-serif",
                  fontSize: '26px',
                  color: '#0a0a0a',
                  lineHeight: '1.3',
                }}
              >
                {'Lo que cruza servicios se decide en un repo de plataforma.'}
              </p>
            </div>
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              gap: '20px',
              borderTop: '4px solid #0a0a0a',
              padding: '16px 0 0',
            }}
          >
            <p
              style={{
                fontFamily: "'Press Start 2P', 'Courier New', monospace",
                fontSize: '26px',
                color: '#c20842',
                width: '40px',
              }}
            >
              {'3'}
            </p>
            <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '36px',
                  color: '#0a0a0a',
                  fontWeight: '400',
                }}
              >
                {'Pregunta antes de romper'}
              </p>
              <p
                style={{
                  fontFamily: "'Space Grotesk', Arial, sans-serif",
                  fontSize: '26px',
                  color: '#0a0a0a',
                  lineHeight: '1.3',
                }}
              >
                {'Antes de cambiar un contrato, el agente consulta quién depende de él.'}
              </p>
            </div>
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              gap: '20px',
              borderTop: '4px solid #0a0a0a',
              padding: '16px 0 0',
            }}
          >
            <p
              style={{
                fontFamily: "'Press Start 2P', 'Courier New', monospace",
                fontSize: '26px',
                color: '#c20842',
                width: '40px',
              }}
            >
              {'4'}
            </p>
            <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <p
                style={{
                  fontFamily: "'Jersey 15', 'Courier New', monospace",
                  fontSize: '36px',
                  color: '#0a0a0a',
                  fontWeight: '400',
                }}
              >
                {'Escribir es proponer'}
              </p>
              <p
                style={{
                  fontFamily: "'Space Grotesk', Arial, sans-serif",
                  fontSize: '26px',
                  color: '#0a0a0a',
                  lineHeight: '1.3',
                }}
              >
                {'propose_decision abre un PR en el repo dueño: aplica la misma auditoría.'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ manuales.api'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      ></p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'A·04'}
      </p>
    </div>
  </div>
);

const PlanSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div style={{ position: 'relative', flex: '1', display: 'flex', flexDirection: 'column', gap: '32px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              fontWeight: '400',
              letterSpacing: '3px',
              color: '#c20842',
            }}
          >
            {'01 · PLANEAR'}
          </p>
        </div>
        <h2
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '72px',
            fontWeight: '400',
            lineHeight: '1.08',
            color: '#0a0a0a',
          }}
        >
          {'El plan es contexto empaquetado'}
        </h2>
      </div>
      <div style={{ flex: '1', display: 'flex', flexDirection: 'row', gap: '80px', alignItems: 'center' }}>
        <div style={{ flex: '1', display: 'flex', flexDirection: 'column', borderBottom: '4px solid #0a0a0a' }}>
          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: '24px',
              borderTop: '4px solid #0a0a0a',
              padding: '22px 0',
            }}
          >
            <p style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '26px', color: '#c20842' }}>
              {'01'}
            </p>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '52px',
                color: '#0a0a0a',
                fontWeight: '400',
              }}
            >
              {'Requisitos'}
            </p>
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: '24px',
              borderTop: '4px solid #0a0a0a',
              padding: '22px 0',
            }}
          >
            <p style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '26px', color: '#c20842' }}>
              {'02'}
            </p>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '52px',
                color: '#0a0a0a',
                fontWeight: '400',
              }}
            >
              {'Restricciones'}
            </p>
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: '24px',
              borderTop: '4px solid #0a0a0a',
              padding: '22px 0',
            }}
          >
            <p style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '26px', color: '#c20842' }}>
              {'03'}
            </p>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '52px',
                color: '#0a0a0a',
                fontWeight: '400',
              }}
            >
              {'Tradeoffs'}
            </p>
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: '24px',
              borderTop: '4px solid #0a0a0a',
              padding: '22px 0',
            }}
          >
            <p style={{ fontFamily: "'Press Start 2P', 'Courier New', monospace", fontSize: '26px', color: '#c20842' }}>
              {'04'}
            </p>
            <p
              style={{
                fontFamily: "'Jersey 15', 'Courier New', monospace",
                fontSize: '52px',
                color: '#0a0a0a',
                fontWeight: '400',
              }}
            >
              {'Criterios de éxito'}
            </p>
          </div>
        </div>
        <div
          style={{
            width: '940px',
            display: 'flex',
            flexDirection: 'column',
            background: '#0a0a0a',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
          }}
        >
          <div
            style={{
              height: '44px',
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: '8px',
              padding: '0 18px',
              background: '#2a2a2a',
            }}
          >
            <p
              style={{
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                fontSize: '24px',
                color: '#fef6e8',
                flex: '1',
              }}
            >
              {'PLAN MODE · shift+tab'}
            </p>
            <div style={{ width: '12px', height: '12px', background: '#ff0a55' }}></div>
            <div style={{ width: '12px', height: '12px', background: '#f6e9cf' }}></div>
            <div style={{ width: '12px', height: '12px', background: '#8c8c8c' }}></div>
          </div>
          <div style={{ flex: '1', display: 'flex', flexDirection: 'column', padding: '32px 40px', gap: '6px' }}>
            <p
              style={{
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                fontSize: '27px',
                color: '#fef6e8',
                lineHeight: '1.5',
              }}
            >
              <span style={{ color: '#ff0a55' }}>{'>'}</span>
              {' agrega rate limiting al API público'}
            </p>
            <p
              style={{
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                fontSize: '27px',
                color: '#8c8c8c',
                lineHeight: '1.5',
              }}
            >
              {'Leí middleware/, config/limits.ts y 3 tests.'}
            </p>
            <p
              style={{
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                fontSize: '27px',
                color: '#fef6e8',
                lineHeight: '1.5',
              }}
            >
              {'1. Límite por API key (IPs compartidas en NAT)'}
            </p>
            <p
              style={{
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                fontSize: '27px',
                color: '#fef6e8',
                lineHeight: '1.5',
              }}
            >
              {'2. 429 con Retry-After, sin romper clientes'}
            </p>
            <p
              style={{
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                fontSize: '27px',
                color: '#fef6e8',
                lineHeight: '1.5',
              }}
            >
              {'3. Prueba de carga en CI antes del merge'}
            </p>
            <p
              style={{
                fontFamily: "'JetBrains Mono', 'Courier New', monospace",
                fontSize: '27px',
                color: '#17e8be',
                lineHeight: '1.5',
              }}
            >
              {'Guardado en docs/plans/rate-limit.md'}
            </p>
          </div>
        </div>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ plan.md'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      ></p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'A·05'}
      </p>
    </div>
  </div>
);

const WorkSlide: Page = () => (
  <div
    className="osa"
    style={{
      background: '#fef6e8',
      color: '#0a0a0a',
      fontFamily: "'Space Grotesk', Arial, sans-serif",
      padding: '104px 128px 136px',
      display: 'flex',
      flexDirection: 'column',
    }}
  >
    <div
      style={{ position: 'absolute', left: '0', top: '0', width: '1920px', height: '12px', background: '#ff0a55' }}
    ></div>
    <div style={{ position: 'relative', flex: '1', display: 'flex', flexDirection: 'column', gap: '28px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '18px', height: '18px', background: '#ff0a55' }}></div>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              fontWeight: '400',
              letterSpacing: '3px',
              color: '#c20842',
            }}
          >
            {'02 · TRABAJAR · 03 · REVISAR'}
          </p>
        </div>
        <h2
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '72px',
            fontWeight: '400',
            lineHeight: '1.08',
            color: '#0a0a0a',
          }}
        >
          {'Subagentes: hacen el trabajo y lo revisan'}
        </h2>
      </div>
      <div style={{ position: 'relative', width: '1644px', height: '470px' }}>
        <Connector
          x1={520.0}
          y1={235.0}
          x2={820.0}
          y2={70.0}
          route={'elbow'}
          head={'end'}
          color={'#0a0a0a'}
          stroke={4.0}
          dashed={false}
        />
        <Connector
          x1={520.0}
          y1={235.0}
          x2={820.0}
          y2={235.0}
          route={'straight'}
          head={'end'}
          color={'#0a0a0a'}
          stroke={4.0}
          dashed={false}
        />
        <Connector
          x1={520.0}
          y1={235.0}
          x2={820.0}
          y2={400.0}
          route={'elbow'}
          head={'end'}
          color={'#0a0a0a'}
          stroke={4.0}
          dashed={false}
        />
        <div
          style={{
            position: 'absolute',
            left: '0',
            top: '110px',
            width: '520px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            background: '#0a0a0a',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #ff0a55',
            padding: '36px 40px',
          }}
        >
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '27px',
              color: '#ff0a55',
              fontWeight: '400',
              letterSpacing: '3px',
            }}
          >
            {'SESIÓN PRINCIPAL'}
          </p>
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '52px',
              color: '#fef6e8',
              fontWeight: '400',
            }}
          >
            {'Agente + el plan'}
          </p>
          <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#dcdcdc' }}>
            {'contexto: limpio y enfocado'}
          </p>
        </div>
        <div
          style={{
            position: 'absolute',
            left: '820px',
            top: '0px',
            width: '824px',
            height: '140px',
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            gap: '28px',
            background: '#f6e9cf',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
            padding: '20px 32px',
          }}
        >
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              color: '#0a0a0a',
              width: '200px',
              fontWeight: '400',
              letterSpacing: '2px',
            }}
          >
            {'EXPLORA'}
          </p>
          <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '32px',
                color: '#0a0a0a',
                fontWeight: '600',
              }}
            >
              {'Busca en todo el repo'}
            </p>
            <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#0a0a0a' }}>
              {'regresa solo un resumen'}
            </p>
          </div>
        </div>
        <div
          style={{
            position: 'absolute',
            left: '820px',
            top: '165px',
            width: '824px',
            height: '140px',
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            gap: '28px',
            background: '#f6e9cf',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
            padding: '20px 32px',
          }}
        >
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              color: '#0a0a0a',
              width: '200px',
              fontWeight: '400',
              letterSpacing: '2px',
            }}
          >
            {'IMPLEMENTA'}
          </p>
          <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '32px',
                color: '#0a0a0a',
                fontWeight: '600',
              }}
            >
              {'Ejecuta un paso del plan'}
            </p>
            <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#0a0a0a' }}>
              {'regresa el diff con pruebas'}
            </p>
          </div>
        </div>
        <div
          style={{
            position: 'absolute',
            left: '820px',
            top: '330px',
            width: '824px',
            height: '140px',
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            gap: '28px',
            background: '#ff0a55',
            border: '3px solid #0a0a0a',
            boxShadow: '6px 6px 0 #0a0a0a',
            padding: '20px 32px',
          }}
        >
          <p
            style={{
              fontFamily: "'Jersey 15', 'Courier New', monospace",
              fontSize: '29px',
              color: '#0a0a0a',
              width: '200px',
              fontWeight: '400',
              letterSpacing: '2px',
            }}
          >
            {'REVISA'}
          </p>
          <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <p
              style={{
                fontFamily: "'Space Grotesk', Arial, sans-serif",
                fontSize: '32px',
                color: '#0a0a0a',
                fontWeight: '600',
              }}
            >
              {'Una lente por revisor'}
            </p>
            <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#0a0a0a' }}>
              {'seguridad · pruebas · adversarial'}
            </p>
          </div>
        </div>
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'baseline',
          gap: '28px',
          borderTop: '4px solid #0a0a0a',
          padding: '22px 0 0',
        }}
      >
        <p
          style={{
            fontFamily: "'Jersey 15', 'Courier New', monospace",
            fontSize: '29px',
            color: '#c20842',
            fontWeight: '400',
            letterSpacing: '2px',
          }}
        >
          {'DEJA'}
        </p>
        <p
          style={{
            fontFamily: "'Space Grotesk', Arial, sans-serif",
            fontSize: '32px',
            color: '#0a0a0a',
            fontWeight: '600',
          }}
        >
          {'Código probado, hallazgos resueltos antes del PR y tus subagentes en '}
          <b style={{ color: '#c20842' }}>{'.claude/agents/'}</b>
        </p>
      </div>
    </div>
    <div
      style={{
        position: 'absolute',
        left: '128px',
        top: '984px',
        width: '1664px',
        height: '60px',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: '16px',
        borderTop: '3px solid #0a0a0a',
      }}
    >
      <svg
        aria-label={'Árbol pixelado'}
        width={'28'}
        height={'28'}
        viewBox={'0 0 28 28'}
        style={{ width: '28px', height: '28px' }}
        shapeRendering={'crispEdges'}
      >
        <g fill={'#ff0a55'}>
          <rect x={'12'} y={'0'} width={'4'} height={'4'} />
          <rect x={'8'} y={'4'} width={'4'} height={'4'} />
          <rect x={'12'} y={'4'} width={'4'} height={'4'} />
          <rect x={'16'} y={'4'} width={'4'} height={'4'} />
          <rect x={'4'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'8'} width={'4'} height={'4'} />
          <rect x={'12'} y={'8'} width={'4'} height={'4'} />
          <rect x={'16'} y={'8'} width={'4'} height={'4'} />
          <rect x={'20'} y={'8'} width={'4'} height={'4'} />
          <rect x={'8'} y={'12'} width={'4'} height={'4'} />
          <rect x={'12'} y={'12'} width={'4'} height={'4'} />
          <rect x={'16'} y={'12'} width={'4'} height={'4'} />
          <rect x={'4'} y={'16'} width={'4'} height={'4'} />
          <rect x={'8'} y={'16'} width={'4'} height={'4'} />
          <rect x={'12'} y={'16'} width={'4'} height={'4'} />
          <rect x={'16'} y={'16'} width={'4'} height={'4'} />
          <rect x={'20'} y={'16'} width={'4'} height={'4'} />
          <rect x={'0'} y={'20'} width={'4'} height={'4'} />
          <rect x={'4'} y={'20'} width={'4'} height={'4'} />
          <rect x={'8'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'20'} width={'4'} height={'4'} />
          <rect x={'16'} y={'20'} width={'4'} height={'4'} />
          <rect x={'20'} y={'20'} width={'4'} height={'4'} />
          <rect x={'24'} y={'20'} width={'4'} height={'4'} />
          <rect x={'12'} y={'24'} width={'4'} height={'4'} />
        </g>
      </svg>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
        }}
      >
        {'Compound Engineering'}
      </p>
      <p style={{ fontFamily: "'JetBrains Mono', 'Courier New', monospace", fontSize: '24px', color: '#5f5a52' }}>
        {'/ subagentes.sys'}
      </p>
      <div style={{ flex: '1' }}></div>
      <p
        style={{
          fontFamily: "'Jersey 15', 'Courier New', monospace",
          fontSize: '27px',
          fontWeight: '400',
          color: '#0a0a0a',
          padding: '0 8px 0 0',
        }}
      ></p>
      <div style={{ display: 'flex', flexDirection: 'row', gap: '6px' }}>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
        <div style={{ width: '16px', height: '16px', border: '3px solid #0a0a0a', background: '#fef6e8' }}></div>
      </div>
      <p
        style={{
          fontFamily: "'JetBrains Mono', 'Courier New', monospace",
          fontSize: '24px',
          fontWeight: '700',
          color: '#c20842',
          padding: '0 0 0 12px',
        }}
      >
        {'A·06'}
      </p>
    </div>
  </div>
);

export const notes = [
  '[0:00 · 15 s] Deja la portada mientras subes al escenario. Saluda a Posadev y avanza de inmediato.',
  '[0:15] Soy Ivan, Senior Software Engineer en Netflix, y uso agentes de código todos los días. Les dejo la pregunta que me obsesiona y que vamos a responder hoy: ¿quién va a mantener el código que los agentes generan hoy? No contesten todavía. → Transición: “Primero, una confesión.”',
  '[1:00] En mayo yo ya hacía compound engineering. Tenía ADRs, tenía un archivo de memoria con un índice. Y aun así, mi agente y yo atacamos el mismo fallo de tests en cuatro sesiones distintas en siete días. En la cuarta le dije: “eso ya lo intentamos varias veces”. [Clic] Yo ya hacía compound engineering. [Pausa] O eso creía. Qué pasó se los cuento en un rato. → Transición: “Primero, veamos por qué esto le pasa a todo el mundo.”',
  '[2:00] A la izquierda, lo que sí sobrevive de una sesión: el diff. Código, archivos, pruebas. A la derecha, lo que se evaporó: por qué elegimos una opción, lo que descartamos, el caso límite, la convención que el agente adivinó mal tres veces. Eso es deuda de contexto, y se paga con intereses. → Transición: “¿Por qué se pierde? Porque cada sesión es como…”',
  '[3:00] …el primer día de alguien brillante. Sabe programar, pero no sabe nada de tu repo. Lunes, de cero. Martes, de cero. Miércoles, de cero. La bola de nieve nunca crece. → Transición: “Y esto tiene un nombre que ya conocen.”',
  '[3:45] [Momento ligero: deja que vean la ilustración un segundo.] El bus factor: cuántas personas tendrían que faltar para que el proyecto se detenga. Todos tenemos a esa persona a la que todos le preguntan. Ahora imagínense un compañero que trabaja contigo una hora y desaparece para siempre. Eso es cada sesión que cerraste sin guardar nada. → Transición: “Y los agentes lo empeoran, porque…”',
  '[4:30] …los agentes te hacen más rápido. Más cambios, más PRs. [Clic] Pero sin memoria, también olvidas más rápido. Más velocidad no es más aprendizaje. Así que, ¿quién va a mantener ese código? Alguien que entienda el porqué. Y el porqué solo sobrevive si lo guardamos en el repo. Esa es la charla en una frase: cada sesión con un agente debería dejar algo en el repo para que la siguiente empiece más arriba. → Transición: “Para eso hay una idea con nombre.”',
  '[5:15] Acto uno: la idea.',
  '[5:30] [Pausa de dos segundos.] Normalmente cada tarea hace la siguiente un poco más difícil: más código, más casos, más cosas que recordar. ¿Y si fuera al revés? Que el esfuerzo bajara con cada tarea, como en esas barras. → Transición: “A eso le llamamos…”',
  '[6:00] …Compound Engineering; el término lo popularizó el equipo de Every. Cada tarea debe hacer más fácil la siguiente. Planear, trabajar y revisar ya lo hacemos. [Clic] La cuarta fase, compound, es devolver lo aprendido al repo. [Momento ligero] Es como una posada: si cada invitado trae algo, la fiesta crece sola; si todos llegan con las manos vacías, cada año empiezas de cero. → Transición: “Visualmente se ve así.”',
  '[7:15] La misma semana, con compound. Lunes llega sin nada. Martes ya llega con un AGENTS.md. Miércoles con skills. Jueves con tests y decisiones documentadas. Cada vuelta agrega una capa. Eso es el interés compuesto, sin fórmulas. → Transición: “¿Cómo se hace en la práctica? Con herramientas que ya tienen.”',
  '[8:00] Uso Claude Code de ejemplo, pero esto existe en Codex, Cursor y Devin. [Clic] Planear: plan mode investiga sin tocar nada y deja un plan. [Clic] Trabajar: subagentes con contexto aislado. [Clic] Revisar: revisión antes del PR. [Clic] Y compound, en rosa: el rosa en toda la charla significa “lo que se queda en el repo”. Fíjense en la fila de abajo de cada tarjeta: cada fase deja algo. Para quien quiera código: los comandos están en cada tarjeta. → Transición: “Pero, ¿qué se guarda exactamente?”',
  '[9:30] Cada lección tiene un lugar, y cada lugar actúa en un momento distinto. Un bug que regresa, un test que corre en cada cambio. Un hallazgo de revisión, una regla que el agente lee siempre. Un procedimiento que repites, una skill que se carga cuando hace falta. Una regla que no puede fallar, un hook, que es determinista. Y una decisión costosa, un ADR. La columna rosa es memoria. Abajo, una advertencia que retomamos en el acto tres. → Transición: “El ADR es el que más me preguntan, así que aquí está mi template.”',
  '[11:15] Un ADR es un Architecture Decision Record: un archivo corto que guarda una decisión, su contexto, las opciones y sus consecuencias; la idea la popularizó Michael Nygard en 2011. Mi template parte de MADR y le agrego campos para agentes: summary, que va al índice; scope; proposed-by, para saber si lo escribió una persona o un agente; y review-by, una fecha de caducidad. La sección más importante es Confirmación: cómo se verifica que la decisión se cumple. [Momento ligero] Un ADR sin confirmación es como un propósito de Año Nuevo: muy bonito el primero de enero. Si quieren ver uno lleno, está en el apéndice. → Transición: “Eso es la teoría. Ahora, lo que hicimos.”',
  '[12:45] Acto dos: lo que hicimos. Una app interna de Netflix: once semanas construyendo una feature casi por completo con agentes, 83 sesiones.',
  '[13:00] ¿Se acuerdan de las cuatro sesiones del principio? Es un backend Java de seis años. Cuando fui a ver los datos, encontré algo incómodo: la respuesta a ese fallo ya estaba escrita en un ADR desde antes. Y el agente nunca lo abrió. ¿Por qué? Porque yo escribía la memoria en CLAUDE.md, pero trabajaba con Codex, que lee AGENTS.md. Veinte sesiones, cero con la memoria cargada. La solución fue un symlink. Una línea. Después, 56 de 63 sesiones arrancaron con la memoria. Hoy espero que casi todos ya lo hagan, pero el punto es más amplio: la documentación que generas tiene que ser visible para cualquier agente que trabaje en el repo. → Transición: “Ese fue el primer intento que falló. No fue el único.”',
  '[14:15] Intento uno, el que acabo de contar: memoria en el archivo equivocado. Intento dos: dejar que el agente escribiera ADRs sin filtro. [Momento ligero] Generó uno que no necesitábamos; lo borré y le pedí que me preguntara ante cualquier ambigüedad. Intento tres, en rosa, el que funcionó: un AGENTS.md corto, de 19 a 52 líneas, que funciona como índice y apunta a 16 ADRs. Cada vez que corrijo al agente nace una regla, y el ADR se actualiza en el mismo PR que el código. Abajo, las restricciones: yo solo impulsando esto en un equipo de diez, dos herramientas de agente distintas, un repo de 2020 y entregas cada semana. → Transición: “¿Y cómo supe que el tercero de verdad funcionaba?”',
  '[16:00] Tres señales. Una: cuando agregué una regla para revisar los hooks antes de hacer commit, el comportamiento cambió: una de 53 sesiones lo hacía antes, seis de veinte después. Dos: las re-explicaciones bajaron de siete a cinco y luego a cero por periodo, aunque había más sesiones. Tres: el agente empezó a aplicar ADRs por su cuenta. Y la prueba de fuego, en rosa: le pedí algo trivial, agregar un orden por fecha. Mientras planeaba, citó el ADR que dice que toda nueva dimensión de orden lleva un índice, e incluyó la migración a la primera. Honestamente, yo ya no me acordaba de esa regla. → Transición: “Así se ve una de esas sesiones.”',
  '[17:15] [Clic para iniciar el video; dura ~45 s y se queda en la escena final.] Esto es una recreación con datos anonimizados de una sesión real. Fíjense en cuatro momentos, numerados en el video. El agente arregla el build. Para que la app arranque, empieza a parchar la configuración local. Lo corrijo: yo la corro con el perfil de test. Y en segundos revierte sus parches, escribe la regla en AGENTS.md, literalmente la regla que prohíbe el error que acababa de cometer, y la valida. Al final le pregunto qué aprendimos, y la respuesta ya está en el repo. Esa es la unidad mínima de compound engineering. → Transición: “Esto funciona en un repo. Ahora, lo que siempre me preguntan cuando crece.”',
  '[18:45] Acto tres. [Momento ligero] Estas slides existen porque ustedes, bueno, otras audiencias, me las preguntaron en el Q&A. Así que les ahorro la fila del micrófono.',
  '[19:00] Primera pregunta: ¿esto ya existe o lo tengo que construir? Buena noticia: los productos ya van hacia allá. ChatGPT tiene memoria solo de proyecto: los chats de un proyecto usan otros chats de ese mismo proyecto y no tu memoria general; en proyectos compartidos se activa sola. Devin te sugiere qué recordar a partir de tus correcciones, tú lo editas o lo descartas, y cada nota la fijas a un repo, a todos o a ninguno; por cierto, está migrando Knowledge a skills. Y Claude Code tiene auto memory: el agente escribe sus propias notas, una carpeta por repo, y al iniciar solo carga las primeras 200 líneas o 25 KB de su índice. Ojo con un detalle: esa memoria vive en tu máquina, no se comparte con el equipo. Los tres hacen lo mismo: capturan sin que se los pidas, lo acotan al proyecto y cargan poco. → Transición: “Si construyes tu propio harness, este es el patrón a copiar.”',
  '[20:15] Así lo construiría yo. [Clic] Captura el transcript al cerrar la sesión. [Clic] Otro agente destila qué aprendimos. [Clic] Lo clasifica: regla, skill, test, ADR o nota. [Clic] En verde, porque es humano: una persona aprueba el diff. El verde en toda la charla significa “decide una persona”. [Clic] De noche se consolida: fusiona, resuelve contradicciones, poda. [Clic] Y en la siguiente sesión se carga el índice del proyecto. → Transición: “Ahora, ¿dónde vive todo eso que se guarda?”',
  '[21:45] Memoria por proyecto, no por usuario. Piénsenlo en tres alcances anidados. Sesión: lo de hoy, efímero; se consolida o se olvida. Proyecto, en rosa: decisiones, glosario, convenciones, quién sabe qué. Y org: lo que aplica a toda la empresa. A la derecha, cómo se vería en disco: un índice corto por proyecto y el detalle en carpetas. La regla que evita el basurero: promoción, no copia. Algo de una sesión sube al proyecto solo si se repite; del proyecto a la org, solo con revisión. Y nunca al revés: lo de un proyecto no contamina a otro. Por eso importa lo que vimos hace un momento: si la memoria vive solo en tu laptop, no es del proyecto, es tuya. → Transición: “Pero si todo se guarda, el índice crece.”',
  '[23:00] [Momento ligero: dato sorprendente.] El índice también tiene interés compuesto. Claude Code solo carga las primeras 200 líneas o 25 KB de su índice de memoria al iniciar; lo demás, el agente no sabe que existe. Thoughtworks, en su Technology Radar, puso el agent instruction bloat en Caution, que es su categoría de “procedan con cuidado”: instrucciones que se acumulan hasta volverse largas, contradictorias y viejas. Y un estudio de ETH Zürich, presentado en ICLR, encontró que los AGENTS.md generados por un LLM bajaron un poco el éxito en 5 de 8 configuraciones y subieron el costo alrededor de 20%; los escritos a mano ayudaron poquito, pero también costaron más. La curva es ilustrativa; el problema no. → Transición: “La solución principal es simple.”',
  '[24:00] Un índice de índices. [Clic] Nivel cero, en rosa, se carga siempre y cabe en 200 líneas: qué es el proyecto, reglas duras y el mapa. [Clic] Nivel uno: un índice por dominio, una línea por documento; para eso sirve el campo summary del template. [Clic] Nivel dos: el documento completo, solo si la tarea lo toca. Para los expertos: generar el índice en CI, archivar lo reemplazado y consolidar están en el apéndice. → Transición: “Segunda pregunta: si los agentes escriben todo esto, ¿quién lo revisa?”',
  '[25:15] En equipos que ya usan software factories, los agentes generan muchísimos cambios y muchísimos ADRs. Nadie puede leerlos todos, y si la memoria está mal, el error también se vuelve compuesto. Así que no auditamos todo: armamos una tubería de confianza. Uno: el agente propone y el ADR nace como proposed. Dos: CI valida lo mecánico: template completo, sin choques con ADRs vigentes y con una Confirmación ejecutable. Tres: un auditor, otro modelo con contexto limpio, compara el ADR contra el código. Un estudio con 980 ADRs de 109 proyectos muestra que los modelos sí ayudan a detectar violaciones; úsenlo como filtro, no como juez. Cuatro, en verde: decide una persona, pero solo donde el riesgo lo pide. En mi caso, el ADR innecesario del intento dos lo encontré yo, a mano. Este flujo pone filtros antes. → Transición: “¿Y dónde exactamente tiene que entrar la persona?”',
  '[26:30] El paso cuatro del flujo, en detalle. Para decidir dónde entra una persona, dos preguntas: ¿cuánto del sistema toca? y ¿se puede deshacer? [Clic] Lo local y reversible: si pasa CI y el auditor, entra solo; si algo sale mal, un revert lo deshace. [Clic] Lo que toca mucho pero se revierte: revisa la confirmación, no la prosa. [Clic] Lo local pero irreversible: una persona aprueba con un resumen del auditor. [Clic] Y en verde, lo sistémico e irreversible: auth, datos, dinero, contratos. Ahí siempre revisa una persona. [Clic] La regla de oro: un agente propone, solo una persona acepta; lo hacen cumplir con CODEOWNERS. → Transición: “Tercera pregunta: ¿y si no tengo un monolito?”',
  '[28:15] Con cuarenta microservicios, el agente de pagos necesita saber qué decidió el equipo de usuarios. [Clic] Cada repo sigue siendo la fuente de verdad. [Clic] En cada merge, CI publica a un servicio de manuales que solo indexa y sirve. [Clic] Y se expone por MCP, así cualquier agente lo consulta desde cualquier repo. No hay que construirlo de cero: Backstage y Red Hat Developer Hub ya exponen su catálogo y docs como herramientas MCP. La API detallada está en el apéndice. → Transición: “Volvamos a donde empezamos.”',
  '[29:45] Acto cuatro: el cierre.',
  '[30:00] ¿Se acuerdan del “eso ya lo intentamos varias veces”? Las barras negras son las veces por semana que tuve que re-explicarle algo al agente. La línea verde marca el día en que el agente por fin vio la memoria. [Clic] La línea rosa son los ADRs, que crecen de 4 a 16. [Clic] En números: las re-explicaciones pasaron de 3,3 a 0 por cada 100 mensajes; es una muestra pequeña, tómenlo como patrón. Las sesiones que consultaron la memoria pasaron de 33% a 73%. Y un efecto de segundo orden: los 16 ADRs se convirtieron en un borrador de wiki para todo el equipo en unos 25 minutos. → Transición: “Pero no todo cambió.”',
  '[31:30] Ahora, honestidad. Dos cosas no cambiaron. Las correcciones: alrededor de dos por cada cien mensajes, igual en los tres periodos. La memoria quitó el contexto repetido, no los errores de razonamiento; para eso siguen haciendo falta la revisión y las pruebas. Y la adopción: ha sido difícil que el equipo la adopte; casi toda la memoria la mantuve yo. ¿Se acuerdan del bus factor? Un hábito de una sola persona tiene bus factor de uno. La solución que veo: automatizarlo con reglas y hooks, para que nadie tenga que acordarse de mantener la documentación. Justo lo que vimos en el acto tres. → Transición: “De todo esto me quedo con tres lecciones.”',
  '[32:45] Tres cosas para que busquen después. Una, en rosa: la memoria que el agente no lee es documentación; hazla visible para cualquier herramienta del equipo. Dos, en verde: un agente propone, una persona acepta. Tres: la memoria quita repetición, no errores; lo importante merece un test o un hook. → Transición: “Y si se llevan una sola cosa práctica, que sea esto.”',
  '[34:00] [Momento ligero] Este es el momento de sacar el celular; ahora sí está permitido. Tómenle foto. Al final de cada sesión, antes de escribir exit, pídanle esto a su agente. Cuando lo hayan hecho tres veces, conviértanlo en una skill que se llame compound. → Transición: “Así se ve cuando lo hacen muchas veces.”',
  '[35:00] ¿Se acuerdan de la espiral de la portada? Así se ve después de muchas sesiones que sí dejaron algo. Que cada sesión deje tu repo más inteligente que antes. Y en estas épocas de fin de año, les deseo: menos contexto desechable, menor bus factor y un mejor siguiente cambio. → Transición: “Gracias. Vamos a las preguntas.”',
  '[36:00 · Q&A hasta el minuto 45 con este slide arriba] Gracias, Posadev. Aquí están la presentación, mi LinkedIn y mi X. El concepto viene del equipo de Every. Abrimos preguntas. Si preguntan por un ADR de ejemplo, el mantenimiento de índices, la API de manuales, Plan mode o subagentes, salta al apéndice.',
  'Apéndice oculto: no se muestra al presentar. Úsalo para responder preguntas.',
  'Para Q&A: un ADR lleno, con el ejemplo de rate limiting. Ilustrativo.',
  'Para Q&A: soluciones 2–5 para que el índice no crezca: generado, solo lo vigente, consolidación, búsqueda.',
  'Para Q&A: herramientas MCP y reglas del servicio de manuales.',
  'Para Q&A: plan mode en detalle.',
  'Para Q&A: subagentes en detalle.',
];

export const meta: SlideMeta = {
  title: 'Compound Engineering — Posadev 2026',
  createdAt: '2026-11-28T04:50:19.408Z',
};

export default [
  CoverSlide,
  SpeakerSlide,
  HookSlide,
  DiffSlide,
  FirstDaySlide,
  BusFactorSlide,
  MultiplierSlide,
  DivIdeaSlide,
  QuestionSlide,
  DefinitionSlide,
  MathSlide,
  ClaudeLoopSlide,
  CompoundSlide,
  AdrTemplateSlide,
  DivHicimosSlide,
  CaseDataSlide,
  CaseTriedSlide,
  CaseValidationSlide,
  CaseDemoSlide,
  DivEscalaSlide,
  HarnessLandscapeSlide,
  HarnessLoopSlide,
  MemoryScopesSlide,
  IndexGrowthSlide,
  IndexTiersSlide,
  AuditPipelineSlide,
  AuditMatrixSlide,
  MicroArchSlide,
  DivCierreSlide,
  ResultsSlide,
  UnchangedSlide,
  LessonsSlide,
  StealSlide,
  CloseSlide,
  OutroSlide,
  ApendiceSlide,
  AdrExampleSlide,
  IndexHygieneSlide,
  MicroApiSlide,
  PlanSlide,
  WorkSlide,
] satisfies Page[];
