import type { DesignSystem, Page, SlideMeta } from '@open-slide/core';
import type { CSSProperties, ReactNode } from 'react';
import agentBrowser from './assets/agent-browser.mp4';
import agentManager from './assets/agent-manager.png';
import agentSkills from './assets/antigravity-agent-skills.png';
import githubQr from './assets/github-qr.png';
import looksAtYou from './assets/how-it-looks-at-you.png';
import imageGeneration from './assets/image-generation.mp4';
import ivan from './assets/ivan.jpg';
import linkedinQr from './assets/linkedin-qr.png';
import mcpBlender from './assets/mcp-blender.mp4';
import monitoring from './assets/monitoring.jpg';
import netflix from './assets/netflix-n.svg';
import parallelAgents from './assets/parallel-agents.mp4';
import reddit from './assets/reddit.png';
import skillResources from './assets/skills2.png';
import vibe1am from './assets/vibe-1am.mp4';
import websiteQr from './assets/website-qr.png';

export const design: DesignSystem = {
  palette: { bg: '#ffffff', text: '#202124', accent: '#4285f4' },
  fonts: {
    display: 'Arial, Helvetica, sans-serif',
    body: 'Arial, Helvetica, sans-serif',
  },
  typeScale: { hero: 112, body: 43 },
  radius: 16,
};

const muted = '#5f6368';
const line = '#e8eaed';
const green = '#34a853';
const yellow = '#fbbc04';
const red = '#ea4335';
const redditOrange = '#ff4500';

const fill: CSSProperties = {
  position: 'relative',
  width: '100%',
  height: '100%',
  overflow: 'hidden',
  background: 'var(--osd-bg)',
  color: 'var(--osd-text)',
  fontFamily: 'var(--osd-font-body)',
};

const centered: CSSProperties = {
  ...fill,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
};

const list: CSSProperties = {
  margin: 0,
  paddingLeft: 56,
  listStyleType: 'disc',
  fontSize: 'var(--osd-size-body)',
  lineHeight: 1.35,
  color: muted,
};

const item: CSSProperties = { marginBottom: 32 };

const Header = ({ children, color }: { children: ReactNode; color: string }) => (
  <div style={{ position: 'absolute', left: 80, top: 90 }}>
    <h1
      style={{
        margin: 0,
        fontFamily: 'var(--osd-font-display)',
        fontSize: 78,
        lineHeight: 1.1,
        fontWeight: 700,
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </h1>
    <div style={{ width: 214, height: 8, marginTop: 18, background: color }} />
  </div>
);

const Box = ({ x, y, width, children }: { x: number; y: number; width: number; children: ReactNode }) => (
  <div style={{ position: 'absolute', left: x, top: y, width }}>{children}</div>
);

const Link = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" style={{ color: '#1a66d2' }}>
    {children}
  </a>
);

type Frame = { x: number; y: number; width: number; height: number };

const frame = ({ x, y, width, height }: Frame): CSSProperties => ({
  position: 'absolute',
  left: x,
  top: y,
  width,
  height,
  objectFit: 'contain',
});

const Picture = ({ src, alt, ...box }: Frame & { src: string; alt: string }) => (
  <img src={src} alt={alt} style={frame(box)} />
);

const Clip = ({ src, label, ...box }: Frame & { src: string; label: string }) => (
  <video src={src} aria-label={label} autoPlay loop muted playsInline style={frame(box)} />
);

const Cover: Page = () => (
  <div style={centered}>
    <h1
      style={{
        margin: 0,
        fontFamily: 'var(--osd-font-display)',
        fontSize: 'var(--osd-size-hero)',
        fontWeight: 700,
      }}
    >
      Google Antigravity: tips & tricks
    </h1>
    <div style={{ width: 320, height: 11, margin: '80px 0', background: 'var(--osd-accent)' }} />
    <p style={{ margin: 0, fontSize: 53, color: muted }}>Ivan Galaviz · 29 de enero de 2026</p>
  </div>
);

const Role = ({ icon, children }: { icon: ReactNode; children: ReactNode }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 32, marginTop: 32 }}>
    <div style={{ width: 96, height: 96, display: 'flex', justifyContent: 'center' }}>{icon}</div>
    <p style={{ margin: 0, fontSize: 'var(--osd-size-body)', color: muted }}>{children}</p>
  </div>
);

