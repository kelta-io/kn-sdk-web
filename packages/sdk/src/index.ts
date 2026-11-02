export { ApiProvider, type ApiProviderProps, useApi } from './context.tsx';
export * from './generated/core.ts';
export {
  collectionSchemaQuery,
  type DeleteRecordInput,
  type FieldTypeCompanion,
  type FieldTypeEntry,
  type RecordWithEtag,
  recordKeys,
  recordsQuery,
  type UpdateRecordInput,
  type UseRecordsOptions,
  useCollectionSchema,
  useCreateRecord,
  useDeleteRecord,
  useFieldTypes,
  useRecord,
  useRecords,
  useUpdateRecord,
} from './hooks.ts';
export * from './http/index.ts';
export {
  fieldValue,
  findIncluded,
  includedIndex,
  type JsonApiDocument,
  type JsonApiListDocument,
  type JsonApiPageMeta,
  type JsonApiResource,
  type RecordWrite,
  type ResourceBody,
  recordPath,
  recordWrite,
  ref,
  related,
  resourceBody,
} from './jsonapi.ts';
export { fetchAllByKey, fetchAllPages, MAX_PAGES } from './pages.ts';
export type * from './protocol.ts';
export {
  type CollectionField,
  type CollectionQuery,
  type CollectionRelationship,
  FILTER_OPERATORS,
  filterParam,
  isFilterOperator,
  pageParams,
  type QueryPair,
  query,
  sortParam,
} from './query.ts';
export {
  type CollectionCreate,
  type CollectionUpdate,
  type RecordResult,
  records,
  type SelectedRecord,
} from './records.ts';
export {
  createSettingValue,
  deleteSettingValue,
  fetchCollectionDefinition,
  fetchMe,
  type Me,
  type MetadataRevert,
  type NewSettingValue,
  type RevertResult,
  revertRecord,
  type SettingScope,
  updateSettingValue,
} from './resources.ts';
export type {
  AnyResource,
  CollectionDocument,
  CollectionRecord,
  CollectionTypes,
  Identifier,
  JsonValue,
  Links,
  PageMeta,
  ResourceDocument,
  ResourceObject,
  ToMany,
  ToOne,
} from './typed.ts';
