/**
 * The closed token `{"$user": "id"}` (kn-dev spec p3/12 D4): a filter value the client replaces
 * with the signed-in user's id before it sends the filter. It is not a view binding: only a
 * position whose schema declares it accepts it (`kn.record-list`'s `fixedFilters` values, a menu
 * link's `count` filters).
 */
export interface UserToken {
  readonly $user: 'id';
}

/** Exactly `{"$user": "id"}`: one own member, nothing else. */
export function isUserToken(value: unknown): value is UserToken {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length === 1 &&
    Object.hasOwn(value, '$user') &&
    (value as { readonly $user: unknown }).$user === 'id'
  );
}

/**
 * `value` with a user token replaced by `userId`; `undefined` when it is a token and nobody is
 * signed in, so the caller sends nothing.
 */
export function withUser<T>(value: T | UserToken, userId: string | null | undefined): T | string | undefined {
  if (!isUserToken(value)) {
    return value;
  }
  return typeof userId === 'string' && userId !== '' ? userId : undefined;
}
