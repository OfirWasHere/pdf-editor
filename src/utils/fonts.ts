import type { FontFamilyKey } from '../types/editor';

export interface FontOption {
  key: FontFamilyKey;
  label: string;
  category: 'sans' | 'hebrew' | 'serif' | 'mono' | 'handwriting';
  cssStack: string;
  /** Closest built-in PDF StandardFont family for ASCII vector fallback */
  pdfBase: 'helvetica' | 'times' | 'courier';
  /** Optional Google Fonts CSS2 family spec for automatic browser loading */
  googleSpec?: string;
}

export const FONT_OPTIONS: FontOption[] = [
  // Sans-Serif
  {
    key: 'helvetica',
    label: 'Helvetica / Arial',
    category: 'sans',
    cssStack: 'Arial, Helvetica, "Segoe UI", sans-serif',
    pdfBase: 'helvetica',
  },
  {
    key: 'calibri',
    label: 'Calibri',
    category: 'sans',
    cssStack: 'Calibri, "Carlito", Arial, sans-serif',
    pdfBase: 'helvetica',
  },
  {
    key: 'inter',
    label: 'Inter',
    category: 'sans',
    cssStack: '"Inter", "Segoe UI", Arial, sans-serif',
    pdfBase: 'helvetica',
    googleSpec: 'Inter:wght@400;500;600;700;800',
  },
  {
    key: 'roboto',
    label: 'Roboto',
    category: 'sans',
    cssStack: '"Roboto", Arial, sans-serif',
    pdfBase: 'helvetica',
    googleSpec: 'Roboto:ital,wght@0,400;0,500;0,700;1,400;1,700',
  },
  {
    key: 'open-sans',
    label: 'Open Sans',
    category: 'sans',
    cssStack: '"Open Sans", Arial, sans-serif',
    pdfBase: 'helvetica',
    googleSpec: 'Open+Sans:ital,wght@0,400;0,600;0,700;1,400;1,700',
  },
  {
    key: 'lato',
    label: 'Lato',
    category: 'sans',
    cssStack: '"Lato", Arial, sans-serif',
    pdfBase: 'helvetica',
    googleSpec: 'Lato:ital,wght@0,400;0,700;1,400;1,700',
  },
  {
    key: 'montserrat',
    label: 'Montserrat',
    category: 'sans',
    cssStack: '"Montserrat", Arial, sans-serif',
    pdfBase: 'helvetica',
    googleSpec: 'Montserrat:ital,wght@0,400;0,600;0,700;1,400;1,700',
  },
  {
    key: 'poppins',
    label: 'Poppins',
    category: 'sans',
    cssStack: '"Poppins", Arial, sans-serif',
    pdfBase: 'helvetica',
    googleSpec: 'Poppins:ital,wght@0,400;0,600;0,700;1,400;1,700',
  },
  {
    key: 'verdana',
    label: 'Verdana',
    category: 'sans',
    cssStack: 'Verdana, Geneva, sans-serif',
    pdfBase: 'helvetica',
  },

  // Hebrew / Bilingual
  {
    key: 'heebo',
    label: 'Heebo (היבו)',
    category: 'hebrew',
    cssStack: '"Heebo", Arial, sans-serif',
    pdfBase: 'helvetica',
    googleSpec: 'Heebo:wght@400;500;600;700;800',
  },
  {
    key: 'assistant',
    label: 'Assistant (אסיסטנט)',
    category: 'hebrew',
    cssStack: '"Assistant", Arial, sans-serif',
    pdfBase: 'helvetica',
    googleSpec: 'Assistant:wght@400;600;700;800',
  },
  {
    key: 'rubik',
    label: 'Rubik (רוביק)',
    category: 'hebrew',
    cssStack: '"Rubik", Arial, sans-serif',
    pdfBase: 'helvetica',
    googleSpec: 'Rubik:ital,wght@0,400;0,500;0,700;1,400;1,700',
  },
  {
    key: 'alef',
    label: 'Alef (אלף)',
    category: 'hebrew',
    cssStack: '"Alef", Arial, sans-serif',
    pdfBase: 'helvetica',
    googleSpec: 'Alef:wght@400;700',
  },
  {
    key: 'david',
    label: 'David (דוד)',
    category: 'hebrew',
    cssStack: '"David Libre", David, "Times New Roman", serif',
    pdfBase: 'times',
    googleSpec: 'David+Libre:wght@400;500;700',
  },
  {
    key: 'frank-ruhl',
    label: 'Frank Ruhl (פרנק רוהל)',
    category: 'hebrew',
    cssStack: '"Frank Ruhl Libre", FrankRuehl, Georgia, serif',
    pdfBase: 'times',
    googleSpec: 'Frank+Ruhl+Libre:wght@400;500;700;900',
  },
  {
    key: 'noto-hebrew',
    label: 'Noto Sans Hebrew',
    category: 'hebrew',
    cssStack: '"Noto Sans Hebrew", Arial, sans-serif',
    pdfBase: 'helvetica',
    googleSpec: 'Noto+Sans+Hebrew:wght@400;600;700;800',
  },

  // Serif
  {
    key: 'times',
    label: 'Times New Roman',
    category: 'serif',
    cssStack: '"Times New Roman", Times, Georgia, serif',
    pdfBase: 'times',
  },
  {
    key: 'georgia',
    label: 'Georgia',
    category: 'serif',
    cssStack: 'Georgia, "Times New Roman", serif',
    pdfBase: 'times',
  },
  {
    key: 'merriweather',
    label: 'Merriweather',
    category: 'serif',
    cssStack: '"Merriweather", Georgia, serif',
    pdfBase: 'times',
    googleSpec: 'Merriweather:ital,wght@0,400;0,700;1,400;1,700',
  },

  // Monospace
  {
    key: 'courier',
    label: 'Courier New (Mono)',
    category: 'mono',
    cssStack: '"Courier New", Courier, monospace',
    pdfBase: 'courier',
  },
  {
    key: 'jetbrains-mono',
    label: 'JetBrains Mono',
    category: 'mono',
    cssStack: '"JetBrains Mono", Consolas, "Courier New", monospace',
    pdfBase: 'courier',
    googleSpec: 'JetBrains+Mono:ital,wght@0,400;0,700;1,400;1,700',
  },

  // Handwriting / Signature
  {
    key: 'caveat',
    label: 'Caveat (Handwriting)',
    category: 'handwriting',
    cssStack: '"Caveat", cursive',
    pdfBase: 'times',
    googleSpec: 'Caveat:wght@400;600;700',
  },
  {
    key: 'dancing-script',
    label: 'Dancing Script (Signature)',
    category: 'handwriting',
    cssStack: '"Dancing Script", cursive',
    pdfBase: 'times',
    googleSpec: 'Dancing+Script:wght@400;600;700',
  },
];

export const FONT_OPTION_MAP: Record<FontFamilyKey, FontOption> = Object.fromEntries(
  FONT_OPTIONS.map((f) => [f.key, f])
) as Record<FontFamilyKey, FontOption>;

export function isStandardPdfFontKey(key: FontFamilyKey): boolean {
  return key === 'helvetica' || key === 'times' || key === 'courier';
}

export function getPdfBaseFont(key: FontFamilyKey): 'helvetica' | 'times' | 'courier' {
  return FONT_OPTION_MAP[key]?.pdfBase ?? 'helvetica';
}

const loadedFontSpecs = new Set<string>();

/**
 * Load a Google Font CSS2 stylesheet for a FontFamilyKey if it has a web font spec.
 * Safe to call repeatedly; fails silently when offline.
 */
export function ensureFontKeyLoaded(key: FontFamilyKey): void {
  const opt = FONT_OPTION_MAP[key];
  if (!opt?.googleSpec || typeof document === 'undefined') return;
  if (loadedFontSpecs.has(opt.googleSpec)) return;
  loadedFontSpecs.add(opt.googleSpec);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${opt.googleSpec}&display=swap`;
  document.head.appendChild(link);
}
