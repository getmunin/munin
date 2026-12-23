export function buildKbSweepPrompt(conversationIds: readonly string[]): string {
  return (
    `Run a KB curation pass. Follow the skill exactly. Batch mode over these conversations and no ` +
    `others: ${conversationIds.join(', ')}. They are already filtered: in each one a person answered ` +
    `in the last 7 days and no earlier pass has reviewed that answer, so skip Step 1. Read each with ` +
    `conv_get_conversation unless its result is already included below. Skip duplicates and one-off ` +
    `answers, and file each candidate via kb_propose_curation_candidate with its ` +
    `sourceConversationId. Stop when there are no more candidates to file.`
  );
}
