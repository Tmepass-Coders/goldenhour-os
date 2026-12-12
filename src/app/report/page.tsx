'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Languages,
  MapPin,
  RefreshCw,
  Send,
  ShieldCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { REPORT_STRINGS } from '../../lib/i18nReport';
import { evaluateTriage } from '../../lib/triageEngine';
import { encodeSmsPayload } from '../../lib/smsPayload';
import { OfflineIncidentQueue } from '../../lib/offlineQueue';
import type {
  AirwayState,
  AvpuState,
  BleedingState,
  CrashMechanism,
  OfflineIncidentPayload,
  QueuedIncidentItem,
  ReportLanguage,
  TrafficRegime,
  TriageInput,
} from '../../types';

interface ScopedReceipt {
  reportCode: string;
  reporterToken: string;
  incidentCode: string;
  incidentStatus: 'triaged' | 'dispatched' | 'en_route' | 'handed_over';
  triageLevel: 'L1' | 'L2' | 'L3';
  mergedIntoExisting: boolean;
  triggeredEscalation: boolean;
  reportCount: number;
  locationLabel: string;
  smsPayload: string;
  createdAt: string;
  updatedAt: string;
}

const RECEIPT_STORAGE_KEY = 'goldenhour_public_receipt_v2';

const CORRIDOR_LANDMARKS = [
  { label: 'Avalahalli Main Rd / Yelahanka Link', lat: 13.1365, lng: 77.5646 },
  { label: 'NH-44 Kogilu Cross, Yelahanka', lat: 13.106, lng: 77.604 },
  { label: 'NH-44 Hebbal Flyover Approach', lat: 13.048, lng: 77.592 },
  { label: 'NH-48 Chikkabanavara / Hesarghatta Link', lat: 13.071, lng: 77.508 },
  { label: 'SH-9 Rural Stretch near Doddaballapur (Weak Signal)', lat: 13.262, lng: 77.542 },
];

