import { Link } from 'react-router-dom';

const PageHero = ({
  image,
  imageAlt,
  breadcrumbLabel,
  title,
  subtitle,
  variant = '',
}) => {
  return (
    <section className={`voy-page-hero ${variant ? `voy-page-hero--${variant}` : ''}`}>
      <img
        src={image}
        alt={imageAlt}
        className="voy-page-hero-img"
        loading="eager"
        decoding="async"
      />
      <div className="voy-page-hero-gradient" aria-hidden="true" />
      <div className="voy-catalog-container">
        <div className="voy-page-hero-inner">
          <nav className="voy-breadcrumb" aria-label="Breadcrumb">
            <Link to="/">Home</Link>
            <span aria-hidden="true">›</span>
            <span aria-current="page">{breadcrumbLabel}</span>
          </nav>

          <h1 className="voy-page-title">{title}</h1>
          <svg
            className="voy-title-amber-stroke"
            width="86"
            height="8"
            viewBox="0 0 86 8"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M2 5.5C26 1.5 60 1.5 84 5.5"
              stroke="#D58A12"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </svg>
          {subtitle && <p className="voy-page-subtitle">{subtitle}</p>}
        </div>
      </div>
    </section>
  );
};

export default PageHero;
