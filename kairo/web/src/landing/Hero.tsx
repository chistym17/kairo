import { ArrowDown, ArrowRight } from "lucide-react";
import demoShot from "../assets/demo.jpg";
import { Button } from "../components/ui/button";

export function Hero() {
  return (
    <section className="landing-hero" aria-labelledby="landing-hero-title">
      <div className="landing-wrap landing-hero-grid">
        <div className="landing-hero-copy">
          <p className="landing-eyebrow">Written in Rust</p>

          <h1 id="landing-hero-title">
            A coding agent
            <br />
            that <span className="landing-hero-accent">asks first.</span>
          </h1>

          <p className="landing-hero-lede">
            Local-first. Reads your repo, proposes a scoped edit, waits for
            approval, and reports verification. Terminal and browser.
          </p>

          <div className="landing-hero-actions">
            <Button to="/demo" size="lg">
              Open demo
              <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
            </Button>
            <Button href="#install" variant="secondary" size="lg">
              Install
              <ArrowDown size={16} strokeWidth={1.75} aria-hidden="true" />
            </Button>
          </div>
        </div>

        <figure className="landing-hero-visual">
          <div className="landing-shot-frame">
            <img
              src={demoShot}
              width={1440}
              height={900}
              alt="Kairo simulated demo showing a scoped edit prepared, approved, and verified with a passing test run."
              fetchPriority="high"
              decoding="async"
            />
          </div>
          <figcaption>
            Scripted approval and verification scenario. No files edited, no
            model calls.
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
