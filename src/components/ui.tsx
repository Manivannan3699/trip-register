"use client";
import * as D from "@radix-ui/react-dialog";
import { Eye, EyeOff, Loader2, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/format";

const button = { base: "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-colors disabled:opacity-50 md:min-h-9", primary: "bg-primary text-primary-ink hover:brightness-110", outline: "border bg-card hover:bg-hover", ghost: "hover:bg-hover", danger: "bg-[#dc2626] text-white hover:brightness-110" };
type Variant = Exclude<keyof typeof button, "base">;
export function Button({ variant = "outline", busy, className, children, ...p }: ComponentProps<"button"> & { variant?: Variant; busy?: boolean }) {
  return <button type="button" {...p} disabled={p.disabled || busy} className={cn(button.base, button[variant], className)}>{busy && <Loader2 className="size-4 animate-spin" aria-hidden />}{children}</button>;
}
export const LinkButton = ({ variant = "outline", className, ...p }: ComponentProps<typeof Link> & { variant?: Variant }) => <Link {...p} className={cn(button.base, button[variant], className)} />;
export const IconButton = ({ label, className, ...p }: ComponentProps<"button"> & { label: string }) => <button type="button" aria-label={label} title={label} {...p} className={cn("inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-soft transition-colors hover:bg-hover hover:text-ink disabled:opacity-40 md:size-8 [&_svg]:size-4", className)} />;
export const inputClass = "h-10 w-full min-w-0 rounded-lg border bg-card px-3 text-sm outline-offset-0 placeholder:text-soft/70 aria-invalid:border-bad disabled:opacity-60";
export const Input = ({ className, ...p }: ComponentProps<"input">) => <input {...p} className={cn(inputClass, className)} />;
export const Select = ({ className, ...p }: ComponentProps<"select">) => <select {...p} className={cn(inputClass, "pr-8", className)} />;
export const Card = ({ className, ...p }: ComponentProps<"section">) => <section {...p} className={cn("rounded-xl border bg-card p-4 md:p-5", className)} />;
export function PageHead({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return <header className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-xl font-semibold tracking-tight md:text-2xl">{title}</h1>{sub && <p className="mt-1 max-w-2xl text-soft">{sub}</p>}</div>{children && <div className="flex flex-wrap gap-2">{children}</div>}</header>;
}
export function Field({ label, error, hint, required, children, className }: { label: string; error?: string; hint?: ReactNode; required?: boolean; className?: string; children: (p: { id: string; "aria-invalid": boolean; "aria-describedby": string | undefined }) => ReactNode }) {
  const id = useId();
  return <div className={className}><label htmlFor={id} className="mb-1.5 block font-medium">{label}{required && <span className="text-bad" aria-hidden> *</span>}</label>{children({ id, "aria-invalid": !!error, "aria-describedby": error || hint ? id + "m" : undefined })}{(error || hint) && <p id={id + "m"} className={cn("mt-1 text-[13px]", error ? "text-bad" : "text-soft")}>{error || hint}</p>}</div>;
}
export function Password({ ...p }: ComponentProps<"input">) {
  const [show, set] = useState(false);
  return <div className="relative"><Input {...p} type={show ? "text" : "password"} className="pr-11" /><button type="button" onClick={() => set(!show)} aria-label={show ? "Hide password" : "Show password"} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-soft">{show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button></div>;
}
export const Badge = ({ tone = "plain", children }: { tone?: "plain" | "ok" | "warn" | "bad"; children: ReactNode }) => <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium", { plain: "text-soft", ok: "border-ok/40 text-ok", warn: "border-warn/40 text-warn", bad: "border-bad/40 text-bad" }[tone])}>{children}</span>;
export const Plate = ({ no }: { no: string | null }) => (no ? <span className="plate">{no}</span> : <span className="text-soft">No vehicle</span>);
export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => <div className="px-4 py-12 text-center"><p className="font-medium">{title}</p>{children && <div className="mx-auto mt-1 max-w-md text-soft">{children}</div>}</div>;
export function Dialog({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children?: ReactNode; footer?: ReactNode }) {
  return <D.Root open={open} onOpenChange={(o) => !o && onClose()}><D.Portal><D.Overlay className="fixed inset-0 z-50 bg-slate-950/50" /><D.Content aria-describedby={undefined} className="pop fixed inset-x-3 bottom-3 z-50 max-h-[88dvh] overflow-y-auto rounded-xl border bg-card p-5 shadow-xl sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-full sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2" >
    <div className="mb-3 flex items-start justify-between gap-3"><D.Title className="text-lg font-semibold">{title}</D.Title><D.Close asChild><IconButton label="Close" className="-mr-2 -mt-1"><X /></IconButton></D.Close></div>
    {children}{footer && <div className="mt-5 flex flex-wrap justify-end gap-2">{footer}</div>}</D.Content></D.Portal></D.Root>;
}
/** Type to search a list, arrows and Enter to choose. */
export function Combo({ value, onChange, options, id, placeholder = "Choose", ...aria }: { value: string; onChange: (v: string) => void; options: string[]; id?: string; placeholder?: string; "aria-invalid"?: boolean; "aria-describedby"?: string }) {
  const [open, setOpen] = useState(false), [text, setText] = useState(""), [at, setAt] = useState(0), list = useId(), box = useRef<HTMLUListElement>(null);
  const flat = (s: string) => s.toLowerCase().replace(/\s/g, "");
  const found = options.filter((o) => flat(o).includes(flat(text)));
  useEffect(() => { box.current?.children[at]?.scrollIntoView({ block: "nearest" }); }, [at]);
  const choose = (v: string) => { onChange(v); setOpen(false); setText(""); };
  return <div className="relative">
    <input id={id} role="combobox" aria-expanded={open} aria-controls={list} aria-autocomplete="list" aria-activedescendant={open && found[at] ? `${list}-${at}` : undefined} autoComplete="off" {...aria} className={inputClass} placeholder={placeholder} value={open ? text : value}
      onFocus={() => { setOpen(true); setText(""); setAt(0); }} onBlur={() => setOpen(false)} onChange={(e) => { setText(e.target.value); setAt(0); setOpen(true); }}
      onKeyDown={(e) => {
        if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setAt(Math.min(at + 1, found.length - 1)); } else if (e.key === "ArrowUp") { e.preventDefault(); setAt(Math.max(at - 1, 0)); }
        else if (e.key === "Enter" && open && found[at]) { e.preventDefault(); choose(found[at]); } else if (e.key === "Escape") setOpen(false);
        else if (e.key === "Tab" && open && text && found[at]) choose(found[at]);
      }} />
    {open && <ul ref={box} id={list} role="listbox" className="absolute z-30 mt-1 max-h-60 w-full overflow-auto rounded-lg border bg-card py-1 shadow-lg">
      {found.map((o, i) => <li key={o} id={`${list}-${i}`} role="option" aria-selected={o === value} onMouseDown={(e) => { e.preventDefault(); choose(o); (document.activeElement as HTMLElement)?.blur(); }} onMouseEnter={() => setAt(i)} className={cn("cursor-pointer px-3 py-2", i === at && "bg-hover", o === value && "font-semibold")}>{o}</li>)}
      {!found.length && <li className="px-3 py-2 text-soft">No match. New names are added on the Lists page.</li>}
    </ul>}
  </div>;
}
