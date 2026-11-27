"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";

const HERO_SLIDES = [
  {
    badge: "JDJS University Admissions",
    title: "Ongoing Applications for AY 2027–2028",
    subtitle:
      "JDJS University is welcoming driven students ready to learn, innovate, and lead together across our undergraduate college programs.",
    image: "/Students Collaborate at JDJS University.png",
    alt: "Students collaborating on the lawn at JDJS University",
  },
  {
    badge: "Main Campus & Facilities",
    title: "Purpose-Built for Academic Excellence",
    subtitle:
      "Experience modern lecture halls, collaborative open courtyards, and a supportive campus community.",
    image: "/905568183_29844322288492740_1524157543482741916_n.jpg",
    alt: "JDJS University main campus entrance",
  },
  {
    badge: "Robotics & Engineering",
    title: "Hands-On Innovation & Research Labs",
    subtitle:
      "Work alongside faculty mentors in state-of-the-art robotics, computing, and engineering laboratories.",
    image: "/Collaborative University Robotics Lab.png",
    alt: "Students and professor in the JDJS University robotics lab",
  },
  {
    badge: "Scholarships & Student Life",
    title: "Learn. Grow. Achieve. Together.",
    subtitle:
      "Merit scholarships, active student organizations, and lifelong friendships await at JDJS University.",
    image: "/Campus Friends Sharing a Laugh.png",
    alt: "JDJS University students smiling together on campus",
  },
];

const HIGHLIGHTS = [
  {
    title: "Scholarships & Honors",
    description:
      "Merit-based financial aid and faculty mentorship empowering driven scholars.",
    image: "/ChatGPT Image Nov 27, 2026, 05_24_50 PM.png",
    alt: "JDJS University students collaborating outdoors with books and laptops",
  },
  {
    title: "JDJS Main Campus",
    description:
      "Modern academic halls, tree-lined walkways, and welcoming open courtyards.",
    image: "/905568183_29844322288492740_1524157543482741916_n.jpg",
    alt: "JDJS University main campus entrance gate and building facade",
  },
  {
    title: "Campus Life",
    description:
      "Build lifelong friendships inside a vibrant, supportive student community.",
    image: "/Campus Friends Sharing a Laugh.png",
    alt: "Four JDJS University students smiling and laughing together on the lawn",
  },
];

const RESEARCH_CARDS = [
  {
    title: "Robotics & Engineering Labs",
    description:
      "Hands-on prototyping, autonomous systems, and faculty-guided hardware research.",
    image: "/Collaborative University Robotics Lab.png",
    alt: "Professor mentoring JDJS University students in the robotics laboratory",
  },
  {
    title: "Innovation & Venture Studio",
    description:
      "From market validation and analysis to working prototypes and final pitches.",
    image: "/ChatGPT Image Nov 27, 2026, 05_25_00 PM.png",
    alt: "JDJS University students planning a project together in front of a whiteboard",
  },
  {
    title: "Collaborative Study Commons",
    description:
      "Spaces built for interdisciplinary inquiry, peer dialogue, and shared discovery.",
    image: "/Students Collaborate at JDJS University.png",
    alt: "JDJS University students collaborating on campus lawn in front of the main building",
  },
];

