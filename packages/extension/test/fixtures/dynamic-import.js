// A fixture `bundle` refuses: a dynamic import of what is not in the bundle.
export async function beforeSave() {
  const { helper } = await import('https://example.invalid/helper.js');
  return helper();
}
