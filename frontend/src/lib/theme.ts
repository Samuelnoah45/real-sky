import { ref } from 'vue';

// Light or dark, chosen by the person and remembered; the system setting is the default.
const KEY = 'real-sky.theme';
const stored = localStorage.getItem(KEY);
export const dark = ref(stored ? stored === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches);

const apply = () => document.documentElement.classList.toggle('dark', dark.value);
apply();

export function toggleTheme() {
  dark.value = !dark.value;
  localStorage.setItem(KEY, dark.value ? 'dark' : 'light');
  apply();
}
