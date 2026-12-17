import { useEffect, lazy, Suspense } from "react";
import Navbar from "@/components/Navbar";
import HeroSection from "@/components/HeroSection";
import ActivitiesSection from "@/components/ActivitiesSection";
import WhyFitFareSection from "@/components/WhyFitFareSection";
import FindFitUseSection from "@/components/FindFitUseSection";
import FindBookTrainSection from "@/components/FindBookTrainSection";
import PersonalizationSection from "@/components/PersonalizationSection";
import PartnerTransitionSection from "@/components/PartnerTransitionSection";
import CityAvailabilitySection from "@/components/CityAvailabilitySection";
import FAQSection from "@/components/FAQSection";
import { CinematicFooter } from "@/components/ui/motion-footer";
import PageSEO from "@/components/PageSEO";

// CHRISTMAS (start): to turn off or remove, see src/seasonal/christmas/config.ts
import { isChristmas } from "@/seasonal/christmas/config";
const LandingChristmas = lazy(() => import("@/seasonal/christmas/LandingChristmas"));
// CHRISTMAS (end)

const HOMEPAGE_TITLE = "Pay Per Go Fitness | FitFare";
const HOMEPAGE_DESCRIPTION =
  "Find fitness centers and studios with flexible accessibility. Book instantly and work out on your schedule.";
const HOMEPAGE_CANONICAL = "https://fitfare.in/";

const websiteSchema = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "FitFare",
  url: "https://fitfare.in/",
  description:
    "Find fitness centers and studios with flexible accessibility. Book instantly and work out on your schedule.",
};

const organizationSchema = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "FitFare",
  url: "https://fitfare.in/",
  logo: "https://fitfare.in/logo.png",
  email: "info@fitfare.in",
  telephone: "+91 7666400518",
  sameAs: [
    "https://www.instagram.com/fitfare.official/",
    "https://www.linkedin.com/company/firfare/",
    "https://x.com/fit_fare22291",
  ],
  address: {
    "@type": "PostalAddress",
    streetAddress:
      "WeWork Atrium Place, 6th Floor, Tower 3, Vanijya Nikunj, Phase V, Udyog Vihar",
    addressLocality: "Gurugram",
    addressRegion: "Haryana",
    postalCode: "122006",
    addressCountry: "IN",
  },
  contactPoint: {
    "@type": "ContactPoint",
    contactType: "customer support",
    telephone: "+91 7666400518",
    email: "info@fitfare.in",
    areaServed: "IN",
    availableLanguage: ["English", "Hindi"],
  },
};

const Index = () => {
  useEffect(() => {
    const hash = window.location.hash;
    if (hash) {
      const timer = setTimeout(() => {
        const el = document.getElementById(hash.slice(1));
        if (el) el.scrollIntoView({ behavior: "auto" });
      }, 100);
      return () => clearTimeout(timer);
    }
  }, []);

  useEffect(() => {
    let rafId: number | null = null;
    let lastX = -1000;
    let lastY = -1000;
    let grids: HTMLElement[] = [];

    const refreshGrids = () => {
      grids = Array.from(document.querySelectorAll<HTMLElement>('.global-bg-grid, .footer-bg-grid'));
    };
    refreshGrids();
    window.addEventListener('resize', refreshGrids, { passive: true });

    const updateVisibleGrids = () => {
      rafId = null;
      const vh = window.innerHeight;
      for (let i = 0; i < grids.length; i++) {
        const grid = grids[i];
        const rect = grid.getBoundingClientRect();
        if (rect.bottom >= 0 && rect.top <= vh) {
          grid.style.setProperty('--mouse-x', `${lastX - rect.left}px`);
          grid.style.setProperty('--mouse-y', `${lastY - rect.top}px`);
        }
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      lastX = e.clientX;
      lastY = e.clientY;
      if (rafId === null) {
        rafId = requestAnimationFrame(updateVisibleGrids);
      }
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('resize', refreshGrids);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div className="min-h-screen bg-white dark:bg-[#0a0f1c]">
      <PageSEO
        title={HOMEPAGE_TITLE}
        description={HOMEPAGE_DESCRIPTION}
        canonical={HOMEPAGE_CANONICAL}
        jsonLd={[websiteSchema, organizationSchema]}
      />
      
      {/* 01. Navbar */}
      <Navbar />
      
      <main className="relative z-10 w-full bg-white dark:bg-[#0a0f1c] shadow-2xl rounded-b-[40px] border-b border-black/10 dark:border-white/10">
        <div className="relative z-10 w-full">
          <div className="relative z-0">
            {/* 02. Hero */}
            <HeroSection />

            {/* 03. Activities */}
            <ActivitiesSection />
          </div>

          {/* 04. Why FitFare */}
          <WhyFitFareSection />

          {/* 05. Cities Availability (Delhi, Noida, Gurugram) */}
          <CityAvailabilitySection />

          {/* 06. FindFitUse (Nearby Discovery, App Experience) */}
          <FindFitUseSection />

          {/* 07. Personalization (Coming Soon) */}
          <PersonalizationSection />

          {/* 08. Partner Section (Transition + Proposition Merged) */}
          <PartnerTransitionSection />

          {/* 09. FAQ */}
          <FAQSection />
        </div>

        {/* CHRISTMAS (start) */}
        {isChristmas && (
          <Suspense fallback={null}>
            <LandingChristmas />
          </Suspense>
        )}
        {/* CHRISTMAS (end) */}
      </main>

      {/* 12. Cinematic Footer */}
      <CinematicFooter />
    </div>
  );
};

export default Index;
