import type { Metadata } from 'next';
import { GuidedDemo } from './GuidedDemo';

export const metadata: Metadata = {
  title: 'Guided Demo',
  description: 'Follow one simulated Avalahalli crash from bystander report to dispatch and receiving ER.',
};

export default function GuidedDemoPage() {
  return <GuidedDemo />;
}
