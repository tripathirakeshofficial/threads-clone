"use client";

import Image from "next/image";
import type { ChangeEvent } from "react";
import { useEffect } from "react";

import {
  FormControl,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";

const MAX_IMAGE_SIZE_BYTES = 4 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

interface ProfilePhotoFieldProps {
  value: string;
  disabled: boolean;
  onSelectFile: (file: File, previewUrl: string) => void;
  onError: (message: string) => void;
}

/**
 * Handles profile photo selection, strict MIME/size validation,
 * and ObjectURL preview cleanup.
 */
const ProfilePhotoField = ({
  value,
  disabled,
  onSelectFile,
  onError,
}: ProfilePhotoFieldProps) => {
  useEffect(() => {
    if (!value.startsWith("blob:")) {
      return;
    }

    return () => {
      URL.revokeObjectURL(value);
    };
  }, [value]);

  const handleImageChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    onError("");

    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      onError("Please select a JPG, PNG, or WebP image.");
      event.target.value = "";
      return;
    }

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      onError("Image size must not exceed 4 MB.");
      event.target.value = "";
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    onSelectFile(file, previewUrl);
  };

  return (
    <FormItem className="flex flex-col gap-2">
      <div className="flex items-center gap-4">
        <FormLabel className="account-form_image-label">
          {value ? (
            <Image
              src={value}
              alt="profile photo"
              width={96}
              height={96}
              priority
              unoptimized={value.startsWith("blob:")}
              className="rounded-full object-cover"
            />
          ) : (
            <Image
              src="/assets/profile.svg"
              alt="profile photo"
              width={24}
              height={24}
              className="object-contain"
            />
          )}
        </FormLabel>

        <FormControl className="flex-1 text-base-semibold text-gray-200">
          <Input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            placeholder="upload a photo"
            disabled={disabled}
            className="account-form_image-input"
            onChange={handleImageChange}
          />
        </FormControl>
      </div>

      <FormMessage />
    </FormItem>
  );
};

export default ProfilePhotoField;
