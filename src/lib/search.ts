// Arama için metni sadeleştirir: Türkçe küçük harf + Türkçe karakterler düz harfe.
// Öğrenciler çoğu zaman Türkçe klavyesiz yazar: "cay" → "Tepe Çay Ocağı", "kadikoy" → "Kadıköy".
const FOLD: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };

export function searchKey(text: string | null | undefined): string {
  return (text ?? '')
    .toLocaleLowerCase('tr')
    .replace(/[çğıöşüâîû]/g, (c) => FOLD[c])
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // kalan aksanlar (é → e) ve "i̇" gibi birleşik noktalar
    .replace(/\s+/g, ' ')
    .trim();
}

/** Aranan ifade metinlerden birinde geçiyor mu? Boş arama her şeyi eşler. */
export function matchesSearch(query: string, ...fields: (string | null | undefined)[]): boolean {
  const q = searchKey(query);
  return !q || fields.some((f) => searchKey(f).includes(q));
}
