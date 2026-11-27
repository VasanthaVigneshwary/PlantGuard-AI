"use client";

import { useState, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode, type SelectHTMLAttributes, type InputHTMLAttributes } from "react";
import { Menu, X } from "lucide-react";

type ButtonVariant = "primary" | "secondary" | "quiet" | "danger";

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return <button className={`pg-button pg-button--${variant} ${className}`} {...props} />;
}

export function Card({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`pg-card ${className}`} {...props} />;
}

export function Badge({
  tone = "green",
  className = "",
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tone?: "green" | "neutral" | "amber" | "red" }) {
  return <span className={`pg-badge pg-badge--${tone} ${className}`} {...props} />;
}

export function Input({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`pg-input ${className}`} {...props} />;
}

export function Select({ className = "", ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={`pg-input pg-select ${className}`} {...props} />;
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = "left",
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  align?: "left" | "center";
}) {
  return (
    <header className={`pg-section-heading pg-section-heading--${align}`}>
      {eyebrow && <p className="pg-eyebrow">{eyebrow}</p>}
      <h2>{title}</h2>
      {description && <p className="pg-section-description">{description}</p>}
    </header>
  );
}

export function EmptyState({ title, description, action }: { title: ReactNode; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="pg-empty-state">
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}

export function LoadingIndicator({ label = "Loading" }: { label?: string }) {
  return <span className="pg-loading" role="status"><span aria-hidden="true" />{label}</span>;
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <span aria-hidden="true" className={`pg-skeleton ${className}`} />;
}

export function Tabs<T extends string>({
  items,
  selected,
  onChange,
  label,
}: {
  items: { id: T; label: string }[];
  selected: T;
  onChange: (id: T) => void;
  label: string;
}) {
  return (
    <div className="pg-tabs" role="tablist" aria-label={label}>
      {items.map((item) => (
        <button
          key={item.id}
          id={`tab-${item.id}`}
          type="button"
          role="tab"
          aria-selected={selected === item.id}
          className="pg-tab"
          onClick={() => onChange(item.id)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

export function Toast({ tone = "info", children, onClose }: { tone?: "info" | "success" | "error"; children: ReactNode; onClose?: () => void }) {
  return (
    <div className={`pg-toast pg-toast--${tone}`} role={tone === "error" ? "alert" : "status"}>
      <span>{children}</span>
      {onClose && <button type="button" onClick={onClose} aria-label="Dismiss notification">Dismiss</button>}
    </div>
  );
}

export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const [closing, setClosing] = useState(false);
  const close = () => {
    if (closing) return;
    setClosing(true);
    onClose();
  };
  return (
    <div className="pg-modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) close();
    }}>
      <section className="pg-modal" role="dialog" aria-modal="true" aria-labelledby="pg-modal-title">
        <div className="pg-modal-header">
          <h2 id="pg-modal-title">{title}</h2>
          <button type="button" className="pg-button pg-button--quiet" onClick={close}>Close</button>
        </div>
        {children}
      </section>
    </div>
  );
}

export function ConfirmationDialog({
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  busy = false,
}: {
  title: string;
  description: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
}) {
  return (
    <Modal title={title} onClose={onCancel}>
      <p className="pg-modal-copy">{description}</p>
      <div className="pg-modal-actions">
        <Button variant="secondary" onClick={onCancel} disabled={busy}>{cancelLabel}</Button>
        <Button variant="danger" onClick={onConfirm} disabled={busy}>{busy ? "Working…" : confirmLabel}</Button>
      </div>
    </Modal>
  );
}

export function PageShell({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`pg-page-shell ${className}`}>{children}</div>;
}

export function Navbar({
  brand,
  links,
  actions,
}: {
  brand: ReactNode;
  links: { label: string; onClick: () => void }[];
  actions?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <nav className="pg-navbar" aria-label="Main navigation">
      <div className="pg-navbar-inner">
        <div className="pg-navbar-brand">{brand}</div>
        <div className="pg-navbar-links">
          {links.map((link) => <button key={link.label} type="button" onClick={link.onClick}>{link.label}</button>)}
        </div>
        <div className="pg-navbar-actions">{actions}</div>
        <Button
          className="pg-mobile-menu-toggle"
          variant="secondary"
          type="button"
          aria-expanded={open}
          aria-label={open ? "Close navigation menu" : "Open navigation menu"}
          onClick={() => setOpen((value) => !value)}
        >{open ? <X size={18} strokeWidth={1.8} aria-hidden="true" /> : <Menu size={18} strokeWidth={1.8} aria-hidden="true" />}</Button>
      </div>
      {open && <div className="pg-mobile-menu">
        {links.map((link) => <button key={link.label} type="button" onClick={() => { link.onClick(); setOpen(false); }}>{link.label}</button>)}
        {actions}
      </div>}
    </nav>
  );
}
