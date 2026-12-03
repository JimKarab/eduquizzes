export function normalizeQuizTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  return tags.map((tag) => tag.trim().replace(/\s+/g, " ")).filter((tag) => {
    const key = tag.toLocaleLowerCase("el");
    if (!tag || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function matchesQuizTag(tags: readonly string[], selectedTag: string): boolean {
  return tags.some((tag) => tag.toLocaleLowerCase("el") === selectedTag.toLocaleLowerCase("el"));
}