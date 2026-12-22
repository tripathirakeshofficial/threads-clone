"use client";

import { useRouter } from "next/navigation";
import {
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent,
} from "react";
import { toast } from "sonner";

import MentionAutocompleteDropdown from "@/components/forms/MentionAutocompleteDropdown";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useMentionAutocomplete } from "@/hooks/useMentionAutocomplete";
import { createThread } from "@/lib/actions/thread.actions";

interface ReplyComposerProps {
  threadId: string;
}

const ReplyComposer = ({ threadId }: ReplyComposerProps) => {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [text, setText] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const mention = useMentionAutocomplete({
    text,
    onChange: setText,
    textareaRef,
    disabled: isSubmitting,
  });

  const canSubmit = text.trim().length > 0;

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    mention.handleKeyDown(event);

    if (event.defaultPrevented || event.nativeEvent.isComposing) {
      return;
    }

    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();

      // Avoid submitting while @mention suggestions are still loading.
      if (mention.isOpen && mention.isLoading) {
        return;
      }

      if (!isSubmitting && canSubmit) {
        formRef.current?.requestSubmit();
      }
    }
  };

  const onSubmit: NonNullable<ComponentProps<"form">["onSubmit"]> = async (
    event,
  ) => {
    event.preventDefault();
    setErrorMessage("");

    if (!canSubmit) {
      setErrorMessage("Reply text cannot be empty.");
      return;
    }

    setIsSubmitting(true);

    try {
      const result = await createThread({
        text,
        parentId: threadId,
      });

      if (!result.success) {
        setErrorMessage(result.message);
        toast.error("Unable to post reply.");
        return;
      }

      setText("");
      toast.success("Reply posted successfully.");
      router.refresh();
    } catch {
      const message = "Unable to publish your reply. Please try again.";

      setErrorMessage(message);
      toast.error("Unable to post reply.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-3">
      <div className="relative">
        <Textarea
          ref={textareaRef}
          className="account-form_input min-h-24 resize-none rounded-xl"
          value={text}
          onChange={mention.handleTextChange}
          onKeyDown={handleKeyDown}
          onSelect={mention.handleSelect}
          onBlur={mention.handleBlur}
          aria-autocomplete="list"
          aria-controls={mention.isOpen ? mention.listboxId : undefined}
          aria-activedescendant={mention.activeDescendantId}
          placeholder="Write a reply..."
          maxLength={500}
          rows={3}
          disabled={isSubmitting}
        />

        {mention.isOpen && (
          <MentionAutocompleteDropdown
            id={mention.listboxId}
            query={mention.query}
            suggestions={mention.suggestions}
            activeIndex={mention.activeIndex}
            isLoading={mention.isLoading}
            error={mention.error}
            onSelect={mention.selectSuggestion}
            onActiveIndexChange={mention.setActiveIndex}
          />
        )}
      </div>

      <div className="flex items-center justify-between">
        <span className="text-small-regular text-gray-500">
          {text.length}/500
        </span>

        <Button type="submit" disabled={isSubmitting || !canSubmit}>
          {isSubmitting ? "Replying..." : "Reply"}
        </Button>
      </div>

      {errorMessage && (
        <p role="alert" className="text-small-regular text-red-500">
          {errorMessage}
        </p>
      )}
    </form>
  );
};

export default ReplyComposer;