export default function PublicReporterPage() {
  const [lang, setLang] = useState<ReportLanguage>('en');
  const t = REPORT_STRINGS[lang];

  const [avpu, setAvpu] = useState<AvpuState>('A');
  const [bleeding, setBleeding] = useState<BleedingState>('NONE');
  const [airway, setAirway] = useState<AirwayState>('CLEAR');
  const [mechanism, setMechanism] = useState<CrashMechanism>('TWO_WHEELER_MODERATE');
  const [trafficRegime, setTrafficRegime] = useState<TrafficRegime>('MODERATE');
  const [crashLat, setCrashLat] = useState(13.1365);
  const [crashLng, setCrashLng] = useState(77.5646);
  const [locationLabel, setLocationLabel] = useState(CORRIDOR_LANDMARKS[0].label);

  const [browserOffline, setBrowserOffline] = useState(false);
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const [pendingQueue, setPendingQueue] = useState<QueuedIncidentItem[]>([]);
  const [flushingQueue, setFlushingQueue] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const [activeReceipt, setActiveReceipt] = useState<ScopedReceipt | null>(null);
  const [refreshingReceipt, setRefreshingReceipt] = useState(false);

  const offlineQueue = useMemo(() => new OfflineIncidentQueue(), []);
  const isOfflineEffective = browserOffline || simulatedOffline;

  const triageInput: TriageInput = useMemo(
    () => ({ avpu, bleeding, airway, mechanism }),
    [avpu, bleeding, airway, mechanism]
  );

  // Deterministic preview computed 100% locally (works offline, zero LLM)
  const triagePreview = useMemo(() => evaluateTriage(triageInput), [triageInput]);

  const smsString = useMemo(
    () =>
      encodeSmsPayload({
        incidentCode: activeReceipt?.reportCode ?? 'PUB-ALERT',
        lat: crashLat,
        lng: crashLng,
        triageLevel: triagePreview.level,
        triageInput,
      }),
    [activeReceipt?.reportCode, crashLat, crashLng, triagePreview.level, triageInput]
  );

  const refreshQueueState = useCallback(() => {
    setPendingQueue(offlineQueue.getPending());
  }, [offlineQueue]);

  const saveReceiptLocally = useCallback((receipt: ScopedReceipt) => {
    setActiveReceipt(receipt);
    try {
      window.localStorage.setItem(RECEIPT_STORAGE_KEY, JSON.stringify(receipt));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const flushOfflineQueue = useCallback(async () => {
    if (isOfflineEffective) return;
    setFlushingQueue(true);
    try {
      await offlineQueue.flush(async (item) => {
        const res = await fetch('/api/public/reports', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            crashLat: item.crashLat,
            crashLng: item.crashLng,
            locationLabel: item.locationLabel,
            trafficRegime: item.trafficRegime,
            triageInput: item.triageInput,
            language: item.language ?? 'en',
            clientOfflineId: item.clientOfflineId,
            sourceMode: 'offline_sync',
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        if (data.receipt) {
          saveReceiptLocally(data.receipt as ScopedReceipt);
        }
      });
    } finally {
      refreshQueueState();
      setFlushingQueue(false);
    }
  }, [isOfflineEffective, offlineQueue, refreshQueueState, saveReceiptLocally]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    refreshQueueState();
    try {
      const saved = window.localStorage.getItem(RECEIPT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as ScopedReceipt;
        if (parsed?.reportCode && parsed?.reporterToken) {
          setActiveReceipt(parsed);
        }
      }
    } catch {
      // ignore malformed local storage
    }

    setBrowserOffline(!navigator.onLine);
    const onOffline = () => setBrowserOffline(true);
    const onOnline = () => {
      setBrowserOffline(false);
      flushOfflineQueue();
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [flushOfflineQueue, refreshQueueState]);

  function handleUseGps() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setFeedback({ type: 'err', text: t.gpsDenied });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCrashLat(Number(pos.coords.latitude.toFixed(4)));
        setCrashLng(Number(pos.coords.longitude.toFixed(4)));
        setLocationLabel(
          `GPS (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`
        );
        setFeedback({ type: 'ok', text: t.gpsSuccess });
      },
      () => {
        setFeedback({ type: 'err', text: t.gpsDenied });
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  }

  async function handleCopySms(textToCopy: string) {
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setFeedback({ type: 'err', text: 'Clipboard blocked. Select and copy the SMS code.' });
    }
  }

  async function handleRefreshReceipt() {
    if (!activeReceipt) return;
    setRefreshingReceipt(true);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/public/reports/${encodeURIComponent(activeReceipt.reportCode)}?token=${encodeURIComponent(activeReceipt.reporterToken)}`
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not refresh report status.');
      }
      if (data.receipt) {
        saveReceiptLocally({
          ...(data.receipt as Omit<ScopedReceipt, 'reporterToken'>),
          reporterToken: activeReceipt.reporterToken,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Status refresh failed.',
      });
    } finally {
      setRefreshingReceipt(false);
    }
  }

  async function handleSubmit() {
    setFeedback(null);

    const clientOfflineId =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `pub-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    const generatedSms = encodeSmsPayload({
      incidentCode: `OFF-${clientOfflineId.slice(0, 6).toUpperCase()}`,
      lat: crashLat,
      lng: crashLng,
      triageLevel: triagePreview.level,
      triageInput,
    });

    const offlinePayload: OfflineIncidentPayload = {
      clientOfflineId,
      createdAt: new Date().toISOString(),
      crashLat,
      crashLng,
      locationLabel: locationLabel.trim() || 'Highway Crash Location',
      trafficRegime,
      triageInput,
      smsPayload: generatedSms,
      language: lang,
    };

    if (isOfflineEffective) {
      offlineQueue.enqueue(offlinePayload);
      refreshQueueState();
      setFeedback({ type: 'ok', text: t.offlineBannerBody });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/public/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          crashLat: offlinePayload.crashLat,
          crashLng: offlinePayload.crashLng,
          locationLabel: offlinePayload.locationLabel,
          trafficRegime: offlinePayload.trafficRegime,
          triageInput: offlinePayload.triageInput,
          language: lang,
          clientOfflineId,
          sourceMode: 'public_report',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit crash report.');
      }
      if (data.receipt) {
        saveReceiptLocally(data.receipt as ScopedReceipt);
      }
    } catch (err) {
      // Automatic fallback to offline queue if network failed mid-submit
      if (err instanceof TypeError) {
        offlineQueue.enqueue(offlinePayload);
        refreshQueueState();
        setFeedback({ type: 'err', text: t.offlineBannerBody });
      } else {
        setFeedback({
          type: 'err',
          text: err instanceof Error ? err.message : 'Submission failed.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Compact Clinical Mobile-First Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-red-700 text-white">
              <Activity className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-slate-950">{t.appTitle}</h1>
              <p className="text-[11px] text-slate-600">{t.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* English / Kannada Toggle */}
            <div
              role="group"
              aria-label="Language Switcher"
              className="inline-flex items-center rounded-md border border-slate-300 bg-slate-100 p-0.5 text-xs font-bold"
            >
              <Languages className="mx-1.5 h-3.5 w-3.5 text-slate-600" />
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`rounded px-2 py-1 ${
                  lang === 'en' ? 'bg-slate-950 text-white' : 'text-slate-700'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang('kn')}
                className={`rounded px-2 py-1 ${
                  lang === 'kn' ? 'bg-slate-950 text-white' : 'text-slate-700'
                }`}
              >
                ಕನ್ನಡ
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                const next = !simulatedOffline;
                setSimulatedOffline(next);
                if (!next && !browserOffline) {
                  setTimeout(() => flushOfflineQueue(), 120);
                }
              }}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-[11px] font-bold ${
                isOfflineEffective
                  ? 'border-red-700 bg-red-50 text-red-900'
                  : 'border-emerald-700 bg-emerald-50 text-emerald-900'
              }`}
            >
              {isOfflineEffective ? (
                <WifiOff className="h-3.5 w-3.5" />
              ) : (
                <Wifi className="h-3.5 w-3.5" />
              )}
              {isOfflineEffective ? t.toggleOfflineSim : t.toggleOfflineOnline}
            </button>

            <Link
              href="/"
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> {t.homeLink}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-5 px-4 py-5">
        {/* Zero-PII Banner */}
        <div className="flex items-start gap-2.5 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-950">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <span className="font-mono text-[10px] font-bold uppercase tracking-wide">
              {t.privacyBadge}
            </span>
            <p className="mt-0.5">{t.privacyNote}</p>
          </div>
        </div>

        {/* Scoped Status Receipt (Shown after submit; private to this device's secret token) */}
        {activeReceipt && (
          <section className="rounded-lg border-2 border-emerald-700 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                <h2 className="text-base font-bold text-slate-950">{t.receiptTitle}</h2>
              </div>
              <button
                type="button"
                disabled={refreshingReceipt || isOfflineEffective}
                onClick={handleRefreshReceipt}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshingReceipt ? 'animate-spin' : ''}`} />
                {t.receiptRefreshBtn}
              </button>
            </div>

            <dl className="mt-3 grid gap-3 sm:grid-cols-3 text-xs">
              <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
                <dt className="text-slate-500">{t.receiptReportCode}</dt>
                <dd className="mt-0.5 font-mono text-sm font-bold text-slate-950">
                  {activeReceipt.reportCode}
                </dd>
              </div>
              <div className="rounded border border-slate-200 bg-slate-50 p-2.5 sm:col-span-2">
                <dt className="text-slate-500">{t.receiptStatus}</dt>
                <dd className="mt-0.5 font-bold text-emerald-900">
                  {t.statusLabels[activeReceipt.incidentStatus]}
                </dd>
              </div>
            </dl>

            {(activeReceipt.mergedIntoExisting || activeReceipt.triggeredEscalation) && (
              <div className="mt-3 space-y-1 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-950">
                {activeReceipt.mergedIntoExisting && (
                  <p>
                    • {t.receiptMergedNote} ({activeReceipt.reportCount} total scene reports)
                  </p>
                )}
                {activeReceipt.triggeredEscalation && <p>• {t.receiptEscalatedNote}</p>}
              </div>
            )}

            <p className="mt-3 text-[11px] text-slate-600">{t.receiptPrivacyNote}</p>

            {/* Scene Safety Guidance */}
            <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 p-3">
              <h3 className="text-xs font-bold uppercase text-slate-900">{t.safetyTitle}</h3>
              <ul className="mt-2 space-y-1 text-xs text-slate-700">
                {t.safetyTips.map((tip) => (
                  <li key={tip}>• {tip}</li>
                ))}
              </ul>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveReceipt(null);
                  try {
                    window.localStorage.removeItem(RECEIPT_STORAGE_KEY);
                  } catch {
                    // ignore
                  }
                }}
                className="rounded-md border border-slate-900 bg-white px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-slate-100"
              >
                {t.receiptNewReportBtn}
              </button>
            </div>
          </section>
        )}

        {/* Offline Banner */}
        {isOfflineEffective && (
          <div className="flex items-start gap-2.5 rounded-md border border-red-300 bg-red-50 p-3 text-xs text-red-900">
            <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-bold">{t.offlineBannerTitle}</p>
              <p className="mt-0.5">{t.offlineBannerBody}</p>
            </div>
          </div>
        )}

        {/* Plain-Language Triage Form (Mapped to Deterministic Triage Engine) */}
        <section className="space-y-5 rounded-lg border border-slate-300 bg-white p-4 sm:p-6">
          {/* 1. Consciousness (AVPU) */}
          <fieldset>
            <legend className="text-sm font-bold text-slate-950">{t.step1Title}</legend>
            <p className="mb-2.5 text-xs text-slate-600">{t.step1Hint}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {(['A', 'V', 'P', 'U'] as AvpuState[]).map((val) => {
                const opt = t.avpuOptions[val];
                const severe = val === 'P' || val === 'U';
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setAvpu(val)}
                    className={`rounded-md border p-3.5 text-left transition-colors ${
                      avpu === val
                        ? severe
                          ? 'border-red-900 bg-red-700 text-white'
                          : 'border-slate-950 bg-slate-950 text-white'
                        : 'border-slate-300 bg-white text-slate-950 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-sm font-bold">{opt.title}</div>
                    <div className="mt-0.5 text-xs opacity-85">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* 2. Bleeding */}
          <fieldset>
            <legend className="mb-2.5 text-sm font-bold text-slate-950">{t.step2Title}</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {(['NONE', 'CONTROLLED', 'SEVERE_UNCONTROLLED'] as BleedingState[]).map((val) => {
                const opt = t.bleedingOptions[val];
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setBleeding(val)}
                    className={`rounded-md border p-3.5 text-left transition-colors ${
                      bleeding === val
                        ? val === 'SEVERE_UNCONTROLLED'
                          ? 'border-red-900 bg-red-700 text-white'
                          : 'border-slate-950 bg-slate-950 text-white'
                        : 'border-slate-300 bg-white text-slate-950 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-bold sm:text-sm">{opt.title}</div>
                    <div className="mt-0.5 text-[11px] opacity-85">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* 3. Breathing / Airway */}
          <fieldset>
            <legend className="mb-2.5 text-sm font-bold text-slate-950">{t.step3Title}</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {(['CLEAR', 'COMPROMISED', 'OBSTRUCTED'] as AirwayState[]).map((val) => {
                const opt = t.airwayOptions[val];
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setAirway(val)}
                    className={`rounded-md border p-3.5 text-left transition-colors ${
                      airway === val
                        ? val !== 'CLEAR'
                          ? 'border-red-900 bg-red-700 text-white'
                          : 'border-slate-950 bg-slate-950 text-white'
                        : 'border-slate-300 bg-white text-slate-950 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-bold sm:text-sm">{opt.title}</div>
                    <div className="mt-0.5 text-[11px] opacity-85">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* 4. Mechanism */}
          <fieldset>
            <legend className="mb-2.5 text-sm font-bold text-slate-950">{t.step4Title}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  'LOW_SPEED_FALL',
                  'TWO_WHEELER_MODERATE',
                  'HIGH_SPEED_COLLISION',
                  'PEDESTRIAN_STRUCK',
                  'EJECTION_OR_ROLLOVER',
                ] as CrashMechanism[]
              ).map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setMechanism(val)}
                  className={`rounded-md border p-3 text-left text-xs font-bold transition-colors sm:text-sm ${
                    mechanism === val
                      ? 'border-slate-950 bg-slate-950 text-white'
                      : 'border-slate-300 bg-white text-slate-950 hover:bg-slate-50'
                  }`}
                >
                  {t.mechanismOptions[val]}
                </button>
              ))}
            </div>
          </fieldset>

          {/* 5. Crash Location & Traffic */}
          <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-slate-950">{t.step5Title}</span>
              <button
                type="button"
                onClick={handleUseGps}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 hover:bg-slate-100"
              >
                <MapPin className="h-3.5 w-3.5" /> {t.useGpsBtn}
              </button>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <select
                aria-label="Corridor Landmark"
                value={`${crashLat},${crashLng}`}
                onChange={(e) => {
                  const chosen = CORRIDOR_LANDMARKS.find(
                    (p) => `${p.lat},${p.lng}` === e.target.value
                  );
                  if (chosen) {
                    setCrashLat(chosen.lat);
                    setCrashLng(chosen.lng);
                    setLocationLabel(chosen.label);
                  }
                }}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-950"
              >
                {CORRIDOR_LANDMARKS.map((p) => (
                  <option key={p.label} value={`${p.lat},${p.lng}`}>
                    {p.label}
                  </option>
                ))}
              </select>

              <select
                aria-label={t.trafficLabel}
                value={trafficRegime}
                onChange={(e) => setTrafficRegime(e.target.value as TrafficRegime)}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-950"
              >
                {(['FREE_FLOW', 'MODERATE', 'PEAK_CONGESTION'] as TrafficRegime[]).map((tr) => (
                  <option key={tr} value={tr}>
                    {t.trafficLabel}: {t.trafficOptions[tr]}
                  </option>
                ))}
              </select>
            </div>

            <input
              type="text"
              value={locationLabel}
              onChange={(e) => setLocationLabel(e.target.value)}
              placeholder={t.locationPlaceholder}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-950"
            />
            <p className="font-mono text-[11px] text-slate-600">
              GPS: {crashLat.toFixed(4)}, {crashLng.toFixed(4)} • Urgency Preview:{' '}
              <strong>
                {triagePreview.level} (Score {triagePreview.score})
              </strong>
            </p>
          </div>

          {feedback && (
            <div
              className={`rounded-md border px-3 py-2 text-xs font-semibold ${
                feedback.type === 'ok'
                  ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                  : 'border-red-700 bg-red-50 text-red-950'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <button
            type="button"
            disabled={submitting}
            onClick={handleSubmit}
            className="flex w-full items-center justify-center gap-2 rounded-md bg-red-700 px-4 py-3.5 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            {submitting
              ? t.submittingBtn
              : isOfflineEffective
                ? t.submitOfflineBtn
                : t.submitOnlineBtn}
          </button>
        </section>

        {/* Copyable 2G SMS Backup String */}
        <section className="rounded-lg border border-slate-300 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-950">{t.smsTitle}</h3>
            <span className="font-mono text-[11px] text-slate-600">
              {smsString.length}/160 chars
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-600">{t.smsSubtitle}</p>
          <div className="mt-2.5 flex items-center gap-2">
            <code className="block flex-1 overflow-x-auto rounded border border-slate-300 bg-slate-100 p-2.5 font-mono text-xs text-slate-950">
              {smsString}
            </code>
            <button
              type="button"
              onClick={() => handleCopySms(smsString)}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-900 bg-white px-3 py-2.5 text-xs font-bold text-slate-950 hover:bg-slate-100"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-700" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? t.copiedBtn : t.copyBtn}
            </button>
          </div>
        </section>

        {/* Offline Queue */}
        <section className="rounded-lg border border-slate-300 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-950">
              {t.queueTitle} ({pendingQueue.length})
            </h3>
            <button
              type="button"
              disabled={flushingQueue || pendingQueue.length === 0 || isOfflineEffective}
              onClick={flushOfflineQueue}
              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${flushingQueue ? 'animate-spin' : ''}`} />
              {flushingQueue ? t.syncingBtn : t.syncNowBtn}
            </button>
          </div>

          {pendingQueue.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">{t.queueEmpty}</p>
          ) : (
            <ul className="mt-2.5 space-y-2">
              {pendingQueue.map((item) => (
                <li
                  key={item.payload.clientOfflineId}
                  className="rounded border border-amber-300 bg-amber-50 p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2 font-semibold text-slate-950">
                    <span>{item.payload.locationLabel}</span>
                    <button
                      type="button"
                      onClick={() => handleCopySms(item.payload.smsPayload)}
                      className="rounded border border-amber-700 bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-amber-950"
                    >
                      {t.copyBtn}
                    </button>
                  </div>
                  <code className="mt-1 block truncate font-mono text-[10px] text-slate-700">
                    {item.payload.smsPayload}
                  </code>
                  {item.lastError && (
                    <p className="mt-1 text-[11px] text-red-700">{item.lastError}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-[11px] text-amber-950">
          {t.prototypeDisclaimer}
        </p>
      </main>
    </div>
  );
}
