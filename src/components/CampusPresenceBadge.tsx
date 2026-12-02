import React, { useState } from 'react';
import { MapPin, ShieldCheck, Check, AlertCircle, Navigation } from 'lucide-react';
import { useCollege } from '@/contexts/CollegeContext';

type PresenceStatus = 'unchecked' | 'verified' | 'outside' | 'unavailable';

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export const CampusPresenceBadge: React.FC = () => {
  const { settings } = useCollege();
  const [status, setStatus] = useState<PresenceStatus>('unchecked');
  const [distanceMeters, setDistanceMeters] = useState<number | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  const campusLat = settings?.campusLatitude ?? 17.6868;
  const campusLon = settings?.campusLongitude ?? 83.2185;
  const campusRadius = settings?.campusRadiusMeters ?? 1500;
  const collegeCode = settings?.collegeCode || 'GIITS';

  const handleVerifyLocation = () => {
    if (!('geolocation' in navigator)) {
      setStatus('unavailable');
      return;
    }

    setIsChecking(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const dist = haversineMeters(pos.coords.latitude, pos.coords.longitude, campusLat, campusLon);
        setDistanceMeters(dist);
        setStatus(dist <= campusRadius ? 'verified' : 'outside');
        setIsChecking(false);
      },
      () => {
        setDistanceMeters(null);
        setStatus('unavailable');
        setIsChecking(false);
      },
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 60000 }
    );
  };

  const badgeConfig: Record<PresenceStatus, { style: string; label: string }> = {
    verified: {
      style: 'bg-emerald-950/60 text-emerald-400 border-emerald-800',
      label: `${collegeCode} Campus Verified`,
    },
    outside: {
      style: 'bg-rose-950/60 text-rose-400 border-rose-800',
      label: 'Off-Campus Location',
    },
    unavailable: {
      style: 'bg-amber-950/60 text-amber-400 border-amber-800',
      label: 'Location Unverified',
    },
    unchecked: {
      style: 'bg-slate-800/90 text-slate-300 border-slate-700 hover:bg-slate-700',
      label: 'Verify Campus GPS',
    },
  };

  const current = badgeConfig[status];

  return (
    <div className="relative">
      <button
        onClick={() => {
          setShowDetails((prev) => !prev);
          if (status === 'unchecked' && !isChecking) {
            handleVerifyLocation();
          }
        }}
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition cursor-pointer ${current.style}`}
        title="Institutional Campus Geofence Status"
      >
        <MapPin className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">{current.label}</span>
      </button>

      {showDetails && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setShowDetails(false)} />
          <div className="absolute right-0 mt-2 w-72 bg-white text-slate-800 rounded-2xl shadow-2xl border border-slate-200 p-4 z-50 text-xs animate-in fade-in">
            <div className="flex items-center gap-2 pb-2.5 border-b border-slate-100">
              <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <span className="font-bold text-slate-900">Campus Presence Check</span>
            </div>

            <div className="py-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Premises:</span>
                <strong className="text-slate-900">{collegeCode} Main Campus</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Geofence Radius:</span>
                <span className="text-slate-700 font-mono">{campusRadius} m</span>
              </div>
              {distanceMeters !== null && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Measured Distance:</span>
                  <span className="text-slate-700 font-mono">
                    {distanceMeters >= 1000
                      ? `${(distanceMeters / 1000).toFixed(2)} km`
                      : `${distanceMeters} m`}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Status:</span>
                {status === 'verified' ? (
                  <span className="text-emerald-700 font-bold flex items-center gap-1 bg-emerald-50 px-2 py-0.5 rounded-full">
                    <Check className="w-3.5 h-3.5" /> Within Campus
                  </span>
                ) : status === 'outside' ? (
                  <span className="text-rose-700 font-bold flex items-center gap-1 bg-rose-50 px-2 py-0.5 rounded-full">
                    <AlertCircle className="w-3.5 h-3.5" /> Outside Geofence
                  </span>
                ) : status === 'unavailable' ? (
                  <span className="text-amber-700 font-bold flex items-center gap-1 bg-amber-50 px-2 py-0.5 rounded-full">
                    <AlertCircle className="w-3.5 h-3.5" /> GPS Unavailable
                  </span>
                ) : (
                  <span className="text-slate-600 font-semibold flex items-center gap-1 bg-slate-100 px-2 py-0.5 rounded-full">
                    <Navigation className="w-3 h-3" /> Not Checked
                  </span>
                )}
              </div>
            </div>

            <button
              onClick={handleVerifyLocation}
              disabled={isChecking}
              className="w-full mt-1 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition shadow-xs disabled:opacity-60 cursor-pointer"
            >
              {isChecking ? 'Verifying GPS Coordinates...' : 'Check Campus Location'}
            </button>
          </div>
        </>
      )}
    </div>
  );
};
