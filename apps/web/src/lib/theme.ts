import { useSyncExternalStore } from 'react';

export type ThemeChoice = 'light' | 'dark' | 'system';
const KEY = 'sofra.theme';
const media = window.matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<() => void>();

export const getTheme = (): ThemeChoice => {
  const v = localStorage.getItem(KEY);
  return v === 'light' || v === 'dark' || v === 'system' ? v : 'dark';
};
export const isDark = () => getTheme() === 'dark' || (getTheme() === 'system' && media.matches);

function apply() {
  document.documentElement.classList.toggle('dark', isDark());
  listeners.forEach((fn) => fn());
}
export function setTheme(choice: ThemeChoice): void {
  localStorage.setItem(KEY, choice);
  apply();
}
export function initTheme(): void {
  media.addEventListener('change', apply);
  apply();
}
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
export const useTheme = () => useSyncExternalStore(subscribe, getTheme);
export const useIsDark = () => useSyncExternalStore(subscribe, isDark);
