import { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface HeroBackground3DProps {
  theme: 'dark' | 'light';
  pointerNormRef: React.RefObject<{ x: number; y: number }>;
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

export function HeroBackground3D({ theme, pointerNormRef }: HeroBackground3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const themeRef = useRef(theme);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const width = container.clientWidth || 1280;
    const height = container.clientHeight || 640;

    const scene = new THREE.Scene();
    const darkBg = new THREE.Color(0x090b0e);
    const lightBg = new THREE.Color(0xf6f7f9);
    scene.background = themeRef.current === 'dark' ? darkBg.clone() : lightBg.clone();
    scene.fog = new THREE.FogExp2(themeRef.current === 'dark' ? 0x090b0e : 0xf6f7f9, 0.045);

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 70);
    camera.position.set(0, 2.8, 12.5);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'default',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5));
    renderer.setSize(width, height);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // 1. Lightweight 3D Financial Market Bar Matrix (InstancedMesh)
    const cols = 18;
    const rows = 6;
    const barCount = cols * rows;
    const barGeo = new THREE.BoxGeometry(0.18, 1.0, 0.18);
    const barMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: themeRef.current === 'dark' ? 0.2 : 0.13,
    });
    const barInst = new THREE.InstancedMesh(barGeo, barMat, barCount);
    barInst.frustumCulled = false;

    const dummy = new THREE.Object3D();
    const cGold = new THREE.Color(0xd4a853);
    const cEmerald = new THREE.Color(0x10b981);
    const cSlate = new THREE.Color(0x475569);

    const barCoords = new Float32Array(barCount * 2);
    let idx = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = (c - (cols - 1) / 2) * 1.05;
        const z = (r - (rows - 1) / 2) * 1.05 - 1.5;
        barCoords[idx * 2] = x;
        barCoords[idx * 2 + 1] = z;
        dummy.position.set(x, -2.5, z);
        dummy.scale.set(1, 0.65, 1);
        dummy.updateMatrix();
        barInst.setMatrixAt(idx, dummy.matrix);
        const tint = (c + r) % 7 === 0 ? cGold : (c * 3 + r) % 5 === 0 ? cEmerald : cSlate;
        barInst.setColorAt(idx, tint);
        idx++;
      }
    }
    barInst.instanceMatrix.needsUpdate = true;
    if (barInst.instanceColor) barInst.instanceColor.needsUpdate = true;
    rootGroup.add(barInst);

    // 2. Floating Financial Data Particles (Points)
    const particleCount = 90;
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const phases = new Float32Array(particleCount);

    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 24;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 10;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 14 - 1;
      phases[i] = Math.random() * Math.PI * 2;

      const pick = i % 6 === 0 ? cGold : i % 4 === 0 ? cEmerald : cSlate;
      colors[i * 3] = pick.r;
      colors[i * 3 + 1] = pick.g;
      colors[i * 3 + 2] = pick.b;
    }

    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const pMat = new THREE.PointsMaterial({
      size: 0.1,
      vertexColors: true,
      transparent: true,
      opacity: themeRef.current === 'dark' ? 0.68 : 0.45,
      sizeAttenuation: true,
    });
    const particles = new THREE.Points(pGeo, pMat);
    rootGroup.add(particles);

    // 3. Subtle 3D Digital Chart Ribbon (Line)
    const ribbonSegments = 48;
    const ribbonPoints: THREE.Vector3[] = [];
    for (let i = 0; i < ribbonSegments; i++) {
      const t = i / (ribbonSegments - 1);
      ribbonPoints.push(
        new THREE.Vector3(
          (t - 0.5) * 20,
          Math.sin(t * Math.PI * 3.5) * 0.85 - 0.4,
          Math.cos(t * Math.PI * 2) * 1.4 - 2.0
        )
      );
    }
    const ribbonGeo = new THREE.BufferGeometry().setFromPoints(ribbonPoints);
    const ribbonMat = new THREE.LineBasicMaterial({
      color: 0xd4a853,
      transparent: true,
      opacity: themeRef.current === 'dark' ? 0.34 : 0.25,
    });
    const ribbonLine = new THREE.Line(ribbonGeo, ribbonMat);
    rootGroup.add(ribbonLine);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let isVisible = true;
    let camTargetX = 0;
    let camTargetY = 2.8;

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

    function renderFrame(dt: number, elapsed: number) {
      const isDark = themeRef.current === 'dark';
      const targetBg = isDark ? darkBg : lightBg;
      if (scene.background instanceof THREE.Color) {
        scene.background.lerp(targetBg, 0.2);
      }
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.lerp(targetBg, 0.2);
      }
      barMat.opacity = isDark ? 0.2 : 0.13;
      pMat.opacity = isDark ? 0.68 : 0.45;
      ribbonMat.opacity = isDark ? 0.34 : 0.25;

      const ptr = pointerNormRef.current ?? { x: 0, y: 0 };
      camTargetX = THREE.MathUtils.damp(camTargetX, ptr.x * 1.2, 3.0, dt);
      camTargetY = THREE.MathUtils.damp(camTargetY, 2.8 - ptr.y * 0.55, 3.0, dt);
      camera.position.x = camTargetX;
      camera.position.y = camTargetY;
      camera.lookAt(0, -0.4, -1.5);

      for (let i = 0; i < barCount; i++) {
        const c = i % cols;
        const r = Math.floor(i / cols);
        const h =
          0.35 +
          Math.max(
            0.1,
            Math.sin(c * 0.48 + elapsed * 1.0) * 0.55 +
              Math.cos(r * 0.7 - elapsed * 0.8) * 0.4 +
              0.7
          );
        dummy.position.set(barCoords[i * 2], -2.8 + h * 0.5, barCoords[i * 2 + 1]);
        dummy.scale.set(1, h, 1);
        dummy.updateMatrix();
        barInst.setMatrixAt(i, dummy.matrix);
      }
      barInst.instanceMatrix.needsUpdate = true;

      const posAttr = pGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < particleCount; i++) {
        let y = posAttr.getY(i) + dt * 0.2;
        if (y > 5) y = -5;
        const xShift = Math.sin(elapsed * 0.45 + phases[i]) * dt * 0.12;
        posAttr.setY(i, y);
        posAttr.setX(i, posAttr.getX(i) + xShift);
      }
      posAttr.needsUpdate = true;

      const ribAttr = ribbonGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < ribbonSegments; i++) {
        const t = i / (ribbonSegments - 1);
        ribAttr.setY(
          i,
          Math.sin(t * Math.PI * 3.5 + elapsed * 0.7) * 0.75 +
            Math.cos(t * Math.PI * 7 - elapsed * 0.4) * 0.2 -
            0.35
        );
      }
      ribAttr.needsUpdate = true;

      renderer.render(scene, camera);
    }

    function tick() {
      if (disposed || !isVisible || document.hidden) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();
      renderFrame(dt, elapsed);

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
      const w = container.clientWidth || 1280;
      const h = container.clientHeight || 640;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (reduceMotion) renderFrame(0.016, 0);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      observer.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('resize', handleResize);
      barGeo.dispose();
      barMat.dispose();
      pGeo.dispose();
      pMat.dispose();
      ribbonGeo.dispose();
      ribbonMat.dispose();
      renderer.dispose();
    };
  }, [pointerNormRef]);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none"
    />
  );
}
