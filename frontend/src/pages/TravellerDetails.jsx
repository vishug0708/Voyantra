import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Calendar, CheckCircle2, ShieldCheck, Users } from 'lucide-react';
import { fetchServerBookingDraft } from '../services/packageService';
import { formatCalendarDate } from '../utils/packageDetails/itineraryGenerator';
import { formatINR } from '../utils/packageDetails/pricingCalculator';

const TravellerDetails = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const draftId = searchParams.get('draftId') || '';

  const [draft, setDraft] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(draftId));
  const [error, setError] = useState(() =>
    draftId ? '' : 'Missing booking draft reference. Please start from a package details page.'
  );
  const [leadName, setLeadName] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!draftId) return;

    fetchServerBookingDraft(draftId)
      .then((data) => setDraft(data))
      .catch((err) => setError(err?.message || 'Unable to load booking draft.'))
      .finally(() => setLoading(false));
  }, [draftId]);

  const handleConfirmTravellers = (e) => {
    e.preventDefault();
    if (!leadName.trim() || !leadEmail.trim() || !leadPhone.trim()) {
      toast.error('Please enter lead traveller name, email, and phone.');
      return;
    }
    setSubmitted(true);
    toast.success('Traveller details saved for your server-validated quote!');
  };

  if (loading) {
    return (
      <div className="voyantra-container page-section-pad">
        <div className="page-card-surface">Loading your validated booking quote...</div>
      </div>
    );
  }

  if (error || !draft) {
    return (
      <div className="voyantra-container page-section-pad">
        <div className="page-card-surface">
          <h1 style={{ fontFamily: 'var(--font-serif)', marginBottom: 8 }}>Booking Draft Unavailable</h1>
          <p style={{ color: 'var(--muted-text)', marginBottom: 16 }}>{error}</p>
          <Link to="/tour-packages" className="btn-teal">
            Browse Tour Packages
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="voyantra-container page-section-pad">
      <button
        type="button"
        className="btn-outline-teal"
        style={{ marginBottom: 16 }}
        onClick={() => navigate(-1)}
      >
        <ArrowLeft size={15} /> Back to Package Details
      </button>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(280px, 0.9fr)', gap: 24 }}>
        <section className="page-card-surface">
          <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.75rem', marginBottom: 6 }}>
            Traveller Details
          </h1>
          <p style={{ color: 'var(--muted-text)', marginBottom: 18 }}>
            Draft ID: <strong>{draft.draft_id}</strong> · Server-validated INR quote
          </p>

          {submitted ? (
            <div style={{ background: '#eaf7f4', padding: 18, borderRadius: 12, color: '#00484b' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, marginBottom: 6 }}>
                <CheckCircle2 size={18} /> Traveller details recorded
              </div>
              <p style={{ fontSize: '0.9rem' }}>
                Lead traveller <strong>{leadName}</strong> ({leadEmail}, {leadPhone}) is attached to quote{' '}
                <strong>{draft.draft_id}</strong>. Payment collection is held until final supplier slot confirmation.
              </p>
            </div>
          ) : (
            <form onSubmit={handleConfirmTravellers} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label htmlFor="td-name" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
                  Lead Traveller Full Name
                </label>
                <input
                  id="td-name"
                  type="text"
                  required
                  value={leadName}
                  onChange={(e) => setLeadName(e.target.value)}
                  placeholder="As per government ID / passport"
                  style={{ width: '100%', height: 42, padding: '0 12px', borderRadius: 8, border: '1px solid #bfc5c4' }}
                />
              </div>
              <div>
                <label htmlFor="td-email" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
                  Contact Email
                </label>
                <input
                  id="td-email"
                  type="email"
                  required
                  value={leadEmail}
                  onChange={(e) => setLeadEmail(e.target.value)}
                  placeholder="you@example.com"
                  style={{ width: '100%', height: 42, padding: '0 12px', borderRadius: 8, border: '1px solid #bfc5c4' }}
                />
              </div>
              <div>
                <label htmlFor="td-phone" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
                  Mobile Number
                </label>
                <input
                  id="td-phone"
                  type="tel"
                  required
                  value={leadPhone}
                  onChange={(e) => setLeadPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  style={{ width: '100%', height: 42, padding: '0 12px', borderRadius: 8, border: '1px solid #bfc5c4' }}
                />
              </div>
              <button type="submit" className="btn-teal" style={{ alignSelf: 'flex-start' }}>
                <ShieldCheck size={16} /> Save &amp; Review Booking Draft
              </button>
            </form>
          )}
        </section>

        <aside className="page-card-surface" style={{ alignSelf: 'start' }}>
          <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.25rem', marginBottom: 10 }}>
            {draft.package_title}
          </h2>
          <p style={{ fontSize: '0.88rem', color: 'var(--muted-text)', marginBottom: 12 }}>
            <Calendar size={14} style={{ display: 'inline', verticalAlign: '-2px' }} />{' '}
            {formatCalendarDate(String(draft.travel_date).slice(0, 10))}
            <br />
            <Users size={14} style={{ display: 'inline', verticalAlign: '-2px' }} /> {draft.adults} Adults
            {draft.children > 0 ? `, ${draft.children} Children` : ''}
          </p>
          <div style={{ borderTop: '1px solid #e2e5e4', paddingTop: 12, display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: '1.15rem', color: '#00484b' }}>
            <span>Server-Validated Total</span>
            <span>{formatINR(draft.total_amount)}</span>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default TravellerDetails;
