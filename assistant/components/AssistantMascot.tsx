"use client";

import { useEffect, useRef, useState } from "react";
import type { Scene, WebGLRenderer } from "three";
import { OPENING_SPIN_MS } from "./assistant-motion";
import "./admissions-assistant.css";

export function AssistantMascot({ docked = false, animateTransition = true }: { docked?: boolean; animateTransition?: boolean }) {
  const host = useRef<HTMLSpanElement>(null);
  const [ready, setReady] = useState(false);
  const dockState = useRef({ docked, animateTransition });
  const rotate = useRef<((docked: boolean, animate: boolean) => void) | null>(null);

  useEffect(() => {
    dockState.current = { docked, animateTransition };
    rotate.current?.(docked, animateTransition);
  }, [docked, animateTransition]);

  useEffect(() => {
    const container = host.current;
    if (!container) return;
    const controller = new AbortController();
    let disposed = false;
    let renderer: WebGLRenderer | undefined;
    let scene: Scene | undefined;
    let observer: ResizeObserver | undefined;
    let removeListeners = () => {};

    async function load() {
      try {
        const [THREE, { GLTFLoader }] = await Promise.all([
          import("three"),
          import("three/addons/loaders/GLTFLoader.js"),
        ]);
        if (disposed || !container) return;
        renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setClearColor(0x000000, 0);
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.05;
        renderer.domElement.setAttribute("aria-hidden", "true");
        container.appendChild(renderer.domElement);
        scene = new THREE.Scene();
        const camera = new THREE.OrthographicCamera(-1.3, 1.3, 1.525, -1.525, .01, 30);
        camera.position.set(0, 1.28, 7);
        camera.lookAt(0, 1.28, 0);
        scene.add(new THREE.HemisphereLight(0xd9f4ff, 0x33445b, 1.5));
        for (const [color, intensity, x, y, z] of [
          [0xfff4e1, 2.5, -3, 5, 5],
          [0x9adfff, .8, 4, 2, 3],
          [0x70cfff, 1.3, 1, 3, -4],
        ]) {
          const light = new THREE.DirectionalLight(color, intensity);
          light.position.set(x, y, z);
          scene.add(light);
        }
        const render = () => { if (!disposed && scene && renderer) renderer.render(scene, camera); };
        const resize = () => {
          if (!renderer) return;
          const { width, height } = container.getBoundingClientRect();
          const halfWidth = 1.525 * width / Math.max(1, height);
          camera.left = -halfWidth;
          camera.right = halfWidth;
          camera.updateProjectionMatrix();
          renderer.setSize(width, height);
          render();
        };
        observer = new ResizeObserver(resize);
        observer.observe(container);
        resize();

        const response = await fetch("/assistant/model?v=flame-2", { signal: controller.signal });
        if (!response.ok) throw new Error("Unable to load assistant model");
        const gltf = await new GLTFLoader().parseAsync(await response.arrayBuffer(), "");
        // Retain ownership until cleanup even if navigation happens mid-decode.
        scene.add(gltf.scene);
        if (disposed) { disposeScene(scene); return; }
        gltf.scene.rotation.y = -.12;
        const mixer = new THREE.AnimationMixer(gltf.scene);
        for (const clip of gltf.animations) mixer.clipAction(clip).play();
        const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
        const restingYaw = -.12;
        let lastDocked = false;
        let turn: { start: number; from: number; to: number } | null = null;
        rotate.current = (nextDocked, animateTurn) => {
          if (lastDocked === nextDocked) return;
          lastDocked = nextDocked;
          if (!nextDocked || !animateTurn || motion.matches) {
            turn = null;
            gltf.scene.rotation.y = restingYaw;
            render();
            return;
          }
          const from = gltf.scene.rotation.y;
          const turns = (from - restingYaw) / (Math.PI * 2);
          const cycle = nextDocked ? Math.floor(turns) + 1 : Math.ceil(turns) - 1;
          turn = { start: performance.now(), from, to: restingYaw + cycle * Math.PI * 2 };
        };
        rotate.current(dockState.current.docked, dockState.current.animateTransition);
        let previous = 0;
        const animate = (time: number) => {
          if (document.hidden || time - previous < 1000 / (turn ? 60 : 30)) return;
          const delta = previous ? Math.min((time - previous) / 1000, .05) : 0;
          previous = time;
          mixer.update(delta);
          if (turn) {
            const progress = Math.min(1, (time - turn.start) / OPENING_SPIN_MS);
            gltf.scene.rotation.y = turn.from + (turn.to - turn.from) * progress;
            if (progress === 1) { gltf.scene.rotation.y = restingYaw; turn = null; }
          }
          render();
        };
        const updateMotion = () => {
          previous = 0;
          if (motion.matches) { turn = null; gltf.scene.rotation.y = restingYaw; }
          renderer?.setAnimationLoop(motion.matches || document.hidden ? null : animate);
          render();
        };
        const contextLost = (event: Event) => {
          event.preventDefault();
          renderer?.setAnimationLoop(null);
          setReady(false);
        };
        motion.addEventListener("change", updateMotion);
        document.addEventListener("visibilitychange", updateMotion);
        renderer.domElement.addEventListener("webglcontextlost", contextLost);
        removeListeners = () => {
          rotate.current = null;
          mixer.stopAllAction();
          mixer.uncacheRoot(gltf.scene);
          motion.removeEventListener("change", updateMotion);
          document.removeEventListener("visibilitychange", updateMotion);
          renderer?.domElement.removeEventListener("webglcontextlost", contextLost);
        };
        updateMotion();
        setReady(true);
      } catch {
        // Keep the canvas hidden if the 3D model cannot be rendered.
        renderer?.setAnimationLoop(null);
        if (!disposed) setReady(false);
      }
    }

    void load();
    return () => {
      disposed = true;
      controller.abort();
      removeListeners();
      observer?.disconnect();
      renderer?.setAnimationLoop(null);
      if (scene) disposeScene(scene);
      renderer?.dispose();
      renderer?.domElement.remove();
    };
  }, []);

  return (
    <span className="jdjs-assistant-mascot" aria-hidden="true">
      <span ref={host} className={`jdjs-assistant-canvas ${ready ? "" : "jdjs-assistant-hidden"}`} />
    </span>
  );
}

function disposeScene(scene: Scene) {
  const textures = new Set<import("three").Texture>();
  const materials = new Set<import("three").Material>();
  scene.traverse((object) => {
    const mesh = object as import("three").Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      materials.add(material);
      for (const value of Object.values(material)) {
        if (value && typeof value === "object" && "isTexture" in value) textures.add(value as import("three").Texture);
      }
    }
  });
  textures.forEach((texture) => texture.dispose());
  materials.forEach((material) => material.dispose());
  scene.clear();
}
