import { Children, useContext, useEffect, useRef, useState } from "react";
import { Check, ChevronDown, X } from "lucide-react";
import { Modern } from "./context";

export function Sheet({ title, close, children, anchor }) {
  const ref = useRef(null),
    start = useRef(0);
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    function position() {
      if (!anchor) return;
      const r = anchor.getBoundingClientRect();
      const above = r.bottom + 350 > innerHeight && r.top > innerHeight / 2;
      el.style.setProperty("--x", Math.max(12, Math.min(r.left, innerWidth - 352)) + "px");
      el.style.setProperty("--y", above ? "auto" : r.bottom + 6 + "px");
      el.style.setProperty("--bottom", above ? innerHeight - r.top + 6 + "px" : "auto");
    }
    position();
    window.addEventListener("resize", position);
    // Leave focus on the dialog's close button until a touch user taps Search.
    const touchPicker = anchor && window.matchMedia("(max-width: 760px), (pointer: coarse)").matches;
    const focus = el.querySelector("input[type=search], [aria-pressed=true]");
    if (focus && !(touchPicker && focus.matches("input"))) focus.focus();
    return () => {
      el.close();
      window.removeEventListener("resize", position);
    };
  }, [anchor]);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={"gc-sheet " + (anchor ? "anchored" : "")}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || e.nativeEvent.isComposing) return;
        e.preventDefault();
        e.stopPropagation();
        close();
      }}
      onCancel={(e) => {
        // Some mobile back gestures cannot be cancelled. Restore a dialog
        // that the owner kept mounted to confirm discarding a draft.
        const dialog = e.currentTarget;
        if (!e.cancelable) requestAnimationFrame(() => {
          if (dialog.isConnected && !dialog.open) dialog.showModal();
        });
        e.preventDefault();
        e.stopPropagation();
        close();
      }}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return;
        // An enclosing label would forward the backdrop click to the trigger.
        e.preventDefault();
        e.stopPropagation();
        close();
      }}
    >
      <div>
        <div
          className="gc-line gc-sheet-title"
          onTouchStart={(e) => (start.current = e.touches[0].clientY)}
          onTouchEnd={(e) => {
            if (e.changedTouches[0].clientY - start.current > 65) close();
          }}
        >
          <b>{title}</b>
          <button type="button" className="gc-icon" aria-label="Close" onClick={close}>
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Choice({ label, value, options, change, disabled, compact = false, placeholder, allowCustom = false }) {
  const [anchor, set] = useState(null),
    [q, search] = useState("");
  const selected = options.find(([v]) => String(v) === String(value));
  const query = q.trim().replace(/\s+/g," ");
  const matches = options.filter(([, n]) => String(n).toLowerCase().includes(query.toLowerCase()));
  const custom = allowCustom && query && !/^[-–—]$/.test(query) &&
    !matches.some(([,name])=>String(name).toLowerCase()===query.toLowerCase());
  return (
    <span className="gc-choice">
      {!compact && <small>{label}</small>}
      <button
        type="button"
        title={String(selected?.[1] ?? placeholder ?? value)}
        aria-label={label + " · " + (selected?.[1] || placeholder || value)}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={!!anchor}
        onClick={(e) => {
          search("");
          set(e.currentTarget);
        }}
      >
        <span>{selected?.[1] ?? placeholder ?? value}</span>
        <ChevronDown size={16} />
      </button>
      {anchor && (
        <Sheet title={label} close={() => set(null)} anchor={anchor}>
          {(allowCustom || options.length > 6) && (
            <input
              type="search"
              aria-label={"Find " + label}
              value={q}
              placeholder={allowCustom ? "Search or enter a new source" : "Search options"}
              onKeyDown={(e) => {
                if (["ArrowDown", "Enter"].includes(e.key)) {
                  e.preventDefault();
                  const first = e.currentTarget.nextElementSibling.querySelector("button:enabled");
                  if (e.key === "Enter") first?.click();
                  else first?.focus();
                }
              }}
              onChange={(e) => search(e.target.value)}
            />
          )}
          <div
            className="gc-options"
            onKeyDown={(e) => {
              if (!["ArrowDown", "ArrowUp"].includes(e.key)) return;
              e.preventDefault();
              const buttons = [...e.currentTarget.querySelectorAll("button:enabled")];
              buttons[
                (buttons.indexOf(e.target) + (e.key === "ArrowDown" ? 1 : -1) + buttons.length) %
                  buttons.length
              ]?.focus();
            }}
          >
            {matches.map(([key, name, off]) => (
              <button
                type="button"
                key={key}
                disabled={off}
                aria-pressed={String(key) === String(value)}
                onClick={() => {
                  change(key);
                  set(null);
                }}
              >
                {name}
                {String(key) === String(value) && <Check size={16} />}
              </button>
            ))}
            {custom && <button type="button" onClick={()=>{change(query); set(null)}}>Use “{query}”</button>}
            {!matches.length && !custom && <p>{allowCustom ? "Enter a payment source above." : "No matching options. Try a shorter search."}</p>}
          </div>
        </Sheet>
      )}
    </span>
  );
}

export function SelectField(props) {
  const modern = useContext(Modern);
  if (!modern) return <select {...props} />;
  const options = Children.toArray(props.children).map(({ props: p }) => {
    const text = Children.toArray(p.children).join("");
    return [String(p.value ?? text), text, p.disabled];
  });
  return (
    <Choice
      compact
      label={props["aria-label"] || props.title || "Choose an option"}
      options={options}
      value={props.value}
      disabled={props.disabled}
      change={(value) => props.onChange({ target: { value } })}
    />
  );
}

export function Swipe({ children, left, right, className }) {
  const start = useRef(null);
  if (!left && !right) return children;
  return (
    <div
      className={className}
      onTouchStart={(e) => (start.current = e.touches[0])}
      onTouchEnd={(e) => {
        if (!start.current) return;
        const dx = e.changedTouches[0].clientX - start.current.clientX,
          dy = e.changedTouches[0].clientY - start.current.clientY;
        if (Math.abs(dx) > 75 && Math.abs(dx) > Math.abs(dy) * 2) (dx < 0 ? left : right)?.();
      }}
    >
      {children}
    </div>
  );
}
