import { fireEvent, render, screen } from "@testing-library/react";
import { type ComponentProps, useEffect } from "react";
import { useForm } from "react-hook-form";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { createObjectURLMock, revokeObjectURLMock } = vi.hoisted(() => ({
  createObjectURLMock: vi.fn(),
  revokeObjectURLMock: vi.fn(),
}));

vi.mock("next/image", () => ({
  default: ({
    src,
    alt,
    priority: _priority,
    unoptimized,
    ...props
  }: {
    src: string;
    alt: string;
    priority?: boolean;
    unoptimized?: boolean;
    [key: string]: unknown;
  }) => (
    <img
      src={src}
      alt={alt}
      data-unoptimized={
        unoptimized === undefined ? undefined : String(unoptimized)
      }
      {...props}
    />
  ),
}));

import ProfilePhotoField from "@/components/forms/ProfilePhotoField";
import { Form, FormField } from "@/components/ui/form";

const FormWrapper = ({
  children,
  errorMessage,
}: {
  children: React.ReactNode;
  errorMessage?: string;
}) => {
  const form = useForm({
    defaultValues: { profile_photo: "" },
  });

  useEffect(() => {
    if (errorMessage) {
      form.setError("profile_photo", { type: "manual", message: errorMessage });
    }
  }, [errorMessage, form]);

  return (
    <Form {...form}>
      <FormField
        control={form.control}
        name="profile_photo"
        render={() => <>{children}</>}
      />
    </Form>
  );
};

const attachValueSpy = (
  input: HTMLInputElement,
  initialValue = "C:\\fake.png",
) => {
  let currentValue = initialValue;
  const setValue = vi.fn((nextValue: string) => {
    currentValue = nextValue;
  });

  Object.defineProperty(input, "value", {
    get: () => currentValue,
    set: setValue,
    configurable: true,
  });

  return { setValue, getValue: () => currentValue };
};

