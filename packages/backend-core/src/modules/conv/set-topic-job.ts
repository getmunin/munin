import type { EnqueueInput } from '../curator/curator-jobs.service.ts';

export const SET_TOPIC_AND_TITLE_SKILL_URI = 'skill://conv/set-topic-and-title';

export function buildSetTopicAndTitleJob(input: {
  conversationId: string;
  channelType?: string;
  sourceEventType?: string;
}): EnqueueInput {
  const { conversationId } = input;
  return {
    jobUri: SET_TOPIC_AND_TITLE_SKILL_URI,
    userPrompt:
      `Give conversation ${conversationId} a topic and a title. ` +
      `Follow skill://conv/set-topic-and-title exactly. Per-conversation mode: skip any listing ` +
      `of other conversations. Read it with conv_get_conversation(${conversationId}) and the topics ` +
      `with conv_list_topics, unless both results are already included below. Pick the ` +
      `best-fitting existing topic (or create one only when you're confident none fit), set it via ` +
      `conv_set_topic, and — only if the conversation has no subject yet — set a short title via ` +
      `conv_set_subject, written in the language the customer wrote in (the customer sees it too). ` +
      `At most one conv_set_topic and one conv_set_subject call, made together in the same turn, then stop.`,
    sourceEventType: input.sourceEventType ?? 'conversation.created',
    sourceEventPayload: { conversationId, channelType: input.channelType ?? null },
    dedupeKey: `conv-set-topic:conv:${conversationId}`,
  };
}
