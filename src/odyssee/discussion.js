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

export function studentExchanges(discussions, studentId) {
  const argumentsReceived = [];
  const changes = [];
  const partners = new Map();
  for (const messages of discussions) {
    const byId = new Map(messages.map((message) => [message.id, message]));
    const replies = new Map(messages.filter((message) => message.student === studentId && message.replyTo)
      .map((message) => [message.replyTo, message]));
    for (const message of messages) {
      if (message.student === studentId && message.reactions.idea?.length) argumentsReceived.push(message);
      if (message.reactions.changed?.includes(studentId)) changes.push({ argument: message, answer: replies.get(message.id) });
      const parent = byId.get(message.replyTo);
      if (!parent || parent.student === message.student) continue;
      const partner = message.student === studentId ? parent.student : parent.student === studentId ? message.student : null;
      if (partner) partners.set(partner, (partners.get(partner) ?? 0) + 1);
    }
  }
  return {
    best: argumentsReceived.sort((a, b) => b.reactions.idea.length - a.reactions.idea.length).slice(0, 3),
    changes,
    partners: [...partners].sort((a, b) => b[1] - a[1]),
  };
}
