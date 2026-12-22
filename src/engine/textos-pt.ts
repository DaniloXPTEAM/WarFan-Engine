// Textos em português das cartas que foram cadastradas em inglês.
import { PT1 } from './textos-pt-1.ts';
import { PT2 } from './textos-pt-2.ts';
import { PT3 } from './textos-pt-3.ts';

export const TEXTOS_PT: Record<string, string> = { ...PT1, ...PT2, ...PT3 };
