import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { Hero } from "./Hero";
import { InstallSection } from "./InstallSection";
import { LoopSection } from "./LoopSection";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";
import "./landing.css";

export function LandingPage() {
  const { hash } = useLocation();

  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Kairo - a coding agent that asks first";
    return () => {
      document.title = previousTitle;
    };
  }, []);

  useEffect(() => {
    if (!hash) return;
    const id = decodeURIComponent(hash.slice(1));
    const target = document.getElementById(id);
    target?.scrollIntoView?.({ block: "start" });
  }, [hash]);

  return (
    <div className="landing">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <SiteHeader />
      <main id="main-content" tabIndex={-1}>
        <Hero />
        <LoopSection />
        <InstallSection />
      </main>
      <SiteFooter />
    </div>
  );
}
