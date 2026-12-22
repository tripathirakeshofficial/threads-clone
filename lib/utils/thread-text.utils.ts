export const MAX_THREAD_MENTIONS = 20;
export const MAX_THREAD_HASHTAGS = 20;

// Match URLs first so @handles and #fragments inside URLs stay plain text.
// Username rule matches UserValidation: 3-30 letters, numbers, or underscores.
const TOKEN_PATTERN =
  /(https?:\/\/[^\s]+)|(?<![a-zA-Z0-9_@])@([a-zA-Z0-9_]{3,30})(?![a-zA-Z0-9_])|(?<![a-zA-Z0-9_#])#([a-zA-Z0-9_]{1,50})(?![a-zA-Z0-9_])/g;

export type ThreadTextToken =
  | { type: "text"; value: string }
  | { type: "mention"; value: string; username: string }
  | { type: "hashtag"; value: string; tag: string };

const extractTokens = (
  text: string,
  groupIndex: 2 | 3,
  maxItems: number,
): string[] => {
  if (!text) {
    return [];
  }

  const seen = new Set<string>();

  for (const match of text.matchAll(TOKEN_PATTERN)) {
    const captured = match[groupIndex];

    if (!captured) {
      continue;
    }

    seen.add(captured.toLowerCase());

    if (seen.size >= maxItems) {
      break;
    }
  }

  return Array.from(seen);
};

// Extract normalized, deduplicated candidate @usernames (capped at MAX_THREAD_MENTIONS).
export const extractMentions = (text: string): string[] =>
  extractTokens(text, 2, MAX_THREAD_MENTIONS);

// Extract normalized, deduplicated #hashtags without the leading # (capped at MAX_THREAD_HASHTAGS).
export const extractHashtags = (text: string): string[] =>
  extractTokens(text, 3, MAX_THREAD_HASHTAGS);

// Split thread text into safe render tokens. When allowedMentions is provided,
// only usernames in that list become mention tokens (others stay plain text).
export const tokenizeThreadText = (
  text: string,
  allowedMentions?: readonly string[],
): ThreadTextToken[] => {
  if (!text) {
    return [];
  }

  const allowedSet = allowedMentions
    ? new Set(allowedMentions.map((username) => username.trim().toLowerCase()))
    : null;

  const tokens: ThreadTextToken[] = [];
  let lastIndex = 0;

  const pushText = (value: string) => {
    const previous = tokens.at(-1);

    if (previous?.type === "text") {
      previous.value += value;
    } else {
      tokens.push({ type: "text", value });
    }
  };

  for (const match of text.matchAll(TOKEN_PATTERN)) {
    const matchIndex = match.index;

    if (matchIndex > lastIndex) {
      pushText(text.slice(lastIndex, matchIndex));
    }

    const fullMatch = match[0];
    const urlMatch = match[1];
    const mentionMatch = match[2];

    if (urlMatch) {
      pushText(fullMatch);
    } else if (mentionMatch) {
      const username = mentionMatch.toLowerCase();

      if (!allowedSet || allowedSet.has(username)) {
        tokens.push({ type: "mention", value: fullMatch, username });
      } else {
        pushText(fullMatch);
      }
    } else {
      tokens.push({
        type: "hashtag",
        value: fullMatch,
        tag: match[3].toLowerCase(),
      });
    }

    lastIndex = matchIndex + fullMatch.length;
  }

  if (lastIndex < text.length) {
    pushText(text.slice(lastIndex));
  }

  return tokens;
};