export default function Home() {
  const router = useRouter();
  const [heroSlide, setHeroSlide] = useState(0);
  const [isNavigating, setIsNavigating] = useState(false);

  useEffect(() => {
    setIsNavigating(false);
    const resetLoading = () => setIsNavigating(false);
    window.addEventListener("pageshow", resetLoading);
    window.addEventListener("popstate", resetLoading);

    const timer = setInterval(() => {
      setHeroSlide((prev) => (prev === HERO_SLIDES.length - 1 ? 0 : prev + 1));
    }, 5000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pageshow", resetLoading);
      window.removeEventListener("popstate", resetLoading);
    };
  }, []);

  const handleApplyClick = () => {
    setIsNavigating(true);
    router.push("/apply");
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#132337]">
      {isNavigating && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0c1826]/85 backdrop-blur-sm text-white">
          <div className="h-14 w-14 rounded-2xl bg-[#162638] p-2 shadow-xl ring-2 ring-[#d4a037] animate-pulse">
            <Image
              src="/902388482_2035060637139785_7112406203382343773_n.png"
              alt="JDJS University"
              width={40}
              height={40}
              className="h-full w-full object-contain"
            />
          </div>
          <p className="mt-3 text-xs uppercase tracking-[0.22em] text-[#d4a037] font-semibold">
            Opening JDJS Admissions...
          </p>
        </div>
      )}
      {/* Top Utility Bar — Deep Oxford Navy */}
      <div className="bg-[#132337] text-white/90 text-xs border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-9 flex items-center justify-between">
          <div className="flex items-center gap-5">
            <a href="#campus-life" className="hover:text-[#d4a037] transition-colors">
              Campus Life
            </a>
            <a href="#admissions" className="hover:text-[#d4a037] transition-colors">
              Academic Calendar
            </a>
            <a href="#research" className="hidden sm:inline hover:text-[#d4a037] transition-colors">
              Degree Programs
            </a>
          </div>
          <div className="flex items-center gap-5">
            <a href="#campus" className="hover:text-[#d4a037] transition-colors">
              Students
            </a>
            <a href="#research" className="hover:text-[#d4a037] transition-colors">
              Faculty
            </a>
            <Link href="/apply" className="text-[#d4a037] font-medium hover:underline">
              Apply here
            </Link>
          </div>
        </div>
      </div>

      {/* Main Navigation Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#132337]/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between">
          <a href="#" className="flex items-center gap-3 group">
            <div className="h-11 w-11 rounded-lg bg-[#162638] p-1 flex items-center justify-center shadow-sm ring-1 ring-[#132337]/15">
              <Image
                src="/902388482_2035060637139785_7112406203382343773_n.png"
                alt="JDJS University Crest Logo"
                width={40}
                height={40}
                className="h-full w-full object-contain"
                priority
              />
            </div>
            <div className="flex flex-col">
              <span className="font-serif text-xl sm:text-2xl font-semibold tracking-tight text-[#132337] leading-none">
                JDJS University
              </span>
              <span className="text-[10px] uppercase tracking-[0.2em] text-[#132337]/65 mt-0.5">
                Learn • Grow • Achieve
              </span>
            </div>
          </a>

          <div className="flex items-center gap-6">
            <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-[#132337]/85">
              <a href="#campus-life" className="hover:text-[#132337] transition-colors">
                Academics
              </a>
              <a href="#admissions" className="hover:text-[#132337] transition-colors">
                Admissions
              </a>
              <a href="#research" className="hover:text-[#132337] transition-colors">
                Research
              </a>
              <a href="#campus" className="hover:text-[#132337] transition-colors">
                Campus
              </a>
              <a href="#about" className="hover:text-[#132337] transition-colors">
                About
              </a>
            </nav>
            <Link
              href="/login"
              className="text-sm font-semibold text-[#132337] border border-[#132337]/25 rounded-md px-4 py-1.5 hover:bg-[#132337] hover:text-white transition-colors"
            >
              Login ›
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section with Smooth Auto-Slider & Single "Apply Now" Button */}
        <section className="relative w-full flex flex-col bg-[#070d16]">
          <div className="relative w-full min-h-[560px] lg:min-h-[630px] flex items-end overflow-hidden">
            {HERO_SLIDES.map((slide, idx) => (
              <div
                key={slide.title}
                className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${
                  heroSlide === idx ? "opacity-100 z-0" : "opacity-0 -z-10"
                }`}
              >
                <Image
                  src={slide.image}
                  alt={slide.alt}
                  fill
                  priority={idx === 0}
                  className="object-cover object-center"
                />
              </div>
            ))}
            <div className="absolute inset-0 z-[1] bg-gradient-to-t from-[#070d16] via-[#0c1826]/45 to-[#0c1826]/20" />

            <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-8 pb-10 pt-28">
              <div className="max-w-2xl">
                <p className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.22em] text-[#d4a037] font-semibold mb-4">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#d4a037]" />
                  {HERO_SLIDES[heroSlide].badge}
                </p>
                <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-medium text-white leading-[1.08] tracking-tight transition-all duration-500">
                  {HERO_SLIDES[heroSlide].title}
                </h1>
                <p className="mt-4 text-base sm:text-lg text-white/85 leading-relaxed max-w-xl">
                  {HERO_SLIDES[heroSlide].subtitle}
                </p>

                {/* Only button on the entire landing page */}
                <div className="mt-8">
                  <button
                    type="button"
                    onClick={handleApplyClick}
                    disabled={isNavigating}
                    className="inline-flex items-center gap-3 rounded-full bg-[#d4a037] hover:bg-white text-[#0c1826] font-semibold text-sm sm:text-base pl-6 pr-3 py-2.5 shadow-lg shadow-black/25 transition-all duration-200 cursor-pointer disabled:opacity-80"
                  >
                    <span>{isNavigating ? "Loading..." : "Apply Now"}</span>
                    <span className="h-7 w-7 rounded-full bg-[#132337] text-white flex items-center justify-center text-sm leading-none">
                      {isNavigating ? "⟳" : "→"}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Solid dark separation band below hero with interactive slider dots */}
          <div className="w-full bg-[#070d16] py-5 flex items-center justify-center gap-2.5 border-b border-white/10">
            {HERO_SLIDES.map((_, idx) => (
              <span
                key={idx}
                role="button"
                tabIndex={0}
                aria-label={`Hero slide ${idx + 1}`}
                onClick={() => setHeroSlide(idx)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") setHeroSlide(idx);
                }}
                className={`h-2 rounded-full cursor-pointer transition-all duration-300 ${
                  heroSlide === idx
                    ? "w-6 bg-white"
                    : "w-2 border border-white/50 hover:border-white"
                }`}
              />
            ))}
          </div>
        </section>

        {/* Scrollable 3-Column Photo Grid (Directly below hero) */}
        <section id="campus-life" className="w-full bg-[#070d16]">
          <div className="grid grid-cols-1 md:grid-cols-3">
            {HIGHLIGHTS.map((item) => (
              <article
                key={item.title}
                className="group relative h-[380px] sm:h-[440px] overflow-hidden md:border-r border-white/15 last:border-r-0"
              >
                <Image
                  src={item.image}
                  alt={item.alt}
                  fill
                  className="object-cover object-center transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-b from-black/65 via-transparent to-black/60" />
                <div className="relative z-10 h-full p-7 sm:p-8 flex flex-col justify-between">
                  <div>
                    <h2 className="font-serif text-2xl sm:text-3xl font-medium text-white tracking-tight drop-shadow-sm">
                      {item.title}
                    </h2>
                    <p className="mt-2 text-sm text-white/90 max-w-xs leading-relaxed drop-shadow-sm">
                      {item.description}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-[#d4a037] font-semibold">
                    <span className="h-px w-6 bg-[#d4a037]" />
                    JDJS University
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Full-Width Campus Showcase Banner */}
        <section
          id="campus"
          className="relative w-full min-h-[420px] lg:min-h-[480px] flex items-center overflow-hidden bg-[#132337]"
        >
          <Image
            src="/905568183_29844322288492740_1524157543482741916_n.jpg"
            alt="JDJS University main campus entrance"
            fill
            className="object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0c1826]/92 via-[#132337]/65 to-[#132337]/25" />

          <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-8 py-16">
            <div className="max-w-xl">
              <p className="text-xs uppercase tracking-[0.22em] text-[#d4a037] font-semibold mb-3">
                Learn • Grow • Achieve • Together
              </p>
              <h2 className="font-serif text-3xl sm:text-5xl font-medium text-white tracking-tight">
                Explore our campus
              </h2>
              <p className="mt-3 text-base text-white/85 leading-relaxed">
                Step inside a purpose-built academic environment designed for
                discovery, collaboration, and student well-being.
              </p>

              <div className="mt-7 flex flex-wrap gap-2.5 text-xs font-medium">
                <span className="rounded-full bg-white text-[#132337] px-4 py-1.5">
                  Main Academic Hall
                </span>
                <span className="rounded-full border border-white/40 bg-[#132337]/60 text-white px-4 py-1.5 backdrop-blur-sm">
                  Robotics &amp; Tech Wing
                </span>
                <span className="rounded-full border border-white/40 bg-[#132337]/60 text-white px-4 py-1.5 backdrop-blur-sm">
                  Green Quadrangle
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Research & Innovation Photo Grid */}
        <section id="research" className="bg-white py-20 px-4 sm:px-8">
          <div className="max-w-7xl mx-auto">
            <div className="max-w-2xl mb-12">
              <p className="text-xs uppercase tracking-[0.2em] text-[#132337]/60 font-semibold mb-2">
                Academic Discovery
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-medium text-[#132337] tracking-tight">
                Research &amp; Innovation
              </h2>
              <p className="mt-3 text-base text-[#132337]/75 leading-relaxed">
                At JDJS University, students become co-designers of a
                sustainable, technology-driven future through impactful research.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {RESEARCH_CARDS.map((card) => (
                <article
                  key={card.title}
                  className="group relative h-[360px] rounded-xl overflow-hidden bg-[#132337] shadow-sm ring-1 ring-[#132337]/10"
                >
                  <Image
                    src={card.image}
                    alt={card.alt}
                    fill
                    className="object-cover object-center transition-transform duration-700 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-b from-black/65 via-transparent to-black/75" />
                  <div className="relative z-10 h-full p-6 flex flex-col justify-between">
                    <h3 className="font-serif text-2xl font-medium text-white">
                      {card.title}
                    </h3>
                    <p className="text-sm text-white/85 leading-relaxed">
                      {card.description}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Admissions Info Section (Scrolled to when Apply Now is clicked) */}
        <section
          id="admissions"
          className="bg-[#f4f6f9] border-t border-[#132337]/10 py-16 px-4 sm:px-8"
        >
          <div className="max-w-7xl mx-auto">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
              <div className="max-w-xl">
                <p className="text-xs uppercase tracking-[0.2em] text-[#132337]/60 font-semibold mb-2">
                  Admissions 2027–2028
                </p>
                <h2 className="font-serif text-3xl font-medium text-[#132337]">
                  Begin Your Journey at JDJS University
                </h2>
                <p className="mt-2 text-sm sm:text-base text-[#132337]/75 leading-relaxed">
                  Applications are open for incoming freshmen, senior high
                  school scholars, and transferees.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1 max-w-2xl">
                <div className="rounded-xl bg-white p-5 border border-[#132337]/10">
                  <span className="text-xs font-bold text-[#d4a037]">01</span>
                  <h3 className="mt-1 font-serif text-lg font-medium text-[#132337]">
                    Submit Credentials
                  </h3>
                  <p className="mt-1 text-xs text-[#132337]/70 leading-relaxed">
                    Prepare academic transcripts and recommendation forms.
                  </p>
                </div>
                <div className="rounded-xl bg-white p-5 border border-[#132337]/10">
                  <span className="text-xs font-bold text-[#d4a037]">02</span>
                  <h3 className="mt-1 font-serif text-lg font-medium text-[#132337]">
                    Assessment
                  </h3>
                  <p className="mt-1 text-xs text-[#132337]/70 leading-relaxed">
                    Complete the JDJS University entrance placement exam.
                  </p>
                </div>
                <div className="rounded-xl bg-white p-5 border border-[#132337]/10">
                  <span className="text-xs font-bold text-[#d4a037]">03</span>
                  <h3 className="mt-1 font-serif text-lg font-medium text-[#132337]">
                    Enrollment
                  </h3>
                  <p className="mt-1 text-xs text-[#132337]/70 leading-relaxed">
                    Confirm your slot and join the incoming class.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer — Deepest Navy */}
      <footer id="about" className="bg-[#0c1826] text-white/80 py-12 px-4 sm:px-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-lg bg-[#162638] p-1 flex items-center justify-center ring-1 ring-white/15">
              <Image
                src="/902388482_2035060637139785_7112406203382343773_n.png"
                alt="JDJS University Crest"
                width={44}
                height={44}
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <p className="font-serif text-xl font-semibold text-white">
                JDJS University
              </p>
              <p className="text-xs text-[#d4a037] tracking-wider uppercase mt-0.5">
                Learn. Grow. Achieve. Together.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-6 text-xs text-white/70">
            <a href="#campus-life" className="hover:text-white transition-colors">
              Campus Life
            </a>
            <a href="#campus" className="hover:text-white transition-colors">
              Main Campus
            </a>
            <a href="#research" className="hover:text-white transition-colors">
              Research Labs
            </a>
            <a href="#admissions" className="hover:text-white transition-colors">
              Admissions
            </a>
          </div>

          <p className="text-xs text-white/50">
            © 2026 JDJS University. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
