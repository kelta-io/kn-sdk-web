import type { ComponentDescriptor } from '@kn/sdk';

export const formulaEditorDescriptor: ComponentDescriptor = {
  key: 'kn.formula-editor',
  displayName: 'Formula editor',
  description: 'A controlled computed-field expression editor with server checks and explicit bounded previews.',
  category: 'data',
  icon: 'pencil',
  version: '1.2.0',
  placements: [],
  codeExport: { module: '@kn/blocks', name: 'FormulaEditor' },
  propsSchema: {
    type: 'object',
    properties: {
      collectionId: { type: 'string', title: 'Collection ID', 'x-kn-order': 0 },
      fieldId: { type: 'string', title: 'Existing field ID', 'x-kn-order': 1 },
      value: {
        type: 'object',
        title: 'Formula',
        'x-kn-order': 2,
        properties: {
          expression: { type: 'string' },
          returnType: { type: 'string', enum: ['TEXT', 'NUMBER', 'BOOLEAN'] },
        },
        required: ['expression', 'returnType'],
        additionalProperties: false,
      },
      fieldSchema: { type: 'object', title: 'Current logical field schema', 'x-kn-order': 3 },
      returnTypeFixed: { type: 'boolean', title: 'Return type is fixed', default: false, 'x-kn-order': 7 },
      sampleValues: { type: 'object', title: 'Explicit sample attributes', 'x-kn-order': 4 },
      computedFields: {
        type: 'array',
        items: { type: 'string' },
        title: 'Computed field names',
        default: [],
        'x-kn-order': 5,
      },
      disabled: { type: 'boolean', title: 'Disabled', default: false, 'x-kn-order': 6 },
    },
    required: ['value', 'fieldSchema'],
    additionalProperties: false,
  },
  events: [
    {
      name: 'change',
      description: 'The edited expression and declared result type.',
      payloadSchema: {
        type: 'object',
        properties: {
          expression: { type: 'string' },
          returnType: { type: 'string', enum: ['TEXT', 'NUMBER', 'BOOLEAN'] },
        },
        required: ['expression', 'returnType'],
        additionalProperties: false,
      },
    },
  ],
  slots: [],
  testIds: {
    root: 'formula-editor',
    parts: [
      { id: 'error-message', description: 'A failed check or unavailable preview.' },
      { id: 'formula-check-result', description: 'Server validity, diagnostics and explicit preview environment.' },
      { id: 'formula-expression', description: 'The controlled expression input.' },
      { id: 'formula-preview', description: 'A scalar value or typed-null diagnostic.' },
      { id: 'formula-return-type', description: 'The declared result type, locked for existing fields.' },
    ],
  },
  a11y: {
    pattern: 'form',
    keyboard: [
      { keys: 'Tab', action: 'Moves through the expression, result type, Check formula and Preview controls.' },
      { keys: 'Enter or Space', action: 'Activates a diagnostic and focuses its UTF-16 position in the expression.' },
    ],
    notes:
      'Controls have explicit labels. Busy and validation/preview results are announced. Diagnostics describe the expression. No record is fetched; preview environment comes from the server check.',
  },
};
