"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import * as z from "zod";

import ProfilePhotoField from "@/components/forms/ProfilePhotoField";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  checkUsernameAvailability,
  updateCurrentUserProfile,
} from "@/lib/actions/user.actions";
import { useUploadThing } from "@/lib/uploadthing";
import { UserValidation } from "@/lib/validations/user";

type UserFormInput = z.input<typeof UserValidation>;
type UserFormOutput = z.output<typeof UserValidation>;

type UsernameCheckState =
  | { status: "unchanged"; message: "" }
  | { status: "checking"; message: string }
  | { status: "available"; message: string }
  | { status: "taken" | "invalid" | "reserved" | "error"; message: string };

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,30}$/;
const BIO_MAX_LENGTH = 1000;

interface EditProfileModalProps {
  user: {
    name: string;
    username: string;
    bio: string;
    image: string;
  };
}

export default function EditProfileModal({ user }: EditProfileModalProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [usernameCheck, setUsernameCheck] = useState<UsernameCheckState>({
    status: "unchanged",
    message: "",
  });

  const checkRequestIdRef = useRef(0);
  const { startUpload, isUploading } = useUploadThing("media");

  const form = useForm<UserFormInput, unknown, UserFormOutput>({
    resolver: zodResolver(UserValidation),
    defaultValues: {
      profile_photo: user.image || "",
      name: user.name || "",
      username: user.username || "",
      bio: user.bio || "",
    },
  });

  const watchedName = form.watch("name") ?? "";
  const watchedUsername = form.watch("username") ?? "";
  const watchedBio = form.watch("bio") ?? "";

  const isBusy = isUploading || form.formState.isSubmitting;

  const normalizedInitialUsername = user.username.trim().toLowerCase();
  const normalizedWatchedUsername = watchedUsername.trim().toLowerCase();

  const hasChanges =
    watchedName.trim() !== user.name.trim() ||
    normalizedWatchedUsername !== normalizedInitialUsername ||
    watchedBio.trim() !== (user.bio || "").trim() ||
    files.length > 0;

  // Reset form and status whenever the modal opens.
  useEffect(() => {
    if (!isOpen) return;

    form.reset({
      profile_photo: user.image || "",
      name: user.name || "",
      username: user.username || "",
      bio: user.bio || "",
    });
    setFiles([]);
    setErrorMessage("");
    setUsernameCheck({ status: "unchanged", message: "" });
  }, [isOpen, user, form]);

  // Close on Escape only when not actively uploading or saving.
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isBusy) {
        setIsOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isBusy]);

  // Debounced live username availability check.
  useEffect(() => {
    if (!isOpen) return;

    const candidate = watchedUsername.trim().toLowerCase();

    if (candidate === normalizedInitialUsername) {
      checkRequestIdRef.current += 1;
      setUsernameCheck({ status: "unchanged", message: "" });
      return;
    }

    if (!USERNAME_PATTERN.test(candidate)) {
      checkRequestIdRef.current += 1;
      setUsernameCheck({
        status: "invalid",
        message:
          "3–30 characters using only letters, numbers, and underscores.",
      });
      return;
    }

    setUsernameCheck({
      status: "checking",
      message: "Checking availability...",
    });

    const requestId = ++checkRequestIdRef.current;

    const timeoutId = window.setTimeout(async () => {
      const result = await checkUsernameAvailability(candidate);

      if (requestId !== checkRequestIdRef.current) return;

      if (result.status === "unchanged") {
        setUsernameCheck({ status: "unchanged", message: "" });
      } else if (result.status === "available") {
        setUsernameCheck({ status: "available", message: result.message });
      } else {
        setUsernameCheck({ status: result.status, message: result.message });
      }
    }, 400);

    return () => window.clearTimeout(timeoutId);
  }, [isOpen, watchedUsername, normalizedInitialUsername]);

  const isUsernameBlocked =
    usernameCheck.status === "checking" ||
    usernameCheck.status === "taken" ||
    usernameCheck.status === "invalid" ||
    usernameCheck.status === "reserved" ||
    usernameCheck.status === "error";

  const canSubmit = !isBusy && hasChanges && !isUsernameBlocked;

  const onSubmit = async (values: UserFormOutput) => {
    if (!canSubmit) return;

    setErrorMessage("");

    try {
      let profilePhoto = values.profile_photo;

      if (files.length > 0) {
        const uploadResponse = await startUpload(files);
        const uploadedImageUrl = uploadResponse?.[0]?.ufsUrl;

        if (!uploadedImageUrl) {
          setErrorMessage("Image upload failed. Please try again.");
          return;
        }

        profilePhoto = uploadedImageUrl;
      }

      const result = await updateCurrentUserProfile({
        ...values,
        name: values.name.trim(),
        username: values.username.trim().toLowerCase(),
        bio: (values.bio ?? "").trim(),
        profile_photo: profilePhoto,
      });

      if (!result.success) {
        setErrorMessage(result.message);
        return;
      }

      setIsOpen(false);

      if (result.username && result.username !== normalizedInitialUsername) {
        router.replace(`/@${result.username}`);
      } else {
        router.refresh();
      }
    } catch {
      setErrorMessage(
        "Something went wrong while updating your profile. Please try again.",
      );
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="inline-flex h-10 w-full cursor-pointer items-center justify-center rounded-xl border border-dark-4 bg-dark-3 px-4 text-small-semibold text-light-1 transition-colors hover:bg-dark-4"
      >
        Edit profile
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => !isBusy && setIsOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Edit profile"
        >
          <div
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-dark-4 bg-dark-2 p-6 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between border-b border-dark-4 pb-3">
              <h2 className="text-body-semibold text-light-1">Edit profile</h2>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setIsOpen(false)}
                aria-label="Close modal"
                className="cursor-pointer rounded-lg p-1.5 text-small-regular text-gray-500 hover:bg-dark-3 hover:text-light-1 disabled:cursor-not-allowed disabled:opacity-50"
              >
                ✕
              </button>
            </div>

            <Form {...form}>
              <form
                onSubmit={form.handleSubmit(onSubmit)}
                className="flex flex-col gap-5"
              >
                <FormField
                  control={form.control}
                  name="profile_photo"
                  render={({ field }) => (
                    <ProfilePhotoField
                      value={field.value}
                      disabled={isBusy}
                      onSelectFile={(file, previewUrl) => {
                        setFiles([file]);
                        field.onChange(previewUrl);
                      }}
                      onError={(message) => {
                        setErrorMessage(message);
                        if (message) {
                          setFiles([]);
                        }
                      }}
                    />
                  )}
                />

                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem className="flex w-full flex-col gap-2">
                      <FormLabel className="text-small-semibold text-light-2">
                        Name
                      </FormLabel>
                      <FormControl>
                        <Input
                          type="text"
                          disabled={isBusy}
                          className="account-form_input no-focus"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="username"
                  render={({ field }) => (
                    <FormItem className="flex w-full flex-col gap-2">
                      <FormLabel className="text-small-semibold text-light-2">
                        Username
                      </FormLabel>
                      <FormControl>
                        <Input
                          type="text"
                          disabled={isBusy}
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          className="account-form_input no-focus"
                          {...field}
                          onChange={(event) => {
                            field.onChange(event.target.value.toLowerCase());
                          }}
                        />
                      </FormControl>

                      {usernameCheck.status !== "unchanged" && (
                        <p
                          className={`text-subtle-medium ${
                            usernameCheck.status === "available"
                              ? "text-emerald-400"
                              : usernameCheck.status === "checking"
                                ? "text-gray-500"
                                : "text-red-400"
                          }`}
                        >
                          {usernameCheck.message}
                        </p>
                      )}

                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="bio"
                  render={({ field }) => (
                    <FormItem className="flex w-full flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <FormLabel className="text-small-semibold text-light-2">
                          Bio
                        </FormLabel>
                        <span className="text-subtle-medium text-gray-500">
                          {watchedBio.length}/{BIO_MAX_LENGTH}
                        </span>
                      </div>
                      <FormControl>
                        <Textarea
                          rows={4}
                          maxLength={BIO_MAX_LENGTH}
                          disabled={isBusy}
                          className="account-form_input no-focus"
                          {...field}
                          value={field.value ?? ""}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {errorMessage && (
                  <p role="alert" className="text-small-regular text-red-400">
                    {errorMessage}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setIsOpen(false)}
                    className="cursor-pointer rounded-xl border border-dark-4 bg-dark-3 px-4 py-2 text-small-semibold text-light-2 transition-colors hover:bg-dark-4 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!canSubmit}
                    className="cursor-pointer rounded-xl bg-light-1 px-5 py-2 text-small-semibold text-dark-1 transition-colors hover:bg-light-2 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isUploading
                      ? "Uploading..."
                      : form.formState.isSubmitting
                        ? "Saving..."
                        : "Done"}
                  </button>
                </div>
              </form>
            </Form>
          </div>
        </div>
      )}
    </>
  );
}
