export type ThemePreference = "system" | "light" | "dark";
const THEME_STORAGE_KEY = "atomictask.theme";
const THEME_EVENT = "atomictask:theme-change";

export const applyThemePreference = (theme: ThemePreference) => {
  setRootThemeClass(theme);

  if (theme === "system") localStorage.removeItem(THEME_STORAGE_KEY);
  else localStorage.setItem(THEME_STORAGE_KEY, theme);

  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: theme }));
};

export const setRootThemeClass = (theme: ThemePreference) => {
  const root = document.documentElement;
  root.classList.remove("light", "dark");
  if (theme !== "system") root.classList.add(theme);
};

export const readThemePreference = (): ThemePreference => {
  const storedTheme = localStorage.getItem(THEME_STORAGE_KEY);
  return storedTheme === "light" || storedTheme === "dark"
    ? storedTheme
    : "system";
};

export const themePreferenceEvent = THEME_EVENT;
