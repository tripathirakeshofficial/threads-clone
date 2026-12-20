"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import * as z from "zod";

import CommunityImageField from "@/components/forms/CommunityImageField";
import CommunityVisibilityField from "@/components/forms/CommunityVisibilityField";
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
  // Track raw textarea text separately so pressing Enter isn't stripped mid-typing
  const [rulesText, setRulesText] = useState(
    (community?.rules ?? []).join("\n"),
  );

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
  const isBusy = isUploading || form.formState.isSubmitting;

  const handleSelectFile = (file: File, previewUrl: string) => {
    setFiles([file]);
    setPreviewImage(previewUrl);
  };

  const handleRemoveImage = () => {
    setFiles([]);
    setPreviewImage("");
    form.setValue("image", "", {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  /**
   * Uploads any newly selected image before persisting the community payload,
   * aborting submission cleanly if the upload fails.
   */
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
                  disabled={isBusy}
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
                  disabled={isBusy}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <CommunityImageField
          previewImage={previewImage}
          disabled={isBusy}
          onSelectFile={handleSelectFile}
          onRemoveImage={handleRemoveImage}
        />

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
                  disabled={isBusy}
                  value={rulesText}
                  onChange={(event) => {
                    const nextText = event.target.value;
                    setRulesText(nextText);
                    field.onChange(
                      nextText
                        .split("\n")
                        .map((rule) => rule.trim())
                        .filter(Boolean),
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
            <CommunityVisibilityField
              name={field.name}
              value={field.value}
              disabled={isBusy}
              onChange={field.onChange}
            />
          )}
        />

        <Button type="submit" disabled={isBusy} className="w-full sm:w-fit">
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
