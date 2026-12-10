// Convert a street address to coordinates using OpenStreetMap's free Nominatim
// service (no API key). Used when approving a submitted place so it can show a
// map pin. Returns null if it can't be geocoded — the business is still created,
// it just won't have a map location until coordinates are added.
export async function geocodeAddress(parts: {
  address?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
}): Promise<{ lat: number; lng: number } | null> {
  const q = [parts.address, parts.city, parts.state, parts.zip]
    .map((p) => (p || '').trim())
    .filter(Boolean)
    .join(', ');
  if (!q) return null;

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`,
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
    // ignore — caller handles null
  }
  return null;
}
