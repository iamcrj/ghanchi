import { createContext, useContext, useState } from "react";
import { format, percent } from "./analytics.js";

export const Privacy = createContext(false);
const mask = () => "••••";
export function useMoney() {
  const hidden = useContext(Privacy);
  return { hidden, format: hidden ? mask : format, percent: hidden ? mask : percent };
}

export function useSetting(key, fallback) {
  const name = "ghanchi:" + key;
  const [failed, setFailed] = useState(false);
  const [value, setValue] = useState(() => {
    try { return JSON.parse(localStorage.getItem(name)) ?? fallback; }
    catch { return fallback; }
  });
  function save(next) {
    setValue(next);
    try {
      localStorage.setItem(name, JSON.stringify(next));
      setFailed(false);
    } catch { setFailed(true); }
  }
  return [value, save, failed];
}
