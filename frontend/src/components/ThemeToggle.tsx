import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon, TEXT_MUTED, TEXT_PRIMARY, cx } from '../pages/accounts/ui';
import { THEMES, THEME_BY_ID, useTheme } from '../theme';

const PANEL_WIDTH = 280;
const PANEL_HEIGHT = 402;

export default function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme } = useTheme();
  const current = THEME_BY_ID[theme];
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (panelRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onDismiss = () => setOpen(false);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('resize', onDismiss);
    window.addEventListener('scroll', onDismiss, true);
    const focusTimer = window.setTimeout(() => {
      const active = panelRef.current?.querySelector<HTMLButtonElement>('[data-active="true"]');
      active?.focus();
    }, 20);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('resize', onDismiss);
      window.removeEventListener('scroll', onDismiss, true);
    };
  }, [open]);

  const toggleOpen = () => {
    if (open) {
      setOpen(false);
      return;
    }
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const height = Math.min(PANEL_HEIGHT, window.innerHeight - 16);
    let top = rect.bottom + 8;
    if (top + height > window.innerHeight - 8) top = Math.max(8, rect.top - height - 8);
    const left = Math.min(window.innerWidth - PANEL_WIDTH - 8, Math.max(8, rect.left));
    setPosition({ top, left });
    setOpen(true);
  };

  const darkThemes = THEMES.filter((item) => item.mode === 'dark');
  const lightThemes = THEMES.filter((item) => item.mode === 'light');

  const renderTheme = (item: (typeof THEMES)[number]) => {
    const active = theme === item.id;
    return (
      <button
        key={item.id}
        type="button"
        role="menuitemradio"
        aria-checked={active}
        data-active={active ? 'true' : undefined}
        onClick={() => {
          setTheme(item.id);
          setOpen(false);
        }}
        className={cx(
          'flex w-full items-center gap-3 rounded-xl border px-2.5 py-2 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50',
          active
            ? 'border-accent/40 bg-accent/10'
            : 'border-transparent hover:bg-slate-50 dark:hover:bg-surface-3',
        )}
      >
        <span
          className="flex h-8 w-11 shrink-0 overflow-hidden rounded-lg border"
          style={{ borderColor: item.preview.border, backgroundColor: item.preview.bg }}
        >
          <span className="h-full w-2.5 shrink-0" style={{ backgroundColor: item.preview.sidebar }} />
          <span className="flex min-w-0 flex-1 flex-col justify-center gap-1 px-1.5">
            <span className="h-1.5 w-2/3 rounded-full" style={{ backgroundColor: item.preview.accent }} />
            <span
              className="h-1 w-full rounded-full"
              style={{ backgroundColor: item.preview.muted, opacity: 0.6 }}
            />
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className={cx('truncate text-xs font-semibold', TEXT_PRIMARY)}>{item.label}</span>
            <span className="rounded-full border border-slate-200 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-ink-muted dark:border-line/[0.14]">
              {item.mode === 'dark' ? 'Dark' : 'Light'}
            </span>
          </span>
          <span className={cx('mt-0.5 block truncate text-[10px]', TEXT_MUTED)}>{item.description}</span>
        </span>
        {active && (
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-white">
            <Icon name="check" className="h-3 w-3" />
          </span>
        )}
      </button>
    );
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggleOpen}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Theme: ${current.label}. Choose theme`}
        title={`Theme: ${current.label}`}
        className={cx(
          'inline-flex items-center gap-2 rounded-xl border border-sidebar-border bg-sidebar-bg/70 font-semibold text-sidebar-text transition hover:bg-sidebar-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60',
          compact ? 'h-9 w-9 justify-center' : 'w-full justify-between px-2.5 py-2 text-xs',
        )}
      >
        <span
          className="h-5 w-5 shrink-0 rounded-md border shadow-sm"
          style={{
            borderColor: current.preview.border,
            background: `linear-gradient(135deg, ${current.preview.sidebar} 0 42%, ${current.preview.accent} 42% 100%)`,
          }}
          aria-hidden
        />
        {!compact && (
          <>
            <span className="min-w-0 flex-1 truncate text-left">{current.label}</span>
            <Icon name="chevronDown" className="h-3.5 w-3.5 shrink-0 opacity-70" />
          </>
        )}
      </button>

      {open &&
        position &&
        createPortal(
          <div
            ref={panelRef}
            role="menu"
            aria-label="Choose application theme"
            className="acct-menu-in fixed z-[90] overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-[0_24px_60px_-24px_rgba(15,23,42,0.45)] dark:border-line/[0.16] dark:bg-surface-2 dark:shadow-[0_28px_70px_-28px_rgba(0,0,0,0.95)]"
            style={{
              top: position.top,
              left: position.left,
              width: PANEL_WIDTH,
              maxHeight: 'calc(100vh - 16px)',
              overflowY: 'auto',
            }}
          >
            <div className="px-2 pb-1.5 pt-1 text-[10px] font-bold uppercase tracking-[0.16em] text-ink-muted">
              Dark themes
            </div>
            <div className="space-y-0.5">{darkThemes.map(renderTheme)}</div>
            <div className="mx-1 my-1.5 border-t border-slate-200/80 dark:border-line/10" />
            <div className="px-2 pb-1.5 pt-0.5 text-[10px] font-bold uppercase tracking-[0.16em] text-ink-muted">
              Light theme
            </div>
            <div className="space-y-0.5">{lightThemes.map(renderTheme)}</div>
          </div>,
          document.body,
        )}
    </>
  );
}
