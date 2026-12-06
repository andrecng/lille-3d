export const REACTIONS = {
  idea: { icon: "💡", label: "Bon argument" },
  unsure: { icon: "🤔", label: "Pas convaincu" },
  changed: { icon: "🔄", label: "J’ai changé d’avis" },
};

export function startDiscussion(script, now) {
  return { script, messages: [], next: 0, at: now + 650, lastId: 0 };
}

export function revealMessage(thread, now) {
  if (thread.next >= thread.script.length || now < thread.at) return false;
  const message = thread.script[thread.next++];
  const reactions = Object.fromEntries(
    Object.entries(message.reactions ?? {}).map(([type, students]) => [type, [...students]])
  );
  thread.messages.push({ ...message, reactions });
  thread.at = now + 1500;
  return true;
}

export function toggleReaction(message, reaction, studentId) {
  const authors = message.reactions[reaction] ?? [];
  message.reactions[reaction] = authors.includes(studentId)
    ? authors.filter((id) => id !== studentId)
    : [...authors, studentId];
}

export function summarizeDiscussion(scenario, messages) {
  const options = scenario.decision.options;
  const counts = new Map(options.map(({ id }) => [id, 0]));
  for (const { option } of messages) {
    if (counts.has(option)) counts.set(option, counts.get(option) + 1);
  }
  const highest = Math.max(...counts.values());
  // En cas d’égalité, on suit la dernière piste citée parmi celles à égalité.
  const latest = messages.findLast(({ option }) => counts.get(option) === highest);
  const choice = options.find(({ id }) => id === latest?.option) ?? options[0];
  const other = options.filter(({ id }) => id !== choice.id);
  const positions = scenario.synthesis;
  return {
    choice,
    lines: [
      `${choice.id} · ${positions[choice.id].position}`,
      other.map(({ id }) => `${id} · ${positions[id].position}`).join(" / "),
      `Point d’accord · ${positions[choice.id].agreement}`,
    ],
  };
}