describe("components/forms/ProfilePhotoField", () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  const renderField = (
    overrides: Partial<ComponentProps<typeof ProfilePhotoField>> = {},
    errorMessage?: string,
  ) => {
    const props: ComponentProps<typeof ProfilePhotoField> = {
      value: "",
      disabled: false,
      onSelectFile: vi.fn(),
      onError: vi.fn(),
      ...overrides,
    };

    const result = render(
      <FormWrapper errorMessage={errorMessage}>
        <ProfilePhotoField {...props} />
      </FormWrapper>,
    );

    const fileInput = result.container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;

    return { ...result, props, fileInput };
  };

  beforeEach(() => {
    vi.clearAllMocks();
    URL.createObjectURL = createObjectURLMock;
    URL.revokeObjectURL = revokeObjectURLMock;
    createObjectURLMock.mockReturnValue("blob:http://localhost/profile-1");
  });

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it("renders the fallback avatar and file input attributes when value is empty", () => {
    const { fileInput } = renderField();

    const avatar = screen.getByAltText("profile photo");
    expect(avatar).toHaveAttribute("src", "/assets/profile.svg");
    expect(avatar).toHaveAttribute("width", "24");
    expect(avatar).toHaveAttribute("height", "24");
    expect(avatar).not.toHaveAttribute("data-unoptimized");
    expect(avatar).toHaveClass("object-contain");

    expect(fileInput).toHaveAttribute(
      "accept",
      "image/jpeg,image/png,image/webp",
    );
    expect(fileInput).toHaveAttribute("placeholder", "upload a photo");
    expect(fileInput).toBeEnabled();
  });

  it("renders a remote profile photo with unoptimized=false and does not revoke on unmount", () => {
    const { unmount } = renderField({
      value: "https://img.clerk.com/alice.png",
    });

    const avatar = screen.getByAltText("profile photo");
    expect(avatar).toHaveAttribute("src", "https://img.clerk.com/alice.png");
    expect(avatar).toHaveAttribute("width", "96");
    expect(avatar).toHaveAttribute("height", "96");
    expect(avatar).toHaveAttribute("data-unoptimized", "false");
    expect(avatar).toHaveClass("rounded-full", "object-cover");

    unmount();
    expect(revokeObjectURLMock).not.toHaveBeenCalled();
  });

  it("marks blob previews as unoptimized and revokes blob URLs on change and unmount", () => {
    const { props, rerender, unmount } = renderField({
      value: "blob:http://localhost/profile-1",
    });

    const avatar = screen.getByAltText("profile photo");
    expect(avatar).toHaveAttribute("data-unoptimized", "true");

    rerender(
      <FormWrapper>
        <ProfilePhotoField {...props} value="blob:http://localhost/profile-2" />
      </FormWrapper>,
    );
    expect(revokeObjectURLMock).toHaveBeenCalledTimes(1);
    expect(revokeObjectURLMock).toHaveBeenCalledWith(
      "blob:http://localhost/profile-1",
    );

    unmount();
    expect(revokeObjectURLMock).toHaveBeenCalledTimes(2);
    expect(revokeObjectURLMock).toHaveBeenLastCalledWith(
      "blob:http://localhost/profile-2",
    );
  });

  it("does nothing when the file change event contains no file", () => {
    const { props, fileInput } = renderField();

    fireEvent.change(fileInput, { target: { files: [] } });

    expect(props.onError).not.toHaveBeenCalled();
    expect(createObjectURLMock).not.toHaveBeenCalled();
    expect(props.onSelectFile).not.toHaveBeenCalled();
  });

  it("clears previous errors, rejects unsupported file types, and resets the input", () => {
    const { props, fileInput } = renderField();
    const { setValue, getValue } = attachValueSpy(fileInput, "C:\\bad.gif");
    const gifFile = new File(["gif"], "avatar.gif", { type: "image/gif" });

    fireEvent.change(fileInput, { target: { files: [gifFile] } });

    expect(props.onError).toHaveBeenNthCalledWith(1, "");
    expect(props.onError).toHaveBeenNthCalledWith(
      2,
      "Please select a JPG, PNG, or WebP image.",
    );
    expect(setValue).toHaveBeenCalledWith("");
    expect(getValue()).toBe("");
    expect(createObjectURLMock).not.toHaveBeenCalled();
    expect(props.onSelectFile).not.toHaveBeenCalled();
  });

  it("clears previous errors, rejects files larger than 4 MB, and resets the input", () => {
    const { props, fileInput } = renderField();
    const { setValue, getValue } = attachValueSpy(fileInput, "C:\\large.png");
    const oversizedFile = new File(["x"], "large.png", { type: "image/png" });
    Object.defineProperty(oversizedFile, "size", {
      value: 4 * 1024 * 1024 + 1,
    });

    fireEvent.change(fileInput, { target: { files: [oversizedFile] } });

    expect(props.onError).toHaveBeenNthCalledWith(1, "");
    expect(props.onError).toHaveBeenNthCalledWith(
      2,
      "Image size must not exceed 4 MB.",
    );
    expect(setValue).toHaveBeenCalledWith("");
    expect(getValue()).toBe("");
    expect(createObjectURLMock).not.toHaveBeenCalled();
    expect(props.onSelectFile).not.toHaveBeenCalled();
  });

  it("accepts valid JPG, PNG, and WebP files up to the exact 4 MB limit", () => {
    const { props, fileInput } = renderField();

    const jpegFile = new File(["jpg"], "avatar.jpg", { type: "image/jpeg" });
    fireEvent.change(fileInput, { target: { files: [jpegFile] } });

    expect(props.onError).toHaveBeenNthCalledWith(1, "");
    expect(createObjectURLMock).toHaveBeenCalledWith(jpegFile);
    expect(props.onSelectFile).toHaveBeenCalledWith(
      jpegFile,
      "blob:http://localhost/profile-1",
    );

    const exactLimitWebp = new File(["webp"], "exact.webp", {
      type: "image/webp",
    });
    Object.defineProperty(exactLimitWebp, "size", {
      value: 4 * 1024 * 1024,
    });
    createObjectURLMock.mockReturnValueOnce("blob:http://localhost/profile-2");

    fireEvent.change(fileInput, { target: { files: [exactLimitWebp] } });

    expect(props.onError).toHaveBeenNthCalledWith(2, "");
    expect(props.onError).toHaveBeenCalledTimes(2);
    expect(createObjectURLMock).toHaveBeenCalledWith(exactLimitWebp);
    expect(props.onSelectFile).toHaveBeenCalledWith(
      exactLimitWebp,
      "blob:http://localhost/profile-2",
    );
  });

  it("disables the file input when disabled is true", () => {
    const { fileInput } = renderField({ disabled: true });

    expect(fileInput).toBeDisabled();
  });

  it("displays a field validation error through FormMessage", async () => {
    renderField({}, "Please upload a valid profile photo.");

    expect(
      await screen.findByText("Please upload a valid profile photo."),
    ).toBeInTheDocument();
  });
});
