"use client";

import { useState } from "react";
import { MODE_COOKIE, MODES, SCHEME_COOKIE, SCHEMES, type ModeId, type SchemeId } from "@/lib/appearance";

// The Theme and Light or dark choices in Settings. A choice shows at once (the attribute on
// <html> changes) and is kept in a cookie, which the root layout reads on the next page load.
function keep(name: string, value: string | null) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = value === null ? `${name}=; Path=/; Max-Age=0; SameSite=Lax${secure}` : `${name}=${value}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
}

// Puts a choice on <html>, where the colours are read from; null takes it off again.
function show(name: "data-scheme" | "data-theme", value: string | null) {
  const root = window.document.documentElement;
  if (value === null) root.removeAttribute(name);
  else root.setAttribute(name, value);
}

export function Appearance({ scheme: firstScheme, mode: firstMode }: { scheme: SchemeId; mode: ModeId }) {
  const [scheme, setScheme] = useState(firstScheme);
  const [mode, setMode] = useState(firstMode);

  function chooseScheme(next: SchemeId) {
    setScheme(next);
    show("data-scheme", next);
    keep(SCHEME_COOKIE, next);
  }
  function chooseMode(next: ModeId) {
    setMode(next);
    show("data-theme", next === "device" ? null : next);
    keep(MODE_COOKIE, next === "device" ? null : next);
  }

  return (
    <section className="appearance" aria-labelledby="appearance-title">
      <h2 id="appearance-title">Appearance</h2>
      <fieldset className="look-field">
        <legend>Theme</legend>
        <div className="scheme-choices">
          {SCHEMES.map((option) => (
            <label key={option.id} className="scheme-choice">
              <input type="radio" name="scheme" value={option.id} checked={scheme === option.id} onChange={() => chooseScheme(option.id)} />
              <span className="swatch" data-scheme={option.id} aria-hidden="true">
                <span className="sw-rail" />
                <span className="sw-page">
                  <span className="sw-signal" />
                  <span className="sw-tile">
                    <span className="sw-accent" />
                  </span>
                </span>
              </span>
              <span className="scheme-name">{option.name}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="look-field">
        <legend>Light or dark</legend>
        <div className="mode-choices">
          {MODES.map((option) => (
            <label key={option.id} className="mode-choice">
              <input type="radio" name="mode" value={option.id} checked={mode === option.id} onChange={() => chooseMode(option.id)} />
              <span>{option.name}</span>
            </label>
          ))}
        </div>
        <p className="hint">Follow my device uses the light or dark setting of this phone or computer. Both choices are remembered on this device only.</p>
      </fieldset>
    </section>
  );
}
