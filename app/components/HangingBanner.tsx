"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

interface HangingBannerProps {
  lines?: string[];
  className?: string;
}

const BANNER_W = 168;
const BANNER_H = 300;
const PAD_X = 180;
const PAD_BOTTOM = 70;
const CANVAS_W = BANNER_W + PAD_X * 2;
const CANVAS_H = BANNER_H + PAD_BOTTOM;

export function HangingBanner({
  lines = ["LEARN", "GROW", "ACHIEVE", "TOGETHER"],
  className = "",
}: HangingBannerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const linesKey = lines.join("|");

  const interactionRef = useRef({
    mouseX: 0,
    mouseZ: 0,
    mouseYRatio: 0.6,
    scrollZ: 0,
    scrollX: 0,
    lastClientX: null as number | null,
    lastScrollY: 0,
    lastScrollTime: 0,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // 1. Build Woven Textile CanvasTexture
    const texW = 608;
    const texH = 1200;
    const texCanvas = document.createElement("canvas");
    texCanvas.width = texW;
    texCanvas.height = texH;
    const x = texCanvas.getContext("2d");

    const drawTextureBase = (crestImg?: HTMLImageElement) => {
      if (!x) return;
      const g = x.createLinearGradient(0, 0, 0, texH);
      g.addColorStop(0, "#132337");
      g.addColorStop(0.55, "#0e1c2e");
      g.addColorStop(1, "#08111c");
      x.fillStyle = g;
      x.fillRect(0, 0, texW, texH);

      // Subtle woven thread grid
      for (let yy = 0; yy < texH; yy += 4) {
        x.strokeStyle = "rgba(255,255,255,0.025)";
        x.lineWidth = 1;
        x.beginPath();
        x.moveTo(0, yy + 0.5);
        x.lineTo(texW, yy + 0.5);
        x.stroke();
      }
      for (let xx = 0; xx < texW; xx += 4) {
        x.strokeStyle = "rgba(0,0,0,0.06)";
        x.lineWidth = 1;
        x.beginPath();
        x.moveTo(xx + 0.5, 0);
        x.lineTo(xx + 0.5, texH);
        x.stroke();
      }

      // Inner hem stitch border
      x.strokeStyle = "rgba(255,255,255,0.14)";
      x.lineWidth = 3;
      x.strokeRect(14, 14, texW - 28, texH - 28);

      // Crest
      if (crestImg) {
        x.save();
        x.globalCompositeOperation = "lighten";
        x.drawImage(crestImg, texW / 2 - 128, 86, 256, 256);
        x.restore();
      }

      // Motto typography
      x.fillStyle = "rgba(255,255,255,0.96)";
      x.font =
        "600 46px ui-sans-serif, system-ui, -apple-system, sans-serif";
      x.textAlign = "center";
      x.textBaseline = "middle";
      const startY = 500;
      const lineGap = 96;
      lines.forEach((word, idx) => {
        x.fillText(word.split("").join(" "), texW / 2, startY + idx * lineGap);
      });

      // Gold bar
      x.fillStyle = "rgba(212, 160, 55, 0.92)";
      x.fillRect(texW / 2 - 96, texH - 148, 192, 8);

      // Bottom hem bar
      const hem = x.createLinearGradient(0, texH - 26, 0, texH);
      hem.addColorStop(0, "#29405e");
      hem.addColorStop(1, "#060d16");
      x.fillStyle = hem;
      x.fillRect(0, texH - 26, texW, 26);

      // Subtle fabric slub noise
      const imgData = x.getImageData(0, 0, texW, texH);
      const d = imgData.data;
      for (let i = 0; i < d.length; i += 4) {
        const n = (Math.random() * 2 - 1) * 5;
        d[i] = Math.max(0, Math.min(255, d[i] + n));
        d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
        d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
      }
      x.putImageData(imgData, 0, 0);
    };

    drawTextureBase();
    const tex = new THREE.CanvasTexture(texCanvas);
    tex.anisotropy = 4;
    tex.colorSpace = THREE.SRGBColorSpace;

    const crestImg = new window.Image();
    crestImg.src = "/902388482_2035060637139785_7112406203382343773_n.png";
    crestImg.onload = () => {
      drawTextureBase(crestImg);
      tex.needsUpdate = true;
    };

    // 2. Three.js Scene, Lighting & Cloth Mesh
    const scene = new THREE.Scene();
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(CANVAS_W, CANVAS_H, false);

    const BW = 1.68;
    const BH = 3.0;
    const GX = 20;
    const GY = 34;

    const fov = 34;
    const camera = new THREE.PerspectiveCamera(
      fov,
      CANVAS_W / CANVAS_H,
      0.1,
      50
    );
    // Fit vertical BH at top-aligned position so top edge sits right under the rod
    const dist =
      ((CANVAS_H / BANNER_H) * (BH / 2)) / Math.tan((fov * Math.PI) / 360);
    const camY = -PAD_BOTTOM / 200;
    camera.position.set(0, camY, dist);
    camera.lookAt(0, camY, 0);

    const geo = new THREE.PlaneGeometry(BW, BH, GX, GY);
    const mat = new THREE.MeshPhongMaterial({
      map: tex,
      side: THREE.DoubleSide,
      shininess: 10,
      specular: 0x3a4d66,
      color: 0xffffff,
    });
    const mesh = new THREE.Mesh(geo, mat);
    scene.add(mesh);

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.85));
    const key = new THREE.DirectionalLight(0xfff8eb, 1.35);
    key.position.set(-2.5, 3.2, 3.6);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xd4a037, 0.35);
    rim.position.set(2.8, -1.2, 2.2);
    scene.add(rim);

    // 3. 3D Verlet Physics State
    const pos = geo.attributes.position;
    const N = (GX + 1) * (GY + 1);
    const cur = new Float32Array(N * 3);
    const prev = new Float32Array(N * 3);
    const rest = new Float32Array(N * 3);
    const pinned = new Uint8Array(N);

    for (let i = 0; i < N; i++) {
      const ax = pos.getX(i);
      const ay = pos.getY(i);
      cur[i * 3] = prev[i * 3] = rest[i * 3] = ax;
      cur[i * 3 + 1] = prev[i * 3 + 1] = rest[i * 3 + 1] = ay;
      cur[i * 3 + 2] = prev[i * 3 + 2] = rest[i * 3 + 2] = 0;
    }
    // Pin top row (iy === 0)
    for (let ix = 0; ix <= GX; ix++) {
      pinned[ix] = 1;
    }

    const idx = (ix: number, iy: number) => ix + iy * (GX + 1);
    const restH = BW / GX;
    const restV = BH / GY;
    const GRAV = -3.4;
    const DAMP = 0.982;
    const DT = 0.016;

    const solve = (a: number, b: number, rl: number) => {
      const ax = cur[a * 3];
      const ay = cur[a * 3 + 1];
      const az = cur[a * 3 + 2];
      const bx = cur[b * 3];
      const by = cur[b * 3 + 1];
      const bz = cur[b * 3 + 2];
      let dx = bx - ax;
      let dy = by - ay;
      let dz = bz - az;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
      const diff = ((d - rl) / d) * 0.5;
      dx *= diff;
      dy *= diff;
      dz *= diff;

      const pa = pinned[a];
      const pb = pinned[b];
      if (!pa && !pb) {
        cur[a * 3] += dx;
        cur[a * 3 + 1] += dy;
        cur[a * 3 + 2] += dz;
        cur[b * 3] -= dx;
        cur[b * 3 + 1] -= dy;
        cur[b * 3 + 2] -= dz;
      } else if (pa && !pb) {
        cur[b * 3] -= dx * 2;
        cur[b * 3 + 1] -= dy * 2;
        cur[b * 3 + 2] -= dz * 2;
      } else if (!pa && pb) {
        cur[a * 3] += dx * 2;
        cur[a * 3 + 1] += dy * 2;
        cur[a * 3 + 2] += dz * 2;
      }
    };

    const wind = (ix: number, iy: number, time: number): [number, number, number] => {
      const cx = ix / GX;
      const cy = iy / GY;
      const travel = time * 1.6 - cy * 3.8;
      const gust =
        0.45 + 0.35 * Math.sin(time * 0.65) + 0.15 * Math.sin(time * 1.8 + 1.1);
      const amp = 1.65 * cy;

      const inter = interactionRef.current;
      const mouseDist = Math.abs(cy - inter.mouseYRatio);
      const mouseFalloff = Math.exp(-(mouseDist * mouseDist) / 0.16);

      const fz =
        (Math.sin(travel + cx * 3.0) +
          0.45 * Math.sin(travel * 1.6 + cx * 5.2)) *
          amp *
          gust +
        inter.mouseZ * mouseFalloff +
        inter.scrollZ * cy;

      const fx =
        Math.sin(time * 0.85 + cy * 2.1) * 0.32 * cy +
        inter.mouseX * mouseFalloff +
        inter.scrollX * cy;

      const fy = -0.25 * cy;
      return [fx, fy, fz];
    };

    const step = (time: number) => {
      const inter = interactionRef.current;
      inter.mouseX *= 0.88;
      inter.mouseZ *= 0.88;
      inter.scrollX *= 0.9;
      inter.scrollZ *= 0.9;

      for (let iy = 0; iy <= GY; iy++) {
        for (let ix = 0; ix <= GX; ix++) {
          const i = idx(ix, iy);
          if (pinned[i]) continue;
          const [fx, fy, fz] = wind(ix, iy, time);
          for (let k = 0; k < 3; k++) {
            const j = i * 3 + k;
            const a = k === 0 ? fx : k === 1 ? fy + GRAV : fz;
            const v = (cur[j] - prev[j]) * DAMP;
            prev[j] = cur[j];
            cur[j] = cur[j] + v + a * DT * DT;
          }
        }
      }

      for (let it = 0; it < 3; it++) {
        for (let iy = 0; iy <= GY; iy++) {
          for (let ix = 0; ix < GX; ix++) {
            solve(idx(ix, iy), idx(ix + 1, iy), restH);
          }
        }
        for (let iy = 0; iy < GY; iy++) {
          for (let ix = 0; ix <= GX; ix++) {
            solve(idx(ix, iy), idx(ix, iy + 1), restV);
          }
        }
      }

      for (let ix = 0; ix <= GX; ix++) {
        cur[ix * 3] = rest[ix * 3];
        cur[ix * 3 + 1] = rest[ix * 3 + 1];
        cur[ix * 3 + 2] = rest[ix * 3 + 2];
        prev[ix * 3] = rest[ix * 3];
        prev[ix * 3 + 1] = rest[ix * 3 + 1];
        prev[ix * 3 + 2] = rest[ix * 3 + 2];
      }
    };

    const commit = () => {
      for (let i = 0; i < N; i++) {
        pos.setXYZ(i, cur[i * 3], cur[i * 3 + 1], cur[i * 3 + 2]);
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
    };

    let running = false;
    let rafId = 0;
    let t = 0;

    const loop = () => {
      if (!running) return;
      t += DT;
      step(t);
      commit();
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(loop);
    };

    const start = () => {
      if (running) return;
      running = true;
      rafId = requestAnimationFrame(loop);
    };

    const stop = () => {
      running = false;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
    };

    // Pre-warm cloth pose
    for (let s = 0; s < 35; s++) step(s * DT);
    t = 35 * DT;
    commit();
    renderer.render(scene, camera);

    if (!reduceMotion) {
      start();
    }

    // Resume cleanly on tab visibility / page restore / window focus so it never gets stuck
    const onVisibility = () => {
      if (document.hidden) stop();
      else if (!reduceMotion) start();
    };
    const onPageShow = () => {
      if (!reduceMotion) start();
    };
    const onFocus = () => {
      if (!document.hidden && !reduceMotion) start();
    };

    interactionRef.current.lastScrollY = window.scrollY;
    interactionRef.current.lastScrollTime = performance.now();

    const onScroll = () => {
      const now = performance.now();
      const sy = window.scrollY;
      const dy = sy - interactionRef.current.lastScrollY;
      const dt = Math.max(8, now - interactionRef.current.lastScrollTime);
      interactionRef.current.lastScrollY = sy;
      interactionRef.current.lastScrollTime = now;

      const speed = (dy / dt) * 16;
      if (Math.abs(speed) < 0.8) return;
      interactionRef.current.scrollZ = Math.max(
        -5.5,
        Math.min(5.5, interactionRef.current.scrollZ + speed * 0.22)
      );
      interactionRef.current.scrollX = Math.max(
        -3.5,
        Math.min(3.5, interactionRef.current.scrollX + speed * 0.08)
      );
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("focus", onFocus);
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("scroll", onScroll);
      geo.dispose();
      mat.dispose();
      tex.dispose();
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linesKey]);

  const handlePointerEnter = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    interactionRef.current.lastClientX = e.clientX;
    interactionRef.current.mouseYRatio = Math.max(
      0.15,
      Math.min(1, (e.clientY - rect.top) / BANNER_H)
    );
    const fromLeft = e.clientX - rect.left < rect.width / 2;
    interactionRef.current.mouseX += fromLeft ? 4.5 : -4.5;
    interactionRef.current.mouseZ += 3.5;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const inter = interactionRef.current;
    const dx =
      inter.lastClientX !== null ? e.clientX - inter.lastClientX : e.movementX || 0;
    inter.lastClientX = e.clientX;
    if (Math.abs(dx) < 0.5) return;

    const rect = e.currentTarget.getBoundingClientRect();
    inter.mouseYRatio = Math.max(
      0.15,
      Math.min(1, (e.clientY - rect.top) / BANNER_H)
    );
    inter.mouseX = Math.max(-8, Math.min(8, inter.mouseX + dx * 0.35));
    inter.mouseZ = Math.max(-7, Math.min(7, inter.mouseZ + Math.abs(dx) * 0.18));
  };

  const handlePointerLeave = () => {
    interactionRef.current.lastClientX = null;
  };

  return (
    <div
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`relative select-none cursor-grab active:cursor-grabbing ${className}`}
      style={{ width: BANNER_W, height: BANNER_H + 10 }}
    >
      {/* Top mounting pole pinned at y = 0 */}
      <div className="relative z-20 flex items-center justify-between w-[188px] -ml-[10px]">
        <span className="h-3.5 w-3.5 rounded-full bg-[#0a131f] ring-1 ring-[#d4a037]/70 shadow-md" />
        <div className="h-2 flex-1 bg-gradient-to-b from-[#334b6b] to-[#09121d] shadow-md" />
        <span className="h-3.5 w-3.5 rounded-full bg-[#0a131f] ring-1 ring-[#d4a037]/70 shadow-md" />
      </div>

      {/* Three.js 3D Verlet Cloth Canvas */}
      <canvas
        ref={canvasRef}
        style={{
          width: CANVAS_W,
          height: CANVAS_H,
          marginLeft: -PAD_X,
          marginTop: -6,
        }}
        className="pointer-events-none block relative z-10 drop-shadow-[0_18px_28px_rgba(0,0,0,0.45)]"
      />
    </div>
  );
}
