"use client";

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

interface DeleteThreadDialogProps {
  open: boolean;
  isReply: boolean;
  isPending: boolean;
  errorMessage: string;
  onOpenChange: (open: boolean) => void;
  onCancel: () => void;
  onConfirm: () => void;
}

const DeleteThreadDialog = ({
  open,
  isReply,
  isPending,
  errorMessage,
  onOpenChange,
  onCancel,
  onConfirm,
}: DeleteThreadDialogProps) => {
  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!isPending) {
          onOpenChange(nextOpen);
        }
      }}
    >
      <AlertDialogContent className="border-dark-4 bg-dark-2 text-light-1">
        <AlertDialogHeader className="text-center sm:text-center">
          <AlertDialogTitle className="text-light-1">
            {isReply ? "Delete this reply?" : "Delete this thread?"}
          </AlertDialogTitle>

          <AlertDialogDescription className="text-gray-400">
            {isReply
              ? "This reply will be permanently deleted. The parent thread and other replies will remain."
              : "This thread and all its replies will be permanently deleted. This action cannot be undone."}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {errorMessage && (
          <p role="alert" className="text-center text-sm text-red-500">
            {errorMessage}
          </p>
        )}

        <AlertDialogFooter className="gap-2 sm:justify-center">
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            className="border-dark-4 bg-dark-2 text-light-1 hover:bg-dark-3 hover:text-light-1"
            onClick={onCancel}
          >
            No
          </Button>

          <Button
            type="button"
            variant="destructive"
            disabled={isPending}
            onClick={onConfirm}
          >
            {isPending
              ? "Deleting..."
              : isReply
                ? "Yes, delete reply"
                : "Yes, delete thread"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

export default DeleteThreadDialog;
