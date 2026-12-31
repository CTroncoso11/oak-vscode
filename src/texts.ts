import { env } from 'vscode';

const TEXTS = {
  es: {
    starter: 'flow right format 4\n\nidea "Idea"\ndiagram "Diagrama"\nidea -> diagram\n',
    preview: (name: string): string => `Dibujo de ${name}`,
    page: 'Página',
    hasProblems: (count: number): string => (count === 1 ? 'Hay 1 error en el texto: se ve lo que se puede dibujar.' : `Hay ${count} errores en el texto: se ve lo que se puede dibujar.`),
    showProblems: 'Ver errores',
    fixes: {
      use: (word: string): string => `Usar ${word}`,
      create: (name: string): string => `Crear ${name}`,
      close: (text: string): string => `Cerrar con ${text}`,
      add: (text: string): string => `Agregar ${text}`,
      remove: 'Quitar',
    },
    exportAs: 'Exportar como…',
    kinds: { svg: 'SVG', animated: 'SVG en movimiento', png: 'PNG' },
    kindHelp: { svg: 'Dibujo quieto, nítido a cualquier tamaño', animated: 'Con su animación', png: 'Imagen al doble de tamaño' },
    exported: (name: string): string => `Se guardó ${name}.`,
    open: 'Abrir',
    notExported: (why: string): string => `No se pudo exportar: ${why}`,
    nothingToShow: 'Abre un archivo .oak primero.',
    drawing: 'Dibujando…',
    noFile: (path: string): string => `No está el archivo «${path}» en este proyecto.`,
    noRename: 'Aquí no hay una pieza a la que cambiar el nombre.',
    badName: (name: string): string => `«${name}» no puede ser el nuevo nombre: ya existe, no es válido o el nombre de ahora es de dos cosas.`,
    notDrawn: 'No se pudo dibujar',
    tooLong: 'El dibujo tardó demasiado.',
    line: 'Línea',
    diagram: 'Diagrama',
  },
  en: {
    starter: 'flow right format 4\n\nidea "Idea"\ndiagram "Diagram"\nidea -> diagram\n',
    preview: (name: string): string => `Drawing of ${name}`,
    page: 'Page',
    hasProblems: (count: number): string => (count === 1 ? 'The text has 1 error: this is what can be drawn.' : `The text has ${count} errors: this is what can be drawn.`),
    showProblems: 'Show errors',
    fixes: {
      use: (word: string): string => `Use ${word}`,
      create: (name: string): string => `Create ${name}`,
      close: (text: string): string => `Close with ${text}`,
      add: (text: string): string => `Add ${text}`,
      remove: 'Remove',
    },
    exportAs: 'Export as…',
    kinds: { svg: 'SVG', animated: 'SVG that moves', png: 'PNG' },
    kindHelp: { svg: 'A still drawing, sharp at any size', animated: 'With its animation', png: 'A picture at twice the size' },
    exported: (name: string): string => `${name} was saved.`,
    open: 'Open',
    notExported: (why: string): string => `It could not be exported: ${why}`,
    nothingToShow: 'Open an .oak file first.',
    drawing: 'Drawing…',
    noFile: (path: string): string => `There is no file “${path}” in this project.`,
    noRename: 'There is no piece to rename here.',
    badName: (name: string): string => `“${name}” cannot be the new name: it is taken, it is not valid, or two things have the name of now.`,
    notDrawn: 'It could not be drawn',
    tooLong: 'The drawing took too long.',
    line: 'Line',
    diagram: 'Diagram',
  },
};

export type Texts = (typeof TEXTS)['es'];

export const lang = (): 'es' | 'en' => (env.language.toLowerCase().startsWith('es') ? 'es' : 'en');

export const texts = (): Texts => TEXTS[lang()];
