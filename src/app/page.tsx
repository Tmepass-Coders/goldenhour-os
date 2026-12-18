'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import {
  Activity, ArrowRight, ArrowUpRight, ClipboardPlus, Hospital, LockKeyhole,
  MapPin, Navigation, Phone, Play, Radio, ShieldCheck,
} from 'lucide-react';
import { Brand } from '../components/Brand';
import { JudgeDemoBar } from '../components/JudgeDemoBar';
import styles from './home.module.css';

const workflow = [
  { title: 'Report the crash', detail: 'Share the location and what you see.', icon: ClipboardPlus },
  { title: 'Assess severity', detail: 'Flag the injury signs that need urgent care.', icon: Activity },
  { title: 'Match the hospital', detail: 'Compare travel time with trauma capability.', icon: Navigation },
  { title: 'Prepare the ER', detail: 'Send an ETA and handover before arrival.', icon: Hospital },
];

export default function HomeGatewayPage() {
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  return (
    <div className={styles.home}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Brand />
          <nav aria-label="Main navigation" className={styles.nav}>
            <a href="#how-it-works">How it works</a>
            <Link href="/demo">Guided demo</Link>
            <a href="#demo">Demo workspaces</a>
          </nav>
          <Link href="/ops/login" className="gh-button gh-button-dark">
            <LockKeyhole size={16} aria-hidden="true" /> Officials sign in
            <ArrowUpRight size={15} className="hidden sm:block" aria-hidden="true" />
          </Link>
        </div>
      </header>

      <main className={styles.main}>
        <section className={styles.hero} aria-labelledby="home-title">
          <div className={styles.heroContent}>
            <p className={styles.eyebrow}><Radio size={16} aria-hidden="true" /> CRASH RESPONSE &amp; TRAUMA ROUTING</p>
            <h1 id="home-title">Get to the right<br /><em>care faster.</em></h1>
            <p className={styles.intro}>
              Report a road crash, find a hospital equipped to treat the injuries, and give the receiving ER time to prepare.
            </p>
            <div className={styles.heroActions}>
              <Link href="/report" className="gh-button gh-button-gold">
                <ClipboardPlus size={18} aria-hidden="true" /> Report a crash <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <Link href="/demo" className="gh-button gh-button-dark">
                <Play size={16} aria-hidden="true" /> Run guided demo
              </Link>
            </div>
            <div className={styles.reportDetails}>
              <span><ShieldCheck size={15} aria-hidden="true" /> No login to report</span>
              <span lang="en">English <span aria-hidden="true">·</span> <span lang="kn">ಕನ್ನಡ</span> <span aria-hidden="true">·</span> <span lang="hi">हिन्दी</span></span>
            </div>
          </div>

          <div className={styles.prototype}><span /> Simulation</div>

          <div className={styles.location}>
            <span className={styles.locationIcon}><MapPin size={20} aria-hidden="true" /></span>
            <div>
              <p>Bengaluru North &amp; Northwest</p>
              <span>NH-44 / NH-48 corridor</span>
            </div>
          </div>
        </section>

        <aside className={styles.emergency}>
          <Phone size={17} aria-hidden="true" />
          <p><strong>In a real emergency, call 108.</strong> This prototype uses simulated hospital data.</p>
          <a href="tel:108">Call 108 <ArrowUpRight size={15} aria-hidden="true" /></a>
        </aside>

        <section id="how-it-works" className={styles.section} aria-labelledby="workflow-title">
          <div className={styles.sectionHeading}>
            <h2 id="workflow-title">From crash scene to care</h2>
            <p>How a report reaches the receiving hospital.</p>
          </div>
          <ol className={styles.workflow}>
            {workflow.map(({ title, detail, icon: Icon }) => (
              <li key={title}>
                <span className={styles.stepIcon}><Icon size={21} aria-hidden="true" /></span>
                <h3>{title}</h3>
                <p>{detail}</p>
              </li>
            ))}
          </ol>
        </section>

        <div id="demo" className={styles.section}>
          <JudgeDemoBar dark />
        </div>
      </main>

      <footer className={styles.footer}>
        <div>
          <Brand />
          <p>Hospital capabilities and capacity are simulated. Mock handovers run inside the demo.</p>
        </div>
      </footer>
    </div>
  );
}
