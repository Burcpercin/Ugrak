// Testlerde uygulama kodunu (TypeScript) Node'un kendi tip ayıklamasıyla doğrudan çalıştırır.
// Expo/Metro'nun yaptığı gibi uzantısız içe aktarmaları (./errors → ./errors.ts) ve
// "@/..." kısayolunu (src/...) çözer. Ek paket gerekmez.
import { register } from 'node:module';

register(
  'data:text/javascript,' +
    encodeURIComponent(`
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
const SRC = ${JSON.stringify(new URL('../../src/', import.meta.url).href)};
export async function resolve(spec, ctx, next) {
  if (spec.startsWith('@/')) spec = SRC + spec.slice(2);
  const rel = spec.startsWith('.') || spec.startsWith('file:');
  if (rel && ctx.parentURL && !/\\.[cm]?[jt]sx?$/.test(spec)) {
    for (const ext of ['.ts', '.tsx', '/index.ts']) {
      const u = new URL(spec + ext, ctx.parentURL);
      if (existsSync(fileURLToPath(u))) return next(u.href, ctx);
    }
  }
  return next(spec, ctx);
}`),
);
