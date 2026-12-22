import { useEffect, useState } from 'react';
import './voyantraHeader.css';

export function useVoyantraHeader(isHome, menuOpen) {
  const [isScrolled, setIsScrolled] = useState(() =>
    typeof window !== 'undefined' ? window.scrollY > 20 : false
  );

  useEffect(() => {
    if (!isHome) return undefined;

    const handleScroll = () => {
      const next = window.scrollY > 20;
      setIsScrolled((prev) => (prev !== next ? next : prev));
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [isHome]);

  if (!isHome) return 'solid';
  if (menuOpen) return 'mobile-open';
  return isScrolled ? 'scrolled' : 'transparent';
}

export default useVoyantraHeader;
