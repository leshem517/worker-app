"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/icon";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";
import { searchCities, type City } from "@/lib/city-search";

type Props = {
  lang: Locale;
  t: Dictionary["cities"];
  label: string; // what is being chosen, for example "City where you live"
  value: string;
  valueLabel: string; // the name of the starting value
  onChange?: (id: string) => void;
  name?: string; // for plain forms: sends the choice under this name
  empty: string; // the "nothing chosen" option
  className: string;
};

/** Choose any place in Israel: a button that opens a list with a search box. */
export function CityPicker({ lang, t, label, value, valueLabel, onChange, name, empty, className }: Props) {
  const [chosen, setChosen] = useState({ id: value, label: valueLabel });
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [cities, setCities] = useState<City[] | null>(null);
  const [failed, setFailed] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  // The full list is big, so it is only downloaded when someone opens it.
  async function show() {
    setQuery("");
    setOpen(true);
    if (cities) return;
    setFailed(false);
    try {
      const { allCities } = await import("@/lib/places");
      setCities(allCities(lang));
    } catch (err) {
      console.error("city list failed:", err);
      setFailed(true);
    }
  }

  function close() {
    setOpen(false);
    button.current?.focus();
  }

  function choose(id: string, text: string) {
    setChosen({ id, label: text });
    onChange?.(id);
    close();
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = before;
    };
  }, [open]);

  const searching = query.trim() !== "";
  const found = useMemo(() => (cities && searching ? searchCities(cities, query) : []), [cities, searching, query]);

  const row = (id: string, text: string, key: string) => (
    <li key={key}>
      <button
        type="button"
        onClick={() => choose(id, id ? text : "")}
        aria-pressed={chosen.id === id}
        className={`flex min-h-12 w-full items-center justify-between gap-2 rounded-2xl px-4 py-2 text-start ${
          chosen.id === id ? "bg-surface font-semibold text-brand" : ""
        }`}
      >
        <span className="min-w-0">{text}</span>
        {chosen.id === id && <Icon name="check" />}
      </button>
    </li>
  );
  const heading = (text: string) => <h3 className="px-4 pt-3 pb-1 text-sm font-semibold text-muted">{text}</h3>;

  return (
    <>
      {name && <input type="hidden" name={name} value={chosen.id} />}
      <button
        ref={button}
        type="button"
        onClick={show}
        aria-haspopup="dialog"
        aria-label={`${label}: ${chosen.label || empty}`}
        className={`${className} flex min-w-0 items-center justify-between gap-2 text-start`}
      >
        <span className="truncate">{chosen.label || empty}</span>
        <Icon name="down" className="text-muted" />
      </button>

      {open &&
        createPortal(
          <div role="dialog" aria-modal="true" aria-label={label} className="fixed inset-0 z-50 flex justify-center bg-background">
            <div className="flex h-dvh w-full max-w-md flex-col">
              <div className="flex shrink-0 items-center justify-between gap-2 px-5 pt-[max(1rem,env(safe-area-inset-top))]">
                <h2 className="text-xl font-bold">{label}</h2>
                <button type="button" autoFocus onClick={close} aria-label={t.close} className="flex size-11 items-center justify-center rounded-full text-xl">
                  <Icon name="close" />
                </button>
              </div>
              <div className="shrink-0 px-5 py-2">
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    // The dialog may sit inside a form: Enter must not send it.
                    if (e.key === "Enter") e.preventDefault();
                  }}
                  placeholder={t.search}
                  aria-label={t.search}
                  autoComplete="off"
                  dir="auto"
                  className="min-h-12 w-full rounded-2xl border border-line bg-background px-4 outline-none focus:border-brand"
                />
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
                {failed ? (
                  <p role="alert" className="px-4 py-10 text-center text-muted">{t.loadError}</p>
                ) : !cities ? (
                  <p className="py-10 text-center text-2xl text-muted"><Icon name="loading" className="animate-spin" /></p>
                ) : searching ? (
                  found.length ? (
                    <ul>{found.map((c) => row(c.id, c.label, c.id))}</ul>
                  ) : (
                    <p role="status" className="px-4 py-10 text-center text-muted">{t.none}</p>
                  )
                ) : (
                  <>
                    <ul>{row("", empty, "none")}</ul>
                    {heading(t.common)}
                    <ul>{cities.filter((c) => c.common).map((c) => row(c.id, c.label, c.id))}</ul>
                    {heading(t.all)}
                    <ul>{cities.map((c) => row(c.id, c.label, c.id))}</ul>
                  </>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
