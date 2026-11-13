/**
 * The descriptors of every exported component of `@kn/blocks` (spec p2/09 → kn-sdk-web), the
 * subpath export `@kn/blocks/descriptors`. Runtime code never imports this directory (K7).
 */
import type { ComponentDescriptor } from '@kn/sdk';
import { actionButtonDescriptor } from './action-button.ts';
import { blocksProviderDescriptor } from './blocks-provider.ts';
import { columnChooserDescriptor } from './column-chooser.ts';
import { confirmDialogDescriptor } from './confirm-dialog.ts';
import { favoriteToggleDescriptor } from './favorite-toggle.ts';
import { fieldControlDescriptor } from './field-control.ts';
import { fieldValueDescriptor } from './field-value.ts';
import { filterBuilderDescriptor } from './filter-builder.ts';
import { formulaEditorDescriptor } from './formula-editor.ts';
import { jsonSchemaFormDescriptor } from './json-schema-form.ts';
import { listModePickerDescriptor } from './list-mode-picker.ts';
import { menuTreeDescriptor } from './menu-tree.ts';
import { moduleRouteButtonDescriptor } from './module-route-button.ts';
import { recordConflictDialogDescriptor } from './record-conflict-dialog.ts';
import { recordControlDescriptor } from './record-control.ts';
import { recordDetailDescriptor } from './record-detail.ts';
import { recordFieldDescriptor } from './record-field.ts';
import { recordFormDescriptor } from './record-form.ts';
import { recordHeaderDescriptor } from './record-header.ts';
import { recordListDescriptor } from './record-list.ts';
import { recordPageProviderDescriptor } from './record-page-provider.ts';
import { recordSectionDescriptor } from './record-section.ts';
import { relatedListDescriptor } from './related-list.ts';
import { routeLinkDescriptor } from './route-link.ts';
import { searchBoxDescriptor } from './search-box.ts';
import { themeTokensDescriptor } from './theme-tokens.ts';

export {
  actionButtonDescriptor,
  blocksProviderDescriptor,
  columnChooserDescriptor,
  confirmDialogDescriptor,
  favoriteToggleDescriptor,
  fieldControlDescriptor,
  fieldValueDescriptor,
  filterBuilderDescriptor,
  formulaEditorDescriptor,
  jsonSchemaFormDescriptor,
  listModePickerDescriptor,
  menuTreeDescriptor,
  moduleRouteButtonDescriptor,
  recordConflictDialogDescriptor,
  recordControlDescriptor,
  recordDetailDescriptor,
  recordFieldDescriptor,
  recordFormDescriptor,
  recordHeaderDescriptor,
  recordListDescriptor,
  recordPageProviderDescriptor,
  recordSectionDescriptor,
  relatedListDescriptor,
  routeLinkDescriptor,
  searchBoxDescriptor,
  themeTokensDescriptor,
};

/** Every descriptor of the package. */
export const DESCRIPTORS: readonly ComponentDescriptor[] = [
  listModePickerDescriptor,
  filterBuilderDescriptor,
  columnChooserDescriptor,
  actionButtonDescriptor,
  blocksProviderDescriptor,
  confirmDialogDescriptor,
  favoriteToggleDescriptor,
  fieldControlDescriptor,
  fieldValueDescriptor,
  formulaEditorDescriptor,
  jsonSchemaFormDescriptor,
  menuTreeDescriptor,
  moduleRouteButtonDescriptor,
  recordConflictDialogDescriptor,
  recordControlDescriptor,
  recordDetailDescriptor,
  recordFieldDescriptor,
  recordFormDescriptor,
  recordHeaderDescriptor,
  recordListDescriptor,
  recordPageProviderDescriptor,
  recordSectionDescriptor,
  relatedListDescriptor,
  routeLinkDescriptor,
  searchBoxDescriptor,
  themeTokensDescriptor,
];
