"use client";

import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import ThreadComposer from "@/components/forms/ThreadComposer";

export interface JoinedCommunityOption {
  id: string;
  publicId: string;
  name: string;
}

interface CreateThreadModalProps {
  isOpen: boolean;
  onClose: () => void;
  authorId: string;
  authorUsername: string;
  authorImage: string;
  joinedCommunities?: JoinedCommunityOption[];
  defaultCommunityId?: string | null;
}

const CreateThreadModal = ({
  isOpen,
  onClose,
  authorUsername,
  authorImage,
  joinedCommunities = [],
  defaultCommunityId = null,
}: CreateThreadModalProps) => {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!mounted || !isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs sm:p-6 lg:p-8"
      role="dialog"
      aria-modal="true"
      aria-label="New thread"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="max-h-[88dvh] w-full max-w-xl overflow-y-auto rounded-2xl border border-dark-4 bg-dark-2 p-4 text-light-1 shadow-2xl ring-1 ring-white/10 sm:max-h-[90dvh] sm:p-5 md:max-w-2xl lg:max-w-3xl lg:p-6">
        <div className="mb-4 flex items-center justify-between border-b border-dark-4 pb-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close composer"
            className="flex size-8 cursor-pointer items-center justify-center rounded-full text-light-2 transition hover:bg-dark-3 hover:text-light-1"
          >
            <X className="size-5" />
          </button>
          <h2 className="text-base-semibold text-light-1">New thread</h2>
          <div className="w-8" />
        </div>

        <div className="mb-4 flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={authorImage}
            alt={authorUsername}
            className="size-10 rounded-full object-cover ring-1 ring-dark-4"
          />
          <span className="text-base-semibold text-light-1">
            @{authorUsername}
          </span>
        </div>

        <div className="[&_textarea]:min-h-36 lg:[&_textarea]:min-h-44">
          <ThreadComposer
            communityId={defaultCommunityId ?? undefined}
            joinedCommunities={joinedCommunities}
            onSuccess={onClose}
          />
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default CreateThreadModal;
