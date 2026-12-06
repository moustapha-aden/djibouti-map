import { Award, Camera, MapPinned, UserPlus, type LucideIcon } from "lucide-react";
import type { CSSProperties } from "react";

import { CONTEST_STEPS } from "@/config/contest";

import { Reveal } from "./Reveal";

/** One icon per step, in the order of CONTEST_STEPS. */
const STEP_ICONS: LucideIcon[] = [UserPlus, MapPinned, Camera, Award];

/** Colours of the flag, one per step. */
const STEP_ACCENTS = ["#1f6fa8", "#12ad2b", "#d7141a", "#6ab2e7"];

/**
 * « Comment participer »: the four steps appear one after the other when the section scrolls
 * into view, a line runs from one step to the next, the icons pulse; a card rises under the
 * pointer with a light sweep. Everything stays still under reduced motion.
 */
export function ParticipationSteps() {
  return (
    <section aria-labelledby="steps-title" className="relative overflow-hidden py-20">
      <div className="heritage-steps-glow pointer-events-none absolute inset-0 -z-10" aria-hidden />
      <Reveal className="mx-auto max-w-6xl px-4">
        <p className="heritage-reveal text-sm font-semibold uppercase tracking-[0.2em] text-heritage-sky-deep">En quatre étapes</p>
        <h2 id="steps-title" className="heritage-reveal mt-1 text-3xl font-bold md:text-4xl" style={{ "--reveal-delay": "80ms" } as CSSProperties}>
          Comment participer
        </h2>

        <div className="relative mt-12">
          {/* Line joining the steps (large screens), drawn from left to right. */}
          <div className="absolute inset-x-[12.5%] top-8 hidden h-1 overflow-hidden rounded-full bg-heritage-sand lg:block" aria-hidden>
            <div className="heritage-steps-line h-full w-full rounded-full bg-linear-to-r from-heritage-sky-deep via-heritage-green to-heritage-red" />
          </div>

          <ol className="relative grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {CONTEST_STEPS.map((step, index) => {
              const Icon = STEP_ICONS[index] ?? Award;
              const style = { "--reveal-delay": `${250 + index * 180}ms`, "--step-accent": STEP_ACCENTS[index] ?? "#1f6fa8" } as CSSProperties;
              return (
                <li key={step.title} className="heritage-reveal heritage-step-card group relative flex flex-col items-center text-center" style={style}>
                  <span className="heritage-step-icon relative z-10 flex size-16 items-center justify-center rounded-full text-white shadow-lg">
                    <Icon className="size-7 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6" aria-hidden />
                    <span className="absolute -right-1 -top-1 flex size-6 items-center justify-center rounded-full bg-white text-xs font-bold text-heritage-ink shadow">
                      {index + 1}
                    </span>
                  </span>
                  <div className="heritage-step-body relative mt-5 w-full flex-1 overflow-hidden rounded-2xl border border-heritage-sand bg-white p-5 shadow-sm">
                    <h3 className="font-semibold">{step.title}</h3>
                    <p className="mt-1.5 text-sm text-heritage-ink/70">{step.text}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </Reveal>
    </section>
  );
}
