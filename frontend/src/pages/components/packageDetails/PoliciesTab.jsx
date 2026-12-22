import { AlertCircle, CheckCircle2, ShieldAlert } from 'lucide-react';

const PoliciesTab = ({ policies }) => {
  const { cancellationTimeline = [], sections = [], isDemoPolicy } = policies || {};

  return (
    <div className="voy-pd-section-stack">
      <section className="voy-pd-card">
        <div className="voy-pd-card-header-row">
          <div>
            <h2 className="voy-pd-section-title" style={{ marginBottom: 4 }}>
              Booking Policies &amp; Cancellation Timeline
            </h2>
            <p className="voy-pd-muted-meta">
              {isDemoPolicy
                ? 'Demonstration guidelines shown for planning. Exact supplier terms are confirmed before checkout.'
                : 'Operator terms and standard Voyantra booking conditions.'}
            </p>
          </div>
          <span className="voy-pd-policy-pill">
            {isDemoPolicy ? 'Demo / Pending Supplier Confirmation' : 'Standard Policy'}
          </span>
        </div>

        <div className="voy-pd-cancel-timeline">
          {cancellationTimeline.map((tier) => (
            <div key={tier.window} className={`voy-pd-cancel-tier is-${tier.status}`}>
              <div className="voy-pd-cancel-tier-head">
                {tier.status === 'green' ? (
                  <CheckCircle2 size={16} />
                ) : tier.status === 'amber' ? (
                  <AlertCircle size={16} />
                ) : (
                  <ShieldAlert size={16} />
                )}
                <strong>{tier.window}</strong>
              </div>
              <div className="voy-pd-cancel-refund">{tier.refund}</div>
              <p>{tier.note}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="voy-pd-policies-grid">
        {sections.map((sec) => (
          <section key={sec.id} className="voy-pd-card voy-pd-policy-card">
            <div className="voy-pd-policy-title-row">
              <h3>{sec.title}</h3>
              {!sec.verified && (
                <span className="voy-pd-pending-tag">Subject to confirmation</span>
              )}
            </div>
            <p>{sec.body}</p>
          </section>
        ))}
      </div>
    </div>
  );
};

export default PoliciesTab;
