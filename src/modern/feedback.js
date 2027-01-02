export function tapFeedback() {
  if (navigator.userActivation?.isActive && !matchMedia("(prefers-reduced-motion: reduce)").matches)
    navigator.vibrate?.(9);
}
