import { fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { useForm } from "react-hook-form";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { toastErrorMock, createObjectURLMock, revokeObjectURLMock } = vi.hoisted(
  () => ({
    toastErrorMock: vi.fn(),
    createObjectURLMock: vi.fn(),
    revokeObjectURLMock: vi.fn(),
  }),
);

vi.mock("next/image", () => ({
  default: ({
    src,
    alt,
    fill: _fill,
    unoptimized,
    ...props
  }: {
    src: string;
    alt: string;
    fill?: boolean;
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

vi.mock("sonner", () => ({
  toast: {
    error: toastErrorMock,
  },
}));

import CommunityImageField from "@/components/forms/CommunityImageField";
import { Form } from "@/components/ui/form";

const FormWrapper = ({ children }: { children: React.ReactNode }) => {
  const form = useForm();
  return <Form {...form}>{children}</Form>;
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

describe("components/forms/CommunityImageField", () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  const renderField = (
    overrides: Partial<ComponentProps<typeof CommunityImageField>> = {},
  ) => {
    const props = {
      previewImage: "",
      disabled: false,
      onSelectFile: vi.fn(),
      onRemoveImage: vi.fn(),
      ...overrides,
    };

    const result = render(<CommunityImageField {...props} />, {
      wrapper: FormWrapper,
    });
    const fileInput = result.container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;

    return { ...result, props, fileInput };
  };

  beforeEach(() => {
    vi.clearAllMocks();
    URL.createObjectURL = createObjectURLMock;
    URL.revokeObjectURL = revokeObjectURLMock;
    createObjectURLMock.mockReturnValue("blob:http://localhost/preview-1");
  });

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it("renders label, file input, and helper text without preview or remove button when empty", () => {
    const { fileInput } = renderField();

    expect(screen.getByText("Community Image")).toBeInTheDocument();
    expect(fileInput).toBeInTheDocument();
    expect(fileInput).toHaveAttribute(
      "accept",
      "image/jpeg,image/png,image/webp",
    );
    expect(fileInput).toBeEnabled();
    expect(
      screen.getByText("JPG, PNG, or WebP. Maximum file size: 4MB."),
    ).toBeInTheDocument();
    expect(screen.queryByAltText("Community preview")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Remove image" }),
    ).not.toBeInTheDocument();
  });

  it("renders a remote preview image without unoptimized flag and does not revoke on unmount", () => {
    const { unmount } = renderField({
      previewImage: "https://cdn.example.com/community.png",
    });

    const preview = screen.getByAltText("Community preview");
    expect(preview).toHaveAttribute(
      "src",
      "https://cdn.example.com/community.png",
    );
    expect(preview).toHaveAttribute("data-unoptimized", "false");
    expect(screen.getByRole("button", { name: "Remove image" })).toBeEnabled();

    unmount();
    expect(revokeObjectURLMock).not.toHaveBeenCalled();
  });

  it("marks blob previews as unoptimized and revokes blob URLs on change and unmount", () => {
    const { props, rerender, unmount } = renderField({
      previewImage: "blob:http://localhost/preview-1",
    });

    const preview = screen.getByAltText("Community preview");
    expect(preview).toHaveAttribute("data-unoptimized", "true");

    rerender(
      <CommunityImageField
        {...props}
        previewImage="blob:http://localhost/preview-2"
      />,
    );
    expect(revokeObjectURLMock).toHaveBeenCalledTimes(1);
    expect(revokeObjectURLMock).toHaveBeenCalledWith(
      "blob:http://localhost/preview-1",
    );

    unmount();
    expect(revokeObjectURLMock).toHaveBeenCalledTimes(2);
    expect(revokeObjectURLMock).toHaveBeenLastCalledWith(
      "blob:http://localhost/preview-2",
    );
  });

  it("does nothing when the file change event has no selected file", () => {
    const { props, fileInput } = renderField();

    fireEvent.change(fileInput, { target: { files: [] } });

    expect(toastErrorMock).not.toHaveBeenCalled();
    expect(createObjectURLMock).not.toHaveBeenCalled();
    expect(props.onSelectFile).not.toHaveBeenCalled();
  });

  it("rejects unsupported file types with an error toast and resets the input", () => {
    const { props, fileInput } = renderField();
    const { setValue, getValue } = attachValueSpy(fileInput, "C:\\bad.gif");
    const gifFile = new File(["gif"], "banner.gif", { type: "image/gif" });

    fireEvent.change(fileInput, { target: { files: [gifFile] } });

    expect(toastErrorMock).toHaveBeenCalledWith(
      "Please select a JPG, PNG, or WebP image.",
    );
    expect(setValue).toHaveBeenCalledWith("");
    expect(getValue()).toBe("");
    expect(createObjectURLMock).not.toHaveBeenCalled();
    expect(props.onSelectFile).not.toHaveBeenCalled();
  });

  it("rejects files larger than 4MB with an error toast and resets the input", () => {
    const { props, fileInput } = renderField();
    const { setValue, getValue } = attachValueSpy(fileInput, "C:\\large.png");
    const oversizedFile = new File(["x"], "large.png", { type: "image/png" });
    Object.defineProperty(oversizedFile, "size", {
      value: 4 * 1024 * 1024 + 1,
    });

    fireEvent.change(fileInput, { target: { files: [oversizedFile] } });

    expect(toastErrorMock).toHaveBeenCalledWith(
      "Image size cannot exceed 4MB.",
    );
    expect(setValue).toHaveBeenCalledWith("");
    expect(getValue()).toBe("");
    expect(createObjectURLMock).not.toHaveBeenCalled();
    expect(props.onSelectFile).not.toHaveBeenCalled();
  });

  it("creates an object URL and calls onSelectFile for valid JPG, PNG, and WebP files up to 4MB", () => {
    const { props, fileInput } = renderField();

    const jpegFile = new File(["jpg"], "banner.jpg", { type: "image/jpeg" });
    fireEvent.change(fileInput, { target: { files: [jpegFile] } });

    expect(createObjectURLMock).toHaveBeenCalledWith(jpegFile);
    expect(props.onSelectFile).toHaveBeenCalledWith(
      jpegFile,
      "blob:http://localhost/preview-1",
    );

    const exactLimitWebp = new File(["webp"], "exact.webp", {
      type: "image/webp",
    });
    Object.defineProperty(exactLimitWebp, "size", {
      value: 4 * 1024 * 1024,
    });
    createObjectURLMock.mockReturnValueOnce("blob:http://localhost/preview-2");

    fireEvent.change(fileInput, { target: { files: [exactLimitWebp] } });

    expect(createObjectURLMock).toHaveBeenCalledWith(exactLimitWebp);
    expect(props.onSelectFile).toHaveBeenCalledWith(
      exactLimitWebp,
      "blob:http://localhost/preview-2",
    );
    expect(toastErrorMock).not.toHaveBeenCalled();
  });

  it("resets the file input value and calls onRemoveImage when Remove image is clicked", () => {
    const { props, fileInput } = renderField({
      previewImage: "https://cdn.example.com/community.png",
    });
    const { setValue, getValue } = attachValueSpy(fileInput, "C:\\banner.png");

    fireEvent.click(screen.getByRole("button", { name: "Remove image" }));

    expect(setValue).toHaveBeenCalledWith("");
    expect(getValue()).toBe("");
    expect(props.onRemoveImage).toHaveBeenCalledTimes(1);
  });

  it("disables the file input and Remove image button when disabled is true", () => {
    const { fileInput } = renderField({
      previewImage: "https://cdn.example.com/community.png",
      disabled: true,
    });

    expect(fileInput).toBeDisabled();
    expect(screen.getByRole("button", { name: "Remove image" })).toBeDisabled();
  });
});
