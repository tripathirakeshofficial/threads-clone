"use client";

import { Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ComponentProps,
  type KeyboardEvent,
} from "react";
import { toast } from "sonner";

import MentionAutocompleteDropdown from "@/components/forms/MentionAutocompleteDropdown";
import type { JoinedCommunityOption } from "@/components/shared/CreateThreadModal";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useMentionAutocomplete } from "@/hooks/useMentionAutocomplete";
import { createThread } from "@/lib/actions/thread.actions";
import { useUploadThing } from "@/lib/uploadthing";
import { MAX_THREAD_IMAGES } from "@/lib/validations/thread";

interface SelectedImage {
  file: File;
  previewUrl: string;
}

interface ThreadComposerProps {
  communityId?: string;
  quotedThreadId?: string;
  joinedCommunities?: JoinedCommunityOption[];
  placeholder?: string;
  submitLabel?: string;
  onSuccess?: () => void;
}

const ThreadComposer = ({
  communityId,
  quotedThreadId,
  joinedCommunities = [],
  placeholder = "What's happening?",
  submitLabel = "Post",
  onSuccess,
}: ThreadComposerProps) => {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [text, setText] = useState("");
  const [selectedImages, setSelectedImages] = useState<SelectedImage[]>([]);
  const [selectedCommunityId, setSelectedCommunityId] = useState<string | null>(
    communityId ?? null,
  );
  const [isCommunityPickerOpen, setIsCommunityPickerOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { startUpload } = useUploadThing("threadMedia");
  const mention = useMentionAutocomplete({
    text,
    onChange: setText,
    textareaRef,
    disabled: isSubmitting,
  });

  // Clean up object URLs on unmount to avoid memory leaks.
  useEffect(() => {
    return () => {
      selectedImages.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, [selectedImages]);

  const canTagCommunity = !communityId && joinedCommunities.length > 0;
  const selectedCommunity = joinedCommunities.find(
    (community) => community.id === selectedCommunityId,
  );

  const handleImageSelect = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";

    if (files.length === 0) return;

    setErrorMessage("");

    const remainingSlots = MAX_THREAD_IMAGES - selectedImages.length;

    if (remainingSlots <= 0) {
      toast.warning(`You can upload up to ${MAX_THREAD_IMAGES} images.`);
      return;
    }

    const imageFiles = files.filter((file) => file.type.startsWith("image/"));

    if (imageFiles.length !== files.length) {
      toast.warning("Only image files are allowed.");
    }

    if (imageFiles.length > remainingSlots) {
      toast.warning(`Only the first ${MAX_THREAD_IMAGES} images were added.`);
    }

    const nextImages = imageFiles.slice(0, remainingSlots).map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
    }));

    if (nextImages.length > 0) {
      setSelectedImages((prev) => [...prev, ...nextImages]);
    }
  };

  const handleRemoveImage = (indexToRemove: number) => {
    setErrorMessage("");
    setSelectedImages((prev) => {
      const target = prev[indexToRemove];
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((_, index) => index !== indexToRemove);
    });
  };

  const canSubmit = text.trim().length > 0 || selectedImages.length > 0;
  const isAtImageLimit = selectedImages.length >= MAX_THREAD_IMAGES;

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    mention.handleKeyDown(event);

    if (event.defaultPrevented || event.nativeEvent.isComposing) {
      return;
    }

    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();

      // Avoid submitting while @mention suggestions are still loading.
      if (mention.isOpen && mention.isLoading) {
        return;
      }

      if (!isSubmitting && canSubmit) {
        formRef.current?.requestSubmit();
      }
    }
  };

  const onSubmit: NonNullable<ComponentProps<"form">["onSubmit"]> = async (
    event,
  ) => {
    event.preventDefault();
    setErrorMessage("");

    if (!canSubmit) {
      setErrorMessage("Thread must include text or at least one image.");
      return;
    }

    setIsSubmitting(true);

    try {
      let media: { url: string; key: string }[] = [];

      if (selectedImages.length > 0) {
        const uploaded = await startUpload(
          selectedImages.map((item) => item.file),
        );

        if (!uploaded || uploaded.length !== selectedImages.length) {
          const message = "Failed to upload images. Please try again.";
          setErrorMessage(message);
          toast.error(message);
          return;
        }

        media = uploaded.map((file) => ({
          url: file.ufsUrl ?? file.url,
          key: file.key,
        }));
      }

      const payload: {
        text: string;
        media: { url: string; key: string }[];
        communityId?: string;
        quotedThreadId?: string;
      } = { text, media };

      const targetCommunityId = communityId ?? selectedCommunityId ?? undefined;
      if (targetCommunityId) {
        payload.communityId = targetCommunityId;
      }

      if (quotedThreadId) {
        payload.quotedThreadId = quotedThreadId;
      }

      const result = await createThread(payload);

      if (!result.success) {
        setErrorMessage(result.message);
        toast.error(
          quotedThreadId
            ? "Unable to create quote."
            : "Unable to create thread.",
        );
        return;
      }

      selectedImages.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      setSelectedImages([]);
      setText("");
      if (!communityId) {
        setSelectedCommunityId(null);
      }
      setIsCommunityPickerOpen(false);
      toast.success(
        quotedThreadId
          ? "Quote created successfully."
          : "Thread created successfully.",
      );
      onSuccess?.();
      router.refresh();
    } catch {
      const message = "Unable to publish your thread. Please try again.";

      setErrorMessage(message);
      toast.error(
        quotedThreadId ? "Unable to create quote." : "Unable to create thread.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-3">
      {canTagCommunity && (
        <div className="relative flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsCommunityPickerOpen((prev) => !prev)}
            disabled={isSubmitting}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-dark-4 bg-dark-3 px-3 py-1 text-subtle-medium text-light-2 transition hover:bg-dark-4 hover:text-light-1 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            <span>Tag community</span>
          </button>

          {selectedCommunity && (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary-500/20 px-3 py-1 text-subtle-medium text-light-1">
              {selectedCommunity.name}
              <button
                type="button"
                aria-label="Remove community tag"
                onClick={() => setSelectedCommunityId(null)}
                disabled={isSubmitting}
                className="ml-0.5 cursor-pointer text-light-2 hover:text-white disabled:opacity-50"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </span>
          )}

          {isCommunityPickerOpen && (
            <div
              role="listbox"
              aria-label="Joined communities"
              className="absolute top-8 left-0 z-20 max-h-48 w-60 overflow-y-auto rounded-xl border border-dark-4 bg-dark-2 p-1 shadow-lg"
            >
              {joinedCommunities.map((community) => {
                const isSelected = community.id === selectedCommunityId;
                return (
                  <button
                    key={community.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      setSelectedCommunityId(community.id);
                      setIsCommunityPickerOpen(false);
                    }}
                    className={`block w-full cursor-pointer rounded-lg px-3 py-2 text-left text-small-regular transition ${
                      isSelected
                        ? "bg-primary-500 text-white"
                        : "text-light-1 hover:bg-dark-3"
                    }`}
                  >
                    {community.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div className="relative">
        <Textarea
          ref={textareaRef}
          className="account-form_input min-h-28 resize-none rounded-xl pr-12 pb-10"
          value={text}
          onChange={mention.handleTextChange}
          onKeyDown={handleKeyDown}
          onSelect={mention.handleSelect}
          onBlur={mention.handleBlur}
          aria-autocomplete="list"
          aria-controls={mention.isOpen ? mention.listboxId : undefined}
          aria-activedescendant={mention.activeDescendantId}
          placeholder={placeholder}
          maxLength={500}
          rows={3}
          disabled={isSubmitting}
        />

        {mention.isOpen && (
          <MentionAutocompleteDropdown
            id={mention.listboxId}
            query={mention.query}
            suggestions={mention.suggestions}
            activeIndex={mention.activeIndex}
            isLoading={mention.isLoading}
            error={mention.error}
            onSelect={mention.selectSuggestion}
            onActiveIndexChange={mention.setActiveIndex}
          />
        )}

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isSubmitting || isAtImageLimit}
          aria-label={`Add images (${selectedImages.length}/${MAX_THREAD_IMAGES})`}
          title={
            isAtImageLimit
              ? `Maximum ${MAX_THREAD_IMAGES} images reached`
              : `Add images (${selectedImages.length}/${MAX_THREAD_IMAGES})`
          }
          className="absolute right-3 bottom-3 flex size-8 items-center justify-center rounded-full border border-dark-4 bg-dark-3 text-light-1 transition hover:bg-dark-4 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus className="size-4" />
        </button>
      </div>

      {selectedImages.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {selectedImages.map((image, index) => (
            <div
              key={image.previewUrl}
              className="relative overflow-hidden rounded-xl border border-gray-800"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={image.previewUrl}
                alt={`Selected attachment ${index + 1}`}
                className="h-32 w-full object-cover"
              />
              <button
                type="button"
                onClick={() => handleRemoveImage(index)}
                disabled={isSubmitting}
                aria-label={`Remove image ${index + 1}`}
                className="absolute top-1.5 right-1.5 rounded-full bg-black/75 p-1 text-white transition hover:bg-black disabled:opacity-50"
              >
                <X className="size-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleImageSelect}
        className="hidden"
        disabled={isSubmitting || isAtImageLimit}
      />

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3 text-small-regular text-gray-500">
          <span>{text.length}/500</span>
          {selectedImages.length > 0 && (
            <span>
              {selectedImages.length}/{MAX_THREAD_IMAGES} images
            </span>
          )}
        </div>

        <Button type="submit" disabled={isSubmitting || !canSubmit}>
          {isSubmitting ? "Publishing..." : submitLabel}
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

export default ThreadComposer;
