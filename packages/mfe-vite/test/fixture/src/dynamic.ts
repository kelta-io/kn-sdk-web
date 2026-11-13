export async function Page(): Promise<unknown> {
  return import('./helper.ts');
}
