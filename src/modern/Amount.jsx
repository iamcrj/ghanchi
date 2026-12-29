import { useEffect, useRef } from "react";
import { animate, useReducedMotion } from "motion/react";
import { useMoney } from "../preferences";
export default function Amount({ value }) {
  const { format, hidden } = useMoney(),
    el = useRef(null),
    last = useRef(value),
    reduce = useReducedMotion();
  useEffect(() => {
    const start = last.current;
    last.current = hidden ? null : value;
    if (hidden || reduce || start === null || start === value) return;
    const node = el.current;
    const control = animate(start, value, {
      duration: 0.38,
      onUpdate: (n) => (node.textContent = format(Math.round(n))),
    });
    return () => control.stop();
  }, [value, format, hidden, reduce]);
  return (
    <strong key={hidden ? "masked" : "visible"} ref={el}>
      {format(value)}
    </strong>
  );
}
