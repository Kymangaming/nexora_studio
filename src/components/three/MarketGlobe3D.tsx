import { Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EditableText } from '../../lib/cmsContext.tsx';

interface MarketGlobe3DProps {
  emamiBubblePercent: number;
  usdtUsdSpreadPercent: number;
  advancingCount: number;
  decliningCount: number;
}

interface HubSpec {
  id: string;
  lat: number;
  lon: number;
  isPrimary?: boolean;
}

const HUBS: HubSpec[] = [
  { id: 'tehran', lat: 35.69, lon: 51.39, isPrimary: true },
  { id: 'dubai', lat: 25.2, lon: 55.27 },
  { id: 'frankfurt', lat: 50.11, lon: 8.68 },
  { id: 'london', lat: 51.5, lon: -0.12 },
  { id: 'newyork', lat: 40.71, lon: -74.0 },
  { id: 'tokyo', lat: 35.67, lon: 139.65 },
];

// Simplified high-fidelity continent & island polygons [lon, lat] for equirectangular Earth synthesis
const CONTINENT_POLYGONS: Array<{ pts: [number, number][]; ice?: boolean }> = [
  // Eurasia + Middle East + India + SE Asia
  {
    pts: [
      [-9, 36], [-9, 43], [-2, 43], [-4, 48], [2, 51], [8, 54], [10, 58], [5, 61], [15, 69],
      [28, 71], [42, 68], [58, 70], [72, 73], [104, 77], [135, 72], [170, 66], [178, 65],
      [162, 59], [156, 51], [142, 54], [136, 45], [129, 40], [126, 35], [122, 37], [118, 39],
      [122, 31], [116, 23], [109, 20], [109, 12], [104, 1], [100, 5], [98, 13], [95, 16],
      [91, 22], [86, 20], [80, 12], [77, 8], [72, 19], [68, 23], [61, 25], [56, 26], [51, 29],
      [48, 30], [56, 22], [59, 20], [54, 16], [44, 12], [41, 16], [35, 27], [32, 31], [35, 34],
      [33, 37], [26, 38], [29, 41], [27, 42], [23, 38], [19, 40], [15, 38], [12, 42], [9, 44],
      [3, 42], [-5, 36],
    ],
  },
  // United Kingdom & Ireland
  {
    pts: [
      [-6, 50], [-5, 55], [-6, 58], [-2, 58], [0, 53], [1.5, 51.5], [-2, 50.5],
    ],
  },
  // Africa
  {
    pts: [
      [-17, 15], [-16, 24], [-10, 32], [-6, 35.8], [3, 36.8], [10, 37], [12, 33], [20, 32],
      [25, 31.5], [32.3, 31.2], [35, 27], [39, 20], [43, 12], [51, 11.8], [48, 5], [41, -2],
      [40, -11], [35, -20], [32, -28], [26, -34], [18.4, -34.4], [15, -26], [12, -16],
      [12, -5], [9, 4], [2, 6], [-8, 4.5], [-14, 9],
    ],
  },
  // Madagascar
  {
    pts: [[44, -25], [47, -25], [50, -15], [49, -12], [44, -17]],
  },
  // North & Central America
  {
    pts: [
      [-168, 65], [-162, 70], [-140, 70], [-125, 71], [-108, 74], [-94, 74], [-80, 70],
      [-76, 62], [-64, 60], [-56, 52], [-60, 46], [-67, 45], [-71, 41], [-76, 36], [-80, 31],
      [-80, 25], [-82, 27], [-84, 30], [-90, 29], [-97, 26], [-96, 19], [-90, 21], [-87, 21],
      [-88, 16], [-83, 14], [-83, 9], [-78, 8], [-80, 7], [-85, 10], [-93, 15], [-105, 20],
      [-110, 24], [-115, 31], [-120, 34], [-124, 41], [-124, 48], [-131, 55], [-140, 59],
      [-152, 60], [-162, 55], [-166, 60],
    ],
  },
  // Greenland
  {
    pts: [
      [-52, 60], [-42, 60], [-32, 68], [-20, 74], [-18, 81], [-35, 83], [-55, 82], [-70, 77],
      [-55, 71], [-53, 65],
    ],
    ice: true,
  },
  // South America
  {
    pts: [
      [-78, 9], [-72, 12], [-64, 10], [-58, 7], [-50, 1], [-41, -3], [-35, -6], [-38, -14],
      [-40, -21], [-48, -26], [-53, -34], [-58, -38], [-64, -42], [-67, -50], [-68, -55],
      [-74, -53], [-74, -43], [-71, -33], [-70, -18], [-77, -12], [-81, -5], [-79, 2],
    ],
  },
  // Australia
  {
    pts: [
      [114, -22], [122, -17], [130, -12], [136, -12], [137, -15], [142, -11], [146, -18],
      [153, -27], [150, -36], [145, -38], [138, -36], [131, -32], [122, -34], [115, -34],
      [113, -27],
    ],
  },
  // Japan
  {
    pts: [[130, 31], [135, 34], [140, 36], [142, 41], [145, 44], [141, 45], [138, 39], [132, 34]],
  },
  // Sumatra & Java
  {
    pts: [[95, 5], [105, -6], [114, -8], [114, -9], [104, -7], [95, 3]],
  },
  // Borneo
  {
    pts: [[109, 1], [115, 6], [119, 5], [117, -3], [110, -3]],
  },
  // New Zealand
  {
    pts: [[167, -46], [174, -41], [178, -37], [175, -35], [171, -41], [166, -45]],
  },
  // Antarctica
  {
    pts: [
      [-180, -72], [-150, -76], [-120, -74], [-90, -72], [-60, -64], [-40, -75], [0, -70],
      [45, -68], [90, -67], [135, -67], [170, -72], [180, -72], [180, -90], [-180, -90],
    ],
    ice: true,
  },
];

