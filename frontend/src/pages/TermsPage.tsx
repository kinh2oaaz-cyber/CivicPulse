import { Card } from '@/components/ui';

export default function TermsPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <h1 className="text-3xl font-bold text-ink-950">Terms of Use</h1>
      <p className="mt-3 text-ink-600">By using CivicPulse, you agree to these basic terms.</p>
      <div className="mt-8 space-y-5">
        <Card className="p-6 space-y-3 text-sm text-ink-700 leading-relaxed">
          <h2 className="text-base font-semibold text-ink-950">Platform purpose</h2>
          <p>CivicPulse is an independent community platform for reporting and tracking civic issues. It is not an official government service and does not guarantee response or resolution by any authority.</p>
        </Card>
        <Card className="p-6 space-y-3 text-sm text-ink-700 leading-relaxed">
          <h2 className="text-base font-semibold text-ink-950">Your responsibilities</h2>
          <p>Submit accurate, good-faith reports. Do not post illegal content, harassment, personal data, private addresses, or misleading information. You are responsible for the content you submit.</p>
        </Card>
        <Card className="p-6 space-y-3 text-sm text-ink-700 leading-relaxed">
          <h2 className="text-base font-semibold text-ink-950">Moderation</h2>
          <p>Moderators and administrators may review reports, update statuses, request clarification, and remove or reject inappropriate submissions. Moderation actions may be logged for accountability.</p>
        </Card>
        <Card className="p-6 space-y-3 text-sm text-ink-700 leading-relaxed">
          <h2 className="text-base font-semibold text-ink-950">No warranties</h2>
          <p>The platform is provided as-is. Report status and community insights are informational and based on available data. Demonstration data may be shown in demo environments and is labeled.</p>
        </Card>
      </div>
    </div>
  );
}
