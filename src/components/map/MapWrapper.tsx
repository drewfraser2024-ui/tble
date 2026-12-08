'use client';

import dynamic from 'next/dynamic';

const mapLoading = () => (
  <div className="w-full h-[500px] glass-card animate-pulse flex items-center justify-center">
    <p className="text-text-lo text-sm">Loading map...</p>
  </div>
);

const LeafletMap = dynamic(() => import('@/components/map/LeafletMap'), {
  ssr: false,
  loading: mapLoading,
});

const AppleMap = dynamic(() => import('@/components/map/AppleMap'), {
  ssr: false,
  loading: mapLoading,
});

interface MapBusiness {
  id: string;
  name: string;
  category: string;
  latitude: number;
  longitude: number;
  avg_overall_rating: number;
  address: string;
}

// Switch to Apple Maps once MapKit is configured (set
// NEXT_PUBLIC_MAPKIT_ENABLED=true in the environment). Until then we keep
// using the existing Leaflet map so the Map tab never breaks.
const USE_APPLE_MAPS = process.env.NEXT_PUBLIC_MAPKIT_ENABLED === 'true';

export default function MapWrapper({ businesses }: { businesses: MapBusiness[] }) {
  const MapComponent = USE_APPLE_MAPS ? AppleMap : LeafletMap;
  return <MapComponent businesses={businesses} />;
}
