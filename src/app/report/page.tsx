'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Languages,
  MapPin,
  MessageSquareText,
  Moon,
  Phone,
  RefreshCw,
  Send,
  ShieldCheck,
  Sun,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { Brand } from '../../components/Brand';
import './report.css';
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
  incidentStatus: 'triaged' | 'dispatched' | 'en_route' | 'handed_over' | 'dismissed';
  dispatcherConfirmationRequired?: boolean;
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
    emergency: string;
    offlineControl: string;
    onlineControl: string;
    nightControl: string;
    dayControl: string;
    prototype: string;
    privacy: string;
    reviewPending: string;
    locationNote: string;
    answerRequired: string;
    answered: string;
    locationRequired: string;
    confirmLocation: string;
    locationConfirmed: string;
    gpsLocating: string;
    smsUnavailable: string;
    score: string;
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
    emergency: 'Real emergency? Call 108',
    offlineControl: 'Simulate offline',
    onlineControl: 'End offline simulation',
    nightControl: 'Turn on low-glare mode',
    dayControl: 'Turn off low-glare mode',
    prototype: 'Prototype · Simulated data',
    privacy: 'No login or personal details required.',
    reviewPending: 'Report received. Waiting for dispatcher confirmation.',
    locationNote: 'Use road or landmark details only. Leave out names and phone numbers.',
    answerRequired: 'Choose an answer to continue.',
    answered: 'Answered',
    locationRequired: 'Use GPS or select a corridor landmark. Add details to describe the spot.',
    confirmLocation: 'I confirm these coordinates match the crash location.',
    locationConfirmed: 'Location confirmed',
    gpsLocating: 'Finding location…',
    smsUnavailable: 'Answer the four questions and confirm the crash location to get an SMS code.',
    score: 'Score',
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
    emergency: 'ನಿಜವಾದ ತುರ್ತು ಪರಿಸ್ಥಿತಿ? 108 ಗೆ ಕರೆ ಮಾಡಿ',
    offlineControl: 'ಆಫ್‌ಲೈನ್ ಪರೀಕ್ಷೆ ಪ್ರಾರಂಭಿಸಿ',
    onlineControl: 'ಆಫ್‌ಲೈನ್ ಪರೀಕ್ಷೆ ಮುಗಿಸಿ',
    nightControl: 'ಕಡಿಮೆ ಬೆಳಕಿನ ಮೋಡ್ ಆನ್ ಮಾಡಿ',
    dayControl: 'ಕಡಿಮೆ ಬೆಳಕಿನ ಮೋಡ್ ಆಫ್ ಮಾಡಿ',
    prototype: 'ಪ್ರೋಟೋಟೈಪ್ · ಅನುಕರಿಸಿದ ಡೇಟಾ',
    privacy: 'ಲಾಗಿನ್ ಅಥವಾ ವೈಯಕ್ತಿಕ ವಿವರಗಳ ಅಗತ್ಯವಿಲ್ಲ.',
    reviewPending: 'ವರದಿಯನ್ನು ಸ್ವೀಕರಿಸಲಾಗಿದೆ. ಡಿಸ್ಪ್ಯಾಚರ್ ದೃಢೀಕರಣಕ್ಕಾಗಿ ಕಾಯಲಾಗುತ್ತಿದೆ.',
    locationNote: 'ರಸ್ತೆ ಅಥವಾ ಸ್ಥಳದ ವಿವರಗಳನ್ನು ಮಾತ್ರ ಬಳಸಿ. ಹೆಸರು ಅಥವಾ ಫೋನ್ ಸಂಖ್ಯೆಯನ್ನು ಸೇರಿಸಬೇಡಿ.',
    answerRequired: 'ಮುಂದುವರಿಯಲು ಉತ್ತರವನ್ನು ಆಯ್ಕೆಮಾಡಿ.',
    answered: 'ಉತ್ತರಿಸಲಾಗಿದೆ',
    locationRequired: 'GPS ಬಳಸಿ ಅಥವಾ ಹೆದ್ದಾರಿಯ ಗುರುತನ್ನು ಆಯ್ಕೆಮಾಡಿ. ಸ್ಥಳದ ವಿವರಗಳನ್ನು ಸೇರಿಸಿ.',
    confirmLocation: 'ಈ ನಿರ್ದೇಶಾಂಕಗಳು ಅಪಘಾತದ ಸ್ಥಳಕ್ಕೆ ಹೊಂದುತ್ತವೆ ಎಂದು ದೃಢೀಕರಿಸುತ್ತೇನೆ.',
    locationConfirmed: 'ಸ್ಥಳ ದೃಢೀಕರಿಸಲಾಗಿದೆ',
    gpsLocating: 'ಸ್ಥಳವನ್ನು ಹುಡುಕಲಾಗುತ್ತಿದೆ…',
    smsUnavailable: 'SMS ಕೋಡ್ ಪಡೆಯಲು ನಾಲ್ಕು ಪ್ರಶ್ನೆಗಳಿಗೆ ಉತ್ತರಿಸಿ ಮತ್ತು ಅಪಘಾತದ ಸ್ಥಳವನ್ನು ದೃಢೀಕರಿಸಿ.',
    score: 'ಅಂಕ',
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
    emergency: 'वास्तविक आपातकाल? 108 पर कॉल करें',
    offlineControl: 'ऑफ़लाइन परीक्षण शुरू करें',
    onlineControl: 'ऑफ़लाइन परीक्षण बंद करें',
    nightControl: 'कम रोशनी वाला मोड चालू करें',
    dayControl: 'कम रोशनी वाला मोड बंद करें',
    prototype: 'प्रोटोटाइप · सिम्युलेटेड डेटा',
    privacy: 'लॉगिन या निजी जानकारी की ज़रूरत नहीं है।',
    reviewPending: 'रिपोर्ट मिल गई है। डिस्पैचर की पुष्टि का इंतज़ार है।',
    locationNote: 'केवल सड़क या लैंडमार्क का विवरण दें। नाम और फ़ोन नंबर छोड़ दें।',
    answerRequired: 'आगे बढ़ने के लिए एक जवाब चुनें।',
    answered: 'जवाब दिया गया',
    locationRequired: 'GPS का उपयोग करें या कॉरिडोर का कोई स्थान चुनें। जगह का विवरण जोड़ें।',
    confirmLocation: 'मैं पुष्टि करता/करती हूँ कि ये निर्देशांक दुर्घटना स्थल के हैं।',
    locationConfirmed: 'स्थान की पुष्टि हो गई',
    gpsLocating: 'स्थान खोज रहे हैं…',
    smsUnavailable: 'SMS कोड पाने के लिए चारों सवालों के जवाब दें और दुर्घटना स्थल की पुष्टि करें।',
    score: 'स्कोर',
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

  const [step, setStep] = useState(1);
  const previousStep = useRef(step);
  const questionPanel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (previousStep.current !== step) {
      previousStep.current = step;
      questionPanel.current?.querySelector<HTMLElement>('.gh-report-question')?.focus();
    }
  }, [step]);
  const [avpu, setAvpu] = useState<AvpuState | null>(null);
  const [bleeding, setBleeding] = useState<BleedingState | null>(null);
  const [airway, setAirway] = useState<AirwayState | null>(null);
  const [mechanism, setMechanism] = useState<CrashMechanism | null>(null);
  const [trafficRegime, setTrafficRegime] = useState<TrafficRegime>('MODERATE');
  const [location, setLocation] = useState<(typeof CORRIDOR_LANDMARKS)[number] | null>(null);
  const [locationLabel, setLocationLabel] = useState('');
  const [locationConfirmed, setLocationConfirmed] = useState(false);
  const [locating, setLocating] = useState(false);
  const gpsRequest = useRef(0);

  const [browserOffline, setBrowserOffline] = useState(false);
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const [nightMode, setNightMode] = useState(false);
  const [pendingQueue, setPendingQueue] = useState<QueuedIncidentItem[]>([]);
  const [flushingQueue, setFlushingQueue] = useState(false);
  const flushingQueueRef = useRef(false);
  const [backupOpen, setBackupOpen] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const [activeReceipt, setActiveReceipt] = useState<ScopedReceipt | null>(null);
  const [refreshingReceipt, setRefreshingReceipt] = useState(false);

  const offlineQueue = useMemo(() => new OfflineIncidentQueue(), []);
  const isOfflineEffective = browserOffline || simulatedOffline;

  useEffect(() => {
    if (isOfflineEffective || pendingQueue.length > 0) setBackupOpen(true);
  }, [isOfflineEffective, pendingQueue.length]);

  const answers = [avpu, bleeding, airway, mechanism];
  const firstUnanswered = answers.indexOf(null);
  const lastReachableStep = firstUnanswered === -1 ? TOTAL_STEPS : firstUnanswered + 1;
  const triageInput: TriageInput | null =
    avpu && bleeding && airway && mechanism ? { avpu, bleeding, airway, mechanism } : null;
  const triagePreview = triageInput ? evaluateTriage(triageInput) : null;
  const readyLocation = location && locationConfirmed && locationLabel.trim() ? location : null;
  const displayedSmsString = activeReceipt?.smsPayload ||
    (readyLocation && triageInput && triagePreview && !locating
      ? encodeSmsPayload({
          incidentCode: 'PUB-ALERT',
          lat: readyLocation.lat,
          lng: readyLocation.lng,
          triageLevel: triagePreview.level,
          triageInput,
        })
      : null);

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
    if (!activeReceipt || isOfflineEffective || ['handed_over', 'dismissed'].includes(activeReceipt.incidentStatus)) {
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
    if (isOfflineEffective || !navigator.onLine || flushingQueueRef.current) return;
    flushingQueueRef.current = true;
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
      flushingQueueRef.current = false;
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
    const onOnline = () => setBrowserOffline(false);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [refreshQueueState]);

  useEffect(() => {
    if (!isOfflineEffective && offlineQueue.getPending().length > 0) {
      void flushOfflineQueue();
    }
  }, [flushOfflineQueue, isOfflineEffective, offlineQueue]);

  function selectLocation(nextLocation: NonNullable<typeof location>) {
    gpsRequest.current += 1;
    setLocating(false);
    setLocation(nextLocation);
    setLocationLabel(nextLocation.label);
    setLocationConfirmed(false);
    setFeedback(null);
  }

  function handleUseGps() {
    if (!navigator.geolocation) {
      setFeedback({ type: 'err', text: t.gpsDenied });
      return;
    }
    const requestId = ++gpsRequest.current;
    setLocating(true);
    setFeedback(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (requestId !== gpsRequest.current) return;
        const lat = Number(coords.latitude.toFixed(4));
        const lng = Number(coords.longitude.toFixed(4));
        selectLocation({ lat, lng, label: `GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})` });
        setFeedback({ type: 'ok', text: t.gpsSuccess });
      },
      () => {
        if (requestId !== gpsRequest.current) return;
        setLocating(false);
        setFeedback({ type: 'err', text: t.gpsDenied });
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  }

  function startNewReport() {
    gpsRequest.current += 1;
    setActiveReceipt(null);
    setStep(1);
    setAvpu(null);
    setBleeding(null);
    setAirway(null);
    setMechanism(null);
    setTrafficRegime('MODERATE');
    setLocation(null);
    setLocationLabel('');
    setLocationConfirmed(false);
    setLocating(false);
    setFeedback(null);
    try {
      window.localStorage.removeItem(RECEIPT_STORAGE_KEY);
    } catch {
      // Browser storage may be unavailable.
    }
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
    if (!readyLocation || !triageInput || !triagePreview || locating || submitting || flushingQueue) return;
    setFeedback(null);

    const clientOfflineId =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `pub-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    const generatedSms = encodeSmsPayload({
      incidentCode: `OFF-${clientOfflineId.slice(0, 6).toUpperCase()}`,
      lat: readyLocation.lat,
      lng: readyLocation.lng,
      triageLevel: triagePreview.level,
      triageInput,
    });

    const offlinePayload: OfflineIncidentPayload = {
      clientOfflineId,
      createdAt: new Date().toISOString(),
      crashLat: readyLocation.lat,
      crashLng: readyLocation.lng,
      locationLabel: locationLabel.trim(),
      trafficRegime,
      triageInput,
      smsPayload: generatedSms,
      language: lang,
    };

    if (isOfflineEffective) {
      offlineQueue.enqueue(offlinePayload);
      refreshQueueState();
      setBackupOpen(true);
      setFeedback({ type: 'ok', text: t.offlineSaved });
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
        setFeedback({ type: 'ok', text: t.offlineSaved });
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
    triagePreview?.level === 'L1'
      ? 'bg-red-700 text-white'
      : triagePreview?.level === 'L2'
        ? 'bg-amber-100 text-amber-950'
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
    <div className="gh-reporter" data-night={nightMode} lang={lang}>
      <header className="gh-ops-top">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6">
          <Brand />
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="Language" className="gh-language">
              <Languages size={16} aria-hidden="true" />
              {([
                ['en', 'EN', 'English'],
                ['kn', 'ಕನ್ನಡ', 'ಕನ್ನಡ'],
                ['hi', 'हिन्दी', 'हिन्दी'],
              ] as const).map(([code, label, name]) => (
                <button
                  key={code}
                  type="button"
                  lang={code}
                  aria-label={name}
                  aria-pressed={lang === code}
                  onClick={() => setLang(code)}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="gh-button gh-button-dark gh-report-icon"
              aria-label={nightMode ? w.dayControl : w.nightControl}
              aria-pressed={nightMode}
              title={nightMode ? w.dayControl : w.nightControl}
              onClick={() => setNightMode((n) => !n)}
            >
              {nightMode ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
            </button>
            <Link href="/" aria-label={t.homeLink} title={t.homeLink} className="gh-button gh-button-dark gh-report-icon">
              <ArrowLeft size={17} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-8 pt-6 sm:px-6 sm:pt-10">
        <div className="gh-report-heading">
          <div>
            <p className="gh-report-tag">{w.prototype}</p>
            <h1 className="gh-page-title">{t.appTitle}</h1>
            <p className="mt-2 flex items-center gap-2 text-sm text-[var(--gh-muted)]">
              <ShieldCheck size={16} className="shrink-0" aria-hidden="true" /> {w.privacy}
            </p>
          </div>
          <a href="tel:108" className="gh-emergency-call">
            <Phone size={17} aria-hidden="true" /> {w.emergency}
          </a>
        </div>
        <div className="gh-report-grid">
          <div className="min-w-0 space-y-4">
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
              <section className="gh-panel space-y-5 p-4 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
                      <CheckCircle2 className="h-6 w-6" />
                    </div>
                    <div>
                      <h2 className="gh-report-question">{t.receiptTitle}</h2>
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

                {feedback && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">{feedback.text}</p>}

                {/* Live Dispatch Progress Stepper */}
                <div>
                  <p className="text-sm font-semibold text-slate-500">{t.receiptStatus}</p>
                  <p className="mt-1 text-sm font-bold text-emerald-900">
                    {activeReceipt.dispatcherConfirmationRequired && activeReceipt.incidentStatus === 'triaged'
                      ? w.reviewPending
                      : t.statusLabels[activeReceipt.incidentStatus]}
                  </p>
                  <ol className="mt-3 grid grid-cols-4 gap-2">
                    {activeReceipt.incidentStatus !== 'dismissed' && w.statusSteps.map((st, idx) => {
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
                    onClick={startNewReport}
                    className="rounded-lg border border-slate-900 bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800"
                  >
                    {t.receiptNewReportBtn}
                  </button>
                </div>
              </section>
            ) : (
              /* VIEW B: ONE-QUESTION-PER-STEP MOBILE WIZARD */
              <section ref={questionPanel} className="gh-panel gh-question-panel p-4 sm:p-6">
                <nav aria-label={w.stepOf(step)} className="gh-report-progress">
                  <p>{w.stepOf(step)}</p>
                  <div className="grid grid-cols-5 gap-1.5">
                    {w.stepNames.map((label, idx) => {
                      const stepNumber = idx + 1;
                      const complete = stepNumber === TOTAL_STEPS ? Boolean(readyLocation) : answers[idx] !== null;
                      return (
                        <button
                          key={label}
                          type="button"
                          aria-current={stepNumber === step ? 'step' : undefined}
                          disabled={stepNumber > lastReachableStep}
                          onClick={() => setStep(stepNumber)}
                          data-complete={complete}
                        >
                          <span aria-hidden="true" />
                          {label}
                          {complete && <span className="sr-only">{stepNumber === TOTAL_STEPS ? w.locationConfirmed : w.answered}</span>}
                        </button>
                      );
                    })}
                  </div>
                </nav>

                {/* STEP 1: Consciousness (AVPU) */}
                {step === 1 && (
                  <fieldset className="space-y-3">
                    <legend tabIndex={-1} className="gh-report-question">{t.step1Title}</legend>
                    <p className="text-sm text-[var(--gh-muted)]">{t.step1Hint}</p>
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
                            className="gh-report-option"
                            aria-pressed={selected}
                            data-severe={severe}
                          >
                            <div>
                              <div className="text-sm font-bold sm:text-base">{opt.title}</div>
                              <div className="gh-option-details">{opt.desc}</div>
                            </div>
                            <ArrowRight size={16} aria-hidden="true" />
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                )}

                {/* STEP 2: Bleeding */}
                {step === 2 && (
                  <fieldset className="space-y-3">
                    <legend tabIndex={-1} className="gh-report-question">{t.step2Title}</legend>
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
                            className="gh-report-option"
                            aria-pressed={selected}
                            data-severe={val === 'SEVERE_UNCONTROLLED'}
                          >
                            <div>
                              <div className="text-sm font-bold sm:text-base">{opt.title}</div>
                              <div className="gh-option-details">{opt.desc}</div>
                            </div>
                            <ArrowRight size={16} aria-hidden="true" />
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                )}

                {/* STEP 3: Breathing / Airway */}
                {step === 3 && (
                  <fieldset className="space-y-3">
                    <legend tabIndex={-1} className="gh-report-question">{t.step3Title}</legend>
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
                            className="gh-report-option"
                            aria-pressed={selected}
                            data-severe={val !== 'CLEAR'}
                          >
                            <div>
                              <div className="text-sm font-bold sm:text-base">{opt.title}</div>
                              <div className="gh-option-details">{opt.desc}</div>
                            </div>
                            <ArrowRight size={16} aria-hidden="true" />
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                )}

                {/* STEP 4: Crash Mechanism */}
                {step === 4 && (
                  <fieldset className="space-y-3">
                    <legend tabIndex={-1} className="gh-report-question">{t.step4Title}</legend>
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
                            className="gh-report-option"
                            aria-pressed={selected}
                          >
                            <span>{t.mechanismOptions[val]}</span>
                            <ArrowRight size={16} aria-hidden="true" />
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
                      <h2 tabIndex={-1} className="gh-report-question">{t.step5Title}</h2>
                      <button
                        type="button"
                        onClick={handleUseGps}
                        disabled={locating}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900 hover:bg-slate-50"
                      >
                        <MapPin className="h-3.5 w-3.5 text-red-700" /> {locating ? w.gpsLocating : t.useGpsBtn}
                      </button>
                    </div>

                    <p className="text-sm text-[var(--gh-muted)]">{w.locationRequired}</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {CORRIDOR_LANDMARKS.map((lm) => {
                        const active = location?.label === lm.label;
                        return (
                          <button
                            key={lm.label}
                            type="button"
                            onClick={() => selectLocation(lm)}
                            className="gh-report-option gh-landmark"
                            aria-pressed={active}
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
                          maxLength={200}
                          disabled={!location}
                          onChange={(e) => {
                            setLocationLabel(e.target.value);
                            setLocationConfirmed(false);
                          }}
                          aria-describedby="pub-location-note"
                          className="gh-field text-sm"
                        />
                        <p id="pub-location-note" className="mt-1 text-xs text-[var(--gh-muted)]">{w.locationNote}</p>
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
                          className="gh-field text-sm"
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

                    {location && (
                      <div className="gh-report-confirm">
                        <p className="font-mono text-xs text-[var(--gh-muted)]">
                          GPS {location.lat.toFixed(4)}, {location.lng.toFixed(4)}
                        </p>
                        <label className="mt-2 flex items-start gap-2.5 text-sm font-semibold">
                          <input
                            type="checkbox"
                            checked={locationConfirmed}
                            disabled={!locationLabel.trim() || locating}
                            onChange={(event) => setLocationConfirmed(event.target.checked)}
                            className="mt-1 h-4 w-4 shrink-0 accent-emerald-700"
                          />
                          {w.confirmLocation}
                        </label>
                      </div>
                    )}

                    {triageInput && triagePreview && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-slate-800">{w.summaryHeading}</span>
                          <span className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-bold ${levelPillStyle}`}>
                            {triagePreview.level} · {w.score} {triagePreview.score}
                          </span>
                        </div>
                        <p className="mt-1.5 text-slate-600">
                          {t.avpuOptions[triageInput.avpu].title} · {t.bleedingOptions[triageInput.bleeding].title} ·{' '}
                          {t.airwayOptions[triageInput.airway].title} · {t.mechanismOptions[triageInput.mechanism]}
                        </p>
                        {readyLocation && <p className="mt-1.5 font-semibold text-emerald-700">{w.locationConfirmed}</p>}
                      </div>
                    )}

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
                      disabled={!readyLocation || !triageInput || locating || submitting || flushingQueue}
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

                {step < TOTAL_STEPS && step >= lastReachableStep && (
                  <p className="mt-4 text-sm text-[var(--gh-muted)]">{w.answerRequired}</p>
                )}

                {/* Wizard Navigation Footer */}
                <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    disabled={step === 1}
                    onClick={() => setStep((s) => Math.max(1, s - 1))}
                    className="gh-button gh-button-light"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" /> {w.back}
                  </button>

                  {step < TOTAL_STEPS && (
                    <button
                      type="button"
                      disabled={step >= lastReachableStep}
                      onClick={() => setStep(step + 1)}
                      className="gh-button gh-button-gold"
                    >
                      {w.next} <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </section>
            )}

          </div>

          <aside className="min-w-0 space-y-4">
            <section className="gh-panel gh-backup">
              <button
                type="button"
                aria-expanded={backupOpen}
                aria-controls="report-backup"
                onClick={() => setBackupOpen((open) => !open)}
                className="flex w-full items-center gap-3 p-4 text-left"
              >
                <span className="gh-demo-icon shrink-0"><MessageSquareText size={19} aria-hidden="true" /></span>
                <span className="min-w-0 flex-1">
                  <strong className="block text-sm">{w.backupDrawer}</strong>
                  <small className="font-mono text-[var(--gh-muted)]">
                    {displayedSmsString && `${displayedSmsString.length}/160`}
                    {pendingQueue.length > 0 && ` ${t.queueTitle} (${pendingQueue.length})`}
                  </small>
                </span>
                {backupOpen ? <ChevronUp size={17} aria-hidden="true" /> : <ChevronDown size={17} aria-hidden="true" />}
              </button>

              <div id="report-backup" hidden={!backupOpen} className="space-y-4 border-t border-[var(--gh-border)] p-4">
                {displayedSmsString ? (
                  <div>
                    <p className="text-sm text-slate-600">{t.smsSubtitle}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <code className="block min-w-0 flex-1 break-all rounded-lg border border-slate-200 bg-slate-50 p-2.5 font-mono text-xs text-slate-900">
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
                ) : (
                  <p className="text-sm text-[var(--gh-muted)]">{w.smsUnavailable}</p>
                )}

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
            </section>

            <div className="gh-panel p-4">
              <p className="mb-2 flex items-center gap-2 text-sm font-bold">
                {isOfflineEffective ? <WifiOff size={17} aria-hidden="true" /> : <Wifi size={17} aria-hidden="true" />}
                {browserOffline ? t.offlineBannerTitle : simulatedOffline ? t.toggleOfflineSim : t.toggleOfflineOnline}
              </p>
              <button
                type="button"
                aria-pressed={simulatedOffline}
                onClick={() => setSimulatedOffline((offline) => !offline)}
                className="gh-button gh-button-light w-full"
              >
                {simulatedOffline ? w.onlineControl : w.offlineControl}
              </button>
            </div>

            <p className="gh-report-disclaimer">{t.prototypeDisclaimer}</p>
          </aside>
        </div>
      </main>
    </div>
  );
}
