"use client";

import { Loader2, MessageCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { startDirectConversationAction } from "@/lib/actions/message.actions";

interface MessageButtonProps {
  targetUserId: string;
  className?: string;
}

const MessageButton = ({ targetUserId, className }: MessageButtonProps) => {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const handleMessage = () => {
    startTransition(async () => {
      const result = await startDirectConversationAction(targetUserId);
      if (!result.success || !result.conversationId) {
        toast.error(result.message || "Unable to start conversation.");
        return;
      }

      router.push(`/conversations/${result.conversationId}`);
    });
  };

  return (
    <Button
      type="button"
      variant="outline"
      disabled={isPending}
      onClick={handleMessage}
      className={className}
    >
      {isPending ? (
        <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden="true" />
      ) : (
        <MessageCircle className="mr-1.5 size-4" aria-hidden="true" />
      )}
      Message
    </Button>
  );
};

export default MessageButton;