const About: Page = () => (
  <div style={fill}>
    <Picture src={ivan} alt="Ivan Galaviz" x={110} y={364} width={370} height={370} />
    <Box x={613} y={365} width={1200}>
      <h1 style={{ margin: '0 0 24px', fontSize: 90, fontWeight: 700, lineHeight: 1.1 }}>Ivan Galaviz</h1>
      <Role icon={<img src={netflix} alt="Netflix" style={{ height: 80 }} />}>
        Software Engineer en Netflix por el día
      </Role>
      <Role
        icon={
          <div
            style={{
              width: 96,
              borderRadius: 'var(--osd-radius)',
              background: 'var(--osd-accent)',
              fontSize: 52,
              lineHeight: '96px',
              textAlign: 'center',
            }}
          >
            ✨
          </div>
        }
      >
        Vibe coder por la noche
      </Role>
    </Box>
  </div>
);

const WhatIsIt: Page = () => (
  <div style={fill}>
    <Header color="var(--osd-accent)">¿Qué es Google Antigravity?</Header>
    <Box x={80} y={318} width={780}>
      <ul style={list}>
        <li style={item}>IDE impulsado por IA con agentes autónomos</li>
        <li style={item}>
          Filosofía <b>agent-first</b>: planean, escriben código, ejecutan y prueban
        </li>
        <li style={item}>Potenciado por Google, Anthropic (Claude) y OpenAI</li>
        <li style={item}>Artefactos: planes, screenshots, grabaciones, diffs</li>
      </ul>
    </Box>
    <Picture src={agentManager} alt="Agent Manager de Antigravity" x={882} y={204} width={992} height={839} />
  </div>
);

const Why: Page = () => (
  <div style={fill}>
    <Header color={red}>¿Por qué hablar de Google Antigravity?</Header>
    <Clip src={vibe1am} label="how it feels to start vibe coding at 1am" x={110} y={300} width={848} height={590} />
    <Picture
      src={looksAtYou}
      alt="how vibecoding looks at you at 12:37am right as you're about to go to bed"
      x={1065}
      y={285}
      width={745}
      height={602}
    />
  </div>
);

const Interface: Page = () => (
  <div style={fill}>
    <Header color={green}>La Interfaz</Header>
    <Box x={80} y={318} width={680}>
      <ul style={list}>
        <li style={item}>
          <b>Editor View:</b> experiencia tradicional con IA integrada
        </li>
        <li style={item}>
          <b>Manager Surface:</b> orquestra múltiples agentes
        </li>
        <li style={item}>
          Todavía no soporta subagentes, pero puedes{' '}
          <Link href="https://geminicli.com/docs/cli/headless/">
            invocar la Gemini CLI en modo headless para simularlo
          </Link>
          .
        </li>
      </ul>
    </Box>
    <Clip
      src={parallelAgents}
      label="Agentes trabajando en el Agent Manager"
      x={780}
      y={82}
      width={1096}
      height={917}
    />
  </div>
);

const Workflows: Page = () => (
  <div style={fill}>
    <Header color={yellow}>Workflows: Comandos /slash</Header>
    <Box x={80} y={405} width={920}>
      <ul style={list}>
        <li style={item}>Similares a slash commands en Claude</li>
        <li style={item}>Secuencias de pasos guardadas en markdown</li>
        <li style={item}>
          Se activan con <b>/nombre-del-workflow</b>
        </li>
        <li style={item}>Pueden llamar a otros workflows</li>
        <li style={item}>
          Ubicación: <b>.agent/workflows/</b>
        </li>
      </ul>
    </Box>
  </div>
);

const Mcp: Page = () => (
  <div style={fill}>
    <Header color="var(--osd-accent)">MCP Servers</Header>
    <Box x={80} y={318} width={780}>
      <ul style={list}>
        <li style={item}>
          <b>Model Context Protocol:</b> conecta LLMs con datos externos
        </li>
        <li style={item}>Browser MCP integrado (lento pero funcional)</li>
        <li style={item}>Conexiones persistentes a bases de datos, GitHub, etc.</li>
        <li style={item}>Exponen herramientas dinámicas al agente</li>
      </ul>
    </Box>
    <Clip
      src={mcpBlender}
      label="Antigravity modelando una casa en Blender vía MCP"
      x={872}
      y={232}
      width={1023}
      height={767}
    />
  </div>
);

