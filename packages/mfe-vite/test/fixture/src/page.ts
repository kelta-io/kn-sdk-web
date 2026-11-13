import { useApi } from '@kn/sdk/react';
import { useState } from 'react';
import { helper } from './helper.ts';

export function Page(): string {
  return `${typeof useApi} ${typeof useState} ${helper()}`;
}
