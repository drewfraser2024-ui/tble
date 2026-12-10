// Find coordinates for a place by searching OpenStreetMap (a map search),
// trying several queries best-first: the raw address, a cleaned address, and
// finally the business name + city (a "search maps for this place" fallback).
// Used when approving a submitted place so it gets a map pin. Returns null only
// if every attempt fails — the business is still created, just without a pin.

async function searchOSM(query: string): Promise<{ lat: number; lng: number } | null> {
  try {
    // Restrict to the US so a loose name search can't match a same-named place
    // in another country (e.g. a "Chili's" in Mexico). Tble It is US-only.
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=us&q=${encodeURIComponent(query)}`,
      { headers: { 'User-Agent': 'TbleItApp/1.0 (business listing geocoder)' } }
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data) && data[0]?.lat && data[0]?.lon) {
      const lat = parseFloat(data[0].lat);
      const lng = parseFloat(data[0].lon);
      if (!isNaN(lat) && !isNaN(lng)) return { lat, lng };
    }
  } catch {
    // ignore and let the caller try the next candidate
  }
  return null;
}

export async function geocodeAddress(parts: {
  name?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
}): Promise<{ lat: number; lng: number } | null> {
  const clean = (s?: string | null) => (s || '').trim();
  const addr = clean(parts.address);
  const city = clean(parts.city);
  const state = clean(parts.state);
  const zip = clean(parts.zip);
  const name = clean(parts.name);

  // Build candidate searches, best-first, skipping blanks and duplicates.
  const candidates: string[] = [];
  const add = (q: string) => {
    const t = q.trim().replace(/\s*,\s*/g, ', ').replace(/,\s*,/g, ',').trim();
    if (t && t.length > 3 && !candidates.includes(t)) candidates.push(t);
  };

  if (addr) add(addr); // raw submitted address (often already complete)
  add([addr, city, state, zip].filter(Boolean).join(', ')); // composed address
  const cityState = [city, state].filter(Boolean).join(', ');
  if (name && cityState) add(`${name}, ${cityState}`); // find the place by name + city/state
  if (name && city) add(`${name}, ${city}`);
  if (name && zip) add(`${name}, ${zip}`);

  for (const q of candidates) {
    const hit = await searchOSM(q);
    if (hit) return hit;
  }
  return null;
}