const Skills: Page = () => (
  <div style={fill}>
    <Header color={green}>Skills</Header>
    <Box x={80} y={252} width={600}>
      <ul style={{ ...list, fontSize: 40 }}>
        <li style={item}>Son como "instalar experiencia"</li>
        <li style={item}>
          Estructura: directorio con <b>SKILL.md</b> + scripts
        </li>
        <li style={item}>Se cargan solo cuando son relevantes (aunque la UX es inconsistente en Antigravity)</li>
        <li style={item}>
          ¡En <Link href="https://skills.sh/">https://skills.sh/</Link> pueden encontrar un sinfín de skills para sus
          proyectos!
        </li>
      </ul>
    </Box>
    <Picture
      src={agentSkills}
      alt="Estructura de un skill y ejemplo de SKILL.md"
      x={662}
      y={90}
      width={1192}
      height={900}
    />
  </div>
);

const SkillResources: Page = () => (
  <div style={fill}>
    <Header color={green}>Skills 2</Header>
    <Picture
      src={skillResources}
      alt="Recursos adicionales de un skill: scripts, examples y resources"
      x={80}
      y={285}
      width={1760}
      height={502}
    />
  </div>
);

const AgentBrowser: Page = () => (
  <div style={fill}>
    <Header color="var(--osd-accent)">Agent Browser Skill</Header>
    <Box x={80} y={242} width={680}>
      <ul style={list}>
        <li style={item}>
          <Link href="https://github.com/vercel-labs/agent-browser/tree/main">
            https://github.com/vercel-labs/agent-browser/tree/main
          </Link>
        </li>
        <li style={item}>Automatiza interacciones web</li>
        <li style={item}>Testing, llenado de formularios, screenshots</li>
        <li style={item}>Extracción de datos de páginas</li>
        <li style={item}>Preferido sobre el Browser MCP por velocidad</li>
      </ul>
    </Box>
    <Clip src={agentBrowser} label="agent-browser analizando un sitio web" x={782} y={204} width={1093} height={807} />
  </div>
);

const ImageGeneration: Page = () => (
  <div style={fill}>
    <Header color={red}>Generación de Imágenes</Header>
    <Box x={80} y={374} width={750}>
      <ul style={list}>
        <li style={item}>Selecciona un modelo Gemini con capacidad de imagen</li>
        <li style={item}>Simplemente pide: "genera una imagen de..."</li>
        <li style={item}>El agente crea assets para tu proyecto</li>
        <li style={item}>Útil para mockups, iconos, placeholders</li>
      </ul>
    </Box>
    <Clip
      src={imageGeneration}
      label="Generando la imagen de un cachorro dálmata"
      x={862}
      y={200}
      width={1015}
      height={846}
    />
  </div>
);

const Tip = ({ color, children }: { color: string; children: ReactNode }) => (
  <div style={{ borderLeft: `10px solid ${color}`, padding: '12px 28px', color: muted }}>{children}</div>
);

const Models: Page = () => (
  <div style={fill}>
    <Header color={yellow}>Modelos y Cuotas</Header>
    <Box x={80} y={350} width={900}>
      <ul style={list}>
        <li style={item}>
          <b>Modelos disponibles:</b> Gemini, Claude, GPT-OSS, y más
        </li>
        <li style={item}>Cuotas varían por modelo y uso</li>
        <li style={item}>Los modelos más potentes consumen más cuota</li>
      </ul>
      <div style={{ marginTop: 56, fontSize: 40, lineHeight: 1.35 }}>
        <Tip color={yellow}>
          <b>Tip:</b> Monitorea tu uso con alguna herramienta de la comunidad
        </Tip>
      </div>
    </Box>
    <Picture src={monitoring} alt="Antigravity Quota Monitor" x={1037} y={330} width={838} height={502} />
  </div>
);

const Column = ({ title, children }: { title: string; children: ReactNode }) => (
  <div style={{ flex: 1, height: 656, border: `5px solid ${line}`, borderRadius: 22, padding: 40 }}>
    <h2 style={{ margin: '0 0 32px', fontSize: 43, fontWeight: 700 }}>{title}</h2>
    <ul style={{ ...list, fontSize: 35, paddingLeft: 48 }}>{children}</ul>
  </div>
);

const columnItem: CSSProperties = { marginBottom: 16 };

