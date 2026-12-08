import React from 'react';
import { TerminalInput } from './TerminalInput';
import type { TerminalInputProps } from './TerminalInput';

export type TerminalFieldProps = Omit<TerminalInputProps, 'prefix'> & {
  name: string;
  operator?: string;
};

export function TerminalField({ name, operator = '=', ...inputProps }: TerminalFieldProps) {
  return <TerminalInput {...inputProps} prefix={`>> ${name} ${operator} `} />;
}
