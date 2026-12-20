"use client";

import {
  FormControl,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";

type CommunityVisibility = "public" | "private";

const VISIBILITY_OPTIONS: {
  value: CommunityVisibility;
  label: string;
  description: string;
}[] = [
  {
    value: "public",
    label: "Public",
    description: "Anyone signed in can discover and view this Community.",
  },
  {
    value: "private",
    label: "Private",
    description:
      "Anyone signed in can discover it, but only active members can view its content.",
  },
];

interface CommunityVisibilityFieldProps {
  name: string;
  value: CommunityVisibility;
  disabled: boolean;
  onChange: (value: CommunityVisibility) => void;
}

const CommunityVisibilityField = ({
  name,
  value,
  disabled,
  onChange,
}: CommunityVisibilityFieldProps) => {
  return (
    <FormItem>
      <FormLabel className="text-light-1">Community Visibility</FormLabel>

      <FormControl>
        <div className="flex flex-col gap-3">
          {VISIBILITY_OPTIONS.map((option) => (
            <label
              key={option.value}
              className={`flex items-start gap-3 rounded-lg border border-dark-4 p-4 transition-colors ${
                disabled
                  ? "cursor-not-allowed opacity-60"
                  : "cursor-pointer hover:bg-dark-3"
              }`}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={value === option.value}
                disabled={disabled}
                onChange={() => onChange(option.value)}
                className="mt-1 accent-primary-500"
              />
              <span className="flex flex-col gap-1">
                <span className="block font-medium text-light-1">
                  {option.label}
                </span>
                <span className="text-sm text-gray-400">
                  {option.description}
                </span>
              </span>
            </label>
          ))}
        </div>
      </FormControl>

      <FormMessage />
    </FormItem>
  );
};

export default CommunityVisibilityField;
