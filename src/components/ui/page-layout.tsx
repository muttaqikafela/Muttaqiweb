import * as React from 'react';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

interface PageHeaderProps {
  title: string;
  description?: string;
  currentLabel: string;
  homeLabel?: string;
  onHomeClick?: () => void;
  children?: React.ReactNode;
  className?: string;
}

/**
 * Unified shadcn/ui Page Header used across inner pages and any future pages.
 * Keeps spacing, contrast, and breadcrumb navigation clean and consistent.
 */
function PageHeader({
  title,
  description,
  currentLabel,
  homeLabel = 'হোম',
  onHomeClick,
  children,
  className,
}: PageHeaderProps) {
  return (
    <section
      className={cn(
        'bg-primary text-primary-foreground border-b border-accent/25 py-12 sm:py-16',
        className
      )}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-3">
        <nav
          className="inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm text-primary-foreground/75"
          aria-label="Breadcrumb"
        >
          <button
            type="button"
            onClick={onHomeClick}
            className="hover:text-accent transition-colors cursor-pointer"
          >
            {homeLabel}
          </button>
          <ChevronRight className="size-3.5 text-accent/80" aria-hidden="true" />
          <span className="text-accent font-medium">{currentLabel}</span>
        </nav>
        <h1 className="text-3xl sm:text-4xl lg:text-[2.6rem] font-extrabold tracking-tight text-primary-foreground">
          {title}
        </h1>
        {description ? (
          <p className="max-w-2xl mx-auto text-sm sm:text-base text-primary-foreground/80 leading-relaxed">
            {description}
          </p>
        ) : null}
        {children ? <div className="pt-2">{children}</div> : null}
      </div>
    </section>
  );
}

interface PageSectionProps extends React.ComponentProps<'section'> {
  muted?: boolean;
  bordered?: boolean;
}

/**
 * Unified section wrapper with clean whitespace rhythm for current & future pages.
 */
function PageSection({
  muted = false,
  bordered = false,
  className,
  children,
  ...props
}: PageSectionProps) {
  return (
    <section
      className={cn(
        'py-12 sm:py-16',
        muted ? 'bg-background' : 'bg-card',
        bordered && 'border-y border-border',
        className
      )}
      {...props}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">{children}</div>
    </section>
  );
}

export { PageHeader, PageSection };
