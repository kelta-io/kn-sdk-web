import type { Messages } from './i18n.tsx';

/** `@kn/ui`'s English messages. The shell merges them with `blocksMessages` and its own. */
export const uiMessages: Messages = {
  'ui.table.scroll': 'Scrollable table',
  'ui.dialog.close': 'Close',
  'ui.dialog.cancel': 'Cancel',
  'ui.error.title': 'Something went wrong',
  'ui.error.requestId': 'Request id: {id}',
  'ui.error.copyRequestId': 'Copy request id',
  'ui.error.copied': 'Copied',
  'ui.error.retry': 'Retry',
  'ui.loading': 'Loading',
  'ui.combobox.noResults': 'No results',
  'ui.combobox.loading': 'Searching',
  'ui.breadcrumb.label': 'Breadcrumb',
  'ui.stepper.label': 'Progress',
  'ui.stepper.step': 'Step {number} of {total}, ',
  'ui.stepper.done': 'done',
  'ui.select.placeholder': 'Select…',
  'ui.toast.region': 'Notifications',
  'ui.avatar.fallback': '{initials}',
  'ui.required': 'required',
};
