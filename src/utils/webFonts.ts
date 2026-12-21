const GOOGLE_FONT_MAP: Record<string, string> = {
  heebo: 'Heebo:wght@400;500;600;700;800',
  assistant: 'Assistant:wght@400;500;600;700;800',
  rubik: 'Rubik:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400;1,700',
  alef: 'Alef:wght@400;700',
  'frank ruhl libre': 'Frank+Ruhl+Libre:wght@400;500;700;900',
  'varela round': 'Varela+Round',
  'secular one': 'Secular+One',
  'noto sans hebrew': 'Noto+Sans+Hebrew:wght@400;500;600;700;800',
  'noto serif hebrew': 'Noto+Serif+Hebrew:wght@400;600;700',
  'open sans': 'Open+Sans:ital,wght@0,400;0,600;0,700;0,800;1,400;1,700',
  roboto: 'Roboto:ital,wght@0,400;0,500;0,700;0,900;1,400;1,700',
  lato: 'Lato:ital,wght@0,400;0,700;0,900;1,400;1,700',
  montserrat: 'Montserrat:ital,wght@0,400;0,600;0,700;0,800;1,400;1,700',
  inter: 'Inter:wght@400;500;600;700;800',
  poppins: 'Poppins:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400;1,700',
  'noto sans': 'Noto+Sans:ital,wght@0,400;0,600;0,700;1,400;1,700',
};

const requestedFonts = new Set<string>();

/**
 * Lazily load a matching Google Font stylesheet when an imported PDF uses a known web font
 * (e.g. Heebo, Assistant, Rubik, Open Sans, Roboto) that may not be installed locally on Windows/Mac.
 * Fails silently when offline.
 */
export function ensureWebFontLoaded(fontName?: string): void {
  if (!fontName || typeof document === 'undefined') return;
  const key = fontName.trim().toLowerCase();
  const spec = GOOGLE_FONT_MAP[key];
  if (!spec || requestedFonts.has(key)) return;

  requestedFonts.add(key);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${spec}&display=swap`;
  document.head.appendChild(link);
}
