import { fireEvent, render, screen } from "@testing-library/react";
import { type ComponentProps, useEffect } from "react";
import { useForm } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";

import CommunityVisibilityField from "@/components/forms/CommunityVisibilityField";
import { Form, FormField } from "@/components/ui/form";

const FormWrapper = ({
  children,
  fieldName = "visibility",
  errorMessage,
}: {
  children: React.ReactNode;
  fieldName?: string;
  errorMessage?: string;
}) => {
  const form = useForm<Record<string, string>>({
    defaultValues: { [fieldName]: "public" },
  });

  useEffect(() => {
    if (errorMessage) {
      form.setError(fieldName, { type: "manual", message: errorMessage });
    }
  }, [errorMessage, fieldName, form]);

  return (
    <Form {...form}>
      <FormField
        control={form.control}
        name={fieldName}
        render={() => <>{children}</>}
      />
    </Form>
  );
};

describe("components/forms/CommunityVisibilityField", () => {
  const renderField = (
    overrides: Partial<ComponentProps<typeof CommunityVisibilityField>> = {},
    errorMessage?: string,
  ) => {
    const props: ComponentProps<typeof CommunityVisibilityField> = {
      name: "visibility",
      value: "public",
      disabled: false,
      onChange: vi.fn(),
      ...overrides,
    };

    const result = render(
      <FormWrapper fieldName={props.name} errorMessage={errorMessage}>
        <CommunityVisibilityField {...props} />
      </FormWrapper>,
    );

    const publicRadio = screen.getByRole("radio", { name: /^Public/ });
    const privateRadio = screen.getByRole("radio", { name: /^Private/ });

    return { ...result, props, publicRadio, privateRadio };
  };

  it("renders label, both visibility options with descriptions, and checks public", () => {
    const { publicRadio, privateRadio } = renderField({ value: "public" });

    expect(screen.getByText("Community Visibility")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Anyone signed in can discover and view this Community.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Anyone signed in can discover it, but only active members can view its content.",
      ),
    ).toBeInTheDocument();

    expect(publicRadio).toHaveAttribute("name", "visibility");
    expect(publicRadio).toHaveAttribute("value", "public");
    expect(publicRadio).toBeChecked();
    expect(publicRadio).toBeEnabled();

    expect(privateRadio).toHaveAttribute("name", "visibility");
    expect(privateRadio).toHaveAttribute("value", "private");
    expect(privateRadio).not.toBeChecked();
    expect(privateRadio).toBeEnabled();

    expect(publicRadio.closest("label")).toHaveClass(
      "cursor-pointer",
      "hover:bg-dark-3",
    );
    expect(privateRadio.closest("label")).toHaveClass(
      "cursor-pointer",
      "hover:bg-dark-3",
    );
  });

  it("checks the private option when value is private", () => {
    const { publicRadio, privateRadio } = renderField({ value: "private" });

    expect(privateRadio).toBeChecked();
    expect(publicRadio).not.toBeChecked();
  });

  it("calls onChange with private when selecting Private from public", () => {
    const { props, privateRadio } = renderField({ value: "public" });

    fireEvent.click(privateRadio);

    expect(props.onChange).toHaveBeenCalledTimes(1);
    expect(props.onChange).toHaveBeenCalledWith("private");
  });

  it("calls onChange with public when selecting Public from private", () => {
    const { props, publicRadio } = renderField({ value: "private" });

    fireEvent.click(publicRadio);

    expect(props.onChange).toHaveBeenCalledTimes(1);
    expect(props.onChange).toHaveBeenCalledWith("public");
  });

  it("disables both radio options and applies disabled styling when disabled is true", () => {
    const { publicRadio, privateRadio } = renderField({ disabled: true });

    expect(publicRadio).toBeDisabled();
    expect(privateRadio).toBeDisabled();

    for (const radio of [publicRadio, privateRadio]) {
      const label = radio.closest("label");
      expect(label).toHaveClass("cursor-not-allowed", "opacity-60");
      expect(label).not.toHaveClass("cursor-pointer", "hover:bg-dark-3");
    }
  });

  it("displays a field validation error through FormMessage", async () => {
    renderField({}, "Please select a visibility option.");

    expect(
      await screen.findByText("Please select a visibility option."),
    ).toBeInTheDocument();
  });
});
