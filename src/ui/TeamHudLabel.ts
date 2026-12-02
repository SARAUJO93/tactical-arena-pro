export function formatTeamHudName(name: string): string {
  const normalized = name.trim();
  if (normalized.length <= 12) return normalized;

  const firstSpace = normalized.indexOf(' ');
  if (firstSpace < 0) return normalized;

  return `${normalized[0]}.${normalized.slice(firstSpace)}`;
}
