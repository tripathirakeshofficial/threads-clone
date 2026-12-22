"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import type { AssignableMemberRole } from "@/hooks/useCommunityMemberDirectory";
import {
  approveCommunityRequest,
  rejectCommunityRequest,
} from "@/lib/actions/community-request.actions";

interface CommunityRequestActionsProps {
  publicId: string;
  applicantUserId: string;
  applicantName: string;
}

const ROLE_OPTIONS: { value: AssignableMemberRole; label: string }[] = [
  { value: "member", label: "Member" },
  { value: "moderator", label: "Moderator" },
  { value: "admin", label: "Admin" },
];

const CommunityRequestActions = ({
  publicId,
  applicantUserId,
  applicantName,
}: CommunityRequestActionsProps) => {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isRejectDialogOpen, setIsRejectDialogOpen] = useState(false);
  const [selectedRole, setSelectedRole] =
    useState<AssignableMemberRole>("member");

  const handleApprove = () => {
    startTransition(async () => {
      const result = await approveCommunityRequest(
        publicId,
        applicantUserId,
        selectedRole,
      );

      if (!result.success) {
        toast.error(result.message);
        return;
      }

      toast.success(result.message);
      router.refresh();
    });
  };

  const handleReject = () => {
    startTransition(async () => {
      const result = await rejectCommunityRequest(publicId, applicantUserId);

      if (!result.success) {
        toast.error(result.message);
        return;
      }

      setIsRejectDialogOpen(false);
      toast.success(result.message);
      router.refresh();
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        aria-label={`Assign role for ${applicantName}`}
        value={selectedRole}
        disabled={isPending}
        onChange={(event) =>
          setSelectedRole(event.target.value as AssignableMemberRole)
        }
        className="rounded-full border border-dark-4 bg-dark-3 px-3 py-2 text-sm text-light-1 focus:border-primary-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
      >
        {ROLE_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>

      <button
        type="button"
        onClick={handleApprove}
        disabled={isPending}
        className="rounded-full bg-primary-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-600 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isPending ? "Please wait..." : "Approve"}
      </button>

      <AlertDialog
        open={isRejectDialogOpen}
        onOpenChange={setIsRejectDialogOpen}
      >
        <AlertDialogTrigger asChild>
          <button
            type="button"
            disabled={isPending}
            className="rounded-full border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm font-semibold text-red-400 transition-colors hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Reject
          </button>
        </AlertDialogTrigger>

        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reject membership request?</AlertDialogTitle>

            <AlertDialogDescription>
              Are you sure you want to reject {applicantName}'s request to join
              this Community? They can submit another request later unless they
              are separately banned.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>

            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault();
                handleReject();
              }}
              disabled={isPending}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              {isPending ? "Please wait..." : "Confirm rejection"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default CommunityRequestActions;
