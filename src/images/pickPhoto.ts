// Keep camera and gallery on the same processing path.
type PickResult = { canceled: boolean; assets?: Array<{ uri: string }> | null };
type Pickers = Record<'camera' | 'library', () => Promise<PickResult>>;

export async function pickAndProcessPhoto(
  source: keyof Pickers,
  pickers: Pickers,
  process: (uri: string) => Promise<void>,
): Promise<void> {
  const result = await pickers[source]();
  if (result.canceled || !result.assets?.[0]) return;
  await process(result.assets[0].uri);
}
