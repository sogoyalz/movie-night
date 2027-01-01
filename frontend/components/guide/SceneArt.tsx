import { memo } from 'react'

/** Every colour in the scene, before grading. Drawings refer to them as var(--scene-name). */
export const PAINT = {
  'sky-top': '#1a1145', 'sky-middle': '#553090', 'sky-low': '#e8718a', far: '#3a2370', near: '#26164f', window: '#ffc35c',
  wall: '#432a7c', trim: '#6a49ab', canopy: '#d83a57', sign: '#fff0cc', door: '#ffb347', glass: '#ffdc94', poster: '#3fa7a0',
  pavement: '#4a3a86', road: '#241a52', stripe: '#a79bd0', kerb: '#7a68b8', metal: '#191036', lamp: '#ffe6a6',
  coat: '#f2b91f', 'coat-dark': '#c07f12', 'coat-light': '#ffd659', skin: '#bb7a50', 'skin-dark': '#8d5437', 'skin-light': '#d99a6c', lip: '#9a3b45', cheek: '#c0605a',
  hair: '#211328', 'hair-light': '#4a2b48', eye: '#f2e6dc', iris: '#3a2018', knit: '#a82e4b', trousers: '#2b2150', boots: '#140d2b', shade: '#0d0829',
} as const
const c = (name: keyof typeof PAINT) => `var(--scene-${name})`

/** A repeatable scatter, so the server and the browser draw the same town. */
const scatter = (seed: number) => (Math.imul(seed + 7, 2654435761) >>> 16) % 1000 / 1000

/** Artwork is drawn in centimetres from the point where it touches the ground. */
export const Skyline = memo(function Skyline() {
  const blocks = Array.from({ length: 30 }, (_, i) => ({ x: -15000 + i * 1000, width: 820 + scatter(i) * 380, height: 1500 + scatter(i + 50) * 2300 }))
  return <>{blocks.map((block, i) => <g key={i}>
    <rect x={block.x} y={-block.height} width={block.width} height={block.height + 50} fill={c('far')} />
    {Array.from({ length: 18 }, (_, w) => scatter(i * 31 + w) > 0.62 && <rect key={w} x={block.x + 110 + (w % 3) * 230} y={-block.height + 170 + Math.floor(w / 3) * 290} width={90} height={130} fill={c('window')} opacity={0.75} />)}
  </g>)}</>
})

export const Street = memo(function Street() {
  const bulbs = Array.from({ length: 19 }, (_, i) => -540 + i * 60)
  return <>
    {[-3900, -2750, -1900, 1180, 2050, 3000].map((x, i) => <g key={x}>
      <rect x={x} y={-760 - scatter(i + 9) * 380} width={1000} height={1200} fill={c('near')} />
      {[0, 1, 2].map(w => scatter(i * 7 + w) > 0.35 && <rect key={w} x={x + 130 + w * 270} y={-560} width={140} height={190} fill={c('window')} opacity={0.5} />)}
    </g>)}
    <rect x={-900} y={-880} width={1800} height={880} fill={c('wall')} />
    <rect x={-940} y={-915} width={1880} height={50} fill={c('trim')} />
    {[-700, -420, 290, 570].map(x => <rect key={x} x={x} y={-800} width={130} height={200} rx={65} fill={c('near')} />)}
    <rect x={-110} y={-1120} width={220} height={580} rx={18} fill={c('canopy')} />
    <text x={0} textAnchor="middle" fill={c('sign')} fontSize={150} fontWeight={900}>{['F', 'I', 'L', 'M'].map((letter, i) => <tspan key={letter} x={0} y={-970 + i * 128}>{letter}</tspan>)}</text>
    {/* Lobby */}
    <rect x={-330} y={-330} width={660} height={330} fill={c('door')} />
    {[-310, -152, 6, 164].map(x => <rect key={x} x={x} y={-300} width={146} height={292} rx={6} fill={c('glass')} />)}
    {[-172, -14, 144].map(x => <rect key={x} x={x + 10} y={-170} width={8} height={60} fill={c('canopy')} />)}
    {/* Canopy */}
    <path d="M-600-470H600L560-340H-560Z" fill={c('canopy')} />
    <rect x={-540} y={-448} width={1080} height={86} rx={8} fill={c('sign')} />
    <text x={0} y={-382} textAnchor="middle" fill={c('near')} fontSize={72} fontWeight={900} letterSpacing={2}>Movie Night, all week</text>
    {bulbs.map(x => <circle key={x} cx={x} cy={-338} r={11} fill={c('lamp')} />)}
    {/* Posters */}
    {[-800, 480].map((x, i) => <g key={x}><rect x={x - 12} y={-292} width={244} height={264} fill={c('lamp')} /><rect x={x} y={-280} width={220} height={240} fill={c(i ? 'poster' : 'knit')} /><circle cx={x + 110} cy={-180} r={62} fill={c(i ? 'coat' : 'sky-low')} /><path d={`M${x}-40v-60q60-60 110 0t110 0v60Z`} fill={c('near')} /></g>)}
  </>
})

