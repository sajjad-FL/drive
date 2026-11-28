"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

type VehicleKind = "scooter" | "bike";

const PALETTES = [
  { name: "Electric Blue", hex: 0x1d6bff, swatch: "#1d6bff" },
  { name: "Midnight Navy", hex: 0x0f274a, swatch: "#1e3a8a" },
  { name: "Sunset Amber", hex: 0xf59e0b, swatch: "#f59e0b" },
  { name: "Emerald Mint", hex: 0x10b981, swatch: "#10b981" },
] as const;

function buildWheel(radius: number, width: number): THREE.Group {
  const wheel = new THREE.Group();

  const tireGeo = new THREE.TorusGeometry(radius, width, 18, 36);
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.75,
    metalness: 0.15,
  });
  const tire = new THREE.Mesh(tireGeo, tireMat);
  wheel.add(tire);

  const rimGeo = new THREE.CylinderGeometry(
    radius * 0.68,
    radius * 0.68,
    width * 1.1,
    24,
  );
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.25,
    metalness: 0.9,
  });
  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.rotation.x = Math.PI / 2;
  wheel.add(rim);

  const hubGeo = new THREE.CylinderGeometry(
    radius * 0.22,
    radius * 0.22,
    width * 1.35,
    16,
  );
  const hubMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.4,
    metalness: 0.85,
    roughness: 0.2,
  });
  const hub = new THREE.Mesh(hubGeo, hubMat);
  hub.rotation.x = Math.PI / 2;
  wheel.add(hub);

  return wheel;
}

function buildVehicleMesh(
  kind: VehicleKind,
  paintMat: THREE.MeshPhysicalMaterial,
): THREE.Group {
  const root = new THREE.Group();

  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.82,
    roughness: 0.3,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.95,
    roughness: 0.12,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.85,
    metalness: 0.05,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x93c5fd,
    emissiveIntensity: 2.2,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.8,
  });

  if (kind === "scooter") {
    const frontWheel = buildWheel(0.36, 0.11);
    frontWheel.position.set(1.05, 0.46, 0);
    root.add(frontWheel);

    const rearWheel = buildWheel(0.36, 0.12);
    rearWheel.position.set(-1.02, 0.46, 0);
    root.add(rearWheel);

    // Floorboard & lower chassis
    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 0.56), darkMetal);
    floor.position.set(0.05, 0.44, 0);
    root.add(floor);

    // Rear body fairing
    const rearBody = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.52, 0.62), paintMat);
    rearBody.position.set(-0.75, 0.78, 0);
    rearBody.rotation.z = 0.08;
    root.add(rearBody);

    // Seat
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.16, 0.48), seatMat);
    seat.position.set(-0.68, 1.1, 0);
    seat.rotation.z = 0.05;
    root.add(seat);

    // Front apron shield
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.98, 0.56), paintMat);
    apron.position.set(0.86, 0.98, 0);
    apron.rotation.z = 0.22;
    root.add(apron);

    // Front fork
    const fork = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 0.72, 12),
      chromeMat,
    );
    fork.position.set(0.95, 0.72, 0);
    fork.rotation.z = 0.22;
    root.add(fork);

    // Handlebar cowl
    const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.44), paintMat);
    cowl.position.set(0.76, 1.48, 0);
    root.add(cowl);

    // Handlebars
    const bar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 0.92, 12),
      chromeMat,
    );
    bar.rotation.x = Math.PI / 2;
    bar.position.set(0.76, 1.5, 0);
    root.add(bar);

    // Headlight & taillight
    const headlight = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 16, 16),
      headlightMat,
    );
    headlight.position.set(0.94, 1.48, 0);
    root.add(headlight);

    const taillight = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.12, 0.24),
      taillightMat,
    );
    taillight.position.set(-1.38, 0.88, 0);
    root.add(taillight);

    // Exhaust muffler
    const exhaust = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.085, 0.78, 16),
      chromeMat,
    );
    exhaust.rotation.z = Math.PI / 2 - 0.14;
    exhaust.position.set(-0.92, 0.42, 0.28);
    root.add(exhaust);
  } else {
    // Motorcycle / Street Bike
    const frontWheel = buildWheel(0.44, 0.11);
    frontWheel.position.set(1.16, 0.54, 0);
    root.add(frontWheel);

    const rearWheel = buildWheel(0.44, 0.13);
    rearWheel.position.set(-1.12, 0.54, 0);
    root.add(rearWheel);

    // Engine block
    const engine = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.54, 0.44), darkMetal);
    engine.position.set(0.02, 0.64, 0);
    root.add(engine);

    // Swingarm
    const swingarm = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.1, 0.32), darkMetal);
    swingarm.position.set(-0.62, 0.54, 0);
    root.add(swingarm);

    // Sculpted fuel tank
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.38, 0.48), paintMat);
    tank.position.set(0.24, 1.15, 0);
    tank.rotation.z = -0.14;
    root.add(tank);

    // Sport tail fairing
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 0.36), paintMat);
    tail.position.set(-0.78, 1.08, 0);
    tail.rotation.z = -0.2;
    root.add(tail);

    // Rider seat
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.14, 0.34), seatMat);
    seat.position.set(-0.46, 1.08, 0);
    seat.rotation.z = -0.06;
    root.add(seat);

    // Twin front forks
    for (const zOffset of [-0.14, 0.14]) {
      const fork = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.036, 1.02, 12),
        chromeMat,
      );
      fork.position.set(0.94, 0.96, zOffset);
      fork.rotation.z = 0.36;
      root.add(fork);
    }

    // Handlebars
    const bar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 0.96, 12),
      darkMetal,
    );
    bar.rotation.x = Math.PI / 2;
    bar.position.set(0.7, 1.44, 0);
    root.add(bar);

    // Headlight & visor
    const headlight = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.14, 0.14, 20),
      headlightMat,
    );
    headlight.rotation.z = Math.PI / 2;
    headlight.position.set(0.96, 1.24, 0);
    root.add(headlight);

    const taillight = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.2), taillightMat);
    taillight.position.set(-1.24, 1.16, 0);
    root.add(taillight);

    // Sport exhaust
    const exhaust = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.085, 0.88, 16),
      chromeMat,
    );
    exhaust.rotation.z = Math.PI / 2 - 0.24;
    exhaust.position.set(-0.76, 0.56, 0.27);
    root.add(exhaust);
  }

  return root;
}

