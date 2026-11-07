/**
 * The descriptors of every exported component of `@kn/blocks` (spec p2/09 → kn-sdk-web), the
 * subpath export `@kn/blocks/descriptors`. Runtime code never imports this directory (K7).
 */
import type { ComponentDescriptor } from '@kn/sdk';
import { blocksProviderDescriptor } from './blocks-provider.ts';
import { confirmDialogDescriptor } from './confirm-dialog.ts';
import { favoriteToggleDescriptor } from './favorite-toggle.ts';
import { fieldControlDescriptor } from './field-control.ts';
import { fieldValueDescriptor } from './field-value.ts';
import { formulaEditorDescriptor } from './formula-editor.ts';
import { jsonSchemaFormDescriptor } from './json-schema-form.ts';
import { menuTreeDescriptor } from './menu-tree.ts';
import { recordConflictDialogDescriptor } from './record-conflict-dialog.ts';
import { recordDetailDescriptor } from './record-detail.ts';
import { recordFormDescriptor } from './record-form.ts';
import { recordListDescriptor } from './record-list.ts';
import { routeLinkDescriptor } from './route-link.ts';
import { searchBoxDescriptor } from './search-box.ts';

export {
  blocksProviderDescriptor,
  confirmDialogDescriptor,
  favoriteToggleDescriptor,
  fieldControlDescriptor,
  fieldValueDescriptor,
  formulaEditorDescriptor,
  jsonSchemaFormDescriptor,
  menuTreeDescriptor,
  recordConflictDialogDescriptor,
  recordDetailDescriptor,
  recordFormDescriptor,
  recordListDescriptor,
  routeLinkDescriptor,
  searchBoxDescriptor,
};

/** Every descriptor of the package. */
export const DESCRIPTORS: readonly ComponentDescriptor[] = [
  blocksProviderDescriptor,
  confirmDialogDescriptor,
  favoriteToggleDescriptor,
  fieldControlDescriptor,
  fieldValueDescriptor,
  formulaEditorDescriptor,
  jsonSchemaFormDescriptor,
  menuTreeDescriptor,
  recordConflictDialogDescriptor,
  recordDetailDescriptor,
  recordFormDescriptor,
  recordListDescriptor,
  routeLinkDescriptor,
  searchBoxDescriptor,
];