export const Lamp = memo(function Lamp() {
  return <>
    <circle cx={0} cy={-405} r={150} fill="url(#scene-glow)" />
    <path d="M-6 0V-380H6V0Z M-16 0V-40H16V0Z" fill={c('metal')} />
    <path d="M-26-430H26L18-378H-18Z" fill={c('lamp')} /><path d="M-32-430H32L0-456Z" fill={c('metal')} />
  </>
})

export const Posts = memo(function Posts() {
  return <>{[-165, 175].map(x => <g key={x}><rect x={x - 7} y={-88} width={14} height={90} fill={c('metal')} /><circle cx={x} cy={-92} r={11} fill={c('metal')} /></g>)}</>
})

const COAT = 'M-9-149C-15-147-20-146-23.5-142C-27-137-28-119-29.5-101C-30-94-30-86-28.5-81C-27.5-77-23.5-76-22-79L-25.5-47Q0-43 25.5-47L22-79C23.5-76 27.5-77 28.5-81C30-86 30-94 29.5-101C28-119 27-137 23.5-142C20-146 15-147 9-149Z'
const FACE = 'M-7.5-167.5C-7.7-161.5-6.9-157.4-4.2-154.3C-2.6-152.5-1.3-151.9 0-151.9C1.3-151.9 2.6-152.5 4.2-154.3C6.9-157.4 7.7-161.5 7.5-167.5C7.5-175-7.5-175-7.5-167.5Z'
const HAIR = 'M-9.6-153.5C-11.2-160-11-168-9.3-172C-7-177-3.5-178.6 0-178.6C3.5-178.6 7-177 9.3-172C11-168 11.2-160 9.6-153.5C8.6-151.8 6.2-152 5.4-153.2L5-165H-5L-5.4-153.2C-6.2-152-8.6-151.8-9.6-153.5Z'
const NECK = 'M-4.3-158H4.3V-145H-4.3Z'
const FRINGE = 'M-8-163.2C-8.6-170.5-6.8-176.2-.6-176.6C5.8-177 8.7-171.5 8-163.2C7.3-166.3 6.3-168.6 4.4-170.2C2.4-168.9-3.4-168.5-5.8-170.4C-6.9-168.7-7.6-166.2-8-163.2Z'
const LEGS = 'M-15-50H-2.2L-3-4H-14Z M2.2-50H15L14-4H3Z'
/** The outline a lamp behind her would catch. */
const EDGE = 'M-9.6-153.5C-11.2-160-11-168-9.3-172C-7-177-3.5-178.6 0-178.6C3.5-178.6 7-177 9.3-172C11-168 11.2-160 9.6-153.5M-15-148C-20-146-21-145-23.5-142C-27-137-28-119-29.5-101C-30-94-30-86-28.5-81M-22-79L-25.5-47M15-148C20-146 21-145 23.5-142C27-137 28-119 29.5-101C30-94 30-86 28.5-81M22-79L25.5-47'
const BOOTS = 'M-15-17H-2.5L-2-3Q-2 0-4.5 0H-15Q-17.5 0-17-3Z M2.5-17H15L17-3Q17.5 0 15 0H4.5Q2 0 2-3Z'

