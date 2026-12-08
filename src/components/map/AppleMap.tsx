'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';

interface MapBusiness {
  id: string;
  name: string;
  category: string;
  latitude: number;
  longitude: number;
  avg_overall_rating: number;
  address: string;
}

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mapkit?: any;
  }
}

const MAPKIT_SRC = 'https://cdn.apple-mapkit.com/mk/5.x.x/mapkit.js';

// Load the MapKit JS script once and resolve when window.mapkit is ready.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function loadMapKit(): Promise<any> {
  return new Promise((resolve, reject) => {
    if (window.mapkit?.Map) return resolve(window.mapkit);

    const existing = document.getElementById('apple-mapkit-js') as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', () => resolve(window.mapkit));
      existing.addEventListener('error', () => reject(new Error('MapKit JS failed to load')));
      if (window.mapkit?.Map) resolve(window.mapkit);
      return;
    }

    const script = document.createElement('script');
    script.id = 'apple-mapkit-js';
    script.src = MAPKIT_SRC;
    script.crossOrigin = 'anonymous';
    script.async = true;
    script.addEventListener('load', () => resolve(window.mapkit));
    script.addEventListener('error', () => reject(new Error('MapKit JS failed to load')));
    document.head.appendChild(script);
  });
}

export default function AppleMap({ businesses }: { businesses: MapBusiness[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let map: any;

    loadMapKit()
      .then((mapkit) => {
        if (cancelled || !containerRef.current) return;

        // mapkit.init can only be called once per page load.
        if (!mapkit.__tbleInitialized) {
          mapkit.init({
            authorizationCallback: (done: (token: string) => void) => {
              fetch('/api/mapkit-token')
                .then((r) => r.text())
                .then((token) => done(token))
                .catch((e) => console.error('MapKit token fetch failed:', e));
            },
          });
          mapkit.__tbleInitialized = true;
        }

        map = new mapkit.Map(containerRef.current, {
          colorScheme: mapkit.Map.ColorSchemes.Dark,
          showsCompass: mapkit.FeatureVisibility.Hidden,
          showsScale: mapkit.FeatureVisibility.Hidden,
        });

        const valid = businesses.filter(
          (b) => typeof b.latitude === 'number' && typeof b.longitude === 'number'
        );

        const annotations = valid.map((b) => {
          const coord = new mapkit.Coordinate(b.latitude, b.longitude);
          const annotation = new mapkit.MarkerAnnotation(coord, {
            title: b.name,
            subtitle: b.address,
            color: '#2DD4BF',
          });
          annotation.addEventListener('select', () => {
            router.push(`/${b.category}/${b.id}`);
          });
          return annotation;
        });

        if (annotations.length > 0) {
          map.showItems(annotations);
        } else {
          map.region = new mapkit.CoordinateRegion(
            new mapkit.Coordinate(40.7128, -74.006),
            new mapkit.CoordinateSpan(0.5, 0.5)
          );
        }

        // Center on the user's location if they allow it.
        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              if (!cancelled && map) {
                map.setCenterAnimated(
                  new mapkit.Coordinate(pos.coords.latitude, pos.coords.longitude)
                );
              }
            },
            () => {}
          );
        }
      })
      .catch((e) => console.error('Apple Map init failed:', e));

    return () => {
      cancelled = true;
      if (map?.destroy) map.destroy();
    };
  }, [businesses, router]);

  return (
    <div className="rounded-2xl overflow-hidden border border-[var(--hairline)]">
      <div
        ref={containerRef}
        className="w-full"
        style={{ minHeight: '500px', height: '500px' }}
      />
    </div>
  );
}