/**
 * Interactive 3D Three.js vehicle showroom with 360-degree OrbitControls,
 * scooter/bike toggle, and real-time metallic paint swatches.
 */
export function ThreeShowroom() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [kind, setKind] = useState<VehicleKind>("scooter");
  const [paletteIndex, setPaletteIndex] = useState(0);
  const [autoRotate, setAutoRotate] = useState(true);

  const paintMatRef = useRef<THREE.MeshPhysicalMaterial | null>(null);
  const vehicleHolderRef = useRef<THREE.Group | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      container.textContent = "Interactive 3D preview requires WebGL.";
      return;
    }

    const width = container.clientWidth || 480;
    const height = container.clientHeight || 300;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 50);
    camera.position.set(3.2, 2.0, 3.8);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 2.6;
    controls.maxDistance = 6.5;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.target.set(0, 0.85, 0);
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 2.0;
    controlsRef.current = controls;

    // Studio lighting
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0b1f3a, 1.1);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(4, 7, 5);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x38bdf8, 1.8);
    rim.position.set(-5, 3, -4);
    scene.add(rim);

    // Holographic turntable base
    const baseGeo = new THREE.CylinderGeometry(1.75, 1.9, 0.14, 48);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x0b1f3a,
      metalness: 0.85,
      roughness: 0.22,
    });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = -0.07;
    scene.add(base);

    const ringGeo = new THREE.TorusGeometry(1.78, 0.025, 16, 64);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.01;
    scene.add(ring);

    const paintMat = new THREE.MeshPhysicalMaterial({
      color: PALETTES[paletteIndex]!.hex,
      metalness: 0.65,
      roughness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.12,
    });
    paintMatRef.current = paintMat;

    const vehicleHolder = new THREE.Group();
    vehicleHolderRef.current = vehicleHolder;
    vehicleHolder.add(buildVehicleMesh(kind, paintMat));
    scene.add(vehicleHolder);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 480;
      const h = container.clientHeight || 300;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    const clock = new THREE.Clock();
    let frameId = 0;

    const animate = () => {
      const t = clock.getElapsedTime();
      ring.scale.setScalar(1 + Math.sin(t * 2.2) * 0.012);
      controls.update();
      renderer.render(scene, camera);
      frameId = requestAnimationFrame(animate);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("resize", onResize);
      controls.dispose();
      baseGeo.dispose();
      baseMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      paintMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // Intentionally initialize WebGL scene once; subsequent toggles update refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (paintMatRef.current) {
      paintMatRef.current.color.setHex(PALETTES[paletteIndex]!.hex);
    }
  }, [paletteIndex]);

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  useEffect(() => {
    const holder = vehicleHolderRef.current;
    const paintMat = paintMatRef.current;
    if (!holder || !paintMat) return;
    while (holder.children.length > 0) {
      holder.remove(holder.children[0]!);
    }
    holder.add(buildVehicleMesh(kind, paintMat));
  }, [kind]);

  return (
    <section
      aria-label="Interactive 3D vehicle showroom"
      className="card-3d relative overflow-hidden rounded-[18px] border border-line bg-white p-4 text-navy"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold tracking-widest text-muted uppercase">
            3D Showroom · Drag to Rotate
          </p>
          <h2 className="text-lg font-semibold text-navy">
            {kind === "scooter" ? "City Scooty 3D" : "Street Bike 3D"}
          </h2>
        </div>
        <div className="flex gap-1.5 rounded-full border border-line bg-mist p-1">
          <button
            type="button"
            onClick={() => setKind("scooter")}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
              kind === "scooter" ? "bg-navy text-white" : "text-muted"
            }`}
          >
            Scooty
          </button>
          <button
            type="button"
            onClick={() => setKind("bike")}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
              kind === "bike" ? "bg-navy text-white" : "text-muted"
            }`}
          >
            Bike
          </button>
        </div>
      </div>

      <div className="relative mt-2 h-64 w-full cursor-grab active:cursor-grabbing">
        <div
          ref={mountRef}
          className="flex h-full w-full items-center justify-center rounded-xl bg-mist text-sm text-muted"
        />
      </div>

      <div className="mt-2 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2" role="group" aria-label="Vehicle colour">
          {PALETTES.map((palette, index) => (
            <button
              key={palette.name}
              type="button"
              aria-label={palette.name}
              title={palette.name}
              onClick={() => setPaletteIndex(index)}
              style={{ backgroundColor: palette.swatch }}
              className={`h-6 w-6 rounded-full border-2 transition-transform ${
                paletteIndex === index
                  ? "scale-115 border-navy"
                  : "border-line opacity-80 hover:opacity-100"
              }`}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={() => setAutoRotate((v) => !v)}
          className="rounded-[10px] border border-line bg-white px-3 py-1 text-xs font-semibold text-navy"
        >
          {autoRotate ? "Pause Spin" : "Auto Spin"}
        </button>
      </div>
    </section>
  );
}
