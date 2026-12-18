import type {
  AirwayState,
  AvpuState,
  BleedingState,
  CrashMechanism,
  ReportLanguage,
  TrafficRegime,
} from '../types';

export interface ReportStrings {
  appTitle: string;
  subtitle: string;
  homeLink: string;
  privacyBadge: string;
  privacyNote: string;
  offlineBannerTitle: string;
  offlineBannerBody: string;
  offlineSaved: string;
  toggleOfflineOnline: string;
  toggleOfflineSim: string;
  step1Title: string;
  step1Hint: string;
  step2Title: string;
  step3Title: string;
  step4Title: string;
  step5Title: string;
  useGpsBtn: string;
  gpsSuccess: string;
  gpsDenied: string;
  locationPlaceholder: string;
  trafficLabel: string;
  submitOnlineBtn: string;
  submitOfflineBtn: string;
  submittingBtn: string;
  smsTitle: string;
  smsSubtitle: string;
  copyBtn: string;
  copiedBtn: string;
  queueTitle: string;
  queueEmpty: string;
  syncNowBtn: string;
  syncingBtn: string;
  receiptTitle: string;
  receiptPrivacyNote: string;
  receiptRefreshBtn: string;
  receiptReportCode: string;
  receiptStatus: string;
  receiptMergedNote: string;
  receiptEscalatedNote: string;
  receiptNewReportBtn: string;
  safetyTitle: string;
  safetyTips: string[];
  prototypeDisclaimer: string;
  avpuOptions: Record<AvpuState, { title: string; desc: string }>;
  bleedingOptions: Record<BleedingState, { title: string; desc: string }>;
  airwayOptions: Record<AirwayState, { title: string; desc: string }>;
  mechanismOptions: Record<CrashMechanism, string>;
  trafficOptions: Record<TrafficRegime, string>;
  statusLabels: Record<'triaged' | 'dispatched' | 'en_route' | 'handed_over' | 'dismissed', string>;
}

