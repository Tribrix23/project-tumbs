"use client";

import { useEffect, useRef, useState } from "react";

interface NormalizedPoint {
  x: number;
  y: number;
  z?: number;
}

export interface ProctorTelemetry {
  status: "loading" | "ok" | "warning" | "error";
  label: string;
  yawDeg: number;
  pitchDeg: number;
  rollDeg: number;
  gazeLabel: "Center" | "Left" | "Right" | "Up" | "Down" | "Unknown";
  faceCount: number;
}

const LEFT_EYE_OUTER = 33;
const LEFT_EYE_INNER = 133;
const LEFT_EYE_TOP = 159;
const LEFT_EYE_BOTTOM = 145;
const RIGHT_EYE_INNER = 362;
const RIGHT_EYE_OUTER = 263;
const RIGHT_EYE_TOP = 386;
const RIGHT_EYE_BOTTOM = 374;
const NOSE_TIP = 1;
const FOREHEAD = 10;
const CHIN = 152;
const LEFT_CHEEK = 234;
const RIGHT_CHEEK = 454;
const LEFT_IRIS_CENTER = 468;
const RIGHT_IRIS_CENTER = 473;

const FACE_OVAL_INDICES = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379,
  378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127,
  162, 21, 54, 103, 67, 109, 10,
];

const LEFT_BROW = [70, 63, 105, 66, 107];
const RIGHT_BROW = [336, 296, 334, 293, 300];
const NOSE_BRIDGE = [168, 6, 197, 195, 5, 4, 1];
const MOUTH_OUTER = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 61];
const LEFT_EYE_RING = [33, 160, 158, 133, 153, 144, 33];
const RIGHT_EYE_RING = [362, 385, 387, 263, 373, 380, 362];

function projectPointOnSegment(
  p: NormalizedPoint,
  a: NormalizedPoint,
  b: NormalizedPoint
): number {
  const ux = b.x - a.x;
  const uy = b.y - a.y;
  const lenSq = ux * ux + uy * uy;
  if (lenSq < 1e-6) return 0.5;
  const t = ((p.x - a.x) * ux + (p.y - a.y) * uy) / lenSq;
  return Math.max(0, Math.min(1, t));
}

