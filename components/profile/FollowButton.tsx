"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import type { FollowStatus } from "@/database/models/follow.model";
import { toggleFollowAction } from "@/lib/actions/follow.actions";

type ButtonFollowStatus = FollowStatus | "none";

interface FollowButtonProps {
  targetUserId: string;
  initialStatus: ButtonFollowStatus;
  isAuthenticated: boolean;
  fullWidth?: boolean;
}

export default function FollowButton({
  targetUserId,
  initialStatus,
  isAuthenticated,
  fullWidth = true,
}: FollowButtonProps) {
  const router = useRouter();
  const [status, setStatus] = useState<ButtonFollowStatus>(initialStatus);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setStatus(initialStatus);
  }, [initialStatus]);

  const handleClick = () => {
    if (!isAuthenticated) {
      router.push("/sign-in");
      return;
    }

    setError(null);

    startTransition(async () => {
      const result = await toggleFollowAction(targetUserId);

      if (!result.success || !result.status) {
        setError(result.message ?? "Unable to update follow status.");
        return;
      }

      setStatus(result.status);
      router.refresh();
    });
  };

  const label =
    status === "active"
      ? "Following"
      : status === "pending"
        ? "Requested"
        : "Follow";

  const buttonClasses =
    status === "none"
      ? "bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
      : "border border-neutral-300 bg-neutral-100 text-neutral-900 hover:bg-neutral-200 dark:border-neutral-800 dark:bg-neutral-900/80 dark:text-white dark:hover:bg-neutral-800";

  return (
    <div className={`flex flex-col gap-1.5 ${fullWidth ? "w-full" : ""}`}>
      <button
        type="button"
        disabled={isPending}
        onClick={handleClick}
        className={`inline-flex h-10 cursor-pointer items-center justify-center rounded-xl px-5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
          fullWidth ? "w-full" : "min-w-[110px]"
        } ${buttonClasses}`}
      >
        {isPending ? "Updating..." : label}
      </button>

      {error && (
        <p className="text-xs text-red-500 dark:text-red-400">{error}</p>
      )}
    </div>
  );
}
