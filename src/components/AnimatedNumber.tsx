import { useEffect, useLayoutEffect, useRef } from 'react';
import { animate, useReducedMotion } from 'motion/react';

interface Props {
  value: number;
  format: (n: number) => string;
  className?: string;
  duration?: number;
}

/**
 * Rolls a number from its last shown value to the new one. Writes straight to the DOM so a
 * dragged slider doesn't re-render the whole ticket on every frame.
 */
export function AnimatedNumber({ value, format, className, duration = 0.45 }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);
  const fmt = useRef(format);
  const reduce = useReducedMotion();

  useLayoutEffect(() => {
    fmt.current = format;
  });

  useLayoutEffect(() => {
    if (ref.current) ref.current.textContent = fmt.current(shown.current);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce || !Number.isFinite(value) || !Number.isFinite(shown.current)) {
      shown.current = value;
      el.textContent = fmt.current(value);
      return;
    }
    const controls = animate(shown.current, value, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => {
        shown.current = v;
        el.textContent = fmt.current(v);
      },
    });
    return () => controls.stop();
  }, [value, reduce, duration]);

  return <span ref={ref} className={className} />;
}
