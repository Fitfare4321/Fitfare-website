import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import MusicButton from "./MusicButton";
import Santa from "./Santa";
import SectionSnow from "./SectionSnow";
import Snowfall from "./Snowfall";
import SnowmanGarden from "./SnowmanGarden";
import StringLights from "./StringLights";
import "./christmas.css";

/** Adds decorations inside an existing part of the page, found by selector. */
const Inside = ({ selector, children }: { selector: string; children: ReactNode }) => {
  const [parent, setParent] = useState<Element | null>(null);
  useEffect(() => setParent(document.querySelector(selector)), [selector]);
  return parent && createPortal(children, parent);
};

/** Everything Christmas on the landing page outside the hero. */
const LandingChristmas = () => (
  <>
    <Snowfall />
    <SectionSnow />
    <Santa />
    <MusicButton />
    <Inside selector="#available-cities">
      {/* The heading sits too close to the top for lights on phones */}
      <StringLights className="top-5 z-[5] hidden md:block" />
    </Inside>
    <Inside selector="#partners">
      <StringLights className="top-9 z-[5]" />
    </Inside>
    <Inside selector="#footer footer">
      <StringLights className="top-[76px] z-[5]" />
      <SnowmanGarden />
    </Inside>
  </>
);

export default LandingChristmas;
