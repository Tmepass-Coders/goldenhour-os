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

function makePinIcon(bgHex: string, label: string, size = 28) {
  return L.divIcon({
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bgHex};color:#ffffff;border:2px solid #ffffff;box-shadow:0 1px 4px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:11px;font-family:ui-monospace,monospace;">${label}</div>`,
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

    // Crash pin
    L.marker([crashLat, crashLng], {
      icon: makePinIcon('#b91c1c', '!', 32),
      zIndexOffset: 1000,
    })
      .bindPopup(
        `<strong>Crash Site</strong><br/>${locationLabel}<br/>${crashLat.toFixed(4)}, ${crashLng.toFixed(4)}`
      )
      .addTo(group);

    // Line to nearest (baseline) if different from recommended
    if (nearest.hospital.code !== recommended.hospital.code) {
      L.polyline(
        [
          [crashLat, crashLng],
          [nearest.hospital.lat, nearest.hospital.lng],
        ],
        {
          color: '#dc2626',
          weight: 3,
          dashArray: '6, 8',
          opacity: 0.85,
        }
      ).addTo(group);
    }

    // Line to recommended hospital
    L.polyline(
      [
        [crashLat, crashLng],
        [recommended.hospital.lat, recommended.hospital.lng],
      ],
      {
        color: '#047857',
        weight: 4,
        opacity: 0.95,
      }
    ).addTo(group);

    // Hospital markers
    for (const item of allRanked) {
      const isRec = item.hospital.code === recommended.hospital.code;
      const isNearWrong =
        item.hospital.code === nearest.hospital.code && !isRec && !item.capabilityMatch;

      let bg = '#475569';
      let tag = `L${item.hospital.sim_trauma_level}`;
      let size = 24;

      if (isRec) {
        bg = '#047857';
        tag = 'REC';
        size = 34;
      } else if (isNearWrong) {
        bg = '#b45309';
        tag = 'NR';
        size = 30;
      } else if (item.isOverloaded) {
        bg = '#991b1b';
        tag = 'FULL';
        size = 28;
      }

      if (isRec || item.hospital.code === nearest.hospital.code) {
        boundsPoints.push([item.hospital.lat, item.hospital.lng]);
      }

      L.marker([item.hospital.lat, item.hospital.lng], {
        icon: makePinIcon(bg, tag, size),
        zIndexOffset: isRec ? 900 : isNearWrong ? 800 : 100,
      })
        .bindPopup(
          `<div style="font-size:12px;line-height:1.4">
            <strong>${item.hospital.name}</strong><br/>
            <span>SIMULATED: L${item.hospital.sim_trauma_level} | ${item.hospital.sim_pm_rahat_status} | ER ${item.hospital.sim_er_load_pct}%</span><br/>
            <span>Road: ${item.distanceKm} km | Travel: ${item.travelEtaMin} min | <strong>ETDC: ${item.etdcMin} min</strong></span>
          </div>`
        )
        .addTo(group);
    }

    const bounds = L.latLngBounds(boundsPoints);
    map.fitBounds(bounds.pad(0.28), { maxZoom: 13 });
  }, [crashLat, crashLng, locationLabel, nearest, recommended, allRanked]);

  return (
    <div className="overflow-hidden rounded-lg border border-slate-300 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
        <span className="font-semibold text-slate-900">
          Bengaluru North/NW Corridor Map (OpenStreetMap)
        </span>
        <div className="flex flex-wrap items-center gap-3 text-[11px]">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-red-700" /> Crash
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-700" /> Recommended (Solid)
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-700" /> Nearest Baseline (Dashed)
          </span>
        </div>
      </div>
      <div ref={containerRef} className="h-72 w-full sm:h-80" />
    </div>
  );
}
