import { cloneElement, Fragment, isValidElement, useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { copyText, cx } from "./uiUtils";

type Tone = "neutral" | "accent" | "ok" | "warn" | "err" | "info";

const BADGE_TONES: Record<Tone, string> = {
  neutral: "border-line-strong text-muted",
  accent: "border-accent/35 text-accent-text",
  ok: "border-ok/35 text-ok",
  warn: "border-warn/35 text-warn",
  err: "border-err/35 text-err",
  info: "border-info/35 text-info",
};

const TONES: Record<Tone, string> = {
  neutral: "bg-panel-2 text-muted",
  accent: "bg-accent-soft text-accent-text",
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  err: "bg-err-soft text-err",
  info: "bg-info-soft text-info",
};

export function Badge({ tone = "neutral", children, title }: { tone?: Tone; children: ReactNode; title?: string }) {
  return (
    <span title={title} className={cx("inline-flex items-center gap-1 rounded-full border px-1.5 py-[3px] font-mono text-[10px] leading-none", BADGE_TONES[tone])}>
      {children}
    </span>
  );
}

export function Button({
  children,
  onClick,
  variant = "secondary",
  disabled,
  title,
  type = "button",
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  disabled?: boolean;
  title?: string;
  type?: "button" | "submit";
  className?: string;
}) {
  const styles = {
    primary: "bg-ink text-ink-fg hover:bg-ink-hover",
    secondary: "border-line-strong text-fg hover:border-faint",
    ghost: "text-muted hover:text-fg hover:bg-panel-2",
    danger: "text-err hover:bg-err-soft",
  };
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cx(
        "inline-flex items-center justify-center gap-1.5 rounded-lg border border-transparent px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
        styles[variant],
        className,
      )}
    >
      {children}
    </button>
  );
}

export function CopyButton({ text, label = "Copy", className }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      variant="ghost"
      className={className}
      onClick={async () => {
        if (await copyText(text)) {
          setDone(true);
          window.setTimeout(() => setDone(false), 1400);
        }
      }}
    >
      {done ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      {done ? "Copied" : label}
    </Button>
  );
}

export function CodeBlock({ value, maxHeight = "16rem", copy = true }: { value: unknown; maxHeight?: string; copy?: boolean }) {
  const text = typeof value === "string" ? value : JSON.stringify(value, null, 2) ?? "undefined";
  return (
    <div className="relative group">
      <pre
        className="overflow-auto rounded-lg bg-code border border-line p-2.5 text-[11px] leading-relaxed font-mono text-fg whitespace-pre-wrap break-words"
        style={{ maxHeight }}
      >
        {text}
      </pre>
      {copy && (
        <div className="absolute right-1 top-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          <CopyButton text={text} />
        </div>
      )}
    </div>
  );
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  className,
}: {
  tabs: { id: T; label: ReactNode; count?: number }[];
  value: T;
  onChange: (id: T) => void;
  className?: string;
}) {
  return (
    <div role="tablist" className={cx("flex gap-0.5 overflow-x-auto", className)}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          role="tab"
          aria-selected={tab.id === value}
          onClick={() => onChange(tab.id)}
          className={cx(
            "shrink-0 inline-flex items-center gap-1.5 px-2.5 py-2 text-xs border-b cursor-pointer transition-colors",
            tab.id === value ? "border-ink text-fg font-medium" : "border-transparent text-muted hover:text-fg",
          )}
        >
          {tab.label}
          {tab.count !== undefined && tab.count > 0 && (
            <span className="font-mono text-[10px] text-faint">{tab.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}

export function Notice({ tone = "info", children, icon }: { tone?: Tone; children: ReactNode; icon?: ReactNode }) {
  return (
    <div className={cx("flex items-start gap-2 rounded-lg px-3 py-2 text-xs leading-relaxed", TONES[tone])}>
      {icon && <span className="mt-0.5 shrink-0">{icon}</span>}
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 px-3 pt-3 pb-1.5">
      <h3 className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-faint">{children}</h3>
      {right}
    </div>
  );
}

// One tooltip at a time: moving straight into the session iframe can skip mouseleave and strand one open.
let closeOpenHelp: (() => void) | null = null;

export function Help({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  const hide = useCallback(() => setPos(null), []);
  const place = useCallback(() => {
    const el = button.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const left = Math.min(Math.max(8, r.left - 8), window.innerWidth - 264);
    setPos(r.bottom > window.innerHeight - 160 ? { left, bottom: window.innerHeight - r.top + 6 } : { left, top: r.bottom + 6 });
  }, []);
  const show = () => {
    if (closeOpenHelp && closeOpenHelp !== hide) closeOpenHelp();
    closeOpenHelp = hide;
    place();
  };
  const open = pos !== null;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && hide();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, place, hide]);
  return (
    <>
      <button
        type="button"
        aria-label={`About ${label}`}
        ref={button}
        aria-describedby={open ? id : undefined}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        onClick={show}
        className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border border-line-strong font-mono text-[9px] leading-none text-faint transition-colors hover:border-faint hover:text-fg cursor-help"
      >
        ?
      </button>
      {pos && (
        <span
          role="tooltip"
          id={id}
          style={pos}
          className="pointer-events-none fixed z-50 w-64 rounded-lg border border-line-strong bg-panel px-3 py-2 text-[11px] leading-relaxed text-muted shadow-lg"
        >
          {children}
        </span>
      )}
    </>
  );
}

export function Field({ label, children, hint, help }: { label: ReactNode; children: ReactNode; hint?: ReactNode; help?: ReactNode }) {
  const id = useId();
  const control = isValidElement<{ id?: string }>(children) && children.type !== Fragment ? cloneElement(children, { id: children.props.id ?? id }) : children;
  return (
    <div className="space-y-1">
      <span className="flex items-center gap-1.5">
        <label htmlFor={id} className="block text-[11px] font-medium text-muted">
          {label}
        </label>
        {help && <Help label={typeof label === "string" ? label : "this field"}>{help}</Help>}
      </span>
      {control}
      {hint && <span className="block text-[10px] text-faint">{hint}</span>}
    </div>
  );
}