const Eye = ({ side }: { side: 1 | -1 }) => <g transform={`translate(${side * 3.25} -163.6) scale(${side} 1)`}>
  <path d="M-1.75.1C-1-.95.75-1.1 1.85-.15C.9.85-.9.95-1.75.1Z" fill={c('eye')} />
  <circle cx={side * 0.05} cy={-0.1} r={0.86} fill={c('iris')} /><circle cx={side * 0.05} cy={-0.1} r={0.42} fill={c('shade')} /><circle cx={side * 0.05 - side * 0.3} cy={-0.42} r={0.2} fill={c('eye')} />
  <path d="M-1.85.1C-1.1-1.1.8-1.3 2.1-.25" fill="none" stroke={c('hair')} strokeWidth={0.34} strokeLinecap="round" />
  <path d="M-1.3.95C-.5 1.3.7 1.25 1.4.75" fill="none" stroke={c('skin-dark')} strokeWidth={0.14} opacity={0.7} />
  <path d="M-1.9-2.05C-.7-2.95 1.1-3 2.5-2.1C1.1-2.5-.6-2.4-1.8-1.65Z" fill={c('hair')} />
</g>

/** A drawn person, lit four ways. Only one set of shadows shows at a time. */
export const Person = memo(function Person({ light }: { light: string }) {
  return <>
    <defs>
      <clipPath id="scene-person"><path d={COAT} /><path d={FACE} /><path d={HAIR} /><path d={NECK} /><path d={LEGS} /><path d={BOOTS} /><ellipse cx={0} cy={-148.5} rx={15} ry={5.5} /></clipPath>
      <clipPath id="scene-face"><path d={FACE} /></clipPath>
      <linearGradient id="scene-side" gradientUnits="userSpaceOnUse" x1={-14} x2={18} y1={0} y2={0}><stop offset={0} stopColor={c('shade')} stopOpacity={0} /><stop offset={0.5} stopColor={c('shade')} stopOpacity={0.3} /><stop offset={0.8} stopColor={c('shade')} stopOpacity={0.72} /></linearGradient>
      <linearGradient id="scene-below" gradientUnits="userSpaceOnUse" x1={0} x2={0} y1={-178} y2={-60}><stop offset={0} stopColor={c('shade')} stopOpacity={0.94} /><stop offset={0.13} stopColor={c('shade')} stopOpacity={0.6} /><stop offset={0.2} stopColor={c('shade')} stopOpacity={0.05} /><stop offset={0.4} stopColor={c('shade')} stopOpacity={0} /></linearGradient>
    </defs>
    <circle className="light-set" data-on={light === 'behind'} cx={0} cy={-158} r={62} fill="url(#scene-glow)" />
    <ellipse cx={0} cy={0} rx={30} ry={2.4} fill={c('shade')} opacity={0.5} />
    <path d={LEGS} fill={c('trousers')} /><path d={BOOTS} fill={c('boots')} />
    <path d={HAIR} fill={c('hair')} />
    <ellipse cx={0} cy={-148.5} rx={15} ry={5.5} fill={c('coat-dark')} />
    <path d={NECK} fill={c('skin-dark')} />
    <path d={COAT} fill={c('coat')} />
    <path d="M-9-149L-3.5-141.5L0-145L3.5-141.5L9-149L7.5-152L0-147.5L-7.5-152Z" fill={c('coat-light')} />
    <path d="M-5.2-152.6Q0-149.4 5.2-152.6L5.8-147.6Q0-142.5-5.8-147.6Z" fill={c('knit')} />
    <path d="M0-143V-45.2M-21-128C-20-112-21.5-95-22-79M21-128C20-112 21.5-95 22-79" fill="none" stroke={c('coat-dark')} strokeWidth={0.8} />
    <path d="M-20-88L-8-86V-82L-20-84ZM20-88L8-86V-82L20-84Z" fill={c('coat-dark')} />
    {[-134, -119, -104, -89, -74].map(y => <circle key={y} cx={2.6} cy={y} r={1.1} fill={c('coat-light')} />)}
    <path d={FACE} fill={c('skin')} />
    <g clipPath="url(#scene-face)">
      <ellipse cx={-5} cy={-159.2} rx={2.3} ry={1.5} fill={c('cheek')} opacity={0.32} /><ellipse cx={5} cy={-159.2} rx={2.3} ry={1.5} fill={c('cheek')} opacity={0.32} />
      <path d="M-4-153.4Q0-155 4-153.4L3-151H-3Z" fill={c('skin-dark')} opacity={0.35} />
    </g>
    <Eye side={-1} /><Eye side={1} />
    <path d="M-.55-163C-.75-161.2-1.35-160.3-1.4-159.6C-1.1-158.9 1.1-158.9 1.4-159.6C1.3-160.2.9-160.9.7-161.6" fill="none" stroke={c('skin-dark')} strokeWidth={0.26} strokeLinecap="round" />
    <path d="M-2.35-156.5C-1.3-157.25-.5-157.3 0-157C.5-157.3 1.3-157.25 2.35-156.5C1.2-155.3-1.2-155.3-2.35-156.5Z" fill={c('lip')} /><path d="M-2.35-156.5Q0-156.1 2.35-156.5" fill="none" stroke={c('shade')} strokeWidth={0.17} opacity={0.7} />
    <path d={FRINGE} fill={c('hair')} />
    <path d="M-5.6-173.4C-3-175.6 1-176 3.4-175M-9.4-166C-9.5-161-9.2-158-8.6-155.5" fill="none" stroke={c('hair-light')} strokeWidth={0.4} strokeLinecap="round" />

    <g clipPath="url(#scene-person)">
      <g className="light-set" data-on={light === 'front'}><path d={FACE} fill={c('skin-light')} opacity={0.28} /></g>
      <g className="light-set" data-on={light === 'side'}>
        <rect x={-40} y={-185} width={80} height={190} fill="url(#scene-side)" />
        <path clipPath="url(#scene-face)" d="M.3-178C.7-172 .5-166 .4-163C.8-161 1.5-160.3 1.5-159.5C1.2-158.6.3-158 .2-157C.2-154 .2-152 .2-150H10V-178Z" fill={c('shade')} opacity={0.56} />
      </g>
      <g className="light-set" data-on={light === 'behind'}>
        <rect x={-40} y={-185} width={80} height={190} fill={c('shade')} opacity={0.84} />
        <path d={EDGE} fill="none" stroke={c('lamp')} strokeWidth={1.1} />
        <path d={`${LEGS}${BOOTS}`} fill="none" stroke={c('lamp')} strokeWidth={0.8} opacity={0.5} />
      </g>
      <g className="light-set" data-on={light === 'below'}>
        <rect x={-40} y={-185} width={80} height={190} fill="url(#scene-below)" />
        <g clipPath="url(#scene-face)"><path d="M-6-163.2Q-3.2-162-1-163.2L-.7-160.4L0-159.9L.7-160.4L1-163.2Q3.2-162 6-163.2L6.5-170H-6.5Z" fill={c('shade')} opacity={0.34} /><path d="M-5-154.4Q0-149 5-154.4L2.8-155.1Q0-153.9-2.8-155.1Z" fill={c('skin-light')} opacity={0.9} /><path d="M-1.5-159.4Q0-158.5 1.5-159.4L.7-160.3H-.7Z" fill={c('skin-light')} /></g>
      </g>
    </g>
  </>
})
