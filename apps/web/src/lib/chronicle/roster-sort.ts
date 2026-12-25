export const PINNED_MAIN_STORAGE_KEY = "hat:pinned-main-character-id";

export interface SortableRosterCharacter {
  id: string;
  currentLevel: number;
  totalPlayedSeconds: number;
  firstName: string;
}

/**
 * Sorts roster cards: Pinned Main first → Level descending → /played descending → Name ascending.
 */
export function sortRosterCharacters<T extends SortableRosterCharacter>(
  characters: readonly T[],
  pinnedMainId: string | null,
): T[] {
  return [...characters].sort((a, b) => {
    const aPinned = pinnedMainId !== null && a.id === pinnedMainId;
    const bPinned = pinnedMainId !== null && b.id === pinnedMainId;
    if (aPinned !== bPinned) return aPinned ? -1 : 1;
    if (b.currentLevel !== a.currentLevel) return b.currentLevel - a.currentLevel;
    if (b.totalPlayedSeconds !== a.totalPlayedSeconds) {
      return b.totalPlayedSeconds - a.totalPlayedSeconds;
    }
    return a.firstName.localeCompare(b.firstName);
  });
}
