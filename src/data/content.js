import * as THREE from 'three';

export const CHAPTERS = [
  {
    id: 'origin',
    title: 'One person',
    line: 'Design engineer and marketing motion designer. Brand, product, motion and code — I do all of it.'
  },
  {
    id: 'memory',
    title: 'Design as we know it is dead',
    line: ''
  },
  {
    id: 'refraction',
    title: 'A new frame of mind',
    line: 'Every discipline, one frame.'
  },
  {
    id: 'work',
    title: 'The work',
    line: 'Staking, restaking, oracles, cross-chain. P2P.org, Kelp DAO, RedStone, LI.FI.'
  },
  {
    id: 'threshold',
    title: 'Shipped',
    line: 'Products, campaigns and launch films that grew the numbers. And sites like this one.',
    stats: [
      ['$6B → $10B', 'TVL at P2P.org while I ran brand and product'],
      ['$990M → $2B', 'TVL at Kelp DAO']
    ]
  },
  {
    id: 'network',
    title: 'What’s next',
    line: 'Bring the idea. I’ll take it all the way to launch.',
    stats: [
      ['130+', 'institutional clients designed for'],
      ['40+', 'networks shipped across']
    ]
  }
];

export const FRAME_TAGS = [
  { label: 'Branding', at: new THREE.Vector3(-1.35, 1.5, 0), side: -1 },
  { label: '3D', at: new THREE.Vector3(1.35, 1.9, 0), side: 1 },
  { label: 'Motion', at: new THREE.Vector3(1.35, -0.4, 0), side: 1 },
  { label: 'Design engineering', at: new THREE.Vector3(-1.35, -1.1, 0), side: -1 },
  { label: 'Product design', at: new THREE.Vector3(1.35, -1.9, 0), side: 1 }
];

export const TICKER_MESSAGES = [
  'ONE THREAD · ONE THREAD · ',
  'ORIGIN > MEMORY > REFRACTION > ',
  'WORK · THRESHOLD · NETWORK · ',
  'NETWORK 06 · ALL CONNECTED · ',
  'SIGNAL 001 · 002 · 003 · ',
  'HOLD ON · HOLD ON · ',
  '06:32:17 · LINK OK · ',
  'EVERYTHING IS CONNECTED · ',
  'P2P.ORG · KELP · REDSTONE · JUMPER · ',
  'FOLLOW THE RED LINE · ',
  'SYNC 99.8% · NODE 42 · ',
  'THE THREAD HOLDS · '
];

/**
 * Generates crisp, self-contained procedural artwork data URLs for each portfolio slide
 * so 3D work cards and modal previews render with high contrast and zero broken links.
 */
