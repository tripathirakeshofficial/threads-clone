"use client";

import { useRouter } from "next/navigation";
import { useState, type ComponentProps } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { createThread } from "@/lib/actions/thread.actions";

interface ReplyComposerProps {
  threadId: string;
}

const ReplyComposer = ({ threadId }: ReplyComposerProps) => {
  const router = useRouter();

  const [text, setText] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const onSubmit: NonNullable<ComponentProps<"form">["onSubmit"]> = async (
    event,
  ) => {
    event.preventDefault();
    setErrorMessage("");

    if (!text.trim()) {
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
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <Textarea
        className="account-form_input min-h-24 resize-none rounded-xl"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="Write a reply..."
        maxLength={500}
        rows={3}
        disabled={isSubmitting}
      />

      <div className="flex items-center justify-between">
        <span className="text-small-regular text-gray-500">
          {text.length}/500
        </span>

        <Button type="submit" disabled={isSubmitting || !text.trim()}>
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
