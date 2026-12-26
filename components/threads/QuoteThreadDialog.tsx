"use client";

import ThreadComposer from "@/components/forms/ThreadComposer";
import QuotedThreadCard, {
  type QuotedThreadCardData,
} from "@/components/threads/QuotedThreadCard";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface QuoteThreadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  quotedThread: Extract<QuotedThreadCardData, { isUnavailable: false }>;
}

export default function QuoteThreadDialog({
  open,
  onOpenChange,
  quotedThread,
}: QuoteThreadDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-dark-4 bg-dark-2 text-light-1 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Quote thread</DialogTitle>
          <DialogDescription className="text-gray-500">
            Add your thoughts to @{quotedThread.author.username}&apos;s thread.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <ThreadComposer
            quotedThreadId={quotedThread.id}
            placeholder="Add a comment..."
            submitLabel="Quote"
            onSuccess={() => onOpenChange(false)}
          />

          <QuotedThreadCard quotedThread={quotedThread} interactive={false} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