function makeSlideArt({ title, subtitle, badge, accent, bgTop, bgBottom, variant = 0 }) {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 1280, 720);
  grad.addColorStop(0, bgTop);
  grad.addColorStop(1, bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1280, 720);

  // Subtle architectural grid
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= 1280; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 720);
    ctx.stroke();
  }
  for (let y = 0; y <= 720; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1280, y);
    ctx.stroke();
  }

  // Accent radial bloom
  const rad = ctx.createRadialGradient(840 - variant * 140, 320, 20, 840 - variant * 140, 320, 520);
  rad.addColorStop(0, `${accent}55`);
  rad.addColorStop(0.5, `${accent}18`);
  rad.addColorStop(1, 'transparent');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, 1280, 720);

  // Geometric motif per variant
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  if (variant % 3 === 0) {
    for (let r = 80; r <= 280; r += 50) {
      ctx.globalAlpha = 0.28 - r * 0.0005;
      ctx.beginPath();
      ctx.arc(920, 360, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (variant % 3 === 1) {
    ctx.globalAlpha = 0.25;
    for (let i = 0; i < 8; i++) {
      ctx.strokeRect(680 + i * 24, 180 + i * 16, 420 - i * 20, 300 - i * 12);
    }
  } else {
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    for (let x = 520; x <= 1200; x += 12) {
      const y = 380 + Math.sin(x * 0.015 + variant) * 90 + Math.cos(x * 0.04) * 30;
      if (x === 520) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Pill badge
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.strokeStyle = `${accent}99`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(72, 72, 240, 34, 999);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f2eee7';
  ctx.font = '500 13px "Geist", "Helvetica Neue", sans-serif';
  ctx.fillText(badge, 92, 94);

  // Title & subtitle
  ctx.fillStyle = '#f2eee7';
  ctx.font = '300 72px "Geist", "Helvetica Neue", sans-serif';
  ctx.fillText(title, 72, 540);

  ctx.fillStyle = 'rgba(242, 238, 231, 0.72)';
  ctx.font = '400 22px "Geist", "Helvetica Neue", sans-serif';
  ctx.fillText(subtitle, 72, 592);

  // Accent bar
  ctx.fillStyle = accent;
  ctx.fillRect(72, 636, 96, 3);

  return canvas.toDataURL('image/webp', 0.9);
}

export function buildProjects() {
  return [
    {
      id: 'p2p',
      name: 'P2P.org',
      tag: 'Brand · Product · Marketing',
      color: '#3b7bff',
      desc: 'Brand, product and marketing for the world’s largest non-custodial staking provider. Joined at $6B TVL, left at $10B — decks, one-pagers and campaigns across 40+ networks and 130+ institutional clients.',
      media: [
        {
          type: 'image',
          label: 'Institutional Staking Identity',
          src: makeSlideArt({
            title: 'P2P.org',
            subtitle: 'Non-custodial institutional staking · $6B → $10B TVL',
            badge: 'BRAND · PRODUCT · 01',
            accent: '#3b7bff',
            bgTop: '#060c1f',
            bgBottom: '#02040a',
            variant: 0
          })
        },
        {
          type: 'image',
          label: 'Validator Telemetry Deck',
          src: makeSlideArt({
            title: '40+ Networks',
            subtitle: 'Unified product interface & institutional reporting',
            badge: 'PRODUCT SYSTEM · 02',
            accent: '#3b7bff',
            bgTop: '#08122b',
            bgBottom: '#03050d',
            variant: 1
          })
        },
        {
          type: 'image',
          label: 'Campaign Motion System',
          src: makeSlideArt({
            title: '130+ Clients',
            subtitle: 'Launch collateral, decks & multi-chain campaigns',
            badge: 'CAMPAIGN MOTION · 03',
            accent: '#3b7bff',
            bgTop: '#040919',
            bgBottom: '#020206',
            variant: 2
          })
        }
      ]
    },
    {
      id: 'kelp',
      name: 'Kelp DAO',
      tag: 'Brand · Product · Restaking',
      color: '#3fe0c0',
      desc: 'Brand and product design for liquid restaking. Joined at $990M TVL, grew to $2B — product UX, landing page, KUSD stablecoin, Gain Vaults and the BD collateral that took rsETH onto Aave, Morpho, Pendle and SparkLend.',
      media: [
        {
          type: 'image',
          label: 'rsETH & Gain Vaults',
          src: makeSlideArt({
            title: 'Kelp DAO',
            subtitle: 'Liquid restaking protocol · $990M → $2B TVL',
            badge: 'RESTAKING · UX · 01',
            accent: '#3fe0c0',
            bgTop: '#041a18',
            bgBottom: '#020808',
            variant: 0
          })
        },
        {
          type: 'image',
          label: 'KUSD & DeFi Integrations',
          src: makeSlideArt({
            title: 'KUSD & Vaults',
            subtitle: 'Aave, Morpho, Pendle & SparkLend ecosystem rollout',
            badge: 'ECOSYSTEM · 02',
            accent: '#3fe0c0',
            bgTop: '#05221e',
            bgBottom: '#020707',
            variant: 1
          })
        },
        {
          type: 'image',
          label: 'Protocol Visual Language',
          src: makeSlideArt({
            title: 'Yield Architecture',
            subtitle: 'Landing experience & institutional BD collateral',
            badge: 'BRAND SYSTEM · 03',
            accent: '#3fe0c0',
            bgTop: '#031513',
            bgBottom: '#010505',
            variant: 2
          })
        }
      ]
    },
    {
      id: 'redstone',
      name: 'RedStone',
      tag: 'Brand · Social · Motion',
      color: '#ff2a48',
      desc: 'End-to-end brand, social and motion design for a modular oracle network — campaign visuals, a tight social system and launch videos across the funnel.',
      media: [
        {
          type: 'image',
          label: 'Modular Oracle Identity',
          src: makeSlideArt({
            title: 'RedStone',
            subtitle: 'Modular oracle network · End-to-end brand & motion',
            badge: 'BRAND · MOTION · 01',
            accent: '#ff2a48',
            bgTop: '#290309',
            bgBottom: '#090103',
            variant: 0
          })
        },
        {
          type: 'image',
          label: 'Social & Campaign System',
          src: makeSlideArt({
            title: 'Data Feeds',
            subtitle: 'High-velocity social templates & launch visuals',
            badge: 'SOCIAL SYSTEM · 02',
            accent: '#ff2a48',
            bgTop: '#210408',
            bgBottom: '#070102',
            variant: 1
          })
        },
        {
          type: 'image',
          label: 'Funnel Launch Films',
          src: makeSlideArt({
            title: 'Modular Speed',
            subtitle: '3D product trailers & announcement films',
            badge: 'LAUNCH FILMS · 03',
            accent: '#ff2a48',
            bgTop: '#1b0206',
            bgBottom: '#050102',
            variant: 2
          })
        }
      ]
    },
    {
      id: 'jumper',
      name: 'LI.FI · Jumper',
      tag: 'Launch films · Motion',
      color: '#b35cff',
      desc: 'Launch films for Jumper, the cross-chain exchange by LI.FI — Jumper Advanced v2 and Base Season.',
      media: [
        {
          type: 'image',
          label: 'Jumper Advanced v2',
          src: makeSlideArt({
            title: 'Jumper Advanced v2',
            subtitle: 'Cross-chain routing & pro execution launch film',
            badge: 'LAUNCH FILM · 01',
            accent: '#b35cff',
            bgTop: '#18082b',
            bgBottom: '#06020d',
            variant: 0
          })
        },
        {
          type: 'image',
          label: 'Base Season',
          src: makeSlideArt({
            title: 'Base Season',
            subtitle: 'Cross-chain campaign & motion storytelling for LI.FI',
            badge: 'LAUNCH FILM · 02',
            accent: '#b35cff',
            bgTop: '#140626',
            bgBottom: '#04010a',
            variant: 2
          })
        }
      ]
    }
  ];
}

export const CHAPTER_LOOKS = [
  {
    // 01 Origin
    skyTop: '#010204',
    skyHorizon: '#081116',
    skyBottom: '#04080a',
    fogColor: '#05080a',
    fogDensity: 0.008,
    hemiSky: '#5f7f8e',
    hemiGround: '#050505',
    bloomStrength: 0.58,
    bloomThreshold: 0.6,
    ca: 0.0024,
    grain: 0.075,
    vignette: 0.55,
    dust: '#a9bec8',
    lift: [0.008, 0.005, 0.01],
    nebula: 1,
    stars: 0,
    hemi: 0.2,
    env: 0.4,
    sun: 0.8,
    sunColor: '#9db6c4',
    aperture: 0.6,
    // nothing further than this is blurred, so the beams and the far thread stay sharp
    blurLimit: 48
  },
  {
    // 02 Memory (Design as we know it is dead)
    skyTop: '#010302',
    skyHorizon: '#07170c',
    skyBottom: '#020604',
    fogColor: '#04100a',
    fogDensity: 0.028,
    hemiSky: '#4d8a5c',
    hemiGround: '#040704',
    hemi: 0.12,
    env: 0.35,
    sun: 0,
    filmic: 1,
    aperture: 1,
    streak: 0.3,
    bloomStrength: 0.44,
    bloomThreshold: 1.0,
    ca: 0.003,
    grain: 0.075,
    vignette: 0.7,
    dust: '#3f7a52',
    lift: [0, 0.008, 0.002]
  },
  {
    // 03 Refraction (A new frame of mind)
    skyTop: '#070102',
    skyHorizon: '#cc2a0e',
    skyBottom: '#1c0503',
    skyMul: 1.1,
    skyExp: 1,
    stars: 0.05,
    fogColor: '#3a0904',
    fogDensity: 0.016,
    hemiSky: '#ff8a55',
    hemiGround: '#1a0503',
    hemi: 0.45,
    env: 0.2,
    sun: 0,
    filmic: 1,
    aperture: 0.85,
    streak: 0.2,
    streakTint: [1.0, 0.43, 0.22],
    threadNear: 1,
    bloomStrength: 0.5,
    bloomThreshold: 1.1,
    ca: 0.0042,
    grain: 0.07,
    vignette: 0.55,
    dust: '#ffb070',
    lift: [0.012, 0, 0]
  },
  {
    // 04 Work
    threadNear: 1,
    skyTop: '#020101',
    skyHorizon: '#140504',
    skyBottom: '#050101',
    fogColor: '#0b0302',
    fogDensity: 0.01,
    hemiSky: '#7e5a52',
    hemiGround: '#070202',
    bloomStrength: 0.82,
    bloomThreshold: 0.62,
    ca: 0.0036,
    grain: 0.065,
    vignette: 0.66,
    dust: '#e0a090',
    lift: [0.006, 0, 0]
  },
  {
    // 05 Threshold (Shipped)
    skyTop: '#353b41',
    skyHorizon: '#7d858b',
    skyBottom: '#15171a',
    fogColor: '#596168',
    fogDensity: 0.006,
    hemiSky: '#8a939c',
    hemiGround: '#050505',
    bloomStrength: 0.88,
    bloomThreshold: 0.58,
    ca: 0.003,
    grain: 0.08,
    vignette: 0.6,
    dust: '#c8ccd0',
    lift: [0, 0, 0.004]
  },
  {
    // 06 Network (What's next)
    skyTop: '#050000',
    skyHorizon: '#2c0301',
    skyBottom: '#070000',
    fogColor: '#3c0502',
    fogDensity: 0.024,
    hemiSky: '#ff2a18',
    hemiGround: '#000000',
    bloomStrength: 0.95,
    bloomThreshold: 0.52,
    ca: 0.005,
    grain: 0.09,
    vignette: 0.7,
    dust: '#ff6a55',
    lift: [0.012, 0, 0]
  },
  {
    // Finale
    skyTop: '#010204',
    skyHorizon: '#0a0d12',
    skyBottom: '#030405',
    fogColor: '#0a0e12',
    fogDensity: 0.004,
    hemiSky: '#6a7f8a',
    hemiGround: '#050505',
    bloomStrength: 0.98,
    bloomThreshold: 0.5,
    ca: 0.004,
    grain: 0.07,
    vignette: 0.65,
    dust: '#a9bec8',
    lift: [0.004, 0.006, 0.01]
  }
];
