import type { OakLang, OakTheme } from 'oak-format/embedded';

/** What the extension and the page of the preview say to each other. */

export type ExportKind = 'svg' | 'animated' | 'png';

export interface PageName {
  id: string;
  name: string;
}

export interface Labels {
  page: string;
  showProblems: string;
}

export interface Show {
  type: 'show';
  /** Without it nothing can be drawn, and the last drawing stays. */
  text?: string;
  pages: PageName[];
  /** Without it, the colours of VS Code. */
  theme?: OakTheme;
  lang: OakLang;
  labels: Labels;
  /** Said over the drawing, when the text has errors. */
  notice?: string;
}

export interface Export {
  type: 'export';
  id: number;
  kind: ExportKind;
}

export type ToPreview = Show | Export;

export type FromPreview =
  | { type: 'ready' }
  | { type: 'problems' }
  /** The file in base 64. */
  | { type: 'exported'; id: number; data: string }
  | { type: 'failed'; id: number; message: string };

/** What VS Code keeps of a preview, to open it again. */
export interface PreviewState {
  uri: string;
  page?: string;
}