const CITY_CLUSTERS: Array<{ lon: number; lat: number; weight: number }> = [
  { lon: 51.39, lat: 35.69, weight: 1.0 }, // Tehran
  { lon: 51.67, lat: 32.65, weight: 0.7 }, // Isfahan
  { lon: 52.53, lat: 29.61, weight: 0.6 }, // Shiraz
  { lon: 59.6, lat: 36.29, weight: 0.65 }, // Mashhad
  { lon: 46.29, lat: 38.08, weight: 0.55 }, // Tabriz
  { lon: 55.27, lat: 25.2, weight: 0.95 }, // Dubai
  { lon: 46.67, lat: 24.71, weight: 0.7 }, // Riyadh
  { lon: 28.98, lat: 41.01, weight: 0.9 }, // Istanbul
  { lon: 31.23, lat: 30.04, weight: 0.85 }, // Cairo
  { lon: -0.12, lat: 51.5, weight: 0.95 }, // London
  { lon: 2.35, lat: 48.85, weight: 0.9 }, // Paris
  { lon: 8.68, lat: 50.11, weight: 0.85 }, // Frankfurt
  { lon: 12.49, lat: 41.9, weight: 0.7 }, // Rome
  { lon: 37.62, lat: 55.75, weight: 0.8 }, // Moscow
  { lon: 72.87, lat: 19.07, weight: 0.9 }, // Mumbai
  { lon: 77.21, lat: 28.61, weight: 0.9 }, // Delhi
  { lon: 103.82, lat: 1.35, weight: 0.85 }, // Singapore
  { lon: 114.17, lat: 22.32, weight: 0.9 }, // Hong Kong
  { lon: 121.47, lat: 31.23, weight: 0.95 }, // Shanghai
  { lon: 116.4, lat: 39.9, weight: 0.9 }, // Beijing
  { lon: 126.97, lat: 37.56, weight: 0.85 }, // Seoul
  { lon: 139.65, lat: 35.67, weight: 1.0 }, // Tokyo
  { lon: -74.0, lat: 40.71, weight: 1.0 }, // New York
  { lon: -87.63, lat: 41.88, weight: 0.8 }, // Chicago
  { lon: -118.24, lat: 34.05, weight: 0.85 }, // Los Angeles
  { lon: -46.63, lat: -23.55, weight: 0.8 }, // Sao Paulo
  { lon: 151.2, lat: -33.86, weight: 0.75 }, // Sydney
  { lon: 28.04, lat: -26.2, weight: 0.7 }, // Johannesburg
];

function latLonToVec3(lat: number, lon: number, radius: number, out: THREE.Vector3): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  out.set(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
  return out;
}

function hash2D(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy);
  const b = hash2D(ix + 1, iy);
  const c = hash2D(ix, iy + 1);
  const d = hash2D(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, octaves = 4): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * smoothNoise(x * freq, y * freq);
    freq *= 2.04;
    amp *= 0.5;
  }
  return val;
}

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : n | 0;
}

interface EarthTextures {
  albedo: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  nightLights: THREE.CanvasTexture;
  clouds: THREE.CanvasTexture;
}

