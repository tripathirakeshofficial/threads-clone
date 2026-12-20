import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import {
  fetchCommunityMembership,
  joinCommunity,
  leaveCommunity,
} from "@/lib/actions/community-membership.actions";

export type MembershipStatus =
  | "owner"
  | "active"
  | "pending"
  | "banned"
  | "none";

/**
 * Manages a user's membership status, join/leave mutations, and local member
 * count for a community, guarding against stale responses across navigations.
 */
export const useCommunityMembership = (
  publicId: string,
  initialMemberCount: number,
) => {
  const [membershipStatus, setMembershipStatus] =
    useState<MembershipStatus>("none");
  const [membershipRole, setMembershipRole] = useState<string | null>(null);
  const [memberCount, setMemberCount] = useState(initialMemberCount);

  const [isLoading, setIsLoading] = useState(true);
  const [isJoining, setIsJoining] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [membershipError, setMembershipError] = useState(false);

  // Track the latest request ID so out-of-order responses never overwrite fresh state
  const requestIdRef = useRef(0);

  useEffect(() => {
    setMemberCount(initialMemberCount);
  }, [publicId, initialMemberCount]);

  const loadMembership = useCallback(async () => {
    const currentRequestId = ++requestIdRef.current;
    setIsLoading(true);
    setMembershipError(false);

    try {
      const result = await fetchCommunityMembership(publicId);

      if (currentRequestId !== requestIdRef.current) {
        return;
      }

      if (!result.success || !result.data) {
        setMembershipError(true);
        return;
      }

      setMembershipStatus(result.data.status as MembershipStatus);
      setMembershipRole(result.data.role);
    } catch {
      if (currentRequestId === requestIdRef.current) {
        setMembershipError(true);
      }
    } finally {
      if (currentRequestId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [publicId]);

  useEffect(() => {
    void loadMembership();

    return () => {
      // Invalidate any in-flight request when unmounting or switching communities
      requestIdRef.current += 1;
    };
  }, [loadMembership]);

  const handleJoin = async () => {
    if (isJoining) {
      return;
    }

    setIsJoining(true);

    try {
      const result = await joinCommunity(publicId);

      if (!result.success || !result.data) {
        toast.error(result.message);
        return;
      }

      setMembershipStatus(result.data.status as MembershipStatus);
      setMembershipRole(result.data.status === "owner" ? "owner" : "member");

      if (result.data.status === "active") {
        setMemberCount((count) => count + 1);
      }

      toast.success(result.message);
    } catch {
      toast.error("Unable to join this Community. Please try again.");
    } finally {
      setIsJoining(false);
    }
  };

  const handleLeave = async (): Promise<boolean> => {
    if (isLeaving || membershipStatus !== "active") {
      return false;
    }

    setIsLeaving(true);

    try {
      const result = await leaveCommunity(publicId);

      if (!result.success) {
        toast.error(result.message);
        return false;
      }

      setMembershipStatus("none");
      setMembershipRole(null);
      setMemberCount((count) => Math.max(0, count - 1));

      toast.success(result.message);
      return true;
    } catch {
      toast.error("Unable to leave this Community. Please try again.");
      return false;
    } finally {
      setIsLeaving(false);
    }
  };

  return {
    membershipStatus,
    membershipRole,
    memberCount,
    isLoading,
    isJoining,
    isLeaving,
    membershipError,
    loadMembership,
    handleJoin,
    handleLeave,
  };
};
