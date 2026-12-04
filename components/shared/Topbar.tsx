import { Show, SignInButton, SignOutButton, SignUpButton } from "@clerk/nextjs";
import Image from "next/image";
import Link from "next/link";

import SearchAutocomplete from "@/components/search/SearchAutocomplete";

const Topbar = () => {
  return (
    <nav className="topbar">
      <Link href="/" className="flex items-center gap-4">
        <Image src="/assets/logo.svg" alt="logo" width={28} height={28} />
        <p className="text-heading3-bold text-light-1 max-xs:hidden">Threads</p>
      </Link>

      <div className="mx-4 hidden flex-1 justify-center md:flex">
        <SearchAutocomplete />
      </div>

      <div className="flex items-center gap-3">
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
                className="rounded-lg bg-primary-500 px-4 py-2 text-small-semibold text-light-1 transition hover:bg-primary-600"
              >
                Sign Up
              </button>
            </SignUpButton>
          </div>
        </Show>

        <Show when="signed-in">
          <div className="block md:hidden">
            <SignOutButton>
              <button type="button" className="flex cursor-pointer">
                <Image
                  src="/assets/logout.svg"
                  alt="logout"
                  width={24}
                  height={24}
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
