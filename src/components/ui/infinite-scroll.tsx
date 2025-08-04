import React, { useEffect, useRef, useCallback } from 'react';
import { Loader2 } from 'lucide-react';

interface InfiniteScrollProps {
  children: React.ReactNode;
  onLoadMore: () => Promise<void>;
  hasMore: boolean;
  loading: boolean;
  threshold?: number;
  className?: string;
}

export const InfiniteScroll: React.FC<InfiniteScrollProps> = ({
  children,
  onLoadMore,
  hasMore,
  loading,
  threshold = 0.8,
  className = ''
}) => {
  const observerRef = useRef<HTMLDivElement>(null);
  const isLoadingRef = useRef(false);

  // Resetujemy flagę isLoadingRef przy każdej zmianie loading/hasMore
  useEffect(() => {
    if (!loading) {
      isLoadingRef.current = false;
    }
  }, [loading, hasMore]);

  const handleObserver = useCallback(
    (entries: IntersectionObserverEntry[]) => {
      const [target] = entries;
      if (target.isIntersecting && hasMore && !loading && !isLoadingRef.current) {
        isLoadingRef.current = true;
        onLoadMore().finally(() => {
          isLoadingRef.current = false;
        });
      }
    },
    [hasMore, loading, onLoadMore]
  );

  useEffect(() => {
    const element = observerRef.current;
    if (!element) return;

    const observer = new IntersectionObserver(handleObserver, {
      threshold,
      rootMargin: '100px'
    });

    observer.observe(element);

    return () => {
      observer.unobserve(element);
      observer.disconnect();
    };
  }, [handleObserver, threshold, hasMore, loading]);

  return (
    <div className={className}>
      {children}
      {hasMore && (
        <div
          ref={observerRef}
          className="flex justify-center items-center py-4"
        >
          {loading ? (
            <div className="flex items-center space-x-2 text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Ładowanie kolejnych czynności...</span>
            </div>
          ) : (
            <div className="h-4" />
          )}
        </div>
      )}
      {!hasMore && !loading && (
        <div className="text-center py-4 text-muted-foreground">
          <p>To wszystkie dostępne czynności</p>
          <p className="text-xs mt-1">Możesz użyć filtrowania aby zobaczyć więcej</p>
          <p className="text-xs mt-1 text-orange-600">
            Maksymalnie 200 czynności zostało załadowanych dla optymalizacji wydajności
          </p>
        </div>
      )}
      {loading && (
        <div className="text-center py-2 text-muted-foreground">
          <p className="text-xs">Ładowanie w toku...</p>
        </div>
      )}
    </div>
  );
}; 