const BestPractices: Page = () => (
  <div style={fill}>
    <Header color={green}>Mejores Prácticas</Header>
    <Box x={80} y={234} width={1760}>
      <div style={{ display: 'flex', gap: 53 }}>
        <Column title="Para Planear">
          <li style={columnItem}>Usa Opus 4.5, Gemini 3 Pro</li>
          <li style={columnItem}>Razonamiento profundo</li>
          <li style={columnItem}>Análisis de arquitectura</li>
          <li style={columnItem}>
            Si quieren iterar UIs, usen <Link href="https://stitch.withgoogle.com/">Google Stitch</Link>
          </li>
        </Column>
        <Column title="Para Implementar">
          <li style={columnItem}>Usa modelos ligeros</li>
          <li style={columnItem}>Mayor velocidad</li>
          <li style={columnItem}>Menor costo de cuota</li>
        </Column>
      </div>
      <div style={{ display: 'flex', gap: 53, marginTop: 28, fontSize: 32 }}>
        <div style={{ flex: 1 }}>
          <Tip color={green}>
            <b>Tip:</b> Inicia con review request, luego dangerous mode
          </Tip>
        </div>
        <div style={{ flex: 1 }}>
          <Tip color={red}>
            <b>Evita:</b> Desactiva historial y knowledge (context rot)
          </Tip>
        </div>
      </div>
    </Box>
  </div>
);

const Limitation = ({ children }: { children: ReactNode }) => (
  <div
    style={{
      border: `5px solid ${yellow}`,
      borderRadius: 'var(--osd-radius)',
      padding: '34px 32px',
      marginBottom: 34,
      fontSize: 40,
      color: muted,
    }}
  >
    {children}
  </div>
);

const Limitations: Page = () => (
  <div style={fill}>
    <Header color={red}>Limitaciones Actuales</Header>
    <Box x={80} y={320} width={1760}>
      <Limitation>
        El contexto usado <b>no es visible</b> al usuario
      </Limitation>
      <Limitation>Posible compact de contexto sin transparencia</Limitation>
      <Limitation>Los modelos suelen fallar sin razón a veces</Limitation>
      <p
        style={{
          margin: '76px 0 0',
          border: `3px solid ${line}`,
          borderRadius: 'var(--osd-radius)',
          padding: '24px 32px',
          fontSize: 35,
          fontStyle: 'italic',
          color: muted,
        }}
      >
        Estas son áreas de mejora continua — el producto sigue evolucionando
      </p>
    </Box>
  </div>
);

const Community: Page = () => (
  <div style={fill}>
    <Header color={redditOrange}>Únete a la Comunidad</Header>
    <Box x={80} y={434} width={760}>
      <p style={{ margin: '0 0 32px', fontSize: 53, fontWeight: 700 }}>
        <Link href="https://www.reddit.com/r/google_antigravity/">
          <span style={{ color: redditOrange }}>r/google_antigravity</span>
        </Link>
      </p>
      <ul style={list}>
        <li style={item}>Comparte tips, trucos, skills</li>
        <li style={item}>Reporta bugs, solicita features</li>
        <li style={item}>Aprende de otros desarrolladores</li>
      </ul>
    </Box>
    <Picture src={reddit} alt="Subreddit r/google_antigravity" x={835} y={327} width={1005} height={483} />
  </div>
);

const Quote: Page = () => (
  <div style={{ ...centered, background: '#f8f9fa' }}>
    <p
      style={{
        margin: 0,
        maxWidth: 1600,
        textAlign: 'center',
        fontSize: 85,
        lineHeight: 1.5,
        fontWeight: 700,
        fontStyle: 'italic',
      }}
    >
      "Now more than ever... you can just do things."
    </p>
    <div style={{ width: 214, height: 11, marginTop: 66, background: 'var(--osd-accent)' }} />
  </div>
);

const Qr = ({ src, label, x, children }: { src: string; label: string; x: number; children?: ReactNode }) => (
  <Box x={x} y={255} width={450}>
    <img src={src} alt={`QR: ${label}`} style={{ display: 'block', width: 450, height: 450 }} />
    <p style={{ margin: '50px 0 0 50px', fontSize: 37, fontWeight: 700, color: muted }}>{label}</p>
    {children}
  </Box>
);

