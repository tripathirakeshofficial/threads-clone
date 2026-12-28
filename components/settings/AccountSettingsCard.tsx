"use client";

import { useClerk } from "@clerk/nextjs";
import { AlertTriangle, UserRound } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";

import {
  deactivateAccountAction,
  deleteAccountAction,
} from "@/lib/actions/settings.actions";

interface AccountSettingsCardProps {
  username: string;
  name: string;
  clerkId: string;
}

type DestructiveAction = "deactivate" | "delete" | null;

const AccountSettingsCard = ({
  username,
  name,
  clerkId,
}: AccountSettingsCardProps) => {
  const { signOut } = useClerk();
  const [activeConfirm, setActiveConfirm] = useState<DestructiveAction>(null);
  const [confirmPhrase, setConfirmPhrase] = useState("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, startSubmitTransition] = useTransition();

  const expectedPhrase = activeConfirm === "delete" ? `DELETE ${username}` : "";

  const openConfirmation = (action: DestructiveAction) => {
    setActiveConfirm(action);
    setConfirmPhrase("");
    setStatusMessage(null);
    setErrorMessage(null);
  };

  const cancelConfirmation = () => {
    setActiveConfirm(null);
    setConfirmPhrase("");
    setErrorMessage(null);
  };

  const redirectToSignIn = () => {
    if (typeof window !== "undefined") {
      window.location.assign("/sign-in");
    }
  };

  const handleDestructiveSubmit = () => {
    setStatusMessage(null);
    setErrorMessage(null);

    if (activeConfirm === "delete" && confirmPhrase.trim() !== expectedPhrase) {
      setErrorMessage(`Type "${expectedPhrase}" to confirm account deletion.`);
      return;
    }

    startSubmitTransition(async () => {
      if (activeConfirm === "deactivate") {
        const result = await deactivateAccountAction();

        if (!result.success) {
          setErrorMessage(result.message);
          return;
        }

        setStatusMessage(result.message);
        try {
          await signOut();
        } finally {
          redirectToSignIn();
        }
        return;
      }

      if (activeConfirm === "delete") {
        const result = await deleteAccountAction();

        if (!result.success) {
          setErrorMessage(result.message);
          return;
        }

        setStatusMessage(result.message);
        try {
          await signOut();
        } finally {
          redirectToSignIn();
        }
      }
    });
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-dark-4 bg-dark-2 p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-dark-4 bg-dark-3 text-light-2">
              <UserRound className="size-4" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-body-semibold text-light-1">Account info</h2>
              <p className="text-small-regular text-gray-500">
                Your profile identity linked to this session.
              </p>
            </div>
          </div>

          <Link
            href={`/@${username}`}
            className="shrink-0 rounded-xl border border-dark-4 bg-dark-3 px-3 py-1.5 text-small-medium text-light-1 transition-colors hover:bg-dark-4"
          >
            View profile
          </Link>
        </div>

        <dl className="grid gap-3 rounded-xl border border-dark-4 bg-dark-1/60 p-4 sm:grid-cols-2">
          <div>
            <dt className="text-subtle-medium text-gray-500">Display name</dt>
            <dd className="mt-0.5 text-small-semibold text-light-1">{name}</dd>
          </div>
          <div>
            <dt className="text-subtle-medium text-gray-500">Handle</dt>
            <dd className="mt-0.5 text-small-semibold text-light-1">
              @{username}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-subtle-medium text-gray-500">Auth reference</dt>
            <dd className="mt-0.5 truncate font-mono text-subtle-medium text-light-3">
              {clerkId}
            </dd>
          </div>
        </dl>
      </section>

      <section className="rounded-2xl border border-red-500/30 bg-dark-2 p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-red-500/30 bg-red-500/10 text-red-400">
            <AlertTriangle className="size-4" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 className="text-body-semibold text-light-1">Danger zone</h2>
            <p className="text-small-regular text-gray-500">
              Destructive account controls require explicit confirmation.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => openConfirmation("deactivate")}
            className="rounded-xl border border-dark-4 bg-dark-3 px-4 py-2 text-small-semibold text-light-1 transition-colors hover:bg-dark-4 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Deactivate account
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => openConfirmation("delete")}
            className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2 text-small-semibold text-red-300 transition-colors hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Delete account
          </button>
        </div>

        {activeConfirm && (
          <div className="space-y-3 rounded-xl border border-red-500/30 bg-dark-1/70 p-4">
            <p className="text-small-regular text-light-2">
              {activeConfirm === "delete" ? (
                <>
                  Type{" "}
                  <span className="font-mono font-semibold text-red-300">
                    {expectedPhrase}
                  </span>{" "}
                  to confirm permanent deletion.
                </>
              ) : (
                "Confirm that you want to deactivate your profile temporarily."
              )}
            </p>

            {activeConfirm === "delete" && (
              <input
                type="text"
                value={confirmPhrase}
                onChange={(e) => setConfirmPhrase(e.target.value)}
                placeholder={expectedPhrase}
                aria-label="Confirmation phrase"
                disabled={isSubmitting}
                className="w-full rounded-xl border border-dark-4 bg-dark-2 px-3.5 py-2 text-small-regular text-light-1 placeholder:text-gray-500 focus:border-red-400 focus:outline-none disabled:opacity-60"
              />
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleDestructiveSubmit}
                className="rounded-xl bg-red-500 px-4 py-2 text-small-semibold text-white transition-colors hover:bg-red-500/90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting
                  ? activeConfirm === "delete"
                    ? "Deleting..."
                    : "Deactivating..."
                  : activeConfirm === "delete"
                    ? "Confirm deletion"
                    : "Confirm deactivation"}
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={cancelConfirmation}
                className="rounded-xl border border-dark-4 bg-dark-3 px-4 py-2 text-small-semibold text-light-2 transition-colors hover:bg-dark-4 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {statusMessage && (
          <p className="text-small-medium text-emerald-400" role="status">
            {statusMessage}
          </p>
        )}

        {errorMessage && (
          <p className="text-small-medium text-red-400" role="alert">
            {errorMessage}
          </p>
        )}
      </section>
    </div>
  );
};

export default AccountSettingsCard;
