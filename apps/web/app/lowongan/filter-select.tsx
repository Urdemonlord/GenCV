'use client';

import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

export interface FilterOption {
  value: string;
  label: string;
  /** Teks tombol saat terpilih, bila label penuh terlalu panjang di HP. */
  shortLabel?: string;
}

/**
 * Dropdown filter custom ikut desain Ayo Kerja, bukan bawaan HP.
 * Pola listbox: tombol membuka daftar, panah atas/bawah berpindah,
 * Enter memilih, Escape menutup dan fokus kembali ke tombol.
 */
export function FilterSelect({
  ariaLabel,
  value,
  options,
  onChange,
  icon,
  tone = 'hero',
}: {
  ariaLabel: string;
  value: string;
  options: FilterOption[];
  onChange: (value: string) => void;
  icon?: React.ReactNode;
  tone?: 'hero' | 'dark';
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [shift, setShift] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);
  const shiftRef = useRef(0);
  shiftRef.current = shift;
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const listId = useId();
  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const selected = options[selectedIndex];

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  useEffect(() => {
    if (open) optionRefs.current[active]?.focus();
  }, [open, active]);

  // Clamp panel ke viewport berdasarkan lebar panel sendiri: geser kiri
  // bila tepi kanan keluar, geser kanan bila tepi kiri keluar.
  useLayoutEffect(() => {
    if (!open) return;
    const clamp = () => {
      if (!panelRef.current) return;
      const rect = panelRef.current.getBoundingClientRect();
      // Rect terukur sudah termasuk shift lama, kembalikan ke posisi asal.
      const left = rect.left - shiftRef.current;
      const right = rect.right - shiftRef.current;
      const margin = 8;
      if (right > window.innerWidth - margin) {
        setShift(window.innerWidth - margin - right);
      } else if (left < margin) {
        setShift(margin - left);
      } else {
        setShift(0);
      }
    };
    clamp();
    window.addEventListener('resize', clamp);
    return () => window.removeEventListener('resize', clamp);
  }, [open]);

  const openList = () => {
    setActive(selectedIndex);
    setShift(0);
    setOpen(true);
  };
  const choose = (index: number) => {
    onChange(options[index].value);
    setOpen(false);
    buttonRef.current?.focus();
  };
  const onListKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(options.length - 1, a + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActive(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActive(options.length - 1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      choose(active);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      buttonRef.current?.focus();
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  const hero = tone === 'hero';
  return (
    <div ref={rootRef} className="relative min-w-0">
      <button
        ref={buttonRef}
        type="button"
        aria-label={`${ariaLabel}: ${selected?.label ?? ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            openList();
          }
        }}
        className={
          hero
            ? 'flex min-h-[46px] w-full items-center gap-1.5 rounded-[13px] border-[1.5px] border-primary px-2.5 text-left text-xs font-extrabold text-primary outline-none transition focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-brand-accent sm:min-h-[54px] sm:gap-2 sm:px-3 sm:text-[13px]'
            : 'flex min-h-11 items-center gap-1.5 rounded-[10px] px-2 text-left text-[13px] font-extrabold text-white outline-none transition focus-visible:ring-2 focus-visible:ring-brand-accent'
        }
      >
        {icon}
        <span className="min-w-0 flex-1 truncate" title={selected?.label}>
          {selected?.shortLabel ?? selected?.label}
        </span>
        <ChevronDown
          className={`size-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div
          id={listId}
          role="listbox"
          aria-label={ariaLabel}
          ref={panelRef}
          style={{ transform: `translateX(${shift}px)` }}
          onKeyDown={onListKey}
          className={`absolute top-full z-50 mt-2 w-max min-w-full max-w-[calc(100vw-2rem)] left-0 max-h-[60vh] overflow-y-auto rounded-2xl border-2 border-primary bg-white p-1.5 shadow-[4px_4px_0_0_hsl(var(--primary))]`}
        >
          {options.map((opt, i) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value || 'semua'}
                ref={(el) => {
                  optionRefs.current[i] = el;
                }}
                type="button"
                role="option"
                aria-selected={isSelected}
                tabIndex={i === active ? 0 : -1}
                onClick={() => choose(i)}
                onMouseEnter={() => setActive(i)}
                className={`flex min-h-11 w-full items-center gap-2 whitespace-nowrap rounded-[10px] px-3 py-2.5 text-left text-sm font-bold outline-none transition ${
                  isSelected
                    ? 'bg-primary text-white'
                    : 'text-foreground hover:bg-accent focus-visible:bg-accent'
                }`}
              >
                <span className="flex-1">{opt.label}</span>
                {isSelected && (
                  <Check className="size-4 shrink-0" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
