declare module 'virtual:oak-icons' {
  /** The slug and the name of each logo of a brand. The build makes these lists from the files of icons of the engine. */
  export const brands: readonly (readonly [slug: string, title: string])[];
  /** The names of all the icons that have a file, by what goes before the colon. */
  export const names: Readonly<Record<string, string>>;
}
