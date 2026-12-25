import { Show, SignInButton, SignOutButton, SignUpButton } from "@clerk/nextjs";
import Image from "next/image";
import Link from "next/link";

import SearchAutocomplete from "@/components/search/SearchAutocomplete";
import ThemeToggleButton from "@/components/shared/ThemeToggleButton";

const Topbar = () => {
  return (
    <nav className="topbar">
      <div className="flex items-center md:col-span-2 md:px-6 xl:col-span-1">
        <Link href="/" className="flex items-center gap-4">
          <Image src="/assets/logo.svg" alt="logo" width={28} height={28} />
          <p className="text-heading3-bold text-light-1 max-xs:hidden">
            Threads
          </p>
        </Link>
      </div>

      <div className="hidden md:col-span-6 md:flex md:justify-center md:px-10 xl:col-span-1">
        <div className="flex w-full max-w-4xl justify-center">
          <SearchAutocomplete />
        </div>
      </div>

      <div className="flex items-center justify-end gap-3 md:col-span-2 md:px-6 xl:col-span-1">
        <ThemeToggleButton />

        <Show when="signed-out">
          <div className="flex items-center gap-2">
            <SignInButton mode="modal">
              <button
                type="button"
                className="rounded-lg border border-dark-4 px-4 py-2 text-small-semibold text-light-1 transition hover:bg-dark-3"
              >
                Sign In
              </button>
            </SignInButton>

            <SignUpButton mode="modal">
              <button
                type="button"
                className="rounded-lg bg-primary-500 px-4 py-2 text-small-semibold text-white transition hover:bg-primary-500/90"
              >
                Sign Up
              </button>
            </SignUpButton>
          </div>
        </Show>

        <Show when="signed-in">
          <div className="block md:hidden">
            <SignOutButton redirectUrl="/sign-in">
              <button type="button" className="flex cursor-pointer">
                <Image
                  src="/assets/logout.svg"
                  alt="logout"
                  width={24}
                  height={24}
                  className="invert dark:invert-0"
                />
              </button>
            </SignOutButton>
          </div>
        </Show>
      </div>
    </nav>
  );
};

export default Topbar;
