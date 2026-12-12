"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import "./application-steps.css";

const steps = [
  {
    title: "Register",
    description: "Create your admissions account to access the applicant portal.",
  },
  {
    title: "Submit requirements",
    description: "Upload the required admission documents in the applicant portal.",
  },
  {
    title: "Choose a date and take the exam",
    description: "Book an available exam date and take the university entrance exam.",
  },
  {
    title: "Choose a course",
    description: "After the entrance exam, select your course in the applicant portal.",
  },
  {
    title: "Take the course entrance exam",
    description: "Complete the second exam for your chosen course.",
  },
  {
    title: "Wait for confirmation",
    description: "Check the applicant portal for your admission decision.",
  },
];

const horizontalBorder = [
  "M0 90 V11 Q0 0 11 0 H269 Q280 0 280 11 V90",
  "M0 90 V169 Q0 180 11 180 H269 Q280 180 280 169 V90",
];
const verticalBorder = [
  "M140 0 H11 Q0 0 0 11 V169 Q0 180 11 180 H140",
  "M140 0 H269 Q280 0 280 11 V169 Q280 180 269 180 H140",
];

function CardBorder({ vertical = false }: { vertical?: boolean }) {
  return (
    <svg aria-hidden="true" className={`application-step-border ${vertical ? "application-step-vertical" : "application-step-horizontal"}`}
      viewBox="0 0 280 180" preserveAspectRatio="none" fill="none">
      {(vertical ? verticalBorder : horizontalBorder).map((path) => (
        <g key={path}>
          <path d={path} className="application-step-card-line" vectorEffect="non-scaling-stroke" />
          <path d={path} className="application-step-trace" pathLength="100" />
          <path d={path} className="application-step-pulse" pathLength="100" />
        </g>
      ))}
    </svg>
  );
}

const connectorPaths = {
  horizontal: { viewBox: "0 0 56 56", path: "M0 4 C24 4 32 52 56 52" },
  vertical: { viewBox: "0 0 32 40", path: "M4 0 C4 18 28 22 28 40" },
  turn: { viewBox: "0 0 64 200", path: "M0 0 H12 C40 0 54 16 54 44 V156 C54 184 40 200 12 200 H0" },
} as const;

function Connector({ direction }: { direction: keyof typeof connectorPaths }) {
  const { viewBox, path } = connectorPaths[direction];
  return (
    <svg aria-hidden="true" className={`application-step-connector application-step-${direction}`}
      viewBox={viewBox} preserveAspectRatio="none" fill="none">
      <path d={path} className="application-step-connector-line" vectorEffect="non-scaling-stroke" />
      <path d={path} className="application-step-trace" pathLength="100" />
      <path d={path} className="application-step-pulse" pathLength="100" />
    </svg>
  );
}

export function ApplicationSteps() {
  const leadCard = useRef<HTMLLIElement>(null);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const target = leadCard.current;
    if (!target || typeof IntersectionObserver === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting || entry.intersectionRatio < 0.6) return;
      setStarted(true);
      observer.disconnect();
    }, { threshold: 0.6 });
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  return (
    <section id="steps" aria-labelledby="application-steps-title"
      className="scroll-mt-20 border-t border-[#132337]/10 bg-[#f4f6f9] px-4 py-12 sm:px-8 sm:py-16">
      <div className="mx-auto max-w-7xl">
        <h2 id="application-steps-title" className="application-steps-heading mx-auto mb-7 max-w-xl font-serif text-3xl font-semibold text-[#132337] sm:mb-9 sm:text-4xl">
          Application Steps
        </h2>
        <ol role="list" className="application-steps-flow" data-started={started}>
          {steps.map((item, index) => (
            <li key={item.title} ref={index === 0 ? leadCard : undefined}
              className="application-step-card" style={{ "--step-index": index } as CSSProperties}>
              <CardBorder />
              <CardBorder vertical />
              <span className="mb-3 flex h-7 w-10 items-center justify-center rounded-md bg-[#132337] font-serif text-sm font-semibold tabular-nums text-[#f3c86a]">
                <span className="sr-only">Step </span>{String(index + 1).padStart(2, "0")}
              </span>
              <h3 className="text-base leading-6 font-bold text-[#132337]">{item.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#41546a]">{item.description}</p>
              {index < steps.length - 1 && (
                <>
                  <Connector direction={index === 2 ? "turn" : "horizontal"} />
                  <Connector direction="vertical" />
                </>
              )}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
