// A fixture `bundle` refuses: a Node built-in stays an import.
import { readFileSync } from 'node:fs';

export function beforeSave() {
  return { change: { text: readFileSync('/etc/hostname', 'utf8') } };
}
