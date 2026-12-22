import Link from "next/link";
import { Fragment } from "react";

import { tokenizeThreadText } from "@/lib/utils/thread-text.utils";

interface ThreadTextProps {
  text: string;
  mentions?: string[];
  threadHref?: string;
}

const ThreadText = ({ text, mentions = [], threadHref }: ThreadTextProps) => {
  const tokens = tokenizeThreadText(text, mentions);

  return (
    <>
      {tokens.map((token, index) => {
        const key = `${token.type}-${index}`;

        if (token.type === "mention") {
          return (
            <Link
              key={key}
              href={`/@${token.username}`}
              className="text-primary-500 hover:underline"
            >
              {token.value}
            </Link>
          );
        }

        if (token.type === "hashtag") {
          return (
            <Link
              key={key}
              href={`/search?q=${encodeURIComponent(`#${token.tag}`)}&tab=threads`}
              className="text-primary-500 hover:underline"
            >
              {token.value}
            </Link>
          );
        }

        if (threadHref && token.value.trim().length > 0) {
          return (
            <Link key={key} href={threadHref} className="hover:underline">
              {token.value}
            </Link>
          );
        }

        return <Fragment key={key}>{token.value}</Fragment>;
      })}
    </>
  );
};

export default ThreadText;
