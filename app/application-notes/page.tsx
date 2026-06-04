import Link from 'next/link';
import { ArrowLeft, CheckCircle2, ShieldCheck, Workflow, Wrench } from 'lucide-react';

export default function ApplicationNotesPage() {
  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-full border border-[#d4e8d0] bg-white px-4 py-2 text-sm font-semibold text-[#1a2e1f] shadow-sm transition hover:border-[#ABBF7E] hover:bg-[#f8fbf6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#72C1F2] focus-visible:ring-offset-2"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to front page
        </Link>

        <h1 className="text-3xl font-bold text-[#1a2e1f]">Read Me</h1>
        <p className="max-w-3xl text-sm text-[#5e7a65]">
          Orcas Upgrade Checker helps teams validate major upgrades for Azure Database for PostgreSQL
          and Azure Database for MySQL Flexible Server. It centralizes readiness checks, actionable
          runbooks, and logs so you can move from discovery to safe execution.
        </p>
      </div>

      <section className="grid gap-6 md:grid-cols-2">
        <article className="rounded-2xl border border-[#d4e8d0] bg-white p-6 shadow-sm">
          <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#72C1F2]/15 text-[#3a8abf]">
            <Workflow className="h-5 w-5" />
          </div>
          <h2 className="text-xl font-semibold text-[#1a2e1f]">What it does</h2>
          <ul className="mt-3 space-y-2 text-sm text-[#5e7a65]">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 text-[#86A641]" />
              Lists Azure subscriptions and discovers database servers to assess.
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 text-[#86A641]" />
              Runs upgrade-readiness checks for PostgreSQL and MySQL target versions.
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 text-[#86A641]" />
              Generates an ordered runbook with required, recommended, and conditional steps.
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 text-[#86A641]" />
              Surfaces upgrade logs and report artifacts to support audits and troubleshooting.
            </li>
          </ul>
        </article>

        <article className="rounded-2xl border border-[#d4e8d0] bg-white p-6 shadow-sm">
          <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#ABBF7E]/25 text-[#58732F]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <h2 className="text-xl font-semibold text-[#1a2e1f]">How it works in the backend</h2>
          <ul className="mt-3 space-y-2 text-sm text-[#5e7a65]">
            <li>
              API routes under <code className="rounded bg-[#f4f8f2] px-1 py-0.5">/api/*</code> proxy
              backend checks and enforce authorization before returning data.
            </li>
            <li>
              Subscription and server discovery are handled by Azure service clients and Resource Graph
              queries.
            </li>
            <li>
              Readiness engines evaluate compatibility and guardrails, then return categorized checks
              (blocking, warning, pass).
            </li>
            <li>
              The runbook endpoint composes readiness output into operational steps for pre-check,
              execution, and post-check.
            </li>
          </ul>
        </article>
      </section>

      <section className="rounded-2xl border border-[#d4e8d0] bg-white p-6 shadow-sm">
        <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#86A641]/20 text-[#58732F]">
          <Wrench className="h-5 w-5" />
        </div>
        <h2 className="text-xl font-semibold text-[#1a2e1f]">Frequently Asked Questions</h2>

        <div className="mt-4 space-y-4 text-sm text-[#5e7a65]">
          <div>
            <h3 className="font-semibold text-[#1a2e1f]">Do I need Azure CLI login?</h3>
            <p>
              Yes. The app expects an authenticated Azure context. If not authenticated, API endpoints
              return a clear instruction to run <code className="rounded bg-[#f4f8f2] px-1 py-0.5">az login</code>.
            </p>
          </div>

          <div>
            <h3 className="font-semibold text-[#1a2e1f]">Does this perform the major upgrade itself?</h3>
            <p>
              No. It validates readiness, creates runbooks, and helps you execute safely. The actual
              upgrade operation is executed in Azure by your operational workflow.
            </p>
          </div>

          <div>
            <h3 className="font-semibold text-[#1a2e1f]">What engines are supported?</h3>
            <p>
              Azure Database for PostgreSQL Flexible Server and Azure Database for MySQL Flexible Server.
            </p>
          </div>

          <div>
            <h3 className="font-semibold text-[#1a2e1f]">Are runbook completion statuses persisted?</h3>
            <p>
              Not yet. Step completion/rollback in the runbook UI is currently session-state on the
              client and resets on refresh/regeneration.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
