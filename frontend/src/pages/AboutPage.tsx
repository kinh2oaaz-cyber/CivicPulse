import { Card } from '@/components/ui';
import { ShieldCheck, MapPin, BarChart3, Users } from 'lucide-react';

export default function AboutPage() {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <p className="text-sm font-semibold text-brand-800 mb-2">About CivicPulse</p>
      <h1 className="text-4xl font-bold text-ink-950">Smarter communities. Better cities.</h1>
      <p className="mt-5 text-lg text-ink-600 max-w-3xl">
        CivicPulse is an independent civic reporting and community intelligence platform. It helps citizens report local infrastructure problems, discover nearby issues, and track transparent progress.
      </p>

      <div className="mt-10 grid md:grid-cols-2 gap-5">
        {[
          { icon: MapPin, title: 'Location-aware reporting', desc: 'Reports are pinned to real locations so communities can see where issues cluster and recur.' },
          { icon: Users, title: 'Community participation', desc: 'Citizens can support and follow reports, making shared concerns visible without exaggeration.' },
          { icon: BarChart3, title: 'Deterministic community intelligence', desc: 'Insights are calculated from real database records using transparent rules (distance, category, keyword overlap, SQL aggregations). No AI.' },
          { icon: ShieldCheck, title: 'Transparent moderation', desc: 'Status changes are reviewed by moderators/admins and recorded in a public timeline and audit log.' },
        ].map(item => (
          <Card key={item.title} className="p-6">
            <item.icon className="h-6 w-6 text-brand-800 mb-3" />
            <h2 className="font-semibold text-ink-950">{item.title}</h2>
            <p className="mt-2 text-sm text-ink-600 leading-relaxed">{item.desc}</p>
          </Card>
        ))}
      </div>

      <Card className="p-6 mt-8 bg-ink-50">
        <h2 className="font-semibold text-ink-950">Independence & honesty</h2>
        <p className="mt-2 text-sm text-ink-700 leading-relaxed">
          CivicPulse is not an official government complaint portal. Submitting a report on CivicPulse does not guarantee action by an authority. The platform is designed to organize community information transparently and responsibly.
        </p>
      </Card>
    </div>
  );
}
