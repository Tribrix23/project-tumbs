export interface PsgcItem {
  code: string;
  name: string;
}

let cachedProvinces: PsgcItem[] | null = null;
const cachedCitiesByProvince = new Map<string, PsgcItem[]>();
const cachedBarangaysByCity = new Map<string, string[]>();

export async function fetchPsgcCities(provinceName: string): Promise<PsgcItem[]> {
  const key = provinceName.trim().toLowerCase();
  if (!key) return [];
  const cached = cachedCitiesByProvince.get(key);
  if (cached) return cached;

  try {
    if (key.includes("metro manila") || key.includes("ncr")) {
      const res = await fetch(
        "https://psgc.gitlab.io/api/regions/130000000/cities-municipalities/"
      );
      if (res.ok) {
        const list = ((await res.json()) as PsgcItem[]).sort((a, b) =>
          a.name.localeCompare(b.name)
        );
        cachedCitiesByProvince.set(key, list);
        return list;
      }
    }

    if (!cachedProvinces) {
      const pRes = await fetch("https://psgc.gitlab.io/api/provinces/");
      if (pRes.ok) {
        cachedProvinces = (await pRes.json()) as PsgcItem[];
      }
    }

    const match = cachedProvinces?.find((p) => p.name.toLowerCase() === key);
    if (match) {
      const cRes = await fetch(
        `https://psgc.gitlab.io/api/provinces/${match.code}/cities-municipalities/`
      );
      if (cRes.ok) {
        const list = ((await cRes.json()) as PsgcItem[]).sort((a, b) =>
          a.name.localeCompare(b.name)
        );
        cachedCitiesByProvince.set(key, list);
        return list;
      }
    }
  } catch {
    // Allow manual entry if offline
  }
  return [];
}

export async function fetchPsgcBarangays(
  provinceName: string,
  cityName: string
): Promise<string[]> {
  const pKey = provinceName.trim().toLowerCase();
  const cKey = cityName.trim().toLowerCase();
  if (!pKey || !cKey) return [];

  const cacheKey = `${pKey}|${cKey}`;
  const cached = cachedBarangaysByCity.get(cacheKey);
  if (cached) return cached;

  try {
    const cities = await fetchPsgcCities(provinceName);
    const cityMatch = cities.find((c) => c.name.toLowerCase() === cKey);
    if (cityMatch) {
      const res = await fetch(
        `https://psgc.gitlab.io/api/cities-municipalities/${cityMatch.code}/barangays/`
      );
      if (res.ok) {
        const list = (await res.json()) as PsgcItem[];
        const names = list.map((b) => b.name).sort((a, b) => a.localeCompare(b));
        cachedBarangaysByCity.set(cacheKey, names);
        return names;
      }
    }
  } catch {
    // Allow manual entry if offline
  }
  return [];
}
