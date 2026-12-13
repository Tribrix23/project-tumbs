"use client";

import { useState } from "react";
import Image from "next/image";

type StudentDigitalIdProps = {
  fullName: string;
  studentNumber: string;
  email: string;
  collegeName?: string | null;
  courseName?: string | null;
  photoUrl?: string | null;
  studentContact?: string | null;
  studentAddress?: string | null;
  guardianName?: string | null;
  guardianContact?: string | null;
  photoFailed: boolean;
  onPhotoError: () => void;
};

function buildQrMatrix(seedText: string): boolean[][] {
  const size = 25;
  const grid = Array.from({ length: size }, () => Array<boolean>(size).fill(false));

  const placeFinder = (row: number, col: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const border = r === 0 || r === 6 || c === 0 || c === 6;
        const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[row + r][col + c] = border || inner;
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const border = r === 0 || r === 4 || c === 0 || c === 4;
      const center = r === 2 && c === 2;
      grid[16 + r][16 + c] = border || center;
    }
  }

  for (let i = 8; i < size - 8; i++) {
    grid[6][i] = i % 2 === 0;
    grid[i][6] = i % 2 === 0;
  }

  const isReserved = (r: number, c: number) => {
    const inTopLeft = r < 8 && c < 8;
    const inTopRight = r < 8 && c >= size - 8;
    const inBottomLeft = r >= size - 8 && c < 8;
    const inAlign = r >= 16 && r <= 20 && c >= 16 && c <= 20;
    const inCenterCrest = r >= 9 && r <= 15 && c >= 9 && c <= 15;
    const inTiming = r === 6 || c === 6;
    return inTopLeft || inTopRight || inBottomLeft || inAlign || inCenterCrest || inTiming;
  };

  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (isReserved(r, c)) continue;
      hash ^= (r * 31 + c * 17) & 0xff;
      hash = Math.imul(hash, 16777619);
      grid[r][c] = (hash >>> 28) % 2 === 0;
    }
  }

  return grid;
}

