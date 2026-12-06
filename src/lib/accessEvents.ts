// Sunucu bir işlemi yetki/yasak yüzünden reddettiğinde haber verir.
// Oturum katmanı (auth.tsx) dinler ve profili yeniden okur: uygulama açıkken
// kişi askıya alınmış ya da yasaklanmışsa ekranlar hemen buna göre değişir.
type Listener = () => void;
const listeners = new Set<Listener>();

export function onAccessMayHaveChanged(fn: Listener) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function accessMayHaveChanged() {
  for (const fn of listeners) fn();
}