function createProceduralEarthTextures(maxAniso: number): EarthTextures {
  const W = 1024;
  const H = 512;

  // 1. Rasterize land & ice masks with multi-pass coastal shelf blur
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = W;
  maskCanvas.height = H;
  const mCtx = maskCanvas.getContext('2d')!;

  const iceCanvas = document.createElement('canvas');
  iceCanvas.width = W;
  iceCanvas.height = H;
  const iCtx = iceCanvas.getContext('2d')!;

  const shelfCanvas = document.createElement('canvas');
  shelfCanvas.width = W;
  shelfCanvas.height = H;
  const sCtx = shelfCanvas.getContext('2d')!;

  const toPx = (lon: number, lat: number): [number, number] => [
    ((lon + 180) / 360) * W,
    ((90 - lat) / 180) * H,
  ];

  const tracePolygons = (ctx: CanvasRenderingContext2D, iceOnly: boolean) => {
    ctx.fillStyle = '#ffffff';
    for (const poly of CONTINENT_POLYGONS) {
      if (iceOnly && !poly.ice) continue;
      ctx.beginPath();
      poly.pts.forEach(([lon, lat], idx) => {
        const [px, py] = toPx(lon, lat);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.fill();
    }
  };

  mCtx.fillStyle = '#000000';
  mCtx.fillRect(0, 0, W, H);
  tracePolygons(mCtx, false);

  iCtx.fillStyle = '#000000';
  iCtx.fillRect(0, 0, W, H);
  tracePolygons(iCtx, true);

  sCtx.fillStyle = '#000000';
  sCtx.fillRect(0, 0, W, H);
  sCtx.save();
  sCtx.filter = 'blur(8px)';
  tracePolygons(sCtx, false);
  sCtx.restore();

  const maskData = mCtx.getImageData(0, 0, W, H).data;
  const iceData = iCtx.getImageData(0, 0, W, H).data;
  const shelfData = sCtx.getImageData(0, 0, W, H).data;

  // 2. Synthesize Albedo, Roughness, and Bump maps pixel-by-pixel
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = W;
  albedoCanvas.height = H;
  const aCtx = albedoCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(W, H);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = W;
  roughCanvas.height = H;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(W, H);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = W;
  bumpCanvas.height = H;
  const bCtx = bumpCanvas.getContext('2d')!;
  const bImg = bCtx.createImageData(W, H);

  for (let y = 0; y < H; y++) {
    const v = y / H;
    const lat = 90 - v * 180;
    const absLat = Math.abs(lat);
    for (let x = 0; x < W; x++) {
      const idx = (y * W + x) * 4;
      const u = x / W;
      const lon = u * 360 - 180;

      // Seamless longitude sampling using cylindrical projection wrap trick
      const angle = u * Math.PI * 2;
      const nx = Math.cos(angle) * 3.2 + 10.0;
      const nz = Math.sin(angle) * 3.2 + 10.0;
      const ny = v * 6.4;

      const macro = fbm(nx + ny * 0.15, nz + ny * 0.85, 4);
      const detail = fbm(nx * 3.4 + 21, nz * 3.4 + ny * 2.9, 3);
      const landBase = maskData[idx] / 255;
      const shelf = shelfData[idx] / 255;
      const isIcePoly = iceData[idx] > 128;

      // Perturb coastline subtly with fractal noise so shorelines look organic, not polygonal
      const coastSignal = shelf * 0.52 + landBase * 0.56 + (detail - 0.5) * 0.28;
      const isLand = coastSignal > 0.54;

      let r = 0;
      let g = 0;
      let b = 0;
      let rough = 76;
      let bump = 10;

      if (!isLand) {
        // Deep ocean to turquoise continental shelf gradient
        const shelfFactor = Math.max(0, Math.min(1, (coastSignal - 0.22) / 0.32));
        const polarSeaIce = absLat > 74 + (macro - 0.5) * 8;
        if (polarSeaIce) {
          r = 205 + detail * 28;
          g = 218 + detail * 25;
          b = 228 + detail * 22;
          rough = 132;
          bump = 28;
        } else {
          const oceanVar = (macro - 0.5) * 10;
          r = 8 + shelfFactor * 16 + oceanVar * 0.3;
          g = 28 + shelfFactor * 52 + oceanVar * 0.6;
          b = 58 + shelfFactor * 64 + oceanVar;
          rough = 62 + (1 - shelfFactor) * 14 + detail * 12;
          bump = 4 + shelfFactor * 10;
        }
      } else {
        // Land biomes based on latitude, longitude (Sahara/Iranian plateau/Arabia), and elevation
        const elevation = Math.max(0, Math.min(1, (macro * 0.65 + detail * 0.35 - 0.36) * 1.9));
        const inAridBelt =
          (lat > 14 && lat < 39 && lon > -14 && lon < 68) || // Sahara + Arabia + Iran + Central Asia
          (lat > -32 && lat < -18 && lon > 116 && lon < 144) || // Outback
          (lat > 24 && lat < 38 && lon > -116 && lon < -102); // SW US / Sonora

        const iceCap = isIcePoly || absLat > 68 + (macro - 0.5) * 7 || elevation > 0.86;

        if (iceCap) {
          r = 216 + detail * 28;
          g = 224 + detail * 26;
          b = 234 + detail * 20;
          rough = 122;
          bump = 165 + elevation * 80;
        } else if (inAridBelt) {
          const aridMix = Math.max(0, Math.min(1, 0.55 + (macro - 0.45) * 0.9));
          r = 148 + aridMix * 44 - elevation * 25;
          g = 122 + aridMix * 32 - elevation * 22;
          b = 84 + aridMix * 18 - elevation * 12;
          rough = 224 + detail * 24;
          bump = 120 + elevation * 120;
        } else if (absLat < 16) {
          // Lush equatorial rainforests
          r = 34 + detail * 22 + elevation * 35;
          g = 78 + detail * 30 + elevation * 18;
          b = 36 + detail * 14 + elevation * 16;
          rough = 212 + detail * 28;
          bump = 115 + elevation * 105;
        } else {
          // Temperate forests & grasslands
          const veg = Math.max(0, Math.min(1, macro * 0.8 + detail * 0.25));
          r = 52 + (1 - veg) * 58 + elevation * 48;
          g = 86 + (1 - veg) * 24 + elevation * 36;
          b = 46 + (1 - veg) * 20 + elevation * 32;
          rough = 208 + detail * 30;
          bump = 115 + elevation * 125;
        }
      }

      aImg.data[idx] = clampByte(r);
      aImg.data[idx + 1] = clampByte(g);
      aImg.data[idx + 2] = clampByte(b);
      aImg.data[idx + 3] = 255;

      const rb = clampByte(rough);
      rImg.data[idx] = rb;
      rImg.data[idx + 1] = rb;
      rImg.data[idx + 2] = rb;
      rImg.data[idx + 3] = 255;

      const bb = clampByte(bump);
      bImg.data[idx] = bb;
      bImg.data[idx + 1] = bb;
      bImg.data[idx + 2] = bb;
      bImg.data[idx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  // 3. Night-Side City Lights Emissive Map
  const nightCanvas = document.createElement('canvas');
  nightCanvas.width = W;
  nightCanvas.height = H;
  const nCtx = nightCanvas.getContext('2d')!;
  nCtx.fillStyle = '#000000';
  nCtx.fillRect(0, 0, W, H);

  for (const city of CITY_CLUSTERS) {
    const [cx, cy] = toPx(city.lon, city.lat);
    const radius = 8 + city.weight * 14;
    const grad = nCtx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    grad.addColorStop(0, `rgba(255, 224, 150, ${0.85 * city.weight})`);
    grad.addColorStop(0.28, `rgba(255, 178, 72, ${0.42 * city.weight})`);
    grad.addColorStop(1, 'rgba(255, 140, 40, 0)');
    nCtx.fillStyle = grad;
    nCtx.beginPath();
    nCtx.arc(cx, cy, radius, 0, Math.PI * 2);
    nCtx.fill();

    // Fine satellite urban corridors
    for (let s = 0; s < 10; s++) {
      const ang = hash2D(city.lon + s * 3.1, city.lat) * Math.PI * 2;
      const dist = (0.18 + hash2D(city.lat, s * 5.7) * 0.72) * radius;
      nCtx.fillStyle = `rgba(255, 200, 110, ${(0.35 + hash2D(s, city.lon) * 0.45) * city.weight})`;
      nCtx.fillRect(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist, 1.5, 1.5);
    }
  }

  // 4. Procedural Dynamic Cloud Layer
  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = W;
  cloudCanvas.height = H;
  const cCtx = cloudCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(W, H);

  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const idx = (y * W + x) * 4;
      const u = x / W;
      const angle = u * Math.PI * 2;
      const nx = Math.cos(angle) * 4.2 + 31.0;
      const nz = Math.sin(angle) * 4.2 + 19.0;
      const swirl = Math.sin(v * Math.PI * 3.0) * 0.35;
      const cloudVal = fbm(nx + swirl, nz + v * 7.5, 4);
      const alpha = Math.max(0, Math.min(1, (cloudVal - 0.51) * 3.6));
      cImg.data[idx] = 244;
      cImg.data[idx + 1] = 248;
      cImg.data[idx + 2] = 255;
      cImg.data[idx + 3] = clampByte(alpha * 190);
    }
  }
  cCtx.putImageData(cImg, 0, 0);

  const albedo = new THREE.CanvasTexture(albedoCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.anisotropy = maxAniso;

  const roughness = new THREE.CanvasTexture(roughCanvas);
  roughness.colorSpace = THREE.NoColorSpace;
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.anisotropy = maxAniso;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.colorSpace = THREE.NoColorSpace;
  bump.wrapS = THREE.RepeatWrapping;
  bump.anisotropy = maxAniso;

  const nightLights = new THREE.CanvasTexture(nightCanvas);
  nightLights.colorSpace = THREE.SRGBColorSpace;
  nightLights.wrapS = THREE.RepeatWrapping;
  nightLights.anisotropy = maxAniso;

  const clouds = new THREE.CanvasTexture(cloudCanvas);
  clouds.colorSpace = THREE.SRGBColorSpace;
  clouds.wrapS = THREE.RepeatWrapping;
  clouds.anisotropy = maxAniso;

  return { albedo, roughness, bump, nightLights, clouds };
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function MarketGlobe3D({
  emamiBubblePercent,
  usdtUsdSpreadPercent,
  advancingCount,
  decliningCount,
}: MarketGlobe3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [autoRotate, setAutoRotate] = useState(true);
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const autoRotateRef = useRef(true);
  const resetTriggerRef = useRef(false);
  const ratioRef = useRef(0.5);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    const total = advancingCount + decliningCount;
    ratioRef.current = total > 0 ? advancingCount / total : 0.5;
  }, [advancingCount, decliningCount]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const width = container.clientWidth || 600;
    const height = container.clientHeight || 420;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070a10);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 80);
    camera.position.set(0.25, 0.92, 4.45);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'default',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // PMREM Environment for natural specular ocean glints & metallic gold/titanium hardware reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Realistic Space Lighting: crisp warm solar key + soft sky fill + cool atmospheric rim
    const sunDirection = new THREE.Vector3(4.5, 2.2, 3.6).normalize();
    const sunLight = new THREE.DirectionalLight(0xfff4e0, 2.95);
    sunLight.position.copy(sunDirection).multiplyScalar(10);
    scene.add(sunLight);

    const earthshineLight = new THREE.HemisphereLight(0x6495ed, 0x0b111c, 0.42);
    scene.add(earthshineLight);

    const rimLight = new THREE.DirectionalLight(0x3b82f6, 0.72);
    rimLight.position.set(-5.0, -1.6, -4.2);
    scene.add(rimLight);

    // Deep-Space Starfield (varied natural star temperatures)
    const starCount = 650;
    const starPos = new Float32Array(starCount * 3);
    const starCol = new Float32Array(starCount * 3);
    const sVec = new THREE.Vector3();
    for (let i = 0; i < starCount; i++) {
      const u = hash2D(i, 1.3);
      const v = hash2D(i, 7.9);
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const rad = 16 + hash2D(i, 13.7) * 18;
      sVec.set(
        rad * Math.sin(phi) * Math.cos(theta),
        rad * Math.cos(phi),
        rad * Math.sin(phi) * Math.sin(theta)
      );
      starPos[i * 3] = sVec.x;
      starPos[i * 3 + 1] = sVec.y;
      starPos[i * 3 + 2] = sVec.z;

      const tint = hash2D(i, 29.1);
      if (tint > 0.78) {
        // Pale gold/warm star
        starCol[i * 3] = 1.0;
        starCol[i * 3 + 1] = 0.88;
        starCol[i * 3 + 2] = 0.72;
      } else if (tint < 0.25) {
        // Cool blue-white star
        starCol[i * 3] = 0.74;
        starCol[i * 3 + 1] = 0.86;
        starCol[i * 3 + 2] = 1.0;
      } else {
        const b = 0.65 + hash2D(i, 41.3) * 0.35;
        starCol[i * 3] = b;
        starCol[i * 3 + 1] = b;
        starCol[i * 3 + 2] = b;
      }
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.095,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    const starPoints = new THREE.Points(starGeo, starMat);
    scene.add(starPoints);

    // Procedural High-Res Earth Textures
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const earthTex = createProceduralEarthTextures(maxAniso);

    const GLOBE_RADIUS = 1.38;
    const earthSystem = new THREE.Group();
    // Slight 14° axial tilt for natural celestial silhouette
    earthSystem.rotation.z = THREE.MathUtils.degToRad(14);
    scene.add(earthSystem);

    const earthSpinGroup = new THREE.Group();
    earthSystem.add(earthSpinGroup);

    // Rotate initially so Tehran & Middle East / Europe / Asia face the viewer on load
    const tehranDir = latLonToVec3(HUBS[0].lat, HUBS[0].lon, 1, new THREE.Vector3());
    const initialYaw = -Math.atan2(tehranDir.x, tehranDir.z);
    earthSpinGroup.rotation.y = initialYaw;

    // 1. Earth Surface Sphere (PBR Albedo + Ocean Roughness + Terrain Relief Bump)
    const earthGeo = new THREE.SphereGeometry(GLOBE_RADIUS, 64, 48);
    const earthMat = new THREE.MeshStandardMaterial({
      map: earthTex.albedo,
      roughnessMap: earthTex.roughness,
      bumpMap: earthTex.bump,
      bumpScale: 0.032,
      roughness: 0.92,
      metalness: 0.06,
      envMapIntensity: 0.85,
    });
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    earthSpinGroup.add(earthMesh);

    // 2. Night-Side City Lights Shader Shell (activates strictly across the night terminator)
    const nightGeo = new THREE.SphereGeometry(GLOBE_RADIUS + 0.004, 64, 48);
    const nightMat = new THREE.ShaderMaterial({
      uniforms: {
        uNightMap: { value: earthTex.nightLights },
        uSunDir: { value: sunDirection.clone() },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldNormal;
        void main() {
          vUv = uv;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uNightMap;
        uniform vec3 uSunDir;
        varying vec2 vUv;
        varying vec3 vWorldNormal;
        void main() {
          float sunDot = dot(normalize(vWorldNormal), normalize(uSunDir));
          float nightMask = smoothstep(0.14, -0.22, sunDot);
          vec3 lights = texture2D(uNightMap, vUv).rgb * nightMask * 1.45;
          gl_FragColor = vec4(lights, nightMask);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const nightMesh = new THREE.Mesh(nightGeo, nightMat);
    earthSpinGroup.add(nightMesh);

    // 3. Semi-Transparent Drifting Cloud Layer
    const cloudGeo = new THREE.SphereGeometry(GLOBE_RADIUS + 0.022, 56, 40);
    const cloudMat = new THREE.MeshStandardMaterial({
      map: earthTex.clouds,
      transparent: true,
      opacity: 0.62,
      roughness: 0.95,
      metalness: 0.0,
      depthWrite: false,
    });
    const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    earthSpinGroup.add(cloudMesh);

    // 4. Rayleigh Atmospheric Fresnel Halo (BackSide additive limb scattering)
    const atmoGeo = new THREE.SphereGeometry(GLOBE_RADIUS + 0.115, 56, 40);
    const atmoMat = new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: { value: sunDirection.clone() },
      },
      vertexShader: `
        varying vec3 vWorldNormal;
        varying vec3 vViewDir;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir;
        varying vec3 vWorldNormal;
        varying vec3 vViewDir;
        void main() {
          vec3 N = normalize(vWorldNormal);
          vec3 V = normalize(vViewDir);
          float rim = pow(clamp(0.68 - dot(-N, V), 0.0, 1.0), 3.1);
          float sunSide = smoothstep(-0.35, 0.75, dot(N, normalize(uSunDir)));
          vec3 dayColor = vec3(0.32, 0.66, 1.0);
          vec3 twilightColor = vec3(0.14, 0.34, 0.72);
          vec3 col = mix(twilightColor, dayColor, sunSide);
          gl_FragColor = vec4(col, rim * (0.42 + 0.45 * sunSide));
        }
      `,
      side: THREE.BackSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
    earthSystem.add(atmoMesh);

    // 5. Precision Gold Equatorial/Orbital Reference Ring (subtle architectural frame)
    const ringGeo = new THREE.TorusGeometry(GLOBE_RADIUS + 0.28, 0.0085, 12, 96);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xd4a853,
      metalness: 0.9,
      roughness: 0.24,
      transparent: true,
      opacity: 0.58,
    });
    const orbitalRing = new THREE.Mesh(ringGeo, ringMat);
    orbitalRing.rotation.x = Math.PI * 0.47;
    orbitalRing.rotation.y = Math.PI * 0.08;
    earthSystem.add(orbitalRing);

    // 6. 3-Part Composite Financial Hub Beacons oriented along sphere surface normals
    const UP = new THREE.Vector3(0, 1, 0);
    const tmpPos = new THREE.Vector3();
    const tmpNorm = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();
    const tmpMat4 = new THREE.Matrix4();
    const tmpScale = new THREE.Vector3();

    const collarGeo = new THREE.RingGeometry(0.022, 0.036, 20);
    collarGeo.rotateX(-Math.PI / 2);
    const collarMat = new THREE.MeshBasicMaterial({
      color: 0xd4a853,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const collarInst = new THREE.InstancedMesh(collarGeo, collarMat, HUBS.length);

    const stemGeo = new THREE.CylinderGeometry(0.006, 0.009, 0.08, 8);
    stemGeo.translate(0, 0.04, 0);
    const stemMat = new THREE.MeshStandardMaterial({
      color: 0xd4a853,
      metalness: 0.85,
      roughness: 0.22,
    });
    const stemInst = new THREE.InstancedMesh(stemGeo, stemMat, HUBS.length);

    const tipGeo = new THREE.SphereGeometry(0.022, 14, 14);
    const tipMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xd4a853,
      emissiveIntensity: 1.25,
      roughness: 0.2,
      metalness: 0.4,
    });
    const tipInst = new THREE.InstancedMesh(tipGeo, tipMat, HUBS.length);

    const primaryColor = new THREE.Color(0xf6c762);
    const secondaryColor = new THREE.Color(0x38bdf8);

    const hubSurfacePositions: THREE.Vector3[] = [];
    HUBS.forEach((hub, idx) => {
      latLonToVec3(hub.lat, hub.lon, GLOBE_RADIUS + 0.005, tmpPos);
      hubSurfacePositions.push(tmpPos.clone());
      tmpNorm.copy(tmpPos).normalize();
      tmpQuat.setFromUnitVectors(UP, tmpNorm);
      const scaleVal = hub.isPrimary ? 1.35 : 0.92;
      tmpScale.setScalar(scaleVal);

      tmpMat4.compose(tmpPos, tmpQuat, tmpScale);
      collarInst.setMatrixAt(idx, tmpMat4);
      stemInst.setMatrixAt(idx, tmpMat4);

      const tipPos = tmpPos.clone().addScaledVector(tmpNorm, 0.08 * scaleVal);
      tmpMat4.compose(tipPos, tmpQuat, tmpScale);
      tipInst.setMatrixAt(idx, tmpMat4);
      tipInst.setColorAt(idx, hub.isPrimary ? primaryColor : secondaryColor);
    });
    collarInst.instanceMatrix.needsUpdate = true;
    stemInst.instanceMatrix.needsUpdate = true;
    tipInst.instanceMatrix.needsUpdate = true;
    if (tipInst.instanceColor) tipInst.instanceColor.needsUpdate = true;
    earthSpinGroup.add(collarInst, stemInst, tipInst);

    // 7. Curved Great-Circle Liquidity Arcs from Tehran to Global Market Hubs
    const arcCurves: THREE.CatmullRomCurve3[] = [];
    const arcGeos: THREE.BufferGeometry[] = [];
    const arcMat = new THREE.MeshBasicMaterial({
      color: 0xd4a853,
      transparent: true,
      opacity: 0.44,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const originVec = hubSurfacePositions[0];
    for (let i = 1; i < hubSurfacePositions.length; i++) {
      const destVec = hubSurfacePositions[i];
      const angDist = originVec.clone().normalize().angleTo(destVec.clone().normalize());
      const peakAltitude = GLOBE_RADIUS + 0.14 + angDist * 0.24;
      const pts: THREE.Vector3[] = [];
      const steps = 28;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const interp = new THREE.Vector3().lerpVectors(originVec, destVec, t).normalize();
        const arcLift = Math.sin(t * Math.PI) * (peakAltitude - GLOBE_RADIUS);
        pts.push(interp.multiplyScalar(GLOBE_RADIUS + 0.01 + arcLift));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      arcCurves.push(curve);
      const tGeo = new THREE.TubeGeometry(curve, 32, 0.0055, 6, false);
      arcGeos.push(tGeo);
      earthSpinGroup.add(new THREE.Mesh(tGeo, arcMat));
    }

    // Animated Data Pulse Beads along each Great-Circle Arc
    const pulseGeo = new THREE.SphereGeometry(0.018, 10, 10);
    const pulseMat = new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pulseInst = new THREE.InstancedMesh(pulseGeo, pulseMat, arcCurves.length);
    earthSpinGroup.add(pulseInst);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minPolarAngle = Math.PI * 0.2;
    controls.maxPolarAngle = Math.PI * 0.78;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let elapsed = 0;
    let frameId = 0;
    let disposed = false;
    let isVisible = true;
    const pulsePos = new THREE.Vector3();
    const identQuat = new THREE.Quaternion();
    const unitScale = new THREE.Vector3(1, 1, 1);

    function updatePulses(tSec: number) {
      for (let i = 0; i < arcCurves.length; i++) {
        const progress = ((tSec * 0.28 + i * 0.21) % 1 + 1) % 1;
        arcCurves[i].getPointAt(progress, pulsePos);
        const fade = Math.sin(progress * Math.PI);
        unitScale.setScalar(0.55 + fade * 0.85);
        tmpMat4.compose(pulsePos, identQuat, unitScale);
        pulseInst.setMatrixAt(i, tmpMat4);
      }
      pulseInst.instanceMatrix.needsUpdate = true;
    }
    updatePulses(0.35);

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed || !isVisible || document.hidden) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 95);
        }
      };
      frameId = window.setTimeout(poll, 8);
    }

    function tick() {
      if (disposed || !isVisible || document.hidden) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      elapsed += dt;

      if (resetTriggerRef.current) {
        camera.position.set(0.25, 0.92, 4.45);
        controls.target.set(0, 0, 0);
        earthSpinGroup.rotation.y = initialYaw;
        resetTriggerRef.current = false;
      }

      if (autoRotateRef.current && !reduceMotion) {
        earthSpinGroup.rotation.y += dt * 0.11;
        cloudMesh.rotation.y += dt * 0.025;
        orbitalRing.rotation.z += dt * 0.04;
      }

      if (!reduceMotion) {
        updatePulses(elapsed);
      }

      controls.update();
      renderer.render(scene, camera);

      if (reduceMotion) return;

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    function startLoop() {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      if (!disposed && isVisible && !document.hidden) {
        clock.getDelta();
        tick();
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
        if (isVisible) startLoop();
      },
      { threshold: 0.02 }
    );
    observer.observe(container);

    const handleVisibility = () => {
      if (!document.hidden && isVisible) startLoop();
    };
    document.addEventListener('visibilitychange', handleVisibility);

    startLoop();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 600;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (reduceMotion) renderer.render(scene, camera);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      observer.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('resize', handleResize);
      controls.dispose();

      envTarget.dispose();
      earthTex.albedo.dispose();
      earthTex.roughness.dispose();
      earthTex.bump.dispose();
      earthTex.nightLights.dispose();
      earthTex.clouds.dispose();

      starGeo.dispose();
      starMat.dispose();
      earthGeo.dispose();
      earthMat.dispose();
      nightGeo.dispose();
      nightMat.dispose();
      cloudGeo.dispose();
      cloudMat.dispose();
      atmoGeo.dispose();
      atmoMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      collarGeo.dispose();
      collarMat.dispose();
      stemGeo.dispose();
      stemMat.dispose();
      tipGeo.dispose();
      tipMat.dispose();
      arcGeos.forEach((g) => g.dispose());
      arcMat.dispose();
      pulseGeo.dispose();
      pulseMat.dispose();

      renderer.dispose();
    };
  }, []);

  return (
    <div className="relative h-full min-h-[340px] lg:min-h-[430px] rounded-xl overflow-hidden border border-neutral-200 dark:border-white/10 bg-[#070A10]">
      <div
        ref={mountRef}
        className="w-full h-full min-h-[340px] lg:min-h-[430px] cursor-grab active:cursor-grabbing"
      />

      <div className="absolute top-3.5 right-3.5 px-3 py-1.5 rounded-lg bg-[#10141A]/90 border border-white/10">
        <div className="text-[11px] font-medium text-[#D4A853]">
          <EditableText id="globe.badge" />
        </div>
        <div className="font-mono-num text-xs text-white mt-0.5 pointer-events-none">
          حباب سکه: {emamiBubblePercent >= 0 ? '+' : ''}
          {emamiBubblePercent}% · اسپرد تتر: {usdtUsdSpreadPercent >= 0 ? '+' : ''}
          {usdtUsdSpreadPercent}%
        </div>
      </div>

      <div className="absolute bottom-3 inset-x-3 flex flex-col items-center pointer-events-none">
        <button
          type="button"
          onClick={() => setDockCollapsed((p) => !p)}
          className="pointer-events-auto px-3 py-1 text-[11px] font-medium rounded-t-lg bg-[#10141A]/95 border border-b-0 border-white/10 text-neutral-300 hover:text-white cursor-pointer"
        >
          {dockCollapsed ? 'نمایش کنترل‌های سه‌بعدی' : 'بستن کنترل‌ها'}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto flex items-center gap-2 px-3 py-2 rounded-xl bg-[#10141A]/95 border border-white/10">
            <button
              type="button"
              onClick={() => setAutoRotate((p) => !p)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md bg-white/5 hover:bg-white/10 text-white cursor-pointer"
            >
              {autoRotate ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{autoRotate ? 'توقف چرخش' : 'چرخش خودکار'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                resetTriggerRef.current = true;
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md bg-white/5 hover:bg-white/10 text-neutral-300 hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>بازنشانی دوربین</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