const Contact: Page = () => (
  <div style={fill}>
    <h1 style={{ margin: '110px 0 0', fontSize: 85, fontWeight: 700, lineHeight: 1.1, textAlign: 'center' }}>
      ¿Preguntas?
    </h1>
    <Qr src={githubQr} label="GitHub" x={80}>
      <p
        style={{
          margin: '20px 0 0 50px',
          width: 360,
          fontSize: 37,
          lineHeight: 1.2,
          fontWeight: 700,
          color: muted,
        }}
      >
        Esta presentación fue desarrollada 80% en Antigravity ;)
      </p>
    </Qr>
    <Qr src={websiteQr} label="Website" x={735}>
      <p
        style={{
          margin: '110px 0 0',
          fontSize: 48,
          fontWeight: 700,
          color: green,
          whiteSpace: 'nowrap',
          textAlign: 'center',
        }}
      >
        ¡Gracias por asistir!
      </p>
    </Qr>
    <Qr src={linkedinQr} label="LinkedIn" x={1390} />
  </div>
);

export const notes: (string | undefined)[] = [
  'Bienvenida y presentación personal.',
  `Preséntate brevemente:
- Tu nombre
- Tu rol en Netflix
- Qué significa "Vibe coder"`,
  `Puntos clave:
- Es un IDE, no solo un chat con IA
- Los agentes son autónomos: planean, codean, ejecutan, prueban
- Soporta múltiples proveedores de modelos`,
  `Puntos clave:
- Así se siente el vibe coding: empiezas a la 1am y no puedes parar
- Justo cuando te vas a dormir, te tienta a seguir
- Antigravity es una buena puerta de entrada para experimentarlo`,
  `Puntos clave:
- Editor View para trabajo hands-on
- Manager Surface para orquestar múltiples agentes
- Todavía no soporta subagentes; se pueden simular con la Gemini CLI en modo headless

Demostrar: Cómo se ven los agentes trabajando en paralelo`,
  `Puntos clave:
- Similar a slash commands en Claude
- Son archivos markdown que definen pasos
- Se pueden encadenar workflows

Demostrar: Escribir "/" y ver el autocompletado`,
  `Puntos clave:
- MCP = Model Context Protocol
- Permite conectar el modelo con servicios externos
- Browser MCP viene integrado (útil pero lento)

Mencionar: Preferencia personal por agent-browser skill`,
  `Puntos clave:
- Paquetes de conocimiento reutilizables
- Se cargan solo cuando son relevantes (ahorra contexto)
- Agent Browser Skill es muy útil

Tip: Mencionar que ASCII es genial para iterar UI rápido`,
  `Puntos clave:
- SKILL.md es el único archivo obligatorio
- Opcionales: scripts/, examples/ y resources/
- El agente puede leer estos archivos al seguir las instrucciones del skill`,
  `Puntos clave:
- Automatiza el navegador
- Útil para testing, scraping, formularios
- Más rápido que Browser MCP

Demostrar: Un ejemplo de automatización web`,
  `Puntos clave:
- Necesitas seleccionar un modelo Gemini con capacidad de imagen
- Solo pide lo que quieres generar
- Útil para mockups rápidos

Demostrar: Generar una imagen simple en vivo (si hay tiempo)`,
  `Puntos clave:
- Hay múltiples proveedores disponibles
- Cada modelo tiene su cuota
- Modelos potentes = más cuota

Tip: Mostrar dónde ver el uso de cuota en settings`,
  `Puntos clave:
1. Modelos para planear (Opus, Gemini 3 Pro) vs implementar (ligeros)
2. Iniciar con review request, luego dangerous mode
3. Desactivar historial para evitar context rot

Este slide tiene mucha información - hablar despacio`,
  `Puntos clave:
- Ser honesto sobre las limitaciones
- El contexto no es transparente
- A veces los modelos fallan sin razón aparente

Mensaje: El producto sigue mejorando`,
  `Mencionar:
- Reddit es el lugar principal para la comunidad
- Compartir experiencias ayuda a todos
- Reportar bugs ayuda al producto`,
  `Este es el momento de pausa dramática.

Leer la cita: "Now more than ever... you can just do things."

Dejar que la audiencia absorba el mensaje antes de continuar.`,
  'Abrir para preguntas de la audiencia.',
];

export const meta: SlideMeta = {
  title: 'Google Antigravity: tips & tricks',
  createdAt: '2026-11-30T05:14:31.536Z',
};

export default [
  Cover,
  About,
  WhatIsIt,
  Why,
  Interface,
  Workflows,
  Mcp,
  Skills,
  SkillResources,
  AgentBrowser,
  ImageGeneration,
  Models,
  BestPractices,
  Limitations,
  Community,
  Quote,
  Contact,
] satisfies Page[];
