import { Children, useContext, useEffect, useRef, useState } from "react";
import { Check, ChevronDown, X } from "lucide-react";
import { Modern } from "./context";

export function Sheet({ title, close, children, anchor, origin }) {
  const ref = useRef(null),
    drag = useRef(null);
  function finish(e){
    if(!drag.current)return;
    const dy=e.changedTouches[0].clientY-drag.current.y;
    const dismiss=e.type==="touchend" && dy>70 && Math.abs(e.changedTouches[0].clientX-drag.current.x)<dy;
    drag.current=null;
    ref.current.style.removeProperty("transition");
    ref.current.style.removeProperty("translate");
    if(dismiss)close();
  }
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    if(origin?.width && !matchMedia("(prefers-reduced-motion:reduce)").matches){
      const target=el.querySelector(".ux-balance");
      if(target){
        const end=target.getBoundingClientRect();
        const dx=origin.left-end.left+(origin.width-end.width)/2;
        const dy=origin.top-end.top+(origin.height-end.height)/2;
        target.animate?.([
          {transform:"translate("+dx+"px,"+dy+"px) scale("+Math.min(1,origin.width/end.width)+")",opacity:.3},
          {transform:"none",opacity:1}
        ],{duration:360,easing:"cubic-bezier(.2,.82,.24,1)"});
      }
    }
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
  }, [anchor,origin]);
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
          onTouchStart={e=>{
            if(drag.current)finish(e);
            if(e.touches.length===1 && !e.target.closest("button") && matchMedia("(max-width:760px)").matches)
              drag.current={x:e.touches[0].clientX,y:e.touches[0].clientY};
          }}
          onTouchMove={e=>{
            if(!drag.current || matchMedia("(prefers-reduced-motion:reduce)").matches)return;
            ref.current.style.transition="none";
            ref.current.style.translate="0 "+Math.max(0,e.touches[0].clientY-drag.current.y)+"px";
          }}
          onTouchEnd={finish}
          onTouchCancel={finish}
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
  if (!left && !right && className!=="ux-swipe") return children;
  return (
    <div
      className={className}
      onTouchStart={(e) => {start.current = e.touches.length===1 && e.target.closest("dialog")===e.currentTarget.closest("dialog") ? e.touches[0] : null}}
      onTouchCancel={()=>{start.current=null}}
      onTouchEnd={(e) => {
        if (!start.current) return;
        const dx = e.changedTouches[0].clientX - start.current.clientX,
          dy = e.changedTouches[0].clientY - start.current.clientY;
        start.current=null;
        if (Math.abs(dx) > 75 && Math.abs(dx) > Math.abs(dy) * 2) {
          e.stopPropagation();
          (dx < 0 ? left : right)?.();
        }
      }}
    >
      {children}
    </div>
  );
}
