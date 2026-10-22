import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';

interface RouterContextType {
  path: string;
  search: string;
  hash: string;
  navigate: (to: string) => void;
  getSearchParam: (key: string) => string | null;
}

const RouterContext = createContext<RouterContextType | null>(null);

export function RouterProvider({ children }: { children: ReactNode }) {
  const [url, setUrl] = useState(() => ({
    path: window.location.pathname || '/',
    search: window.location.search || '',
    hash: window.location.hash || ''
  }));

  const handleLocationChange = () => {
    setUrl({
      path: window.location.pathname || '/',
      search: window.location.search || '',
      hash: window.location.hash || ''
    });
  };

  useEffect(() => {
    window.addEventListener('popstate', handleLocationChange);
    return () => window.removeEventListener('popstate', handleLocationChange);
  }, []);

  // Handle hash scrolling when hash or path changes
  useEffect(() => {
    if (url.hash) {
      const targetId = url.hash.replace('#', '');
      const timer = setTimeout(() => {
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth' });
        }
      }, 80);
      return () => clearTimeout(timer);
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [url.path, url.hash]);

  const navigate = (to: string) => {
    if (to.startsWith('http://') || to.startsWith('https://') || to.startsWith('mailto:') || to.startsWith('tel:')) {
      window.location.href = to;
      return;
    }

    try {
      const parsed = new URL(to, window.location.origin);
      const newPath = parsed.pathname || '/';
      const newSearch = parsed.search || '';
      const newHash = parsed.hash || '';

      if (window.location.pathname !== newPath || window.location.search !== newSearch || window.location.hash !== newHash) {
        window.history.pushState({}, '', to);
        setUrl({
          path: newPath,
          search: newSearch,
          hash: newHash
        });
      } else if (newHash) {
        const targetId = newHash.replace('#', '');
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth' });
        }
      }
    } catch {
      window.history.pushState({}, '', to);
      handleLocationChange();
    }
  };

  const getSearchParam = (key: string): string | null => {
    const params = new URLSearchParams(url.search);
    return params.get(key);
  };

  return (
    <RouterContext.Provider value={{ path: url.path, search: url.search, hash: url.hash, navigate, getSearchParam }}>
      {children}
    </RouterContext.Provider>
  );
}

export function useRouter() {
  const context = useContext(RouterContext);
  if (!context) {
    throw new Error('useRouter must be used within a RouterProvider');
  }
  return context;
}

export function Link({
  href,
  children,
  className,
  onClick,
  ...rest
}: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const { navigate } = useRouter();

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (onClick) onClick(e);
    if (!e.defaultPrevented && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
      if (!href.startsWith('http') && !href.startsWith('mailto:') && !href.startsWith('tel:')) {
        e.preventDefault();
        navigate(href);
      }
    }
  };

  return (
    <a href={href} className={className} onClick={handleClick} {...rest}>
      {children}
    </a>
  );
}
