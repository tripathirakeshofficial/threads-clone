"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ChangeEvent, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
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
  createCommunity,
  updateCommunity,
} from "@/lib/actions/community.actions";
import { useUploadThing } from "@/lib/uploadthing";
import { CommunityValidation } from "@/lib/validations/community";

import * as z from "zod";

type CommunityFormInput = z.input<typeof CommunityValidation>;
type CommunityFormOutput = z.output<typeof CommunityValidation>;

interface CommunityFormProps {
  community?: {
    publicId: string;
    name: string;
    description: string;
    image: string;
    rules: string[];
    visibility: "public" | "private";
  };
}

const CommunityForm = ({ community }: CommunityFormProps) => {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [previewImage, setPreviewImage] = useState(community?.image ?? "");

  const isEditMode = Boolean(community);

  const form = useForm<CommunityFormInput, unknown, CommunityFormOutput>({
    resolver: zodResolver(CommunityValidation),
    defaultValues: {
      name: community?.name ?? "",
      description: community?.description ?? "",
      image: community?.image ?? "",
      rules: community?.rules ?? [],
      visibility: community?.visibility ?? "public",
    },
  });

  const { startUpload, isUploading } = useUploadThing("media");

  const handleImageChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    if (!file.type.startsWith("image/")) {
      toast.error("Please select a valid image.");
      event.target.value = "";
      return;
    }

    if (file.size > 4 * 1024 * 1024) {
      toast.error("Image size cannot exceed 4MB.");
      event.target.value = "";
      return;
    }

    setFiles([file]);

    const reader = new FileReader();

    reader.onload = () => {
      const result = reader.result;

      if (typeof result === "string") {
        setPreviewImage(result);
      }
    };

    reader.readAsDataURL(file);
  };

  const handleRemoveImage = () => {
    setFiles([]);
    setPreviewImage("");
    form.setValue("image", "", {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  const onSubmit = async (values: CommunityFormOutput) => {
    try {
      let imageUrl = values.image;

      if (files.length > 0) {
        const uploadedFiles = await startUpload(files);

        if (!uploadedFiles?.length) {
          toast.error("Image upload failed. Please try again.");
          return;
        }

        imageUrl = uploadedFiles[0].ufsUrl;
      }

      const payload = {
        ...values,
        rules: values.rules.map((rule) => rule.trim()).filter(Boolean),
        image: imageUrl,
      };

      const result =
        isEditMode && community
          ? await updateCommunity(community.publicId, payload)
          : await createCommunity(payload);

      if (!result.success) {
        toast.error(result.message);
        return;
      }

      toast.success(result.message);

      router.push(`/communities/${result.data.publicId}`);
      router.refresh();
    } catch {
      toast.error("Something went wrong. Please try again.");
    }
  };

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="flex flex-col gap-8"
      >
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-light-1">Community Name</FormLabel>
              <FormControl>
                <Input
                  placeholder="Enter your Community name"
                  maxLength={50}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-light-1">Description</FormLabel>
              <FormControl>
                <Textarea
                  placeholder="Tell people what your Community is about..."
                  maxLength={1000}
                  rows={5}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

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
                  unoptimized={previewImage.startsWith("data:")}
                />
              </div>
            )}

            <Input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleImageChange}
              disabled={isUploading || form.formState.isSubmitting}
            />

            <p className="text-xs text-muted-foreground">
              JPG, PNG, or WebP. Maximum file size: 4MB.
            </p>

            {previewImage && (
              <Button
                type="button"
                variant="outline"
                className="w-fit"
                onClick={handleRemoveImage}
                disabled={isUploading || form.formState.isSubmitting}
              >
                Remove image
              </Button>
            )}
          </div>
        </FormItem>

        <FormField
          control={form.control}
          name="rules"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-light-1">Community Rules</FormLabel>
              <FormControl>
                <Textarea
                  placeholder={
                    "Enter one rule per line\nBe respectful\nNo spam"
                  }
                  rows={5}
                  value={(field.value ?? []).join("\n")}
                  onChange={(event) => {
                    field.onChange(
                      event.target.value
                        .split("\n")
                        .filter((rule) => rule.trim().length > 0),
                    );
                  }}
                />
              </FormControl>
              <p className="text-xs text-muted-foreground">
                Maximum 10 rules. Each rule can contain up to 300 characters.
              </p>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="visibility"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-light-1">
                Community Visibility
              </FormLabel>

              <FormControl>
                <div className="flex flex-col gap-3">
                  <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-dark-4 p-4 transition-colors hover:bg-dark-3">
                    <input
                      type="radio"
                      name={field.name}
                      value="public"
                      checked={field.value === "public"}
                      onChange={() => field.onChange("public")}
                      className="mt-1 accent-primary-500"
                    />
                    <span className="flex flex-col gap-1">
                      <span className="block font-medium text-light-1">
                        Public
                      </span>
                      <span className="text-sm text-gray-400">
                        Anyone signed in can discover and view this Community.
                      </span>
                    </span>
                  </label>

                  <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-dark-4 p-4 transition-colors hover:bg-dark-3">
                    <input
                      type="radio"
                      name={field.name}
                      value="private"
                      checked={field.value === "private"}
                      onChange={() => field.onChange("private")}
                      className="mt-1 accent-primary-500"
                    />
                    <span className="flex flex-col gap-1">
                      <span className="block font-medium text-light-1">
                        Private
                      </span>
                      <span className="text-sm text-gray-400">
                        Anyone signed in can discover it, but only active
                        members can view its content.
                      </span>
                    </span>
                  </label>
                </div>
              </FormControl>

              <FormMessage />
            </FormItem>
          )}
        />

        <Button
          type="submit"
          disabled={form.formState.isSubmitting || isUploading}
          className="w-full sm:w-fit"
        >
          {isUploading
            ? "Uploading image..."
            : form.formState.isSubmitting
              ? "Saving..."
              : isEditMode
                ? "Save Changes"
                : "Create Community"}
        </Button>
      </form>
    </Form>
  );
};

export default CommunityForm;
