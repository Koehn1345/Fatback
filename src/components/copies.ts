/** Pairs each thing being copied with a new entry id, so Undo knows what to remove. */
export const copiesOf = (items: { id: string }[]) => items.map(({ id }) => ({ id: crypto.randomUUID() as string, from: id }));
