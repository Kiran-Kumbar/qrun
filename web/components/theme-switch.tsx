"use client";
// theme-switch.tsx: Light / Dark / Auto. Saved in the browser (localStorage).
// "Auto" removes the attribute, so the CSS follows the computer's own setting.
import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";

type Theme = "light" | "dark" | "auto";
const OPTIONS: { id: Theme; label: string; Icon: typeof Sun }[] = [
  { id: "light", label: "Light", Icon: Sun },
  { id: "dark", label: "Dark", Icon: Moon },
  { id: "auto", label: "Auto (follow system)", Icon: Monitor },
];

export function ThemeSwitch() {
  const [theme, setTheme] = useState<Theme>("auto");

  useEffect(() => {
    const saved = localStorage.getItem("qrun:theme");
    if (saved === "light" || saved === "dark") setTheme(saved);
  }, []);

  const choose = (t: Theme) => {
    setTheme(t);
    const root = document.documentElement;
    if (t === "auto") {
      delete root.dataset.theme;
      localStorage.removeItem("qrun:theme");
    } else {
      root.dataset.theme = t;
      localStorage.setItem("qrun:theme", t);
    }
  };

  return (
    <div className="seg theme-seg" role="group" aria-label="Theme">
      {OPTIONS.map(({ id, label, Icon }) => (
        <button key={id} aria-pressed={theme === id} onClick={() => choose(id)} title={label} aria-label={label}>
          <Icon size={14} className="theme-ic" />
        </button>
      ))}
    </div>
  );
}