export function StudentDigitalIdCard({
  fullName,
  studentNumber,
  email,
  collegeName,
  courseName,
  photoUrl,
  studentContact,
  studentAddress,
  guardianName,
  guardianContact,
  photoFailed,
  onPhotoError,
}: StudentDigitalIdProps) {
  const [isFlipped, setIsFlipped] = useState(false);
  const initial = fullName.trim().charAt(0).toUpperCase() || "S";
  const showPhoto = Boolean(photoUrl && !photoFailed);
  const qrMatrix = buildQrMatrix(`${studentNumber}:${fullName}`);

  return (
    <div className="mx-auto w-full max-w-[680px]">
      <style>{`
        @keyframes jdjsCrestShine {
          0% { transform: translateX(-140%) skewX(-18deg); }
          55%, 100% { transform: translateX(160%) skewX(-18deg); }
        }
        .jdjs-crest-shine-sweep {
          animation: jdjsCrestShine 4.2s ease-in-out infinite;
        }
        .jdjs-tag-shine {
          animation: jdjsCrestShine 3.2s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .jdjs-crest-shine-sweep,
          .jdjs-tag-shine {
            animation: none;
            transform: translateX(10%) skewX(-18deg);
          }
        }
      `}</style>

      {/* 3D Perspective Container */}
      <div
        role="button"
        tabIndex={0}
        aria-pressed={isFlipped}
        aria-label={isFlipped ? "Digital ID back side. Click to flip to front." : "Digital ID front side. Click to flip to back."}
        onClick={() => setIsFlipped((prev) => !prev)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setIsFlipped((prev) => !prev);
          }
        }}
        className="cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[#376186] focus-visible:rounded-2xl"
        style={{ perspective: "1400px" }}
      >
        <div
          className="relative grid transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0"
          style={{
            transformStyle: "preserve-3d",
            transform: isFlipped ? "rotateY(180deg)" : "rotateY(0deg)",
          }}
        >
          {/* FRONT SIDE */}
          <div
            className="col-start-1 row-start-1 relative overflow-hidden rounded-xl sm:rounded-2xl border border-[#132337]/15 bg-gradient-to-b from-[#d8dce3] via-[#f5f6f8] to-white shadow-xl"
            style={{ backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }}
          >
            {/* Centered Shining Crest Watermark */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center select-none pb-5 sm:pb-8"
            >
              <div className="relative h-36 w-36 sm:h-72 sm:w-72">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/jdjs-crest-icon.png"
                  alt=""
                  className="h-full w-full object-contain opacity-[0.09] mix-blend-multiply"
                />
              </div>
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
            >
              <div
                className="jdjs-crest-shine-sweep h-full w-1/2"
                style={{
                  background:
                    "linear-gradient(90deg, transparent 0%, rgba(212,160,55,0.12) 38%, rgba(255,255,255,0.45) 50%, rgba(212,160,55,0.12) 62%, transparent 100%)",
                }}
              />
            </div>

            <div className="relative z-10 flex h-full flex-col justify-between">
              <div className="px-3.5 pt-3 pb-2 sm:px-8 sm:pt-6 sm:pb-5">
                {/* Top Header */}
                <div className="flex items-center gap-2 sm:gap-4">
                  <div className="h-8 w-8 shrink-0 sm:h-16 sm:w-16">
                    <Image
                      src="/902388482_2035060637139785_7112406203382343773_n.png"
                      alt="JDJS University Crest"
                      width={64}
                      height={64}
                      className="h-full w-full object-contain drop-shadow-sm"
                    />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-[15px] font-black uppercase leading-none tracking-tight text-[#131c3a] sm:text-[34px]">
                      JDJS UNIVERSITY
                    </h2>
                    <p className="mt-0.5 text-[10px] font-medium tracking-tight text-[#1e293b] sm:mt-1 sm:text-xl">
                      Learn Grow Achieve Together
                    </p>
                  </div>
                </div>

                {/* Body Columns (Always 2-column landscape ID layout) */}
                <div className="mt-2.5 grid grid-cols-[1fr_98px] items-start gap-2.5 sm:mt-6 sm:grid-cols-[1fr_210px] sm:gap-6">
                  {/* Left Column */}
                  <div className="flex min-w-0 flex-col items-start">
                    <div className="relative ml-1 h-16 w-16 sm:ml-6 sm:h-36 sm:w-36">
                      <svg
                        viewBox="0 0 25 25"
                        className="h-full w-full"
                        role="img"
                        aria-label={`Student QR code for ${studentNumber}`}
                      >
                        <defs>
                          <linearGradient id="jdjs-id-qr-gold" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stopColor="#d8a84e" />
                            <stop offset="50%" stopColor="#b98632" />
                            <stop offset="100%" stopColor="#94661d" />
                          </linearGradient>
                        </defs>
                        {qrMatrix.map((row, r) =>
                          row.map((filled, c) =>
                            filled ? (
                              <rect
                                key={`${r}-${c}`}
                                x={c}
                                y={r}
                                width={0.92}
                                height={0.92}
                                rx={0.12}
                                fill="url(#jdjs-id-qr-gold)"
                              />
                            ) : null
                          )
                        )}
                      </svg>
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <div className="h-4.5 w-4.5 rounded-sm bg-white/95 p-0.5 shadow-sm sm:h-10 sm:w-10 sm:rounded-md">
                          <Image
                            src="/902388482_2035060637139785_7112406203382343773_n.png"
                            alt=""
                            width={40}
                            height={40}
                            className="h-full w-full object-contain"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="mt-2 space-y-0.5 sm:mt-4">
                      <p className="text-[11px] font-extrabold uppercase leading-tight tracking-tight text-[#131c3a] sm:text-2xl">
                        {fullName}
                      </p>
                      {collegeName && (
                        <p className="text-[9px] font-medium leading-tight text-[#1e293b] sm:text-[15px] sm:leading-snug">
                          {collegeName}
                        </p>
                      )}
                      <p className="text-[9px] font-medium leading-tight text-[#1e293b] sm:text-[15px] sm:leading-snug">
                        {courseName || "Bachelor of Science in Computer Science"}
                      </p>
                    </div>
                  </div>

                  {/* Right Column */}
                  <div className="flex flex-col items-center">
                    <div className="w-[94px] rounded-lg bg-[#131c3a] p-[2px] shadow-md sm:w-[205px] sm:rounded-xl sm:p-[3px]">
                      <div className="aspect-square w-full overflow-hidden rounded-[6px] border border-[#c9973f] bg-slate-200 sm:rounded-[9px] sm:border-2">
                        {showPhoto ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={photoUrl!}
                            alt={fullName}
                            onError={onPhotoError}
                            className="h-full w-full object-cover object-top"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-[#132337] font-serif text-2xl font-bold text-[#d4a037] sm:text-5xl">
                            {initial}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-1.5 text-center sm:mt-3">
                      <p className="text-[8px] font-semibold uppercase tracking-[0.12em] text-[#131c3a]/80 sm:text-[11px] sm:tracking-[0.14em]">
                        ID NUMBER
                      </p>
                      <p className="text-xs font-extrabold tracking-wide text-[#131c3a] sm:mt-0.5 sm:text-2xl">
                        {studentNumber}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Front Bottom Geometric Ribbon */}
              <div className="relative h-9 w-full sm:h-20">
                <svg
                  viewBox="0 0 1000 130"
                  preserveAspectRatio="none"
                  className="h-full w-full"
                  aria-hidden="true"
                >
                  <polygon points="0,12 300,12 312,30 400,30 458,130 0,130" fill="#131c3a" />
                  <polygon points="300,12 435,12 503,130 458,130 400,30 312,30" fill="#c59038" />
                  <polygon points="456,30 501,30 559,130 514,130" fill="#131c3a" />
                  <polygon points="545,94 920,94 908,114 557,114" fill="#c59038" />
                  <polygon points="898,130 960,24 984,24 922,130" fill="#c59038" />
                  <polygon points="942,130 1000,31 1000,71 966,130" fill="#131c3a" />
                </svg>
                <span className="absolute bottom-1.5 left-3.5 text-sm font-black uppercase tracking-[0.06em] text-[#d4a037] sm:bottom-3.5 sm:left-8 sm:text-4xl">
                  STUDENT
                </span>
              </div>
            </div>
          </div>

          {/* BACK SIDE */}
          <div
            className="col-start-1 row-start-1 relative overflow-hidden rounded-xl sm:rounded-2xl border border-[#132337]/15 bg-gradient-to-b from-[#d8dce3] via-[#f5f6f8] to-white shadow-xl"
            style={{
              backfaceVisibility: "hidden",
              WebkitBackfaceVisibility: "hidden",
              transform: "rotateY(180deg)",
            }}
          >
            {/* Subtle Centered Crest Watermark on Back */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center select-none pb-5 sm:pb-8"
            >
              <div className="relative h-32 w-32 sm:h-64 sm:w-64">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/jdjs-crest-icon.png"
                  alt=""
                  className="h-full w-full object-contain opacity-[0.05] mix-blend-multiply"
                />
              </div>
            </div>

            <div className="relative z-10 flex h-full flex-col justify-between">
              <div className="px-3.5 pt-3 pb-2 sm:px-8 sm:pt-6 sm:pb-4">
                {/* Back Top Header */}
                <div className="flex items-center justify-between gap-2 border-b border-[#131c3a]/15 pb-2 sm:gap-3 sm:pb-3.5">
                  <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                    <div className="h-7 w-7 shrink-0 sm:h-14 sm:w-14">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src="/jdjs-crest-icon.png"
                        alt="JDJS University Crest"
                        className="h-full w-full object-contain mix-blend-multiply"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-black uppercase tracking-tight text-[#131c3a] sm:text-lg">
                        JDJS UNIVERSITY
                      </p>
                      <p className="truncate text-[7px] font-semibold uppercase tracking-[0.1em] text-[#9c6e12] sm:text-xs sm:tracking-[0.14em]">
                        Learn • Grow • Achieve Together
                      </p>
                    </div>
                  </div>

                  {/* Shining Valid For 2026-2027 Tag */}
                  <div className="relative shrink-0 overflow-hidden rounded-full border border-[#c59038] bg-[#131c3a] px-2 py-0.5 text-center shadow-sm sm:px-3.5 sm:py-1.5">
                    <span className="relative z-10 text-[8px] font-extrabold uppercase tracking-[0.08em] text-[#f1bb56] sm:text-[11px] sm:tracking-[0.12em]">
                      VALID FOR 2026–2027
                    </span>
                    <div
                      aria-hidden="true"
                      className="jdjs-tag-shine pointer-events-none absolute inset-y-0 left-0 w-1/2"
                      style={{
                        background:
                          "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.45) 50%, transparent 100%)",
                      }}
                    />
                  </div>
                </div>

                {/* Emergency Contact & Student Information */}
                <div className="mt-2 space-y-1.5 text-left sm:mt-4 sm:space-y-3">
                  <div>
                    <p className="text-[8px] font-bold uppercase tracking-[0.1em] text-[#9c6e12] sm:text-[11px] sm:tracking-[0.12em]">
                      In case of emergency, please contact:
                    </p>
                    <div className="mt-0.5 grid grid-cols-2 gap-x-3 gap-y-1 sm:mt-1.5 sm:gap-x-6 sm:gap-y-2">
                      <div className="min-w-0">
                        <p className="text-[7px] font-semibold uppercase tracking-[0.1em] text-[#131c3a]/60 sm:text-[10px] sm:tracking-[0.14em]">
                          Legal Guardian Name
                        </p>
                        <p className="truncate text-[10px] font-bold text-[#131c3a] sm:mt-0.5 sm:text-sm">
                          {guardianName || "On file with Registrar"}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[7px] font-semibold uppercase tracking-[0.1em] text-[#131c3a]/60 sm:text-[10px] sm:tracking-[0.14em]">
                          Guardian Contact Number
                        </p>
                        <p className="truncate text-[10px] font-bold text-[#131c3a] sm:mt-0.5 sm:text-sm">
                          {guardianContact || "On file with Registrar"}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 border-t border-[#131c3a]/10 pt-1.5 sm:gap-x-6 sm:gap-y-2.5 sm:pt-2.5">
                    <div className="col-span-2 min-w-0">
                      <p className="text-[7px] font-semibold uppercase tracking-[0.1em] text-[#131c3a]/60 sm:text-[10px] sm:tracking-[0.14em]">
                        Student Address
                      </p>
                      <p className="line-clamp-1 text-[9px] font-semibold leading-tight text-[#131c3a] sm:line-clamp-none sm:mt-0.5 sm:text-sm sm:leading-snug">
                        {studentAddress || "On file with Registrar"}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[7px] font-semibold uppercase tracking-[0.1em] text-[#131c3a]/60 sm:text-[10px] sm:tracking-[0.14em]">
                        Student Contact Number
                      </p>
                      <p className="truncate text-[10px] font-bold text-[#131c3a] sm:mt-0.5 sm:text-sm">
                        {studentContact || "On file with Registrar"}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[7px] font-semibold uppercase tracking-[0.1em] text-[#131c3a]/60 sm:text-[10px] sm:tracking-[0.14em]">
                        Student Email
                      </p>
                      <p className="truncate text-[10px] font-bold text-[#131c3a] sm:mt-0.5 sm:text-sm">
                        {email}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Official Digital ID Disclaimer */}
                <p className="mt-1.5 text-[7.5px] leading-tight text-[#1e293b]/85 sm:mt-3 sm:text-[11px] sm:leading-relaxed">
                  <strong>Disclaimer:</strong> This is an official Digital ID issued by JDJS University and is non-transferable. It is valid for campus verification and official student transactions for S.Y. 2026–2027. Unauthorized duplication or misuse is strictly prohibited; if compromised, please report immediately to the Office of Student Affairs.
                </p>
              </div>

              {/* Back Bottom Geometric Ribbon */}
              <div className="relative h-9 w-full sm:h-20">
                <svg
                  viewBox="0 0 1000 130"
                  preserveAspectRatio="none"
                  className="h-full w-full"
                  aria-hidden="true"
                >
                  <polygon points="0,31 58,130 34,130 0,71" fill="#131c3a" />
                  <polygon points="16,24 40,24 102,130 78,130" fill="#c59038" />
                  <polygon points="80,94 455,94 443,114 92,114" fill="#c59038" />
                  <polygon points="441,130 499,30 544,30 486,130" fill="#131c3a" />
                  <polygon points="497,130 565,12 700,12 688,30 600,30 542,130" fill="#c59038" />
                  <polygon points="542,130 600,30 688,30 700,12 1000,12 1000,130" fill="#131c3a" />
                </svg>
                <span className="absolute right-3.5 bottom-1.5 text-[9px] font-bold uppercase tracking-[0.1em] text-[#d4a037] sm:right-8 sm:bottom-3.5 sm:text-base sm:tracking-[0.14em]">
                  OFFICIAL ID • {studentNumber}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Centered Flip Icon Button Below Card */}
      <div className="mt-4 flex justify-center">
        <button
          type="button"
          onClick={() => setIsFlipped((prev) => !prev)}
          aria-label={isFlipped ? "Flip ID card to front" : "Flip ID card to back"}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#132337]/20 bg-white px-4 py-2 text-xs font-semibold text-[#132337] shadow-sm transition-all hover:border-[#d4a037] hover:bg-[#132337] hover:text-white active:scale-95"
        >
          <svg
            aria-hidden="true"
            className={`h-4 w-4 transition-transform duration-300 ${isFlipped ? "rotate-180" : ""}`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
          >
            <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
            <path strokeLinecap="round" d="M6 10h6m-6 3h9m-9 3h4" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M16 9.5h2.5V7" />
          </svg>
          <span>{isFlipped ? "View Front of ID" : "View Back of ID"}</span>
        </button>
      </div>
    </div>
  );
}
