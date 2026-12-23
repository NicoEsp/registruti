import { useSyncExternalStore } from "react";

/**
 * Navegador in-app de Instagram o Facebook. Google suele bloquear OAuth
 * adentro de esos webviews (`disallowed_useragent`).
 */
export function isMetaInAppBrowser(userAgent: string): boolean {
  return /Instagram|FBAN|FBAV/.test(userAgent);
}

// El user agent no cambia durante la visita: no hay nada a lo que suscribirse.
const subscribe = () => () => {};

/**
 * El server y la hidratación siempre ven `false`, así el HTML coincide. React
 * aplica el valor real apenas termina de hidratar.
 */
export function useMetaInAppBrowser(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => isMetaInAppBrowser(navigator.userAgent),
    () => false,
  );
}
