import { createContext, useContext } from 'react';
import type { TerminalColorName } from '../../theme';

export type TerminalScreenVariant = 'default' | 'boot';

export type TerminalScreenContextValue = {
  variant: TerminalScreenVariant;
  defaultColor: TerminalColorName;
  skipVersion: number;
  requestSkip: () => void;
};

const defaultValue: TerminalScreenContextValue = {
  variant: 'default',
  defaultColor: 'blue',
  skipVersion: 0,
  requestSkip: () => {},
};

export const TerminalScreenContext = createContext<TerminalScreenContextValue>(defaultValue);

export function useTerminalScreen(): TerminalScreenContextValue {
  return useContext(TerminalScreenContext);
}
