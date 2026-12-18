'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { HospitalRouteEvaluation } from '../types';

interface CorridorMapProps {
  crashLat: number;
  crashLng: number;
  locationLabel: string;
  nearest: HospitalRouteEvaluation;
  recommended: HospitalRouteEvaluation;
  allRanked: HospitalRouteEvaluation[];
}

function shortenHospitalName(name: string): string {
  return name
    .replace(/\bMulti\s+Speciality\b/gi, '')
    .replace(/\bSuper\s+Speciality\b/gi, '')
    .replace(/\bHospital\b/gi, '')
    .replace(/\bMemorial\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function makePinIcon(bgHex: string, label: string, size = 28) {
  return L.divIcon({
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bgHex};color:#ffffff;border:2.5px solid #ffffff;box-shadow:0 2px 6px rgba(15,23,42,0.35);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:10px;font-family:ui-monospace,monospace;">${label}</div>`,
  });
}

export default function CorridorMap({
  crashLat,
  crashLng,
  locationLabel,
  nearest,
  recommended,
  allRanked,
}: CorridorMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [crashLat, crashLng],
      zoom: 12,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    const boundsPoints: L.LatLngExpression[] = [[crashLat, crashLng]];

    const crashPopup = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = 'Crash Site';
    crashPopup.append(
      title, document.createElement('br'), locationLabel, document.createElement('br'),
      `${crashLat.toFixed(4)}, ${crashLng.toFixed(4)}`,
    );

    // Crash pin with permanent readable label
    L.marker([crashLat, crashLng], {
      icon: makePinIcon('#b91c1c', 'SOS', 34),
      zIndexOffset: 1100,
    })
      .bindTooltip('Crash Scene', {
        permanent: true,
        direction: 'top',
        offset: [0, -18],
        className: 'gh-map-label',
      })
      .bindPopup(crashPopup)
      .addTo(group);

    // Nearest baseline dashed crimson route (when different from recommended)
    if (nearest.hospital.code !== recommended.hospital.code) {
      L.polyline(
        [
          [crashLat, crashLng],
          [nearest.hospital.lat, nearest.hospital.lng],
        ],
        {
          color: '#dc2626',
          weight: 3.5,
          dashArray: '7, 8',
          opacity: 0.85,
        }
      ).addTo(group);
    }

    // Recommended definitive-care solid emerald route
    L.polyline(
      [
        [crashLat, crashLng],
        [recommended.hospital.lat, recommended.hospital.lng],
      ],
      {
        color: '#047857',
        weight: 5,
        opacity: 0.95,
      }
    ).addTo(group);

    // Hospital markers
    for (const item of allRanked) {
      const isRec = item.hospital.code === recommended.hospital.code;
      const isNearBypassed =
        item.hospital.code === nearest.hospital.code && !isRec;

      let bg = '#64748b';
      let tag = `L${item.effectiveTraumaLevel}`;
      let size = 24;

      if (isRec) {
        bg = '#047857';
        tag = 'REC';
        size = 34;
      } else if (isNearBypassed) {
        bg = '#dc2626';
        tag = 'NR';
        size = 30;
      } else if (item.isOverloaded) {
        bg = '#991b1b';
        tag = 'FULL';
        size = 26;
      }

      if (isRec || isNearBypassed) {
        boundsPoints.push([item.hospital.lat, item.hospital.lng]);
      }

      const marker = L.marker([item.hospital.lat, item.hospital.lng], {
        icon: makePinIcon(bg, tag, size),
        zIndexOffset: isRec ? 1000 : isNearBypassed ? 900 : 100,
      }).bindPopup(
        `<div style="font-size:12px;line-height:1.45">
          <strong>${item.hospital.name}</strong><br/>
          <span>SIMULATED: L${item.effectiveTraumaLevel} | ${item.hospital.sim_pm_rahat_status} | ER ${item.hospital.sim_er_load_pct}%</span><br/>
          <span>Road: ${item.distanceKm} km | Travel: ${item.travelEtaMin}m | <strong>ETDC: ${item.etdcMin}m</strong></span>
        </div>`
      );

      if (isRec) {
        marker.bindTooltip(`REC: ${shortenHospitalName(item.hospital.name)} (${item.etdcMin}m)`, {
          permanent: true,
          direction: 'bottom',
          offset: [0, 18],
          className: 'gh-map-label',
        });
      } else if (isNearBypassed) {
        marker.bindTooltip(`NEAR: ${shortenHospitalName(item.hospital.name)} (${item.etdcMin}m)`, {
          permanent: true,
          direction: 'left',
          offset: [-14, 0],
          className: 'gh-map-label',
        });
      }

      marker.addTo(group);
    }

    const bounds = L.latLngBounds(boundsPoints);
    map.fitBounds(bounds.pad(0.28), { maxZoom: 13 });
  }, [crashLat, crashLng, locationLabel, nearest, recommended, allRanked]);

  return (
    <div className="gh-panel isolate overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-white px-4 py-2.5 text-xs">
        <span className="text-sm font-bold text-slate-900">
          Corridor map
        </span>
        <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-700" /> Crash
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-1 w-4 rounded bg-emerald-700" /> Recommended route
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-red-600" />{' '}
            Nearest baseline
          </span>
        </div>
      </div>
      <div ref={containerRef} className="h-[360px] w-full lg:h-[410px]" />
    </div>
  );
}
