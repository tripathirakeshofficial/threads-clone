"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Image from "next/image";
import { useRouter } from "next/navigation";
import type { ChangeEvent } from "react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import * as z from "zod";

import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { onboardUser } from "@/lib/actions/user.actions";
import { useUploadThing } from "@/lib/uploadthing";
import { isBase64Image } from "@/lib/utils";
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

  const { startUpload } = useUploadThing("media");

  const form = useForm<UserFormInput, unknown, UserFormOutput>({
    resolver: zodResolver(UserValidation),
    defaultValues: {
      profile_photo: user.image || "",
      name: user.name || "",
      username: user.username || "",
      bio: user.bio || "",
    },
  });

  const handleImage = (
    e: ChangeEvent<HTMLInputElement>,
    fieldChange: (value: string) => void,
  ) => {
    const file = e.target.files?.[0];

    if (!file) return;

    setErrorMessage("");

    // Validate the selected image before reading it.
    if (!file.type.startsWith("image/")) {
      setErrorMessage("Please select a valid image file.");
      setFiles([]);
      e.target.value = "";
      return;
    }

    // Keep the client-side limit consistent with UploadThing.
    if (file.size > 4 * 1024 * 1024) {
      setErrorMessage("Image size must not exceed 4 MB.");
      setFiles([]);
      e.target.value = "";
      return;
    }

    const fileReader = new FileReader();

    fileReader.onload = () => {
      const imageDataUrl = fileReader.result?.toString() || "";

      if (!imageDataUrl) {
        setErrorMessage("Unable to read the selected image.");
        setFiles([]);
        return;
      }

      setFiles([file]);
      fieldChange(imageDataUrl);
    };

    fileReader.onerror = () => {
      setErrorMessage("Unable to read the selected image.");
      setFiles([]);
    };

    fileReader.readAsDataURL(file);
  };

  const onSubmit = async (values: UserFormOutput) => {
    setErrorMessage("");

    try {
      let profilePhoto = values.profile_photo;

      // Upload a new image only when the profile photo has changed.
      if (isBase64Image(profilePhoto)) {
        if (files.length === 0) {
          setErrorMessage("Please select your profile image again.");
          return;
        }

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
            <FormItem className="flex items-center gap-4">
              <FormLabel className="account-form_image-label">
                {field.value ? (
                  <Image
                    src={field.value}
                    alt="profile photo"
                    width={96}
                    height={96}
                    priority
                    className="rounded-full object-contain"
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
                  accept="image/*"
                  placeholder="upload a photo"
                  className="account-form_image-input"
                  onChange={(e) => handleImage(e, field.onChange)}
                />
              </FormControl>
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem className="flex flex-col gap-3 w-full">
              <FormLabel className="text-base-semibold text-light-2">
                Name
              </FormLabel>

              <FormControl>
                <Input
                  type="text"
                  className="account-form_input no-focus"
                  {...field}
                />
              </FormControl>
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="username"
          render={({ field }) => (
            <FormItem className="flex flex-col gap-3 w-full">
              <FormLabel className="text-base-semibold text-light-2">
                Username
              </FormLabel>

              <FormControl>
                <Input
                  type="text"
                  className="account-form_input no-focus"
                  {...field}
                />
              </FormControl>
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="bio"
          render={({ field }) => (
            <FormItem className="flex flex-col gap-3 w-full">
              <FormLabel className="text-base-semibold text-light-2">
                Bio
              </FormLabel>

              <FormControl>
                <Textarea
                  rows={10}
                  className="account-form_input no-focus"
                  {...field}
                  value={field.value ?? ""}
                />
              </FormControl>
            </FormItem>
          )}
        />

        {errorMessage && (
          <p role="alert" className="text-small-regular text-red-500">
            {errorMessage}
          </p>
        )}

        <Button
          type="submit"
          disabled={form.formState.isSubmitting}
          className="bg-primary-500"
        >
          {form.formState.isSubmitting ? "Saving..." : btnTitle}
        </Button>
      </form>
    </Form>
  );
};

export default AccountProfile;
