import { CONSULT_REPLY, REMOVED_AUDIO_REPLY } from "./rules.js";

export type LocalAnswer = {
  text: string;
  topicIds: string[];
  intent: string;
};

function boundary(text: string): LocalAnswer {
  return { text, topicIds: [], intent: "consult_blocked" };
}

export function answerCard(): LocalAnswer | null {
  return boundary(CONSULT_REPLY);
}

export function answerFromCorpus(): LocalAnswer {
  return boundary(CONSULT_REPLY);
}

export function supplementAnswer(): LocalAnswer {
  return boundary(CONSULT_REPLY);
}

export function fatLossAnswer(): LocalAnswer {
  return boundary(CONSULT_REPLY);
}

export function caffeineCutAnswer(): LocalAnswer {
  return boundary(CONSULT_REPLY);
}

export function refuseSupplement(): LocalAnswer {
  return boundary(CONSULT_REPLY);
}

export function trainingPlanAnswer(): LocalAnswer {
  return boundary(CONSULT_REPLY);
}

export function removedAudioAnswer(): LocalAnswer {
  return { text: REMOVED_AUDIO_REPLY, topicIds: [], intent: "removed_feature" };
}

export function formatCitations(): string {
  return CONSULT_REPLY;
}

export function stripUnaskedCitations(text: string) {
  return text;
}
