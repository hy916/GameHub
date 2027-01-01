import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

export const UI_THEME_CLASSIC = "classic";
export const UI_THEME_MINIMAL = "minimal";

const STORAGE_KEY = "gamehub_ui_theme_v1";

const UiThemeContext = createContext({
  theme: UI_THEME_MINIMAL,
  isClassic: false,
  setTheme: () => {},
  toggleTheme: () => {},
});

/**
 * Two app skins:
 *  - "classic": the original neon game-style UI (游戏风)
 *  - "minimal": the light Apple-style UI (极简风)
 * Persisted locally so the choice survives restarts.
 */
export function UiThemeProvider({ children }) {
  const [theme, setThemeState] = useState(UI_THEME_MINIMAL);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((value) => {
        if (!mounted) return;
        if (value === UI_THEME_CLASSIC || value === UI_THEME_MINIMAL) {
          setThemeState(value);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setReady(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const setTheme = useCallback((next) => {
    const value = next === UI_THEME_CLASSIC ? UI_THEME_CLASSIC : UI_THEME_MINIMAL;
    setThemeState(value);
    AsyncStorage.setItem(STORAGE_KEY, value).catch(() => {});
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next = prev === UI_THEME_CLASSIC ? UI_THEME_MINIMAL : UI_THEME_CLASSIC;
      AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({
      theme,
      isClassic: theme === UI_THEME_CLASSIC,
      setTheme,
      toggleTheme,
    }),
    [theme, setTheme, toggleTheme],
  );

  if (!ready) return null;
  return (
    <UiThemeContext.Provider value={value}>{children}</UiThemeContext.Provider>
  );
}

export function useUiTheme() {
  return useContext(UiThemeContext);
}
