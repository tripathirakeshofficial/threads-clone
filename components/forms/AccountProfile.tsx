"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import * as z from "zod";

import ProfilePhotoField from "@/components/forms/ProfilePhotoField";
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
import { onboardUser } from "@/lib/actions/user.actions";
import { useUploadThing } from "@/lib/uploadthing";
import { UserValidation } from "@/lib/validations/user";

interface Props {
  user: {
    id: string;
    username: string;
    name: string;
    bio: string;
    image: string;
  };
  btnTitle: string;
}

// Zod input and output differ because bio has a default value.
type UserFormInput = z.input<typeof UserValidation>;
type UserFormOutput = z.output<typeof UserValidation>;

const AccountProfile = ({ user, btnTitle }: Props) => {
  const router = useRouter();

  const [files, setFiles] = useState<File[]>([]);
  const [errorMessage, setErrorMessage] = useState("");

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

  const isBusy = isUploading || form.formState.isSubmitting;

  const onSubmit = async (values: UserFormOutput) => {
    setErrorMessage("");

    try {
      let profilePhoto = values.profile_photo;

      // Upload a new image only when the user has selected a new file.
      if (files.length > 0) {
        const uploadResponse = await startUpload(files);
        const uploadedImageUrl = uploadResponse?.[0]?.ufsUrl;

        if (!uploadedImageUrl) {
          setErrorMessage("Image upload failed. Please try again.");
          return;
        }

        profilePhoto = uploadedImageUrl;
      }

      // Save the validated profile using the authenticated server action.
      const result = await onboardUser({
        ...values,
        profile_photo: profilePhoto,
      });

      if (!result.success) {
        setErrorMessage(result.message);
        return;
      }

      router.replace("/");
      router.refresh();
    } catch {
      setErrorMessage(
        "Something went wrong while saving your profile. Please try again.",
      );
    }
  };

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="flex flex-col justify-start gap-10"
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
            <FormItem className="flex w-full flex-col gap-3">
              <FormLabel className="text-base-semibold text-light-2">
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
            <FormItem className="flex w-full flex-col gap-3">
              <FormLabel className="text-base-semibold text-light-2">
                Username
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
          name="bio"
          render={({ field }) => (
            <FormItem className="flex w-full flex-col gap-3">
              <FormLabel className="text-base-semibold text-light-2">
                Bio
              </FormLabel>

              <FormControl>
                <Textarea
                  rows={10}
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
          <p role="alert" className="text-small-regular text-red-500">
            {errorMessage}
          </p>
        )}

        <Button type="submit" disabled={isBusy} className="bg-primary-500">
          {isUploading
            ? "Uploading image..."
            : form.formState.isSubmitting
              ? "Saving..."
              : btnTitle}
        </Button>
      </form>
    </Form>
  );
};

export default AccountProfile;
