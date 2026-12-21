import './Loader.css';

const Loader = ({ fullPage = false, message = 'Curating your journey...' }) => {
  return (
    <div className={`voyantra-loader-wrap ${fullPage ? 'voyantra-loader-full' : ''}`} role="status">
      <div className="voyantra-spinner" aria-hidden="true" />
      {message && <p className="voyantra-loader-text">{message}</p>}
    </div>
  );
};

export default Loader;
