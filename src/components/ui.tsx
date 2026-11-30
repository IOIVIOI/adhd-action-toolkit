import type { PropsWithChildren, ReactNode } from "react";
import { ArrowRight, Inbox, ShieldAlert } from "lucide-react";
import type { ReferralResult } from "../lib/safety";

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions
}: PageHeaderProps) {
  return (
    <header className="page-header">
      <div className="page-header__copy">
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h1>{title}</h1>
        {description ? <p className="page-description">{description}</p> : null}
      </div>
      {actions ? <div className="page-header__actions">{actions}</div> : null}
    </header>
  );
}

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: ReactNode;
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  icon
}: EmptyStateProps) {
  return (
    <div className="empty-state">
      <div className="empty-state__icon" aria-hidden="true">
        {icon ?? <Inbox size={22} />}
      </div>
      <h2>{title}</h2>
      <p>{description}</p>
      {actionLabel && onAction ? (
        <button type="button" className="button button--primary" onClick={onAction}>
          {actionLabel}
          <ArrowRight size={16} />
        </button>
      ) : null}
    </div>
  );
}

export function ReferralNotice({
  referral,
  compact = false
}: {
  referral: ReferralResult;
  compact?: boolean;
}) {
  return (
    <section className={`referral-notice${compact ? " referral-notice--compact" : ""}`}>
      <div className="referral-notice__icon" aria-hidden="true">
        <ShieldAlert size={20} />
      </div>
      <div>
        <h2>{referral.title}</h2>
        <p>{referral.message}</p>
      </div>
    </section>
  );
}

export function Section({
  title,
  description,
  action,
  children,
  className = ""
}: PropsWithChildren<{
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}>) {
  return (
    <section className={`section ${className}`.trim()}>
      <div className="section__header">
        <div>
          <h2>{title}</h2>
          {description ? <p>{description}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function LoadingState({ label = "正在载入" }: { label?: string }) {
  return (
    <div className="loading-state" role="status">
      <span className="loading-state__dot" />
      <span>{label}</span>
    </div>
  );
}
