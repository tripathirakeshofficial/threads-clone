import { FormEvent } from "react";
import { Input } from "@/components/ui/input";

interface SearchInputProps {
  value: string;
  minLength: number;
  maxLength: number;
  onChange: (value: string) => void;
  onSubmit: () => void;
}

const SearchInput = ({
  value,
  minLength,
  maxLength,
  onChange,
  onSubmit,
}: SearchInputProps) => {
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (value.trim().length >= minLength) {
      onSubmit();
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <label
        htmlFor="unified-search"
        className="text-small-semibold text-light-1"
      >
        Search
      </label>

      <Input
        id="unified-search"
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Search people, usernames or threads..."
        autoComplete="off"
        maxLength={maxLength}
        className="border-dark-4 bg-dark-2 text-light-1 placeholder:text-gray-500 focus-visible:ring-primary-500"
      />

      <p className="text-small-regular text-gray-500">
        Enter at least {minLength} characters to search.
      </p>
    </form>
  );
};

export default SearchInput;
