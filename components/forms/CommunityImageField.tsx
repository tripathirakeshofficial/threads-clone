"use client";

import Image from "next/image";
import { ChangeEvent, useEffect, useRef } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { FormItem, FormLabel } from "@/components/ui/form";
import { Input } from "@/components/ui/input";

const MAX_IMAGE_SIZE_BYTES = 4 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

interface CommunityImageFieldProps {
  previewImage: string;
  disabled: boolean;
  onSelectFile: (file: File, previewUrl: string) => void;
  onRemoveImage: () => void;
}

/**
 * Handles community image selection, strict MIME/size validation,
 * ObjectURL preview lifecycle, and file-input reset on removal.
 */
const CommunityImageField = ({
  previewImage,
  disabled,
  onSelectFile,
  onRemoveImage,
}: CommunityImageFieldProps) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Revoke any blob URL created for local preview when it changes or unmounts
  useEffect(() => {
    if (!previewImage.startsWith("blob:")) {
      return;
    }

    return () => {
      URL.revokeObjectURL(previewImage);
    };
  }, [previewImage]);

  const handleImageChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      toast.error("Please select a JPG, PNG, or WebP image.");
      event.target.value = "";
      return;
    }

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      toast.error("Image size cannot exceed 4MB.");
      event.target.value = "";
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    onSelectFile(file, previewUrl);
  };

  const handleRemove = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    onRemoveImage();
  };

  return (
    <FormItem>
      <FormLabel className="text-light-1">Community Image</FormLabel>

      <div className="flex flex-col gap-4">
        {previewImage && (
          <div className="relative h-28 w-28 overflow-hidden rounded-xl border">
            <Image
              src={previewImage}
              alt="Community preview"
              fill
              sizes="112px"
              className="object-cover"
              unoptimized={previewImage.startsWith("blob:")}
            />
          </div>
        )}

        <Input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleImageChange}
          disabled={disabled}
        />

        <p className="text-xs text-muted-foreground">
          JPG, PNG, or WebP. Maximum file size: 4MB.
        </p>

        {previewImage && (
          <Button
            type="button"
            variant="outline"
            className="w-fit"
            onClick={handleRemove}
            disabled={disabled}
          >
            Remove image
          </Button>
        )}
      </div>
    </FormItem>
  );
};

export default CommunityImageField;
