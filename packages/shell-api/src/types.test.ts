// The declarations a module author gets (kn-dev spec p4/08 C19, C20, R7): `ModuleComponentProps`
// and `RecordActionProps` are exported types of the root, and `ModuleComponentProps` is the view
// runtime's component props without the record form's controls.
import type { RecordActionProps as BlocksRecordActionProps } from '@kn/blocks';
import type { ViewComponentProps } from '@kn/blocks/view-runtime';
import type { ModuleComponentProps, RecordActionProps } from '@kn/shell-api';
import { describe, expectTypeOf, it } from 'vitest';

describe('the module types', () => {
  it('ModuleComponentProps is the view runtime props without form', () => {
    expectTypeOf<ModuleComponentProps>().toEqualTypeOf<Omit<ViewComponentProps, 'form'>>();
  });

  it("RecordActionProps is @kn/blocks'", () => {
    expectTypeOf<RecordActionProps>().toEqualTypeOf<BlocksRecordActionProps>();
  });
});
