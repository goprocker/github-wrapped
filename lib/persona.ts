export function personaName(hour: number): string {
  if (hour < 5) return "Midnight Committer";
  if (hour < 9) return "Early Bird";
  if (hour < 12) return "Morning Maker";
  if (hour < 17) return "Afternoon Shipper";
  if (hour < 21) return "Evening Grinder";
  return "Night Owl";
}

export function personaLine(name: string): string {
  switch (name) {
    case "Midnight Committer":
      return "The day is a rumor. The diff is not.";
    case "Early Bird":
      return "You ship before the coffee chat starts.";
    case "Morning Maker":
      return "The good hours. You spend them in the editor.";
    case "Afternoon Shipper":
      return "You hit send while the sun is still up.";
    case "Evening Grinder":
      return "Dinner can wait. The review cannot.";
    default:
      return "Your best work clocks in after dark.";
  }
}

export function busiestIndex(counts: number[]): number | null {
  let best = -1;
  let bestAt = -1;
  for (let i = 0; i < counts.length; i += 1) {
    if (counts[i] > best) {
      best = counts[i];
      bestAt = i;
    }
  }
  return best > 0 ? bestAt : null;
}
