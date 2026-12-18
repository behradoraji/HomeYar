import React from 'react';

interface SkeletonLoaderProps {
  variant?: 'page' | 'cards' | 'table';
}

export const SkeletonLoader: React.FC<SkeletonLoaderProps> = ({ variant = 'page' }) => {
  if (variant === 'table') {
    return (
      <div className="hy-card p-5 space-y-3" aria-busy="true" aria-label="Loading">
        <div className="flex items-center justify-between gap-4">
          <div className="hy-skeleton h-5 w-44" />
          <div className="hy-skeleton h-8 w-28" />
        </div>
        <div className="space-y-2.5 pt-2">
          {[1, 2, 3, 4, 5].map((row) => (
            <div key={row} className="hy-skeleton h-10 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (variant === 'cards') {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" aria-busy="true">
        {[1, 2, 3, 4].map((c) => (
          <div key={c} className="hy-card p-4 space-y-3">
            <div className="hy-skeleton h-4 w-24" />
            <div className="hy-skeleton h-7 w-32" />
            <div className="hy-skeleton h-3 w-full" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading content">
      <div className="hy-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="hy-skeleton h-6 w-52" />
          <div className="hy-skeleton h-3.5 w-72 max-w-full" />
        </div>
        <div className="hy-skeleton h-9 w-32" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((item) => (
          <div key={item} className="hy-card p-4 space-y-3">
            <div className="hy-skeleton h-4 w-24" />
            <div className="hy-skeleton h-7 w-36" />
            <div className="hy-skeleton h-3 w-28" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 hy-card p-5 space-y-3">
          <div className="hy-skeleton h-5 w-40" />
          <div className="hy-skeleton h-56 w-full" />
        </div>
        <div className="lg:col-span-4 hy-card p-5 space-y-3">
          <div className="hy-skeleton h-5 w-36" />
          <div className="hy-skeleton h-14 w-full" />
          <div className="hy-skeleton h-14 w-full" />
          <div className="hy-skeleton h-14 w-full" />
        </div>
      </div>
    </div>
  );
};
