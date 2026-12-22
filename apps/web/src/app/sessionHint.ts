/** Çerezler httpOnly; giriş sayfasında gereksiz /me (401) isteğini önlemek için yalnızca bir ipucu. */
const KEY = 'sofra.session';
export const hasSessionHint = () => localStorage.getItem(KEY) === '1';
export const setSessionHint = (on: boolean) => (on ? localStorage.setItem(KEY, '1') : localStorage.removeItem(KEY));
