'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ClipboardPlus, MapPin, Radio, RotateCcw, Stethoscope } from 'lucide-react';
import { Brand } from '../../components/Brand';
import { ErDeskView } from '../../components/ErDeskView';
import { WhyThisHospitalCard } from '../../components/WhyThisHospitalCard';
import { REPORT_STRINGS } from '../../lib/i18nReport';
import type { IncidentRow } from '../../types/db';
import { createDemoHandover, createDemoIncident, DEMO_INCIDENT_CODE, DEMO_PRESET, demoDecision } from './scenario';
import styles from './demo.module.css';

const stages = [
  { title: 'Bystander report', icon: ClipboardPlus },
  { title: '108 Dispatch', icon: Radio },
  { title: 'Receiving ER', icon: Stethoscope },
];
const { triageInput } = DEMO_PRESET;
const { en: labels } = REPORT_STRINGS;
const sampleAnswers = [
  ['Responsiveness', labels.avpuOptions[triageInput.avpu].title],
  ['Bleeding', labels.bleedingOptions[triageInput.bleeding].title],
  ['Breathing', labels.airwayOptions[triageInput.airway].title],
  ['Crash type', labels.mechanismOptions[triageInput.mechanism]],
];

export function GuidedDemo() {
  const [stage, setStage] = useState(0);
  const [incident, setIncident] = useState<IncidentRow | null>(null);
  const [arrival, setArrival] = useState<ReturnType<typeof createDemoHandover> | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const previousStage = useRef(stage);
  const highestStage = arrival ? 2 : incident ? 1 : 0;
  const handoverComplete = incident?.status === 'handed_over';
  const { recommendedHospital, nearestHospital, triage } = demoDecision;

  useEffect(() => {
    navigator.serviceWorker?.register('/sw.js').catch(() => {});
  }, []);

  useEffect(() => {
    if (previousStage.current === stage) return;
    previousStage.current = stage;
    heading.current?.focus();
  }, [stage]);

  function sendReport() {
    if (!incident) setIncident(createDemoIncident(new Date().toISOString()));
    setStage(1);
  }

  function dispatchAmbulance() {
    if (!incident) return;
    if (!arrival) {
      const dispatchedAt = new Date().toISOString();
      const nextArrival = createDemoHandover(incident, dispatchedAt);
      setArrival(nextArrival);
      setIncident({
        ...incident,
        status: 'dispatched',
        selected_hospital_id: nextArrival.hospital.id,
        updated_at: dispatchedAt,
      });
    }
    setStage(2);
  }

  function resetDemo() {
    setIncident(null);
    setArrival(null);
    setStage(0);
  }

  return (
    <div className="gh-ops">
      <header className="gh-ops-top">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3.5 sm:px-6">
          <Brand />
          <Link href="/#demo" className="gh-button gh-button-dark">
            <ArrowLeft size={16} aria-hidden="true" /> All demo workspaces
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl space-y-5 px-4 pb-10 pt-6 sm:px-6 sm:pt-8">
        <section className={styles.intro} aria-labelledby="demo-title">
          <div>
            <p className={styles.corridor}><MapPin size={15} aria-hidden="true" /> Avalahalli · Bengaluru corridor</p>
            <h1 id="demo-title">Follow a crash from report to ER</h1>
            <p className="mt-2 max-w-xl text-sm text-stone-200">Walk through a simulated highway crash. The report and handover stay in this browser.</p>
          </div>
          <div className={styles.incident}>
            <span>Simulated incident</span>
            <strong className="font-mono">{DEMO_INCIDENT_CODE}</strong>
          </div>
        </section>

        <nav aria-label="Demo stages" className={styles.stageNav}>
          {stages.map(({ title, icon: Icon }, index) => (
            <button
              key={title}
              type="button"
              aria-current={stage === index ? 'step' : undefined}
              disabled={index > highestStage}
              onClick={() => setStage(index)}
            >
              {index < highestStage ? <Check size={18} aria-hidden="true" /> : <Icon size={18} aria-hidden="true" />}
              {title}
            </button>
          ))}
        </nav>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 ref={heading} tabIndex={-1} className={styles.stageHeading}>{stages[stage].title}</h2>
          {incident && (
            <button type="button" className="gh-button gh-button-light" onClick={resetDemo}>
              <RotateCcw size={15} aria-hidden="true" /> Restart demo
            </button>
          )}
        </div>

        {stage === 0 && (
          <section className="gh-panel p-4 sm:p-6" aria-label="Sample crash report">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold">High-speed collision</h3>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-[var(--gh-muted)]">
                  <MapPin size={15} className="shrink-0" aria-hidden="true" /> {DEMO_PRESET.locationLabel}
                </p>
              </div>
              <span className={styles.chip}><Check size={15} aria-hidden="true" /> Sample location confirmed</span>
            </div>
            <dl className={styles.answers}>
              {sampleAnswers.map(([name, value]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <button type="button" className="gh-button gh-button-gold" onClick={sendReport}>
              {incident ? 'View dispatch decision' : 'Submit sample report'} <ArrowRight size={16} aria-hidden="true" />
            </button>
          </section>
        )}

        {stage === 1 && incident && (
          <div className="space-y-4">
            <section className="gh-panel flex flex-wrap items-center justify-between gap-3 p-4 sm:p-6" aria-label="Incident triage">
              <div>
                <p className="text-sm font-semibold text-[var(--gh-muted)]">{incident.location_label}</p>
                <p className="mt-1 font-bold">Injury assessment <span className="ml-1 rounded bg-red-50 px-2 py-1 font-mono text-sm text-red-800">{triage.level} · score {triage.score}</span></p>
              </div>
              <span className={styles.chip}>{nearestHospital.travelEtaMin.toFixed(1)} min to nearest · {recommendedHospital.travelEtaMin.toFixed(1)} min to recommended</span>
            </section>
            <WhyThisHospitalCard decision={demoDecision} />
            <button type="button" className="gh-button gh-button-gold" onClick={dispatchAmbulance}>
              {arrival ? 'View receiving ER' : 'Dispatch and send mock handover'} <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        )}

        {stage === 2 && incident && arrival && (
          <div className="space-y-4">
            <div className="gh-panel flex flex-wrap items-center justify-between gap-3 p-4">
              <p className="text-sm font-semibold text-[var(--gh-muted)]">Use the readiness checklist, then acknowledge or mark the simulated handover complete.</p>
              {handoverComplete && <span role="status" className={styles.chip}><Check size={15} aria-hidden="true" /> Handover complete</span>}
            </div>
            <ErDeskView
              incidents={[incident]}
              hospitals={[arrival.hospital]}
              handovers={[arrival.handover]}
              onPatchHandover={async (_, { toggleChecklistItemId, acknowledgedByEr, markHandedOver }) => {
                const timestamp = new Date().toISOString();
                setArrival((current) => current && ({
                  ...current,
                  handover: {
                    ...current.handover,
                    pre_arrival_checklist: current.handover.pre_arrival_checklist.map((item) =>
                      item.id === toggleChecklistItemId ? { ...item, done: !item.done } : item
                    ),
                    acknowledged_by_er: acknowledgedByEr ?? current.handover.acknowledged_by_er,
                    acknowledged_at: acknowledgedByEr === undefined
                      ? current.handover.acknowledged_at
                      : acknowledgedByEr ? timestamp : null,
                    updated_at: timestamp,
                  },
                }));
                if (markHandedOver) {
                  setIncident((current) => current && ({ ...current, status: 'handed_over', updated_at: timestamp }));
                }
              }}
            />
          </div>
        )}
      </main>
    </div>
  );
}
