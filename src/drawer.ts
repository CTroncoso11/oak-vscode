import type { OakLang, OakProblem, OakTheme } from 'oak-format';

/** A drawing for the Markdown preview. */
export interface DrawJob {
  text: string;
  page?: string;
  animated: boolean;
  theme: OakTheme;
  lang: OakLang;
}

export type DrawAnswer = { svg: string; width: number; title: string } | { problems: readonly OakProblem[]; message: string };

/** The thread that draws: one of Node, or a worker of the browser. */
export interface Drawer {
  draw(key: string, job: DrawJob): void;
  dispose(): void;
}

export interface DrawerEvents {
  answer(key: string, answer: DrawAnswer): void;
  /** The thread is gone, and what it was drawing with it. */
  broken(message: string): void;
}

export type StartDrawer = (events: DrawerEvents) => Drawer;
