'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Languages,
  MapPin,
  Moon,
  RefreshCw,
  Send,
  ShieldCheck,
  Sun,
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
const TOTAL_STEPS = 5;

const CORRIDOR_LANDMARKS = [
  { label: 'Avalahalli Main Rd / Yelahanka Link', lat: 13.1365, lng: 77.5646 },
  { label: 'NH-44 Kogilu Cross, Yelahanka', lat: 13.106, lng: 77.604 },
  { label: 'NH-44 Hebbal Flyover Approach', lat: 13.048, lng: 77.592 },
  { label: 'NH-48 Chikkabanavara / Hesarghatta Link', lat: 13.071, lng: 77.508 },
  { label: 'SH-9 Rural Stretch near Doddaballapur (Weak Signal)', lat: 13.262, lng: 77.542 },
];

const WIZARD_LABELS: Record<
  ReportLanguage,
  {
    stepOf: (s: number) => string;
    back: string;
    next: string;
    stepNames: [string, string, string, string, string];
    backupDrawer: string;
    summaryHeading: string;
    headerSub: string;
    statusSteps: Array<{ key: ScopedReceipt['incidentStatus']; label: string }>;
  }
> = {
  en: {
    stepOf: (s) => `Step ${s} of ${TOTAL_STEPS}`,
    back: 'Back',
    next: 'Continue',
    stepNames: ['Awake', 'Bleeding', 'Breathing', 'Crash Type', 'Location'],
    backupDrawer: '2G SMS Backup & Offline Queue',
    summaryHeading: 'Review Before Sending',
    headerSub: 'Zero PII • No login required',
    statusSteps: [
      { key: 'triaged', label: 'Received' },
      { key: 'dispatched', label: 'Assigned' },
      { key: 'en_route', label: 'En Route' },
      { key: 'handed_over', label: 'At ER' },
    ],
  },
  kn: {
    stepOf: (s) => `ಹಂತ ${s} / ${TOTAL_STEPS}`,
    back: 'ಹಿಂದೆ',
    next: 'ಮುಂದೆ',
    stepNames: ['ಎಚ್ಚರ', 'ರಕ್ತಸ್ರಾವ', 'ಉಸಿರಾಟ', 'ಅಪಘಾತ', 'ಸ್ಥಳ'],
    backupDrawer: '2G SMS ಬ್ಯಾಕಪ್ ಮತ್ತು ಆಫ್‌ಲೈನ್ ಕ್ಯೂ',
    summaryHeading: 'ಕಳುಹಿಸುವ ಮೊದಲು ಪರಿಶೀಲಿಸಿ',
    headerSub: 'ವೈಯಕ್ತಿಕ ಮಾಹಿತಿ ಇಲ್ಲ • ಲಾಗಿನ್ ಇಲ್ಲ',
    statusSteps: [
      { key: 'triaged', label: 'ಸ್ವೀಕೃತ' },
      { key: 'dispatched', label: 'ನಿಗದಿತ' },
      { key: 'en_route', label: 'ಮಾರ್ಗದಲ್ಲಿ' },
      { key: 'handed_over', label: 'ಆಸ್ಪತ್ರೆಯಲ್ಲಿ' },
    ],
  },
  hi: {
    stepOf: (s) => `चरण ${s} / ${TOTAL_STEPS}`,
    back: 'पीछे',
    next: 'आगे बढ़ें',
    stepNames: ['होश', 'रक्तस्राव', 'सांस', 'दुर्घटना', 'स्थान'],
    backupDrawer: '2G SMS बैकअप और ऑफ़लाइन कतार',
    summaryHeading: 'भेजने से पहले जांचें',
    headerSub: 'कोई निजी डेटा नहीं • लॉगिन नहीं',
    statusSteps: [
      { key: 'triaged', label: 'प्राप्त' },
      { key: 'dispatched', label: 'निर्धारित' },
      { key: 'en_route', label: 'रास्ते में' },
      { key: 'handed_over', label: 'अस्पताल में' },
    ],
  },
};

