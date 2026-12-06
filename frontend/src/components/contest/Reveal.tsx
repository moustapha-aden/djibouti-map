"use client";

import { useEffect, useRef, useState, type ElementType, type HTMLAttributes, type ReactNode } from "react";

import { cn } from "@/lib/cn";

interface RevealProps extends HTMLAttributes<HTMLElement> {
  children: ReactNode;
  as?: ElementType;
  className?: string;
  /** Share of the element that must be on screen (0–1). */
  threshold?: number;
}

/**
 * Sets `data-visible="true"` the first time the element scrolls into view; the CSS classes
 * `heritage-reveal*` (globals.css) animate from there. Under reduced motion, or without
 * IntersectionObserver, the content is simply shown.
 */
export function Reveal({ children, as: Tag = "div", className, threshold = 0.2, ...rest }: RevealProps) {
  const ref = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (typeof IntersectionObserver === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      queueMicrotask(() => setVisible(true));
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [threshold]);

  return (
    <Tag {...rest} ref={ref} data-visible={visible} className={cn("heritage-reveal-scope", className)}>
      {children}
    </Tag>
  );
}
