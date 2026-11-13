// A fixture: an extension in two modules, as an author writes one.
import { defineExtension } from '@kn/extension';
import { overLimit } from './limit.ts';

// A type alias, not an interface: settings are a JSON object.
type Settings = { maxDiscount: number };

export const { beforeSave, beforeDelete, validate } = defineExtension<Settings>({
  beforeSave(write) {
    return overLimit(write.after?.discount, write.settings.maxDiscount)
      ? { reject: [{ field: 'discount', code: 'DISCOUNT_TOO_HIGH', message: 'The discount is over the limit' }] }
      : { change: { checked: true } };
  },
});
