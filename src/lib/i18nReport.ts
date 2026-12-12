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
  statusLabels: Record<'triaged' | 'dispatched' | 'en_route' | 'handed_over', string>;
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
      'Your report is saved on this device and will auto-send when signal returns. You can also copy the short 2G SMS code below.',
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
    gpsDenied: 'GPS blocked — choose a nearby landmark or enter location below.',
    locationPlaceholder: 'Nearest landmark, highway, or junction',
    trafficLabel: 'Road traffic right now',
    submitOnlineBtn: 'Send Crash Alert to 108 Dispatch',
    submitOfflineBtn: 'Save Offline + Generate 2G SMS Code',
    submittingBtn: 'Sending Alert...',
    smsTitle: '2G SMS Backup Code (Works Without Data)',
    smsSubtitle:
      'Single-segment SMS (<160 chars) with zero personal info. In a dead zone, copy and text to 108 SMS desk.',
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
      'ನಿಮ್ಮ ವರದಿಯನ್ನು ಈ ಫೋನ್‌ನಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ; ನೆಟ್‌ವರ್ಕ್ ಬಂದ ತಕ್ಷಣ ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಕಳುಹಿಸಲಾಗುತ್ತದೆ. ಕೆಳಗಿನ 2G SMS ಕೋಡ್ ಕಾಪಿ ಮಾಡಿ ಕಳುಹಿಸಬಹುದು.',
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
    submitOnlineBtn: '108 ಡಿಸ್ಪ್ಯಾಚ್‌ಗೆ ತುರ್ತು ವರದಿ ಕಳುಹಿಸಿ',
    submitOfflineBtn: 'ಆಫ್‌ಲೈನ್ ಉಳಿಸಿ + 2G SMS ಕೋಡ್ ಪಡೆಯಿರಿ',
    submittingBtn: 'ಕಳುಹಿಸಲಾಗುತ್ತಿದೆ...',
    smsTitle: '2G SMS ಬ್ಯಾಕಪ್ ಕೋಡ್ (ಇಂಟರ್ನೆಟ್ ಇಲ್ಲದಿದ್ದಾಗ)',
    smsSubtitle:
      'ವೈಯಕ್ತಿಕ ಮಾಹಿತಿ ಇಲ್ಲದ 160 ಅಕ್ಷರಗಳೊಳಗಿನ SMS. ಸಿಗ್ನಲ್ ಕಡಿಮೆ ಇದ್ದಾಗ ಕಾಪಿ ಮಾಡಿ 108 ಗೆ ಕಳುಹಿಸಿ.',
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
      triaged: '108 ಡಿಸ್ಪ್ಯಾಚ್ ಸ್ವೀಕರಿಸಿದೆ (ಸೂಕ್ತ ಟ್ರಾಮಾ ಆಸ್ಪತ್ರೆ ಆಯ್ಕೆ ನಡೆಯುತ್ತಿದೆ)',
      dispatched: 'ಆಂಬ್ಯುಲೆನ್ಸ್ ಮತ್ತು ಟ್ರಾಮಾ ಆಸ್ಪತ್ರೆ ನಿಗದಿಯಾಗಿದೆ',
      en_route: 'ಆಂಬ್ಯುಲೆನ್ಸ್ ಆಸ್ಪತ್ರೆಗೆ ಸಾಗುತ್ತಿದೆ',
      handed_over: 'ರೋಗಿಯನ್ನು ಆಸ್ಪತ್ರೆಗೆ ಹಸ್ತಾಂತರಿಸಲಾಗಿದೆ',
    },
  },
};
