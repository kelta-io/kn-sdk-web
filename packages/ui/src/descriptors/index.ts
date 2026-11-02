/**
 * The descriptors of every exported component of `@kn/ui` (spec p2/09 → kn-sdk-web), the
 * subpath export `@kn/ui/descriptors`. Runtime code never imports this directory (K7).
 */
import type { ComponentDescriptor } from '@kn/sdk';
import { alertDialogDescriptor } from './alert-dialog.ts';
import { avatarDescriptor } from './avatar.ts';
import { badgeDescriptor } from './badge.ts';
import { breadcrumbDescriptor } from './breadcrumb.ts';
import { buttonDescriptor } from './button.ts';
import { cardDescriptor } from './card.ts';
import { checkboxDescriptor } from './checkbox.ts';
import { comboboxDescriptor } from './combobox.ts';
import { dialogDescriptor } from './dialog.ts';
import { emptyStateDescriptor } from './empty-state.ts';
import { errorMessageDescriptor } from './error-message.ts';
import { fieldDescriptor } from './field.ts';
import { gridDescriptor } from './grid.ts';
import { i18nProviderDescriptor } from './i18n-provider.ts';
import { iconDescriptor } from './icon.ts';
import { inputDescriptor } from './input.ts';
import { labelDescriptor } from './label.ts';
import { liveRegionDescriptor } from './live-region.ts';
import { menuDescriptor } from './menu.ts';
import { menuLabelDescriptor } from './menu-label.ts';
import { menuRadioGroupDescriptor } from './menu-radio-group.ts';
import { menuSeparatorDescriptor } from './menu-separator.ts';
import { nativeSelectDescriptor } from './native-select.ts';
import { pageDescriptor } from './page.ts';
import { pageHeaderDescriptor } from './page-header.ts';
import { popoverDescriptor } from './popover.ts';
import { sectionDescriptor } from './section.ts';
import { selectDescriptor } from './select.ts';
import { skeletonDescriptor } from './skeleton.ts';
import { sortHeaderDescriptor } from './sort-header.ts';
import { stackDescriptor } from './stack.ts';
import { stepperDescriptor } from './stepper.ts';
import { switchDescriptor } from './switch.ts';
import { tableDescriptor } from './table.ts';
import { tableBodyDescriptor } from './table-body.ts';
import { tableCellDescriptor } from './table-cell.ts';
import { tableHeadDescriptor } from './table-head.ts';
import { tableHeaderCellDescriptor } from './table-header-cell.ts';
import { tableRowDescriptor } from './table-row.ts';
import { tabsDescriptor } from './tabs.ts';
import { tabsPanelDescriptor } from './tabs-panel.ts';
import { textareaDescriptor } from './textarea.ts';
import { toasterDescriptor } from './toaster.ts';
import { toolbarDescriptor } from './toolbar.ts';
import { tooltipDescriptor } from './tooltip.ts';
import { visuallyHiddenDescriptor } from './visually-hidden.ts';

export {
  alertDialogDescriptor,
  avatarDescriptor,
  badgeDescriptor,
  breadcrumbDescriptor,
  buttonDescriptor,
  cardDescriptor,
  checkboxDescriptor,
  comboboxDescriptor,
  dialogDescriptor,
  emptyStateDescriptor,
  errorMessageDescriptor,
  fieldDescriptor,
  gridDescriptor,
  i18nProviderDescriptor,
  iconDescriptor,
  inputDescriptor,
  labelDescriptor,
  liveRegionDescriptor,
  menuDescriptor,
  menuLabelDescriptor,
  menuRadioGroupDescriptor,
  menuSeparatorDescriptor,
  nativeSelectDescriptor,
  pageDescriptor,
  pageHeaderDescriptor,
  popoverDescriptor,
  sectionDescriptor,
  selectDescriptor,
  skeletonDescriptor,
  sortHeaderDescriptor,
  stackDescriptor,
  stepperDescriptor,
  switchDescriptor,
  tableBodyDescriptor,
  tableCellDescriptor,
  tableDescriptor,
  tableHeadDescriptor,
  tableHeaderCellDescriptor,
  tableRowDescriptor,
  tabsDescriptor,
  tabsPanelDescriptor,
  textareaDescriptor,
  toasterDescriptor,
  toolbarDescriptor,
  tooltipDescriptor,
  visuallyHiddenDescriptor,
};

/** Every descriptor of the package. */
export const DESCRIPTORS: readonly ComponentDescriptor[] = [
  alertDialogDescriptor,
  avatarDescriptor,
  badgeDescriptor,
  breadcrumbDescriptor,
  buttonDescriptor,
  cardDescriptor,
  checkboxDescriptor,
  comboboxDescriptor,
  dialogDescriptor,
  emptyStateDescriptor,
  errorMessageDescriptor,
  fieldDescriptor,
  gridDescriptor,
  i18nProviderDescriptor,
  iconDescriptor,
  inputDescriptor,
  labelDescriptor,
  liveRegionDescriptor,
  menuDescriptor,
  menuLabelDescriptor,
  menuRadioGroupDescriptor,
  menuSeparatorDescriptor,
  nativeSelectDescriptor,
  pageDescriptor,
  pageHeaderDescriptor,
  popoverDescriptor,
  sectionDescriptor,
  selectDescriptor,
  skeletonDescriptor,
  sortHeaderDescriptor,
  stackDescriptor,
  stepperDescriptor,
  switchDescriptor,
  tableDescriptor,
  tableBodyDescriptor,
  tableCellDescriptor,
  tableHeadDescriptor,
  tableHeaderCellDescriptor,
  tableRowDescriptor,
  tabsDescriptor,
  tabsPanelDescriptor,
  textareaDescriptor,
  toasterDescriptor,
  toolbarDescriptor,
  tooltipDescriptor,
  visuallyHiddenDescriptor,
];