export function FaceEyeProctor({
  active = true,
  showLandmarks = true,
  compact = false,
  onWarning,
  onReady,
}: {
  active?: boolean;
  showLandmarks?: boolean;
  compact?: boolean;
  onWarning?: (reason: string) => void;
  onReady?: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onWarningRef = useRef(onWarning);
  const onReadyRef = useRef(onReady);
  useEffect(() => {
    onWarningRef.current = onWarning;
  }, [onWarning]);
  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  const [telemetry, setTelemetry] = useState<ProctorTelemetry>({
    status: "loading",
    label: "Initializing AI face & eye sensor...",
    yawDeg: 0,
    pitchDeg: 0,
    rollDeg: 0,
    gazeLabel: "Unknown",
    faceCount: 0,
  });
  const [frameStyle, setFrameStyle] = useState<{
    scale: number;
    tx: number;
    ty: number;
  }>({ scale: 1, tx: 0, ty: 0 });
  const [sensorError, setSensorError] = useState("");
  const [recentAlert, setRecentAlert] = useState("");

  useEffect(() => {
    if (!active) return;

    let cancelled = false;
    let stream: MediaStream | null = null;
    let intervalId: ReturnType<typeof setInterval> | null = null;
    let faceLandmarker: {
      detectForVideo: (
        video: HTMLVideoElement,
        timestampMs: number
      ) => { faceLandmarks?: NormalizedPoint[][] };
      close: () => void;
    } | null = null;

    let abnormalSince: number | null = null;
    let lastAlertSentAt = 0;
    let lastTickMs = performance.now();
    let anomalyScore = 0;
    let wasAbnormal = false;
    const rapidGlanceTimestamps: number[] = [];
    let readyFired = false;
    let smoothScale = 1;
    let smoothTx = 0;
    let smoothTy = 0;

    // Suppress MediaPipe C++ INFO logs routed to console.error (prevents Next.js dev overlay)
    const origConsoleError = console.error;
    const patchedConsoleError = (...args: unknown[]) => {
      const msg = args.map((a) => String(a)).join(" ");
      if (msg.includes("TensorFlow Lite XNNPACK delegate")) {
        return;
      }
      origConsoleError(...args);
    };
    console.error = patchedConsoleError;

    const startProctor = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setSensorError("Camera is not supported in this browser.");
          return;
        }

        // Lightweight 320x240 stream so mobile phones run smoothly
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 320 },
            height: { ideal: 240 },
            facingMode: "user",
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const video = videoRef.current;
        if (!video) return;
        video.muted = true;
        video.srcObject = stream;
        await video.play().catch(() => {});

        setTelemetry((prev) => ({
          ...prev,
          label: "Loading face & eye sensor...",
        }));

        // Let the browser paint the live camera & loading spinner before WASM loads
        await new Promise((r) => setTimeout(r, 80));
        if (cancelled) return;

        try {
          const vision = await import("@mediapipe/tasks-vision");
          if (cancelled) return;

          const filesetResolver = await vision.FilesetResolver.forVisionTasks(
            "/mediapipe/wasm"
          );
          if (cancelled) return;

          const modelUrl = "/mediapipe/face_landmarker.task";
          try {
            faceLandmarker = await vision.FaceLandmarker.createFromOptions(
              filesetResolver,
              {
                baseOptions: { modelAssetPath: modelUrl, delegate: "GPU" },
                runningMode: "VIDEO",
                numFaces: 2,
              }
            );
          } catch {
            faceLandmarker = await vision.FaceLandmarker.createFromOptions(
              filesetResolver,
              {
                baseOptions: { modelAssetPath: modelUrl, delegate: "CPU" },
                runningMode: "VIDEO",
                numFaces: 2,
              }
            );
          }
        } catch {
          if (!cancelled) {
            setTelemetry((prev) => ({
              ...prev,
              status: "ok",
              label: "Camera active (AI landmarks offline)",
            }));
            if (!readyFired) {
              readyFired = true;
              onReadyRef.current?.();
            }
          }
          return;
        }

        // Run at ~8 FPS (125ms) so mobile devices stay fast and cool
        intervalId = setInterval(() => {
          if (cancelled) return;
          const vid = videoRef.current;
          const canvas = canvasRef.current;
          if (!vid || !faceLandmarker || vid.readyState < 2) return;

          if (canvas) {
            if (
              canvas.width !== vid.videoWidth ||
              canvas.height !== vid.videoHeight
            ) {
              canvas.width = vid.videoWidth || 320;
              canvas.height = vid.videoHeight || 240;
            }
          }

          const nowMs = performance.now();
          const result = faceLandmarker.detectForVideo(vid, nowMs);
          const faces = result.faceLandmarks ?? [];
          if (!readyFired) {
            readyFired = true;
            onReadyRef.current?.();
          }

          const ctx = canvas?.getContext("2d");
          if (ctx && canvas) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
          }

          let nextStatus: ProctorTelemetry["status"] = "ok";
          let nextLabel = "Face & Gaze Aligned";
          let yawDeg = 0;
          let pitchDeg = 0;
          let rollDeg = 0;
          let gazeLabel: ProctorTelemetry["gazeLabel"] = "Center";
          let violationReason = "";

          if (faces.length === 0) {
            nextStatus = "warning";
            nextLabel = "No face detected in frame";
            gazeLabel = "Unknown";
            violationReason = "No face detected on camera.";
            smoothScale += (1 - smoothScale) * 0.15;
            smoothTx += (0 - smoothTx) * 0.15;
            smoothTy += (0 - smoothTy) * 0.15;
          } else if (faces.length > 1) {
            nextStatus = "warning";
            nextLabel = "Multiple faces detected";
            violationReason = "Multiple people detected in camera frame.";
          } else {
            const lm = faces[0];
            const leftEyeOuter = lm[LEFT_EYE_OUTER];
            const leftEyeInner = lm[LEFT_EYE_INNER];
            const leftEyeTop = lm[LEFT_EYE_TOP];
            const leftEyeBottom = lm[LEFT_EYE_BOTTOM];
            const rightEyeInner = lm[RIGHT_EYE_INNER];
            const rightEyeOuter = lm[RIGHT_EYE_OUTER];
            const rightEyeTop = lm[RIGHT_EYE_TOP];
            const rightEyeBottom = lm[RIGHT_EYE_BOTTOM];
            const nose = lm[NOSE_TIP];
            const forehead = lm[FOREHEAD];
            const chin = lm[CHIN];
            const leftCheek = lm[LEFT_CHEEK];
            const rightCheek = lm[RIGHT_CHEEK];
            const leftIris = lm[LEFT_IRIS_CENTER];
            const rightIris = lm[RIGHT_IRIS_CENTER];

            // Google Meet-style auto-center & auto-zoom on face bounding box
            let minX = 1;
            let maxX = 0;
            let minY = 1;
            let maxY = 0;
            for (const idx of FACE_OVAL_INDICES) {
              const p = lm[idx];
              if (!p) continue;
              if (p.x < minX) minX = p.x;
              if (p.x > maxX) maxX = p.x;
              if (p.y < minY) minY = p.y;
              if (p.y > maxY) maxY = p.y;
            }
            const faceW = Math.max(0.15, maxX - minX);
            const faceH = Math.max(0.15, maxY - minY);
            const faceSize = Math.max(faceW, faceH);
            const faceCx = (minX + maxX) / 2;
            const faceCy = (minY + maxY) / 2;

            const targetScale = Math.max(1, Math.min(2.1, 0.54 / faceSize));
            const maxShift = ((targetScale - 1) / (2 * targetScale)) * 100;
            const rawTx = (0.5 - faceCx) * 100;
            const rawTy = (0.5 - faceCy) * 100;
            const targetTx = Math.max(-maxShift, Math.min(maxShift, rawTx));
            const targetTy = Math.max(-maxShift, Math.min(maxShift, rawTy));

            smoothScale += (targetScale - smoothScale) * 0.2;
            smoothTx += (targetTx - smoothTx) * 0.2;
            smoothTy += (targetTy - smoothTy) * 0.2;

            // 1. Head Roll (Tilt) via atan2 of eye-corner vector
            const eyeDx = rightEyeOuter.x - leftEyeOuter.x;
            const eyeDy = rightEyeOuter.y - leftEyeOuter.y;
            rollDeg = Math.round(Math.atan2(eyeDy, eyeDx) * (180 / Math.PI));

            // 2. Head Yaw (Turn toward second monitor)
            const cheekMidX = (leftCheek.x + rightCheek.x) / 2;
            const halfWidth = Math.max(
              0.01,
              Math.abs(rightCheek.x - leftCheek.x) / 2
            );
            const yawRatio = Math.max(
              -1,
              Math.min(1, (nose.x - cheekMidX) / halfWidth)
            );
            yawDeg = Math.round(Math.asin(yawRatio) * (180 / Math.PI));

            // 2.5. Head Pitch (Looking Up / Down away from screen, accounting for top-bezel webcam angle)
            const cheekMidY = (leftCheek.y + rightCheek.y) / 2;
            const faceSpanY = Math.max(0.05, chin.y - forehead.y);
            const pitchRatio = (nose.y - cheekMidY) / faceSpanY;
            pitchDeg = Math.round((pitchRatio - 0.07) * 120);

            // 3. Eye-Gaze Ratio (Horizontal + Vertical iris projection)
            let gazeRatio = 0.5;
            let vGazeRatio = 0.5;
            let eyesOpenEnough = false;
            if (leftIris && rightIris) {
              const tLeft = projectPointOnSegment(
                leftIris,
                leftEyeOuter,
                leftEyeInner
              );
              const tRight = projectPointOnSegment(
                rightIris,
                rightEyeInner,
                rightEyeOuter
              );
              gazeRatio = (tLeft + tRight) / 2;

              if (
                leftEyeTop &&
                leftEyeBottom &&
                rightEyeTop &&
                rightEyeBottom
              ) {
                const leftEyeW = Math.hypot(
                  leftEyeInner.x - leftEyeOuter.x,
                  leftEyeInner.y - leftEyeOuter.y
                );
                const rightEyeW = Math.hypot(
                  rightEyeOuter.x - rightEyeInner.x,
                  rightEyeOuter.y - rightEyeInner.y
                );
                const leftEyeOpen = Math.max(0, leftEyeBottom.y - leftEyeTop.y);
                const rightEyeOpen = Math.max(
                  0,
                  rightEyeBottom.y - rightEyeTop.y
                );
                const eyeOpenRatio =
                  (leftEyeOpen / Math.max(0.01, leftEyeW) +
                    rightEyeOpen / Math.max(0.01, rightEyeW)) /
                  2;
                if (eyeOpenRatio > 0.16) {
                  eyesOpenEnough = true;
                  const vLeft =
                    (leftIris.y - leftEyeTop.y) / Math.max(0.004, leftEyeOpen);
                  const vRight =
                    (rightIris.y - rightEyeTop.y) /
                    Math.max(0.004, rightEyeOpen);
                  vGazeRatio = (vLeft + vRight) / 2;
                }
              }
            }

            if (gazeRatio < 0.35) {
              gazeLabel = "Right";
            } else if (gazeRatio > 0.65) {
              gazeLabel = "Left";
            } else if (eyesOpenEnough && vGazeRatio < 0.16) {
              gazeLabel = "Up";
            } else if (eyesOpenEnough && vGazeRatio > 0.86) {
              gazeLabel = "Down";
            } else {
              gazeLabel = "Center";
            }

            if (Math.abs(rollDeg) > 18) {
              nextStatus = "warning";
              nextLabel = `Abnormal Head Tilt (${rollDeg}°)`;
              violationReason = `Abnormal head tilt detected (${rollDeg}°).`;
            } else if (Math.abs(yawDeg) > 22) {
              nextStatus = "warning";
              nextLabel = `Head Turned Away (${yawDeg}°)`;
              violationReason = `Head turned away from screen (${yawDeg}°).`;
            } else if (pitchDeg > 28) {
              nextStatus = "warning";
              nextLabel = `Head Looking Down (${pitchDeg}°)`;
              violationReason = `Head looking down away from screen (${pitchDeg}°).`;
            } else if (pitchDeg < -26) {
              nextStatus = "warning";
              nextLabel = `Head Looking Up (${pitchDeg}°)`;
              violationReason = `Head looking up away from screen (${pitchDeg}°).`;
            } else if (gazeLabel !== "Center") {
              nextStatus = "warning";
              nextLabel = `Eyes Looking ${gazeLabel}`;
              violationReason = `Eyes looking ${gazeLabel.toLowerCase()} away from the screen.`;
            }

            // Lightweight clean geometric wireframe (only key needed contours)
            if (showLandmarks && ctx && canvas) {
              const w = canvas.width;
              const h = canvas.height;
              const isWarn = nextStatus === "warning";
              const meshColor = isWarn
                ? "rgba(245, 158, 11, 0.85)"
                : "rgba(52, 211, 153, 0.82)";

              ctx.strokeStyle = meshColor;
              ctx.lineWidth = 1.25;
              const drawPath = (indices: number[]) => {
                ctx.beginPath();
                indices.forEach((idx, i) => {
                  const pt = lm[idx];
                  if (!pt) return;
                  if (i === 0) ctx.moveTo(pt.x * w, pt.y * h);
                  else ctx.lineTo(pt.x * w, pt.y * h);
                });
                ctx.stroke();
              };

              drawPath(FACE_OVAL_INDICES);
              drawPath(LEFT_BROW);
              drawPath(RIGHT_BROW);
              drawPath(NOSE_BRIDGE);
              drawPath(MOUTH_OUTER);
              drawPath(LEFT_EYE_RING);
              drawPath(RIGHT_EYE_RING);

              // Eye-axis vector
              ctx.strokeStyle = "rgba(212, 160, 55, 0.9)";
              ctx.lineWidth = 1.2;
              drawPath([LEFT_EYE_OUTER, RIGHT_EYE_OUTER]);

              // Key landmark dots (irises + nose)
              for (const pt of [leftIris, rightIris]) {
                if (!pt) continue;
                ctx.fillStyle = isWarn ? "#f59e0b" : "#34d399";
                ctx.beginPath();
                ctx.arc(pt.x * w, pt.y * h, 3, 0, Math.PI * 2);
                ctx.fill();
              }
              ctx.fillStyle = "#d4a037";
              ctx.beginPath();
              ctx.arc(nose.x * w, nose.y * h, 2.5, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          const dtSec = Math.max(0.05, Math.min(0.5, (nowMs - lastTickMs) / 1000));
          lastTickMs = nowMs;

          // Logarithmic anomaly scoring + rapid-glance sliding window (catches repeated <1s peeks)
          if (violationReason) {
            if (!wasAbnormal) {
              rapidGlanceTimestamps.push(nowMs);
              // Keep only glances within the last 12 seconds
              while (
                rapidGlanceTimestamps.length > 0 &&
                nowMs - rapidGlanceTimestamps[0] > 12000
              ) {
                rapidGlanceTimestamps.shift();
              }
            }
            wasAbnormal = true;

            const severity = Math.max(
              1,
              Math.abs(yawDeg) - 22,
              Math.abs(rollDeg) - 18,
              Math.max(0, pitchDeg - 28, -26 - pitchDeg)
            );
            anomalyScore += dtSec * (1 + 0.55 * Math.log1p(severity));

            if (abnormalSince === null) {
              abnormalSince = nowMs;
            }
            const heldMs = nowMs - abnormalSince;
            const isRepeatedRapidGlance = rapidGlanceTimestamps.length >= 3;
            const isAnomalyTriggered =
              heldMs >= 1000 || anomalyScore >= 1.5 || isRepeatedRapidGlance;

            if (isAnomalyTriggered && nowMs - lastAlertSentAt >= 4500) {
              const alertMsg = isRepeatedRapidGlance
                ? `Suspicious repeated rapid glances detected (${rapidGlanceTimestamps.length}x in 12s).`
                : violationReason;
              lastAlertSentAt = nowMs;
              abnormalSince = nowMs;
              anomalyScore = 0;
              rapidGlanceTimestamps.length = 0;
              setRecentAlert(alertMsg);
              onWarningRef.current?.(alertMsg);
            }
          } else {
            wasAbnormal = false;
            abnormalSince = null;
            // Exponential decay when centered so repeated fast peeks still accumulate
            anomalyScore *= Math.exp(-0.22 * dtSec);
            if (anomalyScore < 0.02) anomalyScore = 0;
          }

          setFrameStyle({
            scale: Number(smoothScale.toFixed(2)),
            tx: Number(smoothTx.toFixed(1)),
            ty: Number(smoothTy.toFixed(1)),
          });
          setTelemetry({
            status: nextStatus,
            label: nextLabel,
            yawDeg,
            pitchDeg,
            rollDeg,
            gazeLabel,
            faceCount: faces.length,
          });
        }, 125);
      } catch {
        if (!cancelled) {
          setSensorError(
            "Unable to start camera AI sensor. Check camera permissions."
          );
        }
      }
    };

    startProctor();

    return () => {
      cancelled = true;
      if (intervalId) clearInterval(intervalId);
      console.error = origConsoleError;
      if (faceLandmarker) {
        faceLandmarker.close();
      }
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [active, showLandmarks]);

  if (sensorError) {
    return (
      <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
        {sensorError}
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div
        className={`relative mx-auto overflow-hidden rounded-xl bg-black border-2 ${
          telemetry.status === "warning"
            ? "border-amber-400"
            : telemetry.status === "ok"
              ? "border-emerald-400/70"
              : "border-[#132337]/20"
        } ${compact ? "w-full aspect-square" : "w-60 sm:w-64 aspect-square"}`}
      >
        <div
          className="h-full w-full transition-transform duration-150 ease-out"
          style={{
            transform: `scaleX(-1) scale(${frameStyle.scale}) translate(${frameStyle.tx}%, ${frameStyle.ty}%)`,
          }}
        >
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="h-full w-full object-cover"
          />
          <canvas
            ref={canvasRef}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          />
        </div>
        {telemetry.status === "loading" && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/45 backdrop-blur-[1px] gap-2">
            <div className="h-7 w-7 rounded-full border-2 border-[#d4a037] border-t-transparent animate-spin" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-white/90">
              Loading Sensor...
            </span>
          </div>
        )}
        <div
          className={`absolute bottom-2 left-2 right-2 rounded-lg px-2.5 py-1 text-[10px] font-bold text-center backdrop-blur-xs ${
            telemetry.status === "warning"
              ? "bg-amber-500/90 text-[#0c1826]"
              : telemetry.status === "ok"
                ? "bg-[#0c1826]/80 text-emerald-300"
                : "bg-[#0c1826]/80 text-white/80"
          }`}
        >
          {telemetry.label}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-center text-[10px]">
        <div className="rounded-lg bg-white border border-[#132337]/10 px-2 py-1">
          <span className="block text-[#132337]/55 uppercase">Head Yaw</span>
          <span className="font-mono font-bold text-[#132337]">
            {telemetry.yawDeg}°
          </span>
        </div>
        <div className="rounded-lg bg-white border border-[#132337]/10 px-2 py-1">
          <span className="block text-[#132337]/55 uppercase">Head Pitch</span>
          <span className="font-mono font-bold text-[#132337]">
            {telemetry.pitchDeg}°
          </span>
        </div>
        <div className="rounded-lg bg-white border border-[#132337]/10 px-2 py-1">
          <span className="block text-[#132337]/55 uppercase">Head Tilt</span>
          <span className="font-mono font-bold text-[#132337]">
            {telemetry.rollDeg}°
          </span>
        </div>
        <div className="rounded-lg bg-white border border-[#132337]/10 px-2 py-1">
          <span className="block text-[#132337]/55 uppercase">Eye Gaze</span>
          <span className="font-mono font-bold text-[#132337]">
            {telemetry.gazeLabel}
          </span>
        </div>
      </div>

      {recentAlert && (
        <div className="rounded-lg bg-amber-50 border border-amber-300 px-3 py-1.5 text-[11px] font-semibold text-amber-800">
          ⚠ Last Alert: {recentAlert}
        </div>
      )}
    </div>
  );
}
