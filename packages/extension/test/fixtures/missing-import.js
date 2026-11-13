// A fixture `bundle` refuses: a package that does not resolve stays an import.
import { helper } from 'a-package-that-is-not-installed';

export function beforeSave(write) {
  return helper(write);
}
