import { useEffect, useImperativeHandle, useRef, useState, forwardRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { RoundStep, SimulationParams, StrategyId } from '../core/types';
import { STRATEGY_META } from '../core/strategies';

export interface MechanismOrbitHandle {
  resetCamera: () => void;
}

interface MechanismOrbitProps {
  params: SimulationParams;
  isVulnerable: boolean;
  s1: StrategyId;
  s2: StrategyId;
  rounds: RoundStep[];
  autoOrbit: boolean;
  dimmed?: boolean;
}

interface HoverTelemetry {
  x: number;
  y: number;
  u1: number;
  u2: number;
  value: number;
  regime: 'Pareto Ridge' | 'Nash Plateau' | 'Exploit Valley' | 'Mixed Basin';
}

const DEFAULT_CAM_POS = new THREE.Vector3(9.6, 7.6, 10.4);
const DEFAULT_TARGET = new THREE.Vector3(0, 0.35, 0);

function evalManifold(
  nx: number, // -1 .. 1 (corresponds to Player 1 cooperation/intensity)
  nz: number, // -1 .. 1 (corresponds to Player 2 cooperation/intensity)
  params: SimulationParams,
  isVulnerable: boolean
): number {
  const { delta, penalty, structuringThreshold } = params;
  const threshNorm = (structuringThreshold - 5000) / 10000; // 0 .. 1

  // Pareto cooperation ridge peaking near (0.65, 0.65)
  const coopDist = Math.pow(nx - 0.62, 2) + Math.pow(nz - 0.62, 2);
  const paretoRidge = (1.65 + delta * 1.45) * Math.exp(-coopDist * 2.1);

  // One-shot Nash equilibrium plateau near (-0.52, -0.52)
  const nashDist = Math.pow(nx + 0.52, 2) + Math.pow(nz + 0.52, 2);
  const nashPeak = (1.1 + (penalty - 0.5) * 0.12) * Math.exp(-nashDist * 4.5);

  // Saddle / diagonal ridge connecting mixed strategies
  const ridge = 0.35 * Math.cos((nx - nz) * 1.8) * Math.exp(-(nx * nx + nz * nz) * 0.6);

  // Exploit valley (smurfing temptation canyon) intensifies when rule is vulnerable
  const exploitCenterX = 0.52 - threshNorm * 0.32;
  const exploitCenterZ = -0.55 + threshNorm * 0.18;
  const exploitDist = Math.pow(nx - exploitCenterX, 2) + Math.pow(nz - exploitCenterZ, 2);
  const exploitDepth = isVulnerable ? (1.85 - (penalty - 0.5) * 0.28) : 0.35;
  const exploitValley = -exploitDepth * Math.exp(-exploitDist * 5.2);

  // Mirror valley for symmetric player deviation
  const exploitDist2 = Math.pow(nx + 0.58, 2) + Math.pow(nz - 0.52, 2);
  const exploitValley2 = -(exploitDepth * 0.65) * Math.exp(-exploitDist2 * 5.6);

  return paretoRidge + nashPeak + ridge + exploitValley + exploitValley2 - 0.18;
}

function colorForHeight(
  h: number,
  nx: number,
  nz: number,
  isVulnerable: boolean,
  out: THREE.Color
): void {
  const coopDist = Math.sqrt(Math.pow(nx - 0.62, 2) + Math.pow(nz - 0.62, 2));
  const nashDist = Math.sqrt(Math.pow(nx + 0.52, 2) + Math.pow(nz + 0.52, 2));

  if (h < -0.55 && isVulnerable) {
    // Pastel coral-peach exploit valley
    out.set('#FDA4AF').lerp(new THREE.Color('#F43F5E'), Math.min(1, (-0.55 - h) * 0.72));
  } else if (h < -0.15) {
    // Soft peach-sky transition
    out.set('#E0F2FE').lerp(new THREE.Color('#FDE2E4'), Math.min(1, (-0.15 - h) * 1.6));
  } else if (coopDist < 0.76 && h > 0.85) {
    // Fresh mint slope rising to sunlit butter-gold crest
    out.set('#6EE7B7').lerp(new THREE.Color('#FDE68A'), Math.min(1, (h - 0.95) * 0.45));
  } else if (nashDist < 0.55 && h > 0.35) {
    // Warm sunlit marigold Nash plateau
    out.set('#FDE68A').lerp(new THREE.Color('#F59E0B'), Math.min(1, (h - 0.35) * 0.55));
  } else {
    // Soft sky-ice museum gradient
    const t = Math.max(0, Math.min(1, (h + 0.2) / 2.2));
    out.set('#E0F2FE').lerp(new THREE.Color('#6EE7B7'), t * 0.55);
  }
}

export const MechanismOrbit = forwardRef<MechanismOrbitHandle, MechanismOrbitProps>(
  function MechanismOrbit({ params, isVulnerable, s1, s2, rounds, autoOrbit, dimmed = false }, ref) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const [hover, setHover] = useState<HoverTelemetry | null>(null);

    const stateRef = useRef({
      params,
      isVulnerable,
      s1,
      s2,
      rounds,
      autoOrbit,
      dimmed
    });
    stateRef.current = { params, isVulnerable, s1, s2, rounds, autoOrbit, dimmed };

    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);

    useImperativeHandle(ref, () => ({
      resetCamera: () => {
        if (cameraRef.current && controlsRef.current) {
          cameraRef.current.position.copy(DEFAULT_CAM_POS);
          controlsRef.current.target.copy(DEFAULT_TARGET);
          controlsRef.current.update();
        }
      }
    }));

    // Update surface geometry reference when params/vulnerability change
    const rebuildRef = useRef<(() => void) | null>(null);
    useEffect(() => {
      rebuildRef.current?.();
    }, [params.delta, params.penalty, params.structuringThreshold, isVulnerable, s1, s2, rounds]);

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const width = container.clientWidth || window.innerWidth;
      const height = container.clientHeight || window.innerHeight;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#EAF1FB');
      scene.fog = new THREE.FogExp2('#EAF1FB', 0.018);

      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 160);
      camera.position.copy(DEFAULT_CAM_POS);
      cameraRef.current = camera;

      const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height);
      container.appendChild(renderer.domElement);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.copy(DEFAULT_TARGET);
      controls.enableDamping = true;
      controls.dampingFactor = 0.055;
      controls.minDistance = 5.2;
      controls.maxDistance = 24;
      controls.maxPolarAngle = Math.PI * 0.49;
      controls.autoRotateSpeed = 0.55;
      controlsRef.current = controls;

      // Bright daylight studio lighting
      const hemi = new THREE.HemisphereLight('#FFFFFF', '#CBD5E1', 1.25);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight('#FFFBEB', 1.35);
      keyLight.position.set(9, 15, 10);
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight('#93C5FD', 0.65);
      rimLight.position.set(-10, 7, -8);
      scene.add(rimLight);

      // Playful floating daylight motes (colored pastel accents)
      const moteCount = 360;
      const motePositions = new Float32Array(moteCount * 3);
      const moteColors = new Float32Array(moteCount * 3);
      const palette = [new THREE.Color('#2563EB'), new THREE.Color('#10B981'), new THREE.Color('#F59E0B')];
      for (let i = 0; i < moteCount; i++) {
        const r = 10 + Math.random() * 28;
        const theta = Math.random() * Math.PI * 2;
        const y = -1 + Math.random() * 14;
        motePositions[i * 3] = Math.cos(theta) * r;
        motePositions[i * 3 + 1] = y;
        motePositions[i * 3 + 2] = Math.sin(theta) * r;
        const c = palette[i % palette.length];
        moteColors[i * 3] = c.r;
        moteColors[i * 3 + 1] = c.g;
        moteColors[i * 3 + 2] = c.b;
      }
      const starGeo = new THREE.BufferGeometry();
      starGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
      starGeo.setAttribute('color', new THREE.BufferAttribute(moteColors, 3));
      const starMat = new THREE.PointsMaterial({
        vertexColors: true,
        size: 0.14,
        transparent: true,
        opacity: 0.35,
        depthWrite: false
      });
      const stars = new THREE.Points(starGeo, starMat);
      scene.add(stars);

      // Drafting orbital reference grid & rings
      const gridHelper = new THREE.GridHelper(13, 18, '#94A3B8', '#CBD5E1');
      gridHelper.position.y = -2.05;
      scene.add(gridHelper);

      const ringGeo1 = new THREE.RingGeometry(5.6, 5.64, 96);
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#F59E0B',
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide
      });
      const ring1 = new THREE.Mesh(ringGeo1, ringMat);
      ring1.rotation.x = -Math.PI / 2;
      ring1.position.y = -2.02;
      scene.add(ring1);

      const ringGeo2 = new THREE.RingGeometry(7.2, 7.23, 96);
      const ringMat2 = new THREE.MeshBasicMaterial({
        color: '#10B981',
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide
      });
      const ring2 = new THREE.Mesh(ringGeo2, ringMat2);
      ring2.rotation.x = -Math.PI / 2;
      ring2.position.y = -2.03;
      scene.add(ring2);

      // Payoff Manifold surface (60x60)
      const SIZE = 9.2;
      const SEGS = 60;
      const manifoldGeo = new THREE.PlaneGeometry(SIZE, SIZE, SEGS, SEGS);
      manifoldGeo.rotateX(-Math.PI / 2);

      const vertCount = manifoldGeo.attributes.position.count;
      const colorArr = new Float32Array(vertCount * 3);
      manifoldGeo.setAttribute('color', new THREE.BufferAttribute(colorArr, 3));

      const manifoldMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.48,
        metalness: 0.08,
        transparent: true,
        opacity: 0.94,
        side: THREE.DoubleSide
      });
      const manifoldMesh = new THREE.Mesh(manifoldGeo, manifoldMat);
      scene.add(manifoldMesh);

      const wireMat = new THREE.MeshBasicMaterial({
        color: '#334155',
        wireframe: true,
        transparent: true,
        opacity: 0.13
      });
      const wireMesh = new THREE.Mesh(manifoldGeo, wireMat);
      wireMesh.position.y = 0.015;
      scene.add(wireMesh);

      // Markers group (Nash, Pareto, Exploit beacon, trajectories)
      const markersGroup = new THREE.Group();
      scene.add(markersGroup);

      // Nash Equilibrium marker (glossy marigold octahedron + ring)
      const nashGeo = new THREE.OctahedronGeometry(0.28, 0);
      const nashMat = new THREE.MeshStandardMaterial({
        color: '#F59E0B',
        emissive: '#D97706',
        emissiveIntensity: 0.22,
        roughness: 0.2,
        metalness: 0.15
      });
      const nashMarker = new THREE.Mesh(nashGeo, nashMat);
      markersGroup.add(nashMarker);

      const nashRingGeo = new THREE.RingGeometry(0.42, 0.5, 36);
      const nashRingMat = new THREE.MeshBasicMaterial({
        color: '#D97706',
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide
      });
      const nashRing = new THREE.Mesh(nashRingGeo, nashRingMat);
      nashRing.rotation.x = -Math.PI / 2;
      markersGroup.add(nashRing);

      // Pareto Equilibrium marker (glossy jade sphere + halo)
      const paretoGeo = new THREE.SphereGeometry(0.25, 24, 24);
      const paretoMat = new THREE.MeshStandardMaterial({
        color: '#10B981',
        emissive: '#059669',
        emissiveIntensity: 0.18,
        roughness: 0.18,
        metalness: 0.12
      });
      const paretoMarker = new THREE.Mesh(paretoGeo, paretoMat);
      markersGroup.add(paretoMarker);

      const paretoRingGeo = new THREE.RingGeometry(0.42, 0.52, 36);
      const paretoRingMat = new THREE.MeshBasicMaterial({
        color: '#059669',
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide
      });
      const paretoRing = new THREE.Mesh(paretoRingGeo, paretoRingMat);
      paretoRing.rotation.x = -Math.PI / 2;
      markersGroup.add(paretoRing);

      // Exploit valley beacon (coral rose when vulnerable, mint shield when verified)
      const exploitGeo = new THREE.ConeGeometry(0.24, 0.56, 4);
      const exploitMat = new THREE.MeshStandardMaterial({
        color: '#F43F5E',
        emissive: '#BE123C',
        emissiveIntensity: 0.25,
        roughness: 0.25
      });
      const exploitBeacon = new THREE.Mesh(exploitGeo, exploitMat);
      exploitBeacon.rotation.x = Math.PI;
      markersGroup.add(exploitBeacon);

      const exploitRingGeo = new THREE.RingGeometry(0.5, 0.62, 36);
      const exploitRingMat = new THREE.MeshBasicMaterial({
        color: '#F43F5E',
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide
      });
      const exploitRing = new THREE.Mesh(exploitRingGeo, exploitRingMat);
      exploitRing.rotation.x = -Math.PI / 2;
      markersGroup.add(exploitRing);

      // Dynamic tubes group (Pareto ridge & Strategy orbit)
      let paretoTube: THREE.Mesh | null = null;
      let trajTube: THREE.Mesh | null = null;
      let activeOrb: THREE.Mesh | null = null;
      let orbCurve: THREE.CatmullRomCurve3 | null = null;

      const tmpColor = new THREE.Color();

      const rebuildManifold = () => {
        const { params: p, isVulnerable: vuln, s1: strat1, s2: strat2, rounds: rds } = stateRef.current;
        const pos = manifoldGeo.attributes.position as THREE.BufferAttribute;
        const col = manifoldGeo.attributes.color as THREE.BufferAttribute;

        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const z = pos.getZ(i);
          const nx = x / (SIZE / 2);
          const nz = z / (SIZE / 2);
          const y = evalManifold(nx, nz, p, vuln);
          pos.setY(i, y);

          colorForHeight(y, nx, nz, vuln, tmpColor);
          col.setXYZ(i, tmpColor.r, tmpColor.g, tmpColor.b);
        }
        pos.needsUpdate = true;
        col.needsUpdate = true;
        manifoldGeo.computeVertexNormals();

        // Position Nash equilibrium marker at (-0.52, -0.52)
        const nX = -0.52 * (SIZE / 2);
        const nZ = -0.52 * (SIZE / 2);
        const nY = evalManifold(-0.52, -0.52, p, vuln);
        nashMarker.position.set(nX, nY + 0.58, nZ);
        nashRing.position.set(nX, nY + 0.08, nZ);

        // Position Pareto marker at (0.62, 0.62)
        const pX = 0.62 * (SIZE / 2);
        const pZ = 0.62 * (SIZE / 2);
        const pY = evalManifold(0.62, 0.62, p, vuln);
        paretoMarker.position.set(pX, pY + 0.56, pZ);
        paretoRing.position.set(pX, pY + 0.08, pZ);

        // Position Exploit valley beacon
        const threshNorm = (p.structuringThreshold - 5000) / 10000;
        const exNx = 0.52 - threshNorm * 0.32;
        const exNz = -0.55 + threshNorm * 0.18;
        const exX = exNx * (SIZE / 2);
        const exZ = exNz * (SIZE / 2);
        const exY = evalManifold(exNx, exNz, p, vuln);

        exploitBeacon.visible = vuln;
        exploitRing.visible = true;
        exploitBeacon.position.set(exX, exY + 0.62, exZ);
        exploitRing.position.set(exX, exY + 0.06, exZ);
        exploitRingMat.color.set(vuln ? '#F43F5E' : '#10B981');

        // Rebuild Pareto frontier ridge tube
        if (paretoTube) {
          markersGroup.remove(paretoTube);
          paretoTube.geometry.dispose();
          (paretoTube.material as THREE.Material).dispose();
        }
        const ridgePts: THREE.Vector3[] = [];
        for (let k = 0; k <= 28; k++) {
          const t = k / 28;
          // Smooth elevated Pareto arc sweeping across the cooperation crest without dipping into exploit valleys
          const angle = Math.PI * 0.12 + t * Math.PI * 0.56;
          const nx = 0.62 + Math.cos(angle) * 0.34 - 0.16;
          const nz = 0.62 + Math.sin(angle) * 0.34 - 0.16;
          const clampedX = Math.max(-0.2, Math.min(0.92, nx));
          const clampedZ = Math.max(-0.2, Math.min(0.92, nz));
          const surfY = evalManifold(clampedX, clampedZ, p, vuln);
          const y = Math.max(surfY, 0.55) + 0.16;
          ridgePts.push(new THREE.Vector3(clampedX * (SIZE / 2), y, clampedZ * (SIZE / 2)));
        }
        const ridgeCurve = new THREE.CatmullRomCurve3(ridgePts);
        const ridgeGeo = new THREE.TubeGeometry(ridgeCurve, 56, 0.048, 8, false);
        const ridgeMat = new THREE.MeshBasicMaterial({ color: '#10B981', transparent: true, opacity: 0.9 });
        paretoTube = new THREE.Mesh(ridgeGeo, ridgeMat);
        markersGroup.add(paretoTube);

        // Rebuild live strategy trajectory orbit tube from repeated-game rounds
        if (trajTube) {
          markersGroup.remove(trajTube);
          trajTube.geometry.dispose();
          (trajTube.material as THREE.Material).dispose();
        }
        const orbitPts: THREE.Vector3[] = [];
        const activeRounds = rds.slice(0, 14);
        for (let i = 0; i < Math.max(4, activeRounds.length); i++) {
          const r = activeRounds[i % activeRounds.length];
          const u1n = r ? (r.u1 / 5) * 1.3 - 0.65 : 0;
          const u2n = r ? (r.u2 / 5) * 1.3 - 0.65 : 0;
          const jitter = Math.sin(i * 1.35) * 0.14;
          const nx = Math.max(-0.88, Math.min(0.88, u1n + jitter));
          const nz = Math.max(-0.88, Math.min(0.88, u2n - jitter * 0.7));
          const y = evalManifold(nx, nz, p, vuln) + 0.34 + (i % 2) * 0.08;
          orbitPts.push(new THREE.Vector3(nx * (SIZE / 2), y, nz * (SIZE / 2)));
        }
        orbCurve = new THREE.CatmullRomCurve3(orbitPts, true);
        const trajGeo = new THREE.TubeGeometry(orbCurve, 80, 0.038, 8, true);
        const color1 = strat2 === 'alwaysDefect' ? '#F43F5E' : '#2563EB';
        const trajMat = new THREE.MeshBasicMaterial({
          color: color1,
          transparent: true,
          opacity: 0.85
        });
        trajTube = new THREE.Mesh(trajGeo, trajMat);
        markersGroup.add(trajTube);

        if (!activeOrb) {
          const orbGeo = new THREE.SphereGeometry(0.15, 16, 16);
          const orbMat = new THREE.MeshStandardMaterial({
            color: '#FFFFFF',
            emissive: STRATEGY_META[strat1].accent,
            emissiveIntensity: 0.35,
            roughness: 0.2
          });
          activeOrb = new THREE.Mesh(orbGeo, orbMat);
          markersGroup.add(activeOrb);
        } else {
          const orbMat = activeOrb.material as THREE.MeshStandardMaterial;
          orbMat.color.set('#FFFFFF');
          orbMat.emissive.set(STRATEGY_META[strat1].accent);
        }
      };

      rebuildRef.current = rebuildManifold;
      rebuildManifold();

      // Raycasting hover telemetry
      const raycaster = new THREE.Raycaster();
      const mouse = new THREE.Vector2();

      const onPointerMove = (e: PointerEvent) => {
        const rect = renderer.domElement.getBoundingClientRect();
        mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(mouse, camera);
        const hits = raycaster.intersectObject(manifoldMesh);
        if (hits.length > 0) {
          const pt = hits[0].point;
          const nx = pt.x / (SIZE / 2);
          const nz = pt.z / (SIZE / 2);
          const u1 = Math.max(0, Math.min(5, ((nx + 1) / 2) * 5));
          const u2 = Math.max(0, Math.min(5, ((nz + 1) / 2) * 5));
          let regime: HoverTelemetry['regime'] = 'Mixed Basin';
          if (pt.y < -0.45 && stateRef.current.isVulnerable) regime = 'Exploit Valley';
          else if (Math.hypot(nx - 0.62, nz - 0.62) < 0.62) regime = 'Pareto Ridge';
          else if (Math.hypot(nx + 0.52, nz + 0.52) < 0.48) regime = 'Nash Plateau';

          setHover({
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
            u1,
            u2,
            value: pt.y,
            regime
          });
        } else {
          setHover(null);
        }
      };

      const onPointerLeave = () => setHover(null);
      renderer.domElement.addEventListener('pointermove', onPointerMove);
      renderer.domElement.addEventListener('pointerleave', onPointerLeave);

      // Resize handler
      const onResize = () => {
        const w = container.clientWidth || window.innerWidth;
        const h = container.clientHeight || window.innerHeight;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      window.addEventListener('resize', onResize);

      // Animation loop
      let rafId = 0;
      const clock = new THREE.Clock();

      const animate = () => {
        rafId = requestAnimationFrame(animate);
        const t = clock.getElapsedTime();

        controls.autoRotate = stateRef.current.autoOrbit && !stateRef.current.dimmed;
        controls.update();

        // Subtle marker breathing
        nashMarker.rotation.y = t * 1.1;
        const nPulse = 1 + Math.sin(t * 2.8) * 0.14;
        nashRing.scale.set(nPulse, nPulse, 1);

        const pPulse = 1 + Math.sin(t * 2.1 + 1.0) * 0.12;
        paretoRing.scale.set(pPulse, pPulse, 1);

        exploitBeacon.rotation.y = -t * 1.8;
        const ePulse = 1 + Math.sin(t * 4.2) * 0.22;
        exploitRing.scale.set(ePulse, ePulse, 1);
        exploitRingMat.opacity = stateRef.current.isVulnerable ? 0.42 + Math.sin(t * 4.2) * 0.28 : 0.3;

        // Move strategy orb along trajectory curve
        if (orbCurve && activeOrb) {
          const pos = orbCurve.getPointAt((t * 0.085) % 1);
          activeOrb.position.copy(pos);
        }

        stars.rotation.y = t * 0.008;
        renderer.render(scene, camera);
      };
      animate();

      return () => {
        cancelAnimationFrame(rafId);
        window.removeEventListener('resize', onResize);
        renderer.domElement.removeEventListener('pointermove', onPointerMove);
        renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
        controls.dispose();
        manifoldGeo.dispose();
        manifoldMat.dispose();
        if (paretoTube) {
          paretoTube.geometry.dispose();
          (paretoTube.material as THREE.Material).dispose();
        }
        if (trajTube) {
          trajTube.geometry.dispose();
          (trajTube.material as THREE.Material).dispose();
        }
        if (activeOrb) {
          activeOrb.geometry.dispose();
          (activeOrb.material as THREE.Material).dispose();
        }
        starGeo.dispose();
        starMat.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      };
    }, []);

    return (
      <div className="relative h-full w-full overflow-hidden">
        <div
          ref={containerRef}
          className={`h-full w-full transition-opacity duration-500 ${dimmed ? 'opacity-25' : 'opacity-100'}`}
          style={{ cursor: 'grab' }}
        />

        {/* Raycast hover telemetry pill */}
        {hover && !dimmed && (
          <div
            className="pointer-events-none absolute z-30 rounded-xl border border-slate-900/12 bg-white/95 px-3 py-1.5 font-mono text-[10px] leading-tight text-[#0F172A] shadow-lg backdrop-blur-md tabular-nums"
            style={{
              left: Math.min(hover.x + 14, (containerRef.current?.clientWidth ?? 800) - 188),
              top: Math.max(12, hover.y - 48)
            }}
          >
            <div className="flex items-center gap-1.5 font-semibold">
              <span
                className="h-2 w-2 rounded-full"
                style={{
                  backgroundColor:
                    hover.regime === 'Pareto Ridge'
                      ? '#10B981'
                      : hover.regime === 'Nash Plateau'
                        ? '#F59E0B'
                        : hover.regime === 'Exploit Valley'
                          ? '#F43F5E'
                          : '#2563EB'
                }}
              />
              <span>{hover.regime}</span>
            </div>
            <div className="mt-0.5 text-[#526074]">
              u₁={hover.u1.toFixed(2)} u₂={hover.u2.toFixed(2)} h={hover.value.toFixed(2)}
            </div>
          </div>
        )}
      </div>
    );
  }
);
