import { Card } from '@/components/ui';

export default function PrivacyPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <h1 className="text-3xl font-bold text-ink-950">Privacy Policy</h1>
      <p className="mt-3 text-ink-600">This page describes how CivicPulse handles data in the implemented application.</p>
      <div className="mt-8 space-y-5">
        <Card className="p-6 space-y-3 text-sm text-ink-700 leading-relaxed">
          <h2 className="text-base font-semibold text-ink-950">Information we collect</h2>
          <p><strong>Account data:</strong> email and authentication identifiers are handled by the authentication provider. CivicPulse stores a profile record (name, role, avatar URL if provided) linked to your auth user ID.</p>
          <p><strong>Reports:</strong> title, description, category, location coordinates/label, timestamps, status history, and optional images you upload.</p>
          <p><strong>Interactions:</strong> supports/follows and notifications related to your account.</p>
        </Card>
        <Card className="p-6 space-y-3 text-sm text-ink-700 leading-relaxed">
          <h2 className="text-base font-semibold text-ink-950">What is public</h2>
          <p>Public report content may include report title, description, category, location label/coordinates, images, status timeline, and support counts. Your email address is not shown publicly. Display names may appear where needed for attribution.</p>
          <p>Do not submit personal phone numbers, private home addresses, or sensitive personal data in reports.</p>
        </Card>
        <Card className="p-6 space-y-3 text-sm text-ink-700 leading-relaxed">
          <h2 className="text-base font-semibold text-ink-950">Location & images</h2>
          <p>Location is selected manually or via optional browser geolocation permission. GPS is not required. Uploaded images should show the civic issue; avoid capturing unrelated people or private property details. Image metadata handling depends on deployment configuration; the application is designed to avoid exposing sensitive metadata.</p>
        </Card>
        <Card className="p-6 space-y-3 text-sm text-ink-700 leading-relaxed">
          <h2 className="text-base font-semibold text-ink-950">Security</h2>
          <p>Access is controlled with server-side authorization and role checks. Private moderation notes are not public. Secrets (service keys/JWT secrets) must be stored in environment variables and never exposed in frontend code.</p>
        </Card>
        <Card className="p-6 space-y-3 text-sm text-ink-700 leading-relaxed">
          <h2 className="text-base font-semibold text-ink-950">No AI / no AI data sharing</h2>
          <p>CivicPulse does not use AI services. Report content is not sent to LLM or AI providers by the application.</p>
        </Card>
      </div>
    </div>
  );
}
