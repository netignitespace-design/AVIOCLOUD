import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';

interface RouterContextType {
  path: string;
  search: string;
  hash: string;
  previousPath: string | null;
  navigate: (to: string) => void;
  getSearchParam: (key: string) => string | null;
}

const RouterContext = createContext<RouterContextType | null>(null);

function isStudioRoute(pathname: string): boolean {
  return pathname.startsWith('/portal/website/studio') || pathname.startsWith('/admin/website-studio');
}

function isAuthOnlyRoute(pathname: string): boolean {
  return pathname === '/login' || pathname === '/admin' || pathname === '/admin/login';
}

export function RouterProvider({ children }: { children: ReactNode }) {
  const [url, setUrl] = useState(() => ({
    path: window.location.pathname || '/',
    search: window.location.search || '',
    hash: window.location.hash || ''
  }));
  const [previousPath, setPreviousPath] = useState<string | null>(null);
  const currentPathRef = React.useRef(url.path);

  const updateUrlState = (next: { path: string; search: string; hash: string }) => {
    const prev = currentPathRef.current;
    if (prev && prev !== next.path && !isStudioRoute(prev) && !isAuthOnlyRoute(prev)) {
      setPreviousPath(prev);
    }
    currentPathRef.current = next.path;
    setUrl(next);
  };

  const handleLocationChange = () => {
    updateUrlState({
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
        updateUrlState({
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
    <RouterContext.Provider value={{ path: url.path, search: url.search, hash: url.hash, previousPath, navigate, getSearchParam }}>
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
