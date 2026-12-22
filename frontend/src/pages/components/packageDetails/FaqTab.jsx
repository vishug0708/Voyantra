import { useMemo, useState } from 'react';
import { ChevronDown, Mail, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { FAQ_CATEGORIES } from '../../../utils/packageDetails/packagePoliciesAndFaq';

const FaqTab = ({ faqs = [] }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('All FAQs');
  const [openFaqId, setOpenFaqId] = useState(() => faqs[0]?.id || 'faq-1');

  const filteredFaqs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return faqs.filter((item) => {
      const catMatch = activeCategory === 'All FAQs' || item.category === activeCategory;
      const textMatch =
        !q ||
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [faqs, activeCategory, searchQuery]);

  return (
    <div className="voy-pd-section-stack">
      <section className="voy-pd-card">
        <h2 className="voy-pd-section-title" style={{ marginBottom: 12 }}>
          Frequently Asked Questions
        </h2>

        <div className="voy-pd-faq-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search questions about this trip..."
            aria-label="Search questions about this trip"
          />
        </div>

        <div className="voy-pd-faq-chips" role="tablist" aria-label="FAQ categories">
          {FAQ_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={activeCategory === cat}
              className={`voy-pd-faq-chip ${activeCategory === cat ? 'is-active' : ''}`}
              onClick={() => setActiveCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="voy-pd-faq-list">
          {filteredFaqs.length === 0 ? (
            <div className="voy-pd-faq-empty">
              No questions matched &ldquo;{searchQuery}&rdquo;. Try clearing the search filter.
            </div>
          ) : (
            filteredFaqs.map((faq) => {
              const isOpen = openFaqId === faq.id;
              return (
                <div key={faq.id} className={`voy-pd-faq-item ${isOpen ? 'is-open' : ''}`}>
                  <button
                    type="button"
                    className="voy-pd-faq-trigger"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                  >
                    <span>{faq.question}</span>
                    <ChevronDown
                      size={17}
                      style={{ transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}
                    />
                  </button>
                  {isOpen && (
                    <div className="voy-pd-faq-answer">
                      <p>{faq.answer}</p>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>

      <section className="voy-pd-card voy-pd-still-questions">
        <div>
          <h3>Still have questions?</h3>
          <p className="voy-pd-muted-meta">
            Our Voyantra travel desk is happy to help with custom room requests or group quotes.
          </p>
        </div>
        <div className="voy-pd-support-actions">
          <a href="mailto:support@voyantra.in" className="btn-outline-teal">
            <Mail size={15} /> support@voyantra.in
          </a>
          <Link to="/contact" className="btn-teal">
            Contact Support
          </Link>
        </div>
      </section>
    </div>
  );
};

export default FaqTab;