export default function PublicReporterPage() {
  const [lang, setLang] = useState<ReportLanguage>('en');
  const t = REPORT_STRINGS[lang];
  const w = WIZARD_LABELS[lang];

  const [step, setStep] = useState<number>(1);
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
  const [nightMode, setNightMode] = useState(false);
  const [pendingQueue, setPendingQueue] = useState<QueuedIncidentItem[]>([]);
  const [flushingQueue, setFlushingQueue] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);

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

  const displayedSmsString = activeReceipt?.smsPayload || smsString;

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

  // Auto-poll scoped receipt every 8s while online and active so bystander screen updates live
  useEffect(() => {
    if (!activeReceipt || isOfflineEffective || activeReceipt.incidentStatus === 'handed_over') {
      return;
    }
    const code = activeReceipt.reportCode;
    const token = activeReceipt.reporterToken;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(
          `/api/public/reports/${encodeURIComponent(code)}?token=${encodeURIComponent(token)}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (data.receipt) {
          saveReceiptLocally({
            ...(data.receipt as Omit<ScopedReceipt, 'reporterToken'>),
            reporterToken: token,
          });
        }
      } catch {
        // Silent retry on next interval
      }
    }, 8000);
    return () => clearInterval(timer);
  }, [activeReceipt, isOfflineEffective, saveReceiptLocally]);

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
      // ignore malformed storage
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
      setBackupOpen(true);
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
      if (err instanceof TypeError) {
        offlineQueue.enqueue(offlinePayload);
        refreshQueueState();
        setBackupOpen(true);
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

  const levelPillStyle =
    triagePreview.level === 'L1'
      ? 'bg-red-700 text-white'
      : triagePreview.level === 'L2'
        ? 'bg-amber-600 text-white'
        : 'bg-emerald-700 text-white';

  const statusOrder: ScopedReceipt['incidentStatus'][] = [
    'triaged',
    'dispatched',
    'en_route',
    'handed_over',
  ];
  const currentStatusIndex = activeReceipt
    ? statusOrder.indexOf(activeReceipt.incidentStatus)
    : 0;

  return (
    <div
      className={`min-h-screen transition-colors ${
        nightMode ? 'bg-[#0B1120] text-[#F8FAFC]' : 'bg-[#F8FAFC] text-[#0F172A]'
      }`}
    >
      {/* Compact Sticky Header */}
      <header
        className={`sticky top-0 z-30 border-b ${
          nightMode
            ? 'border-slate-800 bg-[#0F172A]'
            : 'border-slate-200 bg-white'
        }`}
      >
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-2 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-red-700 text-white">
              <Activity className="h-4 w-4" />
            </div>
            <div>
              <h1
                className={`text-sm font-bold ${
                  nightMode ? 'text-slate-50' : 'text-slate-950'
                }`}
              >
                {t.appTitle}
              </h1>
              <p className={`text-xs ${nightMode ? 'text-slate-400' : 'text-slate-500'}`}>
                {w.headerSub}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <div
              role="group"
              aria-label="Language Switcher"
              className={`inline-flex items-center rounded-md border p-0.5 text-xs font-bold ${
                nightMode
                  ? 'border-slate-700 bg-slate-900'
                  : 'border-slate-200 bg-slate-100'
              }`}
            >
              <Languages className="mx-1 h-3.5 w-3.5 text-slate-400" />
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`rounded px-2 py-1 transition-colors ${
                  lang === 'en'
                    ? nightMode
                      ? 'bg-slate-100 text-slate-950'
                      : 'bg-slate-900 text-white'
                    : nightMode
                      ? 'text-slate-300 hover:text-white'
                      : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang('kn')}
                className={`rounded px-2 py-1 transition-colors ${
                  lang === 'kn'
                    ? nightMode
                      ? 'bg-slate-100 text-slate-950'
                      : 'bg-slate-900 text-white'
                    : nightMode
                      ? 'text-slate-300 hover:text-white'
                      : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                ಕನ್ನಡ
              </button>
              <button
                type="button"
                onClick={() => setLang('hi')}
                className={`rounded px-2 py-1 transition-colors ${
                  lang === 'hi'
                    ? nightMode
                      ? 'bg-slate-100 text-slate-950'
                      : 'bg-slate-900 text-white'
                    : nightMode
                      ? 'text-slate-300 hover:text-white'
                      : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                हिन्दी
              </button>
            </div>

            <button
              type="button"
              aria-label={nightMode ? 'Switch to Daytime Mode' : 'Switch to Night Low-Glare Mode'}
              title={nightMode ? 'Daytime Mode' : 'Night / Low-Glare Mode'}
              onClick={() => setNightMode((n) => !n)}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-semibold transition-colors ${
                nightMode
                  ? 'border-amber-500/50 bg-slate-800 text-amber-300'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {nightMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{nightMode ? 'Day' : 'Night'}</span>
            </button>

            <button
              type="button"
              aria-label={isOfflineEffective ? t.toggleOfflineSim : t.toggleOfflineOnline}
              onClick={() => {
                const next = !simulatedOffline;
                setSimulatedOffline(next);
                if (next) setBackupOpen(true);
                if (!next && !browserOffline) {
                  setTimeout(() => flushOfflineQueue(), 120);
                }
              }}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                isOfflineEffective
                  ? 'border-red-300 bg-red-50 text-red-900'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
              }`}
            >
              {isOfflineEffective ? (
                <WifiOff className="h-3.5 w-3.5" />
              ) : (
                <Wifi className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">
                {isOfflineEffective ? t.toggleOfflineSim : t.toggleOfflineOnline}
              </span>
            </button>

            <Link
              href="/"
              aria-label={t.homeLink}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.homeLink}</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 px-4 py-5">
        {/* Offline Banner */}
        {isOfflineEffective && (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-950">
            <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
            <div>
              <p className="font-bold">{t.offlineBannerTitle}</p>
              <p className="mt-0.5 text-red-900/90">{t.offlineBannerBody}</p>
            </div>
          </div>
        )}

        {/* VIEW A: PRIVATE SCOPED RECEIPT SCREEN (Clean, focused post-submit view) */}
        {activeReceipt ? (
          <section className="space-y-5 rounded-xl border border-emerald-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-950">{t.receiptTitle}</h2>
                  <p className="font-mono text-sm text-slate-500">
                    {t.receiptReportCode}:{' '}
                    <strong className="text-slate-900">{activeReceipt.reportCode}</strong>
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={refreshingReceipt || isOfflineEffective}
                onClick={handleRefreshReceipt}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshingReceipt ? 'animate-spin' : ''}`} />
                {t.receiptRefreshBtn}
              </button>
            </div>

            {/* Live Dispatch Progress Stepper */}
            <div>
              <p className="text-sm font-semibold text-slate-500">{t.receiptStatus}</p>
              <p className="mt-1 text-sm font-bold text-emerald-900">
                {t.statusLabels[activeReceipt.incidentStatus]}
              </p>
              <ol className="mt-3 grid grid-cols-4 gap-2">
                {w.statusSteps.map((st, idx) => {
                  const done = idx <= currentStatusIndex;
                  return (
                    <li key={st.key} className="space-y-1.5">
                      <div
                        className={`h-2 rounded-full ${done ? 'bg-emerald-600' : 'bg-slate-200'}`}
                      />
                      <span
                        className={`block text-xs font-semibold ${
                          done ? 'text-slate-900' : 'text-slate-400'
                        }`}
                      >
                        {st.label}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>

            {(activeReceipt.mergedIntoExisting || activeReceipt.triggeredEscalation) && (
              <div className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm font-medium text-amber-950">
                {activeReceipt.mergedIntoExisting && (
                  <p>
                    • {t.receiptMergedNote} ({activeReceipt.reportCount} scene reports combined)
                  </p>
                )}
                {activeReceipt.triggeredEscalation && <p>• {t.receiptEscalatedNote}</p>}
              </div>
            )}

            {/* Basic Non-Diagnostic Scene Safety Guidance */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <h3 className="text-sm font-bold uppercase tracking-wide text-slate-700">
                {t.safetyTitle}
              </h3>
              <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-slate-700">
                {t.safetyTips.map((tip) => (
                  <li key={tip}>• {tip}</li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <p className="max-w-sm text-xs text-slate-500">{t.receiptPrivacyNote}</p>
              <button
                type="button"
                onClick={() => {
                  setActiveReceipt(null);
                  setStep(1);
                  try {
                    window.localStorage.removeItem(RECEIPT_STORAGE_KEY);
                  } catch {
                    // ignore
                  }
                }}
                className="rounded-lg border border-slate-900 bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800"
              >
                {t.receiptNewReportBtn}
              </button>
            </div>
          </section>
        ) : (
          /* VIEW B: ONE-QUESTION-PER-STEP MOBILE WIZARD */
          <section
            className={`rounded-lg border p-5 sm:p-6 ${
              nightMode
                ? 'border-slate-800 bg-[#111827] text-slate-100'
                : 'border-slate-200 bg-white text-slate-950'
            }`}
          >
            {/* Step Progress Indicator */}
            <div className="mb-5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span
                  className={`whitespace-nowrap font-mono font-bold tabular-nums ${
                    nightMode ? 'text-slate-100' : 'text-slate-900'
                  }`}
                >
                  {w.stepOf(step)}
                </span>
                <span
                  className={`inline-flex items-center gap-1 font-medium ${
                    nightMode ? 'text-emerald-400' : 'text-emerald-800'
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  No name, phone, or photo collected
                </span>
              </div>

              <div className="mt-2.5 grid grid-cols-5 gap-1.5">
                {w.stepNames.map((label, idx) => {
                  const sNum = idx + 1;
                  const active = sNum === step;
                  const complete = sNum < step;
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setStep(sNum)}
                      className="group text-left"
                    >
                      <div
                        className={`h-2 rounded-full transition-colors ${
                          active
                            ? 'bg-red-700'
                            : complete
                              ? 'bg-slate-900'
                              : 'bg-slate-200 group-hover:bg-slate-300'
                        }`}
                      />
                      <span
                        className={`mt-1 block truncate text-xs font-semibold ${
                          active ? 'text-red-800' : complete ? 'text-slate-800' : 'text-slate-400'
                        }`}
                      >
                        {label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* STEP 1: Consciousness (AVPU) */}
            {step === 1 && (
              <fieldset className="space-y-3">
                <legend className={`text-lg font-bold ${nightMode ? 'text-slate-50' : 'text-slate-950'}`}>{t.step1Title}</legend>
                <p className={`text-sm ${nightMode ? 'text-slate-300' : 'text-slate-600'}`}>{t.step1Hint}</p>
                <div className="grid gap-2.5 pt-1">
                  {(['A', 'V', 'P', 'U'] as AvpuState[]).map((val) => {
                    const opt = t.avpuOptions[val];
                    const severe = val === 'P' || val === 'U';
                    const selected = avpu === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => {
                          setAvpu(val);
                          setStep(2);
                        }}
                        className={`flex min-h-[68px] w-full items-center justify-between rounded-xl border-2 px-4 py-3.5 text-left transition-colors ${
                          selected
                            ? severe
                              ? 'border-red-700 bg-red-700 text-white'
                              : 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-white text-slate-950 hover:border-slate-400 hover:bg-slate-50'
                        }`}
                      >
                        <div>
                          <div className="text-sm font-bold sm:text-base">{opt.title}</div>
                          <div
                            className={`mt-0.5 text-sm ${
                              selected ? 'text-white/85' : 'text-slate-600'
                            }`}
                          >
                            {opt.desc}
                          </div>
                        </div>
                        <ArrowRight
                          className={`h-4 w-4 shrink-0 ${
                            selected ? 'text-white' : 'text-slate-400'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}

            {/* STEP 2: Bleeding */}
            {step === 2 && (
              <fieldset className="space-y-3">
                <legend className={`text-lg font-bold ${nightMode ? 'text-slate-50' : 'text-slate-950'}`}>{t.step2Title}</legend>
                <div className="grid gap-2.5 pt-1">
                  {(['NONE', 'CONTROLLED', 'SEVERE_UNCONTROLLED'] as BleedingState[]).map((val) => {
                    const opt = t.bleedingOptions[val];
                    const selected = bleeding === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => {
                          setBleeding(val);
                          setStep(3);
                        }}
                        className={`flex min-h-[68px] w-full items-center justify-between rounded-xl border-2 px-4 py-3.5 text-left transition-colors ${
                          selected
                            ? val === 'SEVERE_UNCONTROLLED'
                              ? 'border-red-700 bg-red-700 text-white'
                              : 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-white text-slate-950 hover:border-slate-400 hover:bg-slate-50'
                        }`}
                      >
                        <div>
                          <div className="text-sm font-bold sm:text-base">{opt.title}</div>
                          <div
                            className={`mt-0.5 text-sm ${
                              selected ? 'text-white/85' : 'text-slate-600'
                            }`}
                          >
                            {opt.desc}
                          </div>
                        </div>
                        <ArrowRight
                          className={`h-4 w-4 shrink-0 ${
                            selected ? 'text-white' : 'text-slate-400'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}

            {/* STEP 3: Breathing / Airway */}
            {step === 3 && (
              <fieldset className="space-y-3">
                <legend className={`text-lg font-bold ${nightMode ? 'text-slate-50' : 'text-slate-950'}`}>{t.step3Title}</legend>
                <div className="grid gap-2.5 pt-1">
                  {(['CLEAR', 'COMPROMISED', 'OBSTRUCTED'] as AirwayState[]).map((val) => {
                    const opt = t.airwayOptions[val];
                    const selected = airway === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => {
                          setAirway(val);
                          setStep(4);
                        }}
                        className={`flex min-h-[68px] w-full items-center justify-between rounded-xl border-2 px-4 py-3.5 text-left transition-colors ${
                          selected
                            ? val !== 'CLEAR'
                              ? 'border-red-700 bg-red-700 text-white'
                              : 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-white text-slate-950 hover:border-slate-400 hover:bg-slate-50'
                        }`}
                      >
                        <div>
                          <div className="text-sm font-bold sm:text-base">{opt.title}</div>
                          <div
                            className={`mt-0.5 text-sm ${
                              selected ? 'text-white/85' : 'text-slate-600'
                            }`}
                          >
                            {opt.desc}
                          </div>
                        </div>
                        <ArrowRight
                          className={`h-4 w-4 shrink-0 ${
                            selected ? 'text-white' : 'text-slate-400'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}

            {/* STEP 4: Crash Mechanism */}
            {step === 4 && (
              <fieldset className="space-y-3">
                <legend className={`text-lg font-bold ${nightMode ? 'text-slate-50' : 'text-slate-950'}`}>{t.step4Title}</legend>
                <div className="grid gap-2.5 pt-1">
                  {(
                    [
                      'LOW_SPEED_FALL',
                      'TWO_WHEELER_MODERATE',
                      'HIGH_SPEED_COLLISION',
                      'PEDESTRIAN_STRUCK',
                      'EJECTION_OR_ROLLOVER',
                    ] as CrashMechanism[]
                  ).map((val) => {
                    const selected = mechanism === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => {
                          setMechanism(val);
                          setStep(5);
                        }}
                        className={`flex min-h-[58px] w-full items-center justify-between rounded-xl border-2 px-4 py-3 text-left text-sm font-bold transition-colors ${
                          selected
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-white text-slate-950 hover:border-slate-400 hover:bg-slate-50'
                        }`}
                      >
                        <span>{t.mechanismOptions[val]}</span>
                        <ArrowRight
                          className={`h-4 w-4 shrink-0 ${
                            selected ? 'text-white' : 'text-slate-400'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}

            {/* STEP 5: Crash Location & Submit */}
            {step === 5 && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className={`text-lg font-bold ${nightMode ? 'text-slate-50' : 'text-slate-950'}`}>{t.step5Title}</h2>
                  <button
                    type="button"
                    onClick={handleUseGps}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900 hover:bg-slate-50"
                  >
                    <MapPin className="h-3.5 w-3.5 text-red-700" /> {t.useGpsBtn}
                  </button>
                </div>

                {/* Quick-Tap Corridor Landmarks */}
                <div className="grid gap-2 sm:grid-cols-2">
                  {CORRIDOR_LANDMARKS.map((lm) => {
                    const active = crashLat === lm.lat && crashLng === lm.lng;
                    return (
                      <button
                        key={lm.label}
                        type="button"
                        onClick={() => {
                          setCrashLat(lm.lat);
                          setCrashLng(lm.lng);
                          setLocationLabel(lm.label);
                        }}
                        className={`rounded-lg border px-3 py-2.5 text-left text-sm font-semibold transition-colors ${
                          active
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-400'
                        }`}
                      >
                        {lm.label}
                      </button>
                    );
                  })}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="pub-location-text"
                      className="mb-1 block text-sm font-semibold text-slate-700"
                    >
                      {t.locationPlaceholder}
                    </label>
                    <input
                      id="pub-location-text"
                      type="text"
                      value={locationLabel}
                      onChange={(e) => setLocationLabel(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-950"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pub-traffic"
                      className="mb-1 block text-sm font-semibold text-slate-700"
                    >
                      {t.trafficLabel}
                    </label>
                    <select
                      id="pub-traffic"
                      value={trafficRegime}
                      onChange={(e) => setTrafficRegime(e.target.value as TrafficRegime)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-950"
                    >
                      {(['FREE_FLOW', 'MODERATE', 'PEAK_CONGESTION'] as TrafficRegime[]).map(
                        (tr) => (
                          <option key={tr} value={tr}>
                            {t.trafficOptions[tr]}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                </div>

                {/* Compact Pre-Send Summary Strip */}
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-800">{w.summaryHeading}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-bold ${levelPillStyle}`}
                    >
                      {triagePreview.level} • Score {triagePreview.score}
                    </span>
                  </div>
                  <p className="mt-1.5 text-slate-600">
                    {t.avpuOptions[avpu].title} • {t.bleedingOptions[bleeding].title} •{' '}
                    {t.airwayOptions[airway].title} • {t.mechanismOptions[mechanism]}
                  </p>
                  <p className="mt-1 font-mono text-xs text-slate-500">
                    GPS: {crashLat.toFixed(4)}, {crashLng.toFixed(4)}
                  </p>
                </div>

                {feedback && (
                  <div
                    className={`rounded-lg border px-3 py-2.5 text-sm font-semibold ${
                      feedback.type === 'ok'
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                        : 'border-red-300 bg-red-50 text-red-950'
                    }`}
                  >
                    {feedback.text}
                  </div>
                )}

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSubmit}
                  className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-red-700 px-4 py-3.5 text-sm font-bold text-white transition-colors hover:bg-red-800 disabled:opacity-60"
                >
                  <Send className="h-4 w-4" />
                  {submitting
                    ? t.submittingBtn
                    : isOfflineEffective
                      ? t.submitOfflineBtn
                      : t.submitOnlineBtn}
                </button>
              </div>
            )}

            {/* Wizard Navigation Footer */}
            <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
              <button
                type="button"
                disabled={step === 1}
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> {w.back}
              </button>

              {step < TOTAL_STEPS && (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.min(TOTAL_STEPS, s + 1))}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800"
                >
                  {w.next} <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </section>
        )}

        {/* Collapsible 2G SMS Backup & Offline Queue Drawer (Auto-expanded when offline or queued) */}
        <section
          className={`rounded-lg border ${
            nightMode
              ? 'border-slate-800 bg-[#111827] text-slate-100'
              : 'border-slate-200 bg-white text-slate-950'
          }`}
        >
          <button
            type="button"
            onClick={() => setBackupOpen((o) => !o)}
            className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className={`text-sm font-bold ${nightMode ? 'text-slate-100' : 'text-slate-900'}`}>{w.backupDrawer}</span>
              <span className="shrink-0 whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-600">
                {displayedSmsString.length}/160 chars
              </span>
              {pendingQueue.length > 0 && (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 font-mono text-xs font-bold text-amber-900">
                  {pendingQueue.length} queued
                </span>
              )}
            </div>
            {backupOpen || isOfflineEffective || pendingQueue.length > 0 ? (
              <ChevronUp className="h-4 w-4 text-slate-500" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-500" />
            )}
          </button>

          {(backupOpen || isOfflineEffective || pendingQueue.length > 0) && (
            <div className="space-y-4 border-t border-slate-100 px-4 py-4">
              <div>
                <p className="text-sm text-slate-600">{t.smsSubtitle}</p>
                <div className="mt-2 flex items-center gap-2">
                  <code className="block flex-1 overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 p-2.5 font-mono text-sm text-slate-900">
                    {displayedSmsString}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopySms(displayedSmsString)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-900 bg-white px-3 py-2.5 text-sm font-bold text-slate-900 hover:bg-slate-50"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-700" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copied ? t.copiedBtn : t.copyBtn}
                  </button>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-800">
                    {t.queueTitle} ({pendingQueue.length})
                  </span>
                  <button
                    type="button"
                    disabled={flushingQueue || pendingQueue.length === 0 || isOfflineEffective}
                    onClick={flushOfflineQueue}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <RefreshCw className={`h-3 w-3 ${flushingQueue ? 'animate-spin' : ''}`} />
                    {flushingQueue ? t.syncingBtn : t.syncNowBtn}
                  </button>
                </div>

                {pendingQueue.length === 0 ? (
                  <p className="mt-1.5 text-sm text-slate-500">{t.queueEmpty}</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {pendingQueue.map((item) => (
                      <li
                        key={item.payload.clientOfflineId}
                        className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 text-sm"
                      >
                        <div className="flex items-center justify-between gap-2 font-semibold text-slate-900">
                          <span>{item.payload.locationLabel}</span>
                          <button
                            type="button"
                            onClick={() => handleCopySms(item.payload.smsPayload)}
                            className="rounded border border-amber-600 bg-white px-2 py-0.5 font-mono text-xs font-bold text-amber-900"
                          >
                            {t.copyBtn}
                          </button>
                        </div>
                        <code className="mt-1 block truncate font-mono text-xs text-slate-600">
                          {item.payload.smsPayload}
                        </code>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </section>

        <p className="px-1 text-center text-xs text-slate-400">
          {lang === 'en'
            ? 'Hackathon prototype • Hospital statuses are SIMULATED • Dial 108 in real emergencies.'
            : lang === 'kn'
              ? 'ಹ್ಯಾಕಥಾನ್ ಪ್ರೋಟೋಟೈಪ್ • ಆಸ್ಪತ್ರೆ ಸ್ಥಿತಿಗಳು SIMULATED • ನಿಜವಾದ ತುರ್ತು ಪರಿಸ್ಥಿತಿಯಲ್ಲಿ 108 ಗೆ ಕರೆ ಮಾಡಿ.'
              : 'हैकथॉन प्रोटोटाइप • अस्पताल की स्थिति SIMULATED है • वास्तविक आपातकाल में 108 डायल करें।'}
        </p>
      </main>
    </div>
  );
}