export const REPORT_STRINGS: Record<ReportLanguage, ReportStrings> = {
  en: {
    appTitle: 'Report a Road Crash',
    subtitle: 'Plain-language emergency alert for Bengaluru North/NW corridor — No login needed',
    homeLink: 'Home',
    privacyBadge: 'ZERO PII • NO NAME / PHONE / PHOTO',
    privacyNote:
      'We do not ask for your name, phone number, Aadhaar, or photos. Only crash location and 4 injury taps are sent to 108 Dispatch.',
    offlineBannerTitle: 'No Internet / Weak Signal Mode',
    offlineBannerBody:
      'You can save a report on this device and sync it when the connection returns.',
    offlineSaved: 'Report saved to this device. It will sync when the connection returns.',
    toggleOfflineOnline: 'Online',
    toggleOfflineSim: 'Simulated Offline',
    step1Title: '1. Is the injured person awake?',
    step1Hint: 'Tap the closest match you can see right now.',
    step2Title: '2. How heavy is the bleeding?',
    step3Title: '3. How is their breathing?',
    step4Title: '4. What kind of crash happened?',
    step5Title: '5. Crash Location',
    useGpsBtn: 'Use My GPS',
    gpsSuccess: 'GPS location captured.',
    gpsDenied: 'GPS unavailable. Choose a nearby corridor landmark.',
    locationPlaceholder: 'Nearest landmark, highway, or junction',
    trafficLabel: 'Road traffic right now',
    submitOnlineBtn: 'Submit demo report',
    submitOfflineBtn: 'Save Offline + Generate 2G SMS Code',
    submittingBtn: 'Sending Alert...',
    smsTitle: '2G SMS Backup Code (Works Without Data)',
    smsSubtitle:
      'Copy this SMS code and paste it into the dispatch demo to try the fallback.',
    copyBtn: 'Copy SMS',
    copiedBtn: 'Copied',
    queueTitle: 'Offline Queue',
    queueEmpty: 'No pending offline alerts on this device.',
    syncNowBtn: 'Sync Now',
    syncingBtn: 'Syncing...',
    receiptTitle: 'Your Report Receipt (Private to This Device)',
    receiptPrivacyNote:
      'This receipt shows only the status of your own report. Other crashes and hospital data stay restricted to 108 & hospital staff.',
    receiptRefreshBtn: 'Refresh Status',
    receiptReportCode: 'Report Code',
    receiptStatus: 'Dispatch Status',
    receiptMergedNote: 'Linked with another nearby report for the same crash scene.',
    receiptEscalatedNote: 'Urgency automatically escalated from combined scene reports.',
    receiptNewReportBtn: 'Submit Another Report',
    safetyTitle: 'Basic Scene Safety While Waiting (Non-Diagnostic)',
    safetyTips: [
      'Keep yourself safe first: move away from oncoming traffic and turn on vehicle hazard lights.',
      'Do not move the injured person’s head, neck, or back unless there is immediate fire or traffic danger.',
      'If there is heavy external bleeding, apply firm steady pressure with a clean cloth.',
      'Call 108 directly if you have voice signal — this web app is a hackathon prototype.',
    ],
    prototypeDisclaimer:
      'Hackathon Prototype Notice: Hospital readiness statuses in the official dashboard are SIMULATED and not connected to live 108 or e-DAR systems. In a real emergency, always dial 108.',
    avpuOptions: {
      A: { title: 'Awake & talking', desc: 'Eyes open, answers clearly' },
      V: { title: 'Groggy / answers voice', desc: 'Wakes up when you call loudly' },
      P: { title: 'Only reacts to touch', desc: 'Does not speak, reacts only to pain' },
      U: { title: 'Unconscious', desc: 'Not waking up or responding at all' },
    },
    bleedingOptions: {
      NONE: { title: 'No heavy bleeding', desc: 'Scrapes or no visible blood' },
      CONTROLLED: { title: 'Bleeding, slows with cloth', desc: 'Can be pressed with clean cloth' },
      SEVERE_UNCONTROLLED: { title: 'Heavy / spurting blood', desc: 'Pooling fast or won’t stop' },
    },
    airwayOptions: {
      CLEAR: { title: 'Breathing normally', desc: 'Regular, quiet breathing' },
      COMPROMISED: { title: 'Struggling / noisy breath', desc: 'Gasping, gurgling, or labored' },
      OBSTRUCTED: { title: 'Not breathing / blocked', desc: 'No chest movement or airway blocked' },
    },
    mechanismOptions: {
      LOW_SPEED_FALL: 'Minor / low-speed fall',
      TWO_WHEELER_MODERATE: 'Two-wheeler / bike crash',
      HIGH_SPEED_COLLISION: 'High-speed highway collision',
      PEDESTRIAN_STRUCK: 'Pedestrian hit by vehicle',
      EJECTION_OR_ROLLOVER: 'Vehicle rollover / person thrown out',
    },
    trafficOptions: {
      FREE_FLOW: 'Clear / moving fast',
      MODERATE: 'Moderate traffic',
      PEAK_CONGESTION: 'Heavy jam / rush hour',
    },
    statusLabels: {
      dismissed: 'Dispatcher dismissed this report.',
      triaged: 'Received by 108 Dispatch (Selecting Best Trauma Hospital)',
      dispatched: 'Ambulance & Trauma Hospital Assigned',
      en_route: 'Ambulance En Route to Hospital',
      handed_over: 'Patient Handed Over at Receiving ER',
    },
  },
  kn: {
    appTitle: 'ರಸ್ತೆ ಅಪಘಾತ ವರದಿ ಮಾಡಿ',
    subtitle: 'ಬೆಂಗಳೂರು ಉತ್ತರ/ವಾಯುವ್ಯ ಹೆದ್ದಾರಿ ತುರ್ತು ಮಾಹಿತಿ — ಲಾಗಿನ್ ಅಗತ್ಯವಿಲ್ಲ',
    homeLink: 'ಮುಖಪುಟ',
    privacyBadge: 'ವೈಯಕ್ತಿಕ ಮಾಹಿತಿ ಇಲ್ಲ • ಹೆಸರು / ಫೋನ್ / ಫೋಟೋ ಇಲ್ಲ',
    privacyNote:
      'ನಾವು ನಿಮ್ಮ ಹೆಸರು, ಫೋನ್ ಸಂಖ್ಯೆ, ಆಧಾರ್ ಅಥವಾ ಫೋಟೋ ಕೇಳುವುದಿಲ್ಲ. ಅಪಘಾತದ ಸ್ಥಳ ಮತ್ತು 4 ಗಾಯದ ವಿವರಗಳು ಮಾತ್ರ 108 ಡಿಸ್ಪ್ಯಾಚ್‌ಗೆ ಕಳುಹಿಸಲಾಗುತ್ತದೆ.',
    offlineBannerTitle: 'ಇಂಟರ್ನೆಟ್ ಇಲ್ಲ / ಕಡಿಮೆ ಸಿಗ್ನಲ್ ಮೋಡ್',
    offlineBannerBody:
      'ವರದಿಯನ್ನು ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಸಿ. ಸಂಪರ್ಕ ಮರಳಿದಾಗ ವರದಿ ಸಿಂಕ್ ಆಗುತ್ತದೆ.',
    offlineSaved: 'ವರದಿಯನ್ನು ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ. ಸಂಪರ್ಕ ಮರಳಿದಾಗ ಅದು ಸಿಂಕ್ ಆಗುತ್ತದೆ.',
    toggleOfflineOnline: 'ಆನ್‌ಲೈನ್',
    toggleOfflineSim: 'ಆಫ್‌ಲೈನ್ ಪರೀಕ್ಷೆ',
    step1Title: '1. ಗಾಯಗೊಂಡ ವ್ಯಕ್ತಿ ಎಚ್ಚರವಾಗಿದ್ದಾರೆಯೇ?',
    step1Hint: 'ಈಗ ನಿಮಗೆ ಕಾಣುತ್ತಿರುವ ಸರಿಯಾದ ಆಯ್ಕೆಯನ್ನು ಒತ್ತಿರಿ.',
    step2Title: '2. ರಕ್ತಸ್ರಾವ ಎಷ್ಟು ತೀವ್ರವಾಗಿದೆ?',
    step3Title: '3. ಉಸಿರಾಟ ಹೇಗಿದೆ?',
    step4Title: '4. ಯಾವ ರೀತಿಯ ಅಪಘಾತವಾಗಿದೆ?',
    step5Title: '5. ಅಪಘಾತದ ಸ್ಥಳ',
    useGpsBtn: 'ನನ್ನ GPS ಬಳಸಿ',
    gpsSuccess: 'GPS ಸ್ಥಳವನ್ನು ಪಡೆಯಲಾಗಿದೆ.',
    gpsDenied: 'GPS ಅನುಮತಿ ಇಲ್ಲ — ಕೆಳಗಿನ ಹತ್ತಿರದ ಸ್ಥಳವನ್ನು ಆಯ್ಕೆಮಾಡಿ.',
    locationPlaceholder: 'ಹತ್ತಿರದ ಹೆದ್ದಾರಿ, ಜಂಕ್ಷನ್ ಅಥವಾ ಗುರುತು',
    trafficLabel: 'ಈಗಿನ ರಸ್ತೆ ಟ್ರಾಫಿಕ್',
    submitOnlineBtn: 'ಡೆಮೋ ವರದಿ ಸಲ್ಲಿಸಿ',
    submitOfflineBtn: 'ಆಫ್‌ಲೈನ್ ಉಳಿಸಿ + 2G SMS ಕೋಡ್ ಪಡೆಯಿರಿ',
    submittingBtn: 'ಕಳುಹಿಸಲಾಗುತ್ತಿದೆ...',
    smsTitle: '2G SMS ಬ್ಯಾಕಪ್ ಕೋಡ್ (ಇಂಟರ್ನೆಟ್ ಇಲ್ಲದಿದ್ದಾಗ)',
    smsSubtitle:
      'ಬ್ಯಾಕಪ್ ಪರೀಕ್ಷಿಸಲು ಈ SMS ಕೋಡ್ ಅನ್ನು ಕಾಪಿ ಮಾಡಿ ಡಿಸ್ಪ್ಯಾಚ್ ಡೆಮೋದಲ್ಲಿ ಅಂಟಿಸಿ.',
    copyBtn: 'SMS ಕಾಪಿ ಮಾಡಿ',
    copiedBtn: 'ಕಾಪಿ ಆಗಿದೆ',
    queueTitle: 'ಆಫ್‌ಲೈನ್ ಕ್ಯೂ',
    queueEmpty: 'ಬಾಕಿ ಇರುವ ಆಫ್‌ಲೈನ್ ವರದಿಗಳಿಲ್ಲ.',
    syncNowBtn: 'ಈಗ ಸಿಂಕ್ ಮಾಡಿ',
    syncingBtn: 'ಸಿಂಕ್ ಆಗುತ್ತಿದೆ...',
    receiptTitle: 'ನಿಮ್ಮ ವರದಿ ರಸೀದಿ (ಈ ಸಾಧನಕ್ಕೆ ಮಾತ್ರ)',
    receiptPrivacyNote:
      'ಈ ರಸೀದಿ ನಿಮ್ಮ ವರದಿಯ ಸ್ಥಿತಿಯನ್ನು ಮಾತ್ರ ತೋರಿಸುತ್ತದೆ. ಇತರ ಅಪಘಾತಗಳು ಮತ್ತು ಆಸ್ಪತ್ರೆ ವಿವರಗಳು ಅಧಿಕಾರಿಗಳಿಗೆ ಮಾತ್ರ ಸೀಮಿತವಾಗಿವೆ.',
    receiptRefreshBtn: 'ಸ್ಥಿತಿ ನವೀಕರಿಸಿ',
    receiptReportCode: 'ವರದಿ ಸಂಖ್ಯೆ',
    receiptStatus: 'ಡಿಸ್ಪ್ಯಾಚ್ ಸ್ಥಿತಿ',
    receiptMergedNote: 'ಇದೇ ಅಪಘಾತದ ಹತ್ತಿರದ ಇನ್ನೊಂದು ವರದಿಯೊಂದಿಗೆ ವಿಲೀನಗೊಳಿಸಲಾಗಿದೆ.',
    receiptEscalatedNote: 'ಜಂಟಿ ವರದಿಗಳ ಆಧಾರದ ಮೇಲೆ ತುರ್ತು ಮಟ್ಟವನ್ನು ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಹೆಚ್ಚಿಸಲಾಗಿದೆ.',
    receiptNewReportBtn: 'ಮತ್ತೊಂದು ವರದಿ ಸಲ್ಲಿಸಿ',
    safetyTitle: 'ಸಹಾಯ ಬರುವವರೆಗೆ ಮೂಲಭೂತ ಸುರಕ್ಷತಾ ಸಲಹೆಗಳು',
    safetyTips: [
      'ಮೊದಲು ನಿಮ್ಮ ಸುರಕ್ಷತೆ ನೋಡಿಕೊಳ್ಳಿ: ವಾಹನ ಸಂಚಾರದಿಂದ ದೂರ ನಿಲ್ಲಿರಿ ಮತ್ತು ಹಜಾರ್ಡ್ ಲೈಟ್ ಹಾಕಿರಿ.',
      'ಬೆಂಕಿ ಅಥವಾ ವಾಹನದ ಅಪಾಯ ಇಲ್ಲದಿದ್ದರೆ ಗಾಯಗೊಂಡವರ ತಲೆ, ಕುತ್ತಿಗೆ ಅಥವಾ ಬೆನ್ನನ್ನು ಅಲುಗಾಡಿಸಬೇಡಿ.',
      'ತೀವ್ರ ರಕ್ತಸ್ರಾವವಿದ್ದರೆ ಸ್ವಚ್ಛವಾದ ಬಟ್ಟೆಯಿಂದ ಗಟ್ಟಿಯಾಗಿ ಒತ್ತಿ ಹಿಡಿಯಿರಿ.',
      'ಧ್ವನಿ ಕರೆ ಸಿಗ್ನಲ್ ಇದ್ದರೆ ನೇರವಾಗಿ 108 ಗೆ ಕರೆ ಮಾಡಿ — ಇದು ಹ್ಯಾಕಥಾನ್ ಪ್ರೋಟೋಟೈಪ್ ಆಗಿದೆ.',
    ],
    prototypeDisclaimer:
      'ಪ್ರೋಟೋಟೈಪ್ ಸೂಚನೆ: ಡ್ಯಾಶ್‌ಬೋರ್ಡ್‌ನಲ್ಲಿರುವ ಆಸ್ಪತ್ರೆ ಸ್ಥಿತಿಗಳು SIMULATED ಆಗಿವೆ ಮತ್ತು ನೈಜ 108 ಅಥವಾ e-DAR ವ್ಯವಸ್ಥೆಗೆ ಸಂಪರ್ಕ ಹೊಂದಿಲ್ಲ. ನಿಜವಾದ ತುರ್ತು ಪರಿಸ್ಥಿತಿಯಲ್ಲಿ 108 ಗೆ ಕರೆ ಮಾಡಿ.',
    avpuOptions: {
      A: { title: 'ಎಚ್ಚರವಾಗಿದ್ದಾರೆ / ಮಾತಾಡುತ್ತಿದ್ದಾರೆ', desc: 'ಕಣ್ಣು ತೆರೆದಿದೆ, ಸ್ಪಷ್ಟವಾಗಿ ಉತ್ತರಿಸುತ್ತಾರೆ' },
      V: { title: 'ಮಂಪರು / ಕರೆದಾಗ ಸ್ಪಂದನೆ', desc: 'ಜೋರಾಗಿ ಕರೆದಾಗ ಮಾತ್ರ ಉತ್ತರಿಸುತ್ತಾರೆ' },
      P: { title: 'ಮುಟ್ಟಿದಾಗ ಮಾತ್ರ ಸ್ಪಂದನೆ', desc: 'ಮಾತಾಡುವುದಿಲ್ಲ, ನೋವಿಗೆ ಮಾತ್ರ ಪ್ರತಿಕ್ರಿಯೆ' },
      U: { title: 'ಪ್ರಜ್ಞಾಹೀನರಾಗಿದ್ದಾರೆ', desc: 'ಯಾವುದೇ ಪ್ರತಿಕ್ರಿಯೆ ಇಲ್ಲ' },
    },
    bleedingOptions: {
      NONE: { title: 'ತೀವ್ರ ರಕ್ತಸ್ರಾವ ಇಲ್ಲ', desc: 'ಸಣ್ಣ ಗಾಯ ಅಥವಾ ರಕ್ತ ಕಾಣಿಸುತ್ತಿಲ್ಲ' },
      CONTROLLED: { title: 'ರಕ್ತಸ್ರಾವವಿದೆ (ಬಟ್ಟೆಯಿಂದ ನಿಲ್ಲುತ್ತಿದೆ)', desc: 'ಒತ್ತಿ ಹಿಡಿದಾಗ ಕಡಿಮೆಯಾಗುತ್ತದೆ' },
      SEVERE_UNCONTROLLED: { title: 'ತೀವ್ರ / ನಿಲ್ಲದ ರಕ್ತಸ್ರಾವ', desc: 'ವೇಗವಾಗಿ ರಕ್ತ ಹರಿಯುತ್ತಿದೆ' },
    },
    airwayOptions: {
      CLEAR: { title: 'ಸಾಮಾನ್ಯ ಉಸಿರಾಟ', desc: 'ಸಹಜವಾಗಿ ಉಸಿರಾಡುತ್ತಿದ್ದಾರೆ' },
      COMPROMISED: { title: 'ಉಸಿರಾಟಕ್ಕೆ ತೊಂದರೆ / ಶಬ್ದ', desc: 'ಕಷ್ಟಪಟ್ಟು ಉಸಿರಾಡುತ್ತಿದ್ದಾರೆ' },
      OBSTRUCTED: { title: 'ಉಸಿರಾಟ ನಿಂತಿದೆ / ಅಡಚಣೆ', desc: 'ಎದೆ ಚಲನೆ ಇಲ್ಲ ಅಥವಾ ಶ್ವಾಸನಾಳ ಬಂದ್' },
    },
    mechanismOptions: {
      LOW_SPEED_FALL: 'ಸಣ್ಣ / ನಿಧಾನ ವೇಗದ ಬೀಳುವಿಕೆ',
      TWO_WHEELER_MODERATE: 'ದ್ವಿಚಕ್ರ ವಾಹನ ಅಪಘಾತ',
      HIGH_SPEED_COLLISION: 'ಹೆದ್ದಾರಿಯಲ್ಲಿ ಅತಿ ವೇಗದ ಡಿಕ್ಕಿ',
      PEDESTRIAN_STRUCK: 'ಪಾದಚಾರಿಗೆ ವಾಹನ ಡಿಕ್ಕಿ',
      EJECTION_OR_ROLLOVER: 'ವಾಹನ ಪಲ್ಟಿ / ಹೊರಗೆ ಎಸೆಯಲ್ಪಟ್ಟಿದ್ದಾರೆ',
    },
    trafficOptions: {
      FREE_FLOW: 'ರಸ್ತೆ ಖಾಲಿ / ವೇಗದ ಸಂಚಾರ',
      MODERATE: 'ಸಾಧಾರಣ ಟ್ರಾಫಿಕ್',
      PEAK_CONGESTION: 'ತೀವ್ರ ಟ್ರಾಫಿಕ್ ಜಾಮ್',
    },
    statusLabels: {
      dismissed: 'ಡಿಸ್ಪ್ಯಾಚರ್ ಈ ವರದಿಯನ್ನು ಮುಚ್ಚಿದ್ದಾರೆ.',
      triaged: '108 ಡಿಸ್ಪ್ಯಾಚ್ ಸ್ವೀಕರಿಸಿದೆ (ಸೂಕ್ತ ಟ್ರಾಮಾ ಆಸ್ಪತ್ರೆ ಆಯ್ಕೆ ನಡೆಯುತ್ತಿದೆ)',
      dispatched: 'ಆಂಬ್ಯುಲೆನ್ಸ್ ಮತ್ತು ಟ್ರಾಮಾ ಆಸ್ಪತ್ರೆ ನಿಗದಿಯಾಗಿದೆ',
      en_route: 'ಆಂಬ್ಯುಲೆನ್ಸ್ ಆಸ್ಪತ್ರೆಗೆ ಸಾಗುತ್ತಿದೆ',
      handed_over: 'ರೋಗಿಯನ್ನು ಆಸ್ಪತ್ರೆಗೆ ಹಸ್ತಾಂತರಿಸಲಾಗಿದೆ',
    },
  },
  hi: {
    appTitle: 'सड़क दुर्घटना की रिपोर्ट करें',
    subtitle: 'बेंगलुरु उत्तर/वायव्य हाईवे आपातकालीन अलर्ट — लॉगिन की आवश्यकता नहीं',
    homeLink: 'होम',
    privacyBadge: 'कोई निजी जानकारी नहीं • नाम / फोन / फोटो नहीं',
    privacyNote:
      'हम आपका नाम, फोन नंबर, आधार या फोटो नहीं मांगते। केवल दुर्घटना का स्थान और चोट के 4 विवरण 108 डिस्पैच को भेजे जाते हैं।',
    offlineBannerTitle: 'इंटरनेट नहीं / कम सिग्नल मोड',
    offlineBannerBody:
      'आप रिपोर्ट इस डिवाइस पर सहेज सकते हैं। कनेक्शन लौटने पर रिपोर्ट सिंक होगी।',
    offlineSaved: 'रिपोर्ट इस डिवाइस पर सहेजी गई है। कनेक्शन लौटने पर यह सिंक होगी।',
    toggleOfflineOnline: 'ऑनलाइन',
    toggleOfflineSim: 'ऑफ़लाइन टेस्ट',
    step1Title: '1. क्या घायल व्यक्ति होश में है?',
    step1Hint: 'अभी जो सबसे सही दिख रहा है, उस पर टैप करें।',
    step2Title: '2. खून कितना बह रहा है?',
    step3Title: '3. उनकी सांस कैसी चल रही है?',
    step4Title: '4. किस तरह की दुर्घटना हुई है?',
    step5Title: '5. दुर्घटना का स्थान',
    useGpsBtn: 'मेरा GPS उपयोग करें',
    gpsSuccess: 'GPS लोकेशन मिल गई है।',
    gpsDenied: 'GPS उपलब्ध नहीं है। नीचे कॉरिडोर का कोई नज़दीकी स्थान चुनें।',
    locationPlaceholder: 'नज़दीकी हाईवे, जंक्शन या पहचान चिह्न',
    trafficLabel: 'अभी सड़क पर ट्रैफिक',
    submitOnlineBtn: 'डेमो रिपोर्ट भेजें',
    submitOfflineBtn: 'ऑफ़लाइन सहेजें + 2G SMS कोड बनाएं',
    submittingBtn: 'अलर्ट भेजा जा रहा है...',
    smsTitle: '2G SMS बैकअप कोड (बिना इंटरनेट के काम करता है)',
    smsSubtitle:
      'बैकअप आज़माने के लिए यह SMS कोड कॉपी करके डिस्पैच डेमो में पेस्ट करें।',
    copyBtn: 'SMS कॉपी करें',
    copiedBtn: 'कॉपी हो गया',
    queueTitle: 'ऑफ़लाइन कतार',
    queueEmpty: 'इस डिवाइस पर कोई लंबित ऑफ़लाइन अलर्ट नहीं है।',
    syncNowBtn: 'अभी सिंक करें',
    syncingBtn: 'सिंक हो रहा है...',
    receiptTitle: 'आपकी रिपोर्ट रसीद (केवल इस डिवाइस पर)',
    receiptPrivacyNote:
      'यह रसीद केवल आपकी रिपोर्ट की स्थिति दिखाती है। अन्य दुर्घटनाएं और अस्पताल का डेटा केवल 108 व अस्पताल स्टाफ के लिए है।',
    receiptRefreshBtn: 'स्थिति अपडेट करें',
    receiptReportCode: 'रिपोर्ट कोड',
    receiptStatus: 'डिस्पैच स्थिति',
    receiptMergedNote: 'इसी दुर्घटना स्थल की एक अन्य नज़दीकी रिपोर्ट के साथ जोड़ा गया।',
    receiptEscalatedNote: 'संयुक्त रिपोर्टों के आधार पर आपातकालीन स्तर स्वतः बढ़ा दिया गया है।',
    receiptNewReportBtn: 'एक और रिपोर्ट भेजें',
    safetyTitle: 'मदद आने तक बुनियादी सुरक्षा सुझाव',
    safetyTips: [
      'पहले अपनी सुरक्षा सुनिश्चित करें: तेज़ ट्रैफिक से दूर हटें और वाहन की हैज़र्ड लाइट चालू करें।',
      'आग या वाहन के तुरंत खतरे के बिना घायल व्यक्ति के सिर, गर्दन या पीठ को न हिलाएं।',
      'यदि तेज़ खून बह रहा है, तो साफ कपड़े से लगातार मज़बूत दबाव बनाए रखें।',
      'वॉइस कॉल सिग्नल होने पर सीधे 108 पर कॉल करें — यह एक हैकथॉन प्रोटोटाइप है।',
    ],
    prototypeDisclaimer:
      'प्रोटोटाइप सूचना: डैशबोर्ड में अस्पताल की स्थिति SIMULATED है और वास्तविक 108 या e-DAR से जुड़ी नहीं है। वास्तविक आपातकाल में हमेशा 108 डायल करें।',
    avpuOptions: {
      A: { title: 'होश में हैं और बात कर रहे हैं', desc: 'आंखें खुली हैं, साफ जवाब दे रहे हैं' },
      V: { title: 'सुस्त हैं / आवाज़ पर जवाब', desc: 'ज़ोर से बुलाने पर ही आंख खोलते हैं' },
      P: { title: 'केवल छूने / दर्द पर प्रतिक्रिया', desc: 'बोल नहीं रहे, केवल दर्द पर हरकत' },
      U: { title: 'बेहोश हैं', desc: 'कोई प्रतिक्रिया नहीं दे रहे' },
    },
    bleedingOptions: {
      NONE: { title: 'तेज़ खून नहीं बह रहा', desc: 'हल्की खरोंच या खून नहीं दिख रहा' },
      CONTROLLED: { title: 'खून बह रहा है, कपड़े से रुक रहा है', desc: 'साफ कपड़े से दबाने पर धीमा हो रहा है' },
      SEVERE_UNCONTROLLED: { title: 'तेज़ / लगातार खून बह रहा है', desc: 'तेज़ी से खून जमा हो रहा है या रुक नहीं रहा' },
    },
    airwayOptions: {
      CLEAR: { title: 'सामान्य सांस चल रही है', desc: 'शांत और नियमित सांस' },
      COMPROMISED: { title: 'सांस लेने में तकलीफ / आवाज़', desc: 'हांफ रहे हैं या घरघराहट की आवाज़' },
      OBSTRUCTED: { title: 'सांस नहीं चल रही / रुकावट', desc: 'सीने में हलचल नहीं या सांस नली बंद' },
    },
    mechanismOptions: {
      LOW_SPEED_FALL: 'हल्की / धीमी गति से गिरना',
      TWO_WHEELER_MODERATE: 'दोपहिया / बाइक दुर्घटना',
      HIGH_SPEED_COLLISION: 'हाईवे पर तेज़ रफ्तार टक्कर',
      PEDESTRIAN_STRUCK: 'पैदल यात्री को वाहन की टक्कर',
      EJECTION_OR_ROLLOVER: 'वाहन पलटना / व्यक्ति बाहर गिरना',
    },
    trafficOptions: {
      FREE_FLOW: 'सड़क खाली / तेज़ ट्रैफिक',
      MODERATE: 'सामान्य ट्रैफिक',
      PEAK_CONGESTION: 'भारी जाम / भीड़भाड़',
    },
    statusLabels: {
      dismissed: 'डिस्पैचर ने इस रिपोर्ट को बंद कर दिया है।',
      triaged: '108 डिस्पैच को प्राप्त (उपयुक्त ट्रॉमा अस्पताल चुना जा रहा है)',
      dispatched: 'एम्बुलेंस और ट्रॉमा अस्पताल निर्धारित',
      en_route: 'एम्बुलेंस अस्पताल के रास्ते में है',
      handed_over: 'मरीज़ को अस्पताल के ER में सौंप दिया गया',
    },
  },
};
