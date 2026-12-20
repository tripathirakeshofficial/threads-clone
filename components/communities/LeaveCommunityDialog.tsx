"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface LeaveCommunityDialogProps {
  communityName: string;
  open: boolean;
  isLeaving: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirmLeave: () => void;
}

const LeaveCommunityDialog = ({
  communityName,
  open,
  isLeaving,
  onOpenChange,
  onConfirmLeave,
}: LeaveCommunityDialogProps) => {
  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!isLeaving) {
          onOpenChange(nextOpen);
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Leave this Community?</AlertDialogTitle>
          <AlertDialogDescription>
            Are you sure you want to leave {communityName}? You will lose access
            to its private content. You can request to join again if the
            Community is private.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isLeaving}>Cancel</AlertDialogCancel>

          <AlertDialogAction
            onClick={(event) => {
              event.preventDefault();
              onConfirmLeave();
            }}
            disabled={isLeaving}
            className="bg-red-600 text-white hover:bg-red-700"
          >
            {isLeaving ? "Leaving..." : "Leave Community"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

export default LeaveCommunityDialog;
