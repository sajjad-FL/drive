"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

/**
 * Full-viewport Three.js 3D atmospheric backdrop with perspective road grid,
 * floating geometric waypoints, and pointer/scroll-reactive camera parallax.
 */
export function ThreeBackdrop() {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x060f1f, 0.032);

    const camera = new THREE.PerspectiveCamera(
      55,
      window.innerWidth / window.innerHeight,
      0.1,
      160,
    );
    camera.position.set(0, 4.2, 14);

    // Lighting
    const ambient = new THREE.AmbientLight(0x7aa7ff, 0.65);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0x60a5fa, 1.8);
    keyLight.position.set(8, 16, 10);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(0x38bdf8, 18, 45);
    rimLight.position.set(-10, 6, -8);
    scene.add(rimLight);

    const warmLight = new THREE.PointLight(0xf59e0b, 10, 40);
    warmLight.position.set(10, 5, -14);
    scene.add(warmLight);

    // Infinite-feeling 3D perspective grid floor
    const grid = new THREE.GridHelper(120, 48, 0x2563eb, 0x10284d);
    grid.position.y = -2.2;
    const gridMaterials = Array.isArray(grid.material) ? grid.material : [grid.material];
    for (const mat of gridMaterials) {
      mat.transparent = true;
      mat.opacity = 0.42;
    }
    scene.add(grid);

    // Glowing highway center ribbon
    const roadGeo = new THREE.PlaneGeometry(3.2, 120);
    const roadMat = new THREE.MeshStandardMaterial({
      color: 0x0b1f3a,
      emissive: 0x0f2d59,
      emissiveIntensity: 0.4,
      roughness: 0.35,
      metalness: 0.7,
    });
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.y = -2.18;
    scene.add(road);

    // Dashed glowing lane markers
    const dashGroup = new THREE.Group();
    const dashGeo = new THREE.BoxGeometry(0.14, 0.03, 1.6);
    const dashMat = new THREE.MeshBasicMaterial({ color: 0x60a5fa });
    for (let i = -24; i < 12; i++) {
      const dash = new THREE.Mesh(dashGeo, dashMat);
      dash.position.set(0, -2.15, i * 4);
      dashGroup.add(dash);
    }
    scene.add(dashGroup);

    // Floating 3D polyhedra / spatial landmarks
    const floaters: Array<{
      mesh: THREE.Mesh;
      baseY: number;
      speed: number;
      phase: number;
      rotSpeed: number;
    }> = [];

    const geometries = [
      new THREE.OctahedronGeometry(0.65, 0),
      new THREE.IcosahedronGeometry(0.5, 0),
      new THREE.TorusGeometry(0.55, 0.14, 12, 24),
    ];

    const wireMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.55,
      metalness: 0.85,
      roughness: 0.2,
      wireframe: true,
    });

    const solidMat = new THREE.MeshStandardMaterial({
      color: 0x1e3a8a,
      emissive: 0x1d6bff,
      emissiveIntensity: 0.35,
      metalness: 0.9,
      roughness: 0.15,
    });

    for (let i = 0; i < 18; i++) {
      const geo = geometries[i % geometries.length]!;
      const mat = i % 2 === 0 ? wireMat : solidMat;
      const mesh = new THREE.Mesh(geo, mat);
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (4.5 + ((i * 2.3) % 14));
      const y = -0.5 + ((i * 1.7) % 8);
      const z = -4 - i * 3.4;
      mesh.position.set(x, y, z);
      scene.add(mesh);
      floaters.push({
        mesh,
        baseY: y,
        speed: 0.5 + (i % 4) * 0.2,
        phase: i * 0.8,
        rotSpeed: 0.004 + (i % 3) * 0.003,
      });
    }

    // Star/dust particle field
    const particleCount = 260;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 52;
      positions[i * 3 + 1] = Math.random() * 20 - 2;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 80 - 10;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: 0x93c5fd,
      size: 0.12,
      transparent: true,
      opacity: 0.75,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    let pointerX = 0;
    let pointerY = 0;
    let scrollProgress = 0;

    const onPointerMove = (e: PointerEvent) => {
      pointerX = (e.clientX / window.innerWidth - 0.5) * 2;
      pointerY = (e.clientY / window.innerHeight - 0.5) * 2;
    };

    const onScroll = () => {
      const maxScroll = Math.max(
        document.documentElement.scrollHeight - window.innerHeight,
        1,
      );
      scrollProgress = Math.min(window.scrollY / maxScroll, 1);
    };

    const onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);

    const clock = new THREE.Clock();
    let frameId = 0;

    const animate = () => {
      const elapsed = clock.getElapsedTime();

      if (!reducedMotion) {
        // Smooth camera parallax + scroll glide
        const targetX = pointerX * 1.4;
        const targetY = 4.2 - pointerY * 0.7 - scrollProgress * 1.1;
        const targetZ = 14 - scrollProgress * 8;
        camera.position.x += (targetX - camera.position.x) * 0.04;
        camera.position.y += (targetY - camera.position.y) * 0.04;
        camera.position.z += (targetZ - camera.position.z) * 0.04;
        camera.lookAt(0, 0.4 - scrollProgress * 1.2, -16);

        // Animate road dashes forward
        dashGroup.position.z = (elapsed * 5.5) % 4;

        // Float & rotate geometric landmarks
        for (const item of floaters) {
          item.mesh.position.y =
            item.baseY + Math.sin(elapsed * item.speed + item.phase) * 0.45;
          item.mesh.rotation.x += item.rotSpeed;
          item.mesh.rotation.y += item.rotSpeed * 1.3;
        }

        particles.rotation.y = elapsed * 0.025;
      }

      renderer.render(scene, camera);
      frameId = requestAnimationFrame(animate);
    };

    animate();

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      geometries.forEach((g) => g.dispose());
      roadGeo.dispose();
      roadMat.dispose();
      dashGeo.dispose();
      dashMat.dispose();
      wireMat.dispose();
      solidMat.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[radial-gradient(ellipse_at_top,_#102a54_0%,_#060f1f_58%,_#030812_100%)]"
    />
  );
}
