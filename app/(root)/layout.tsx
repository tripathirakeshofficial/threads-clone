import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import Bottombar from "@/components/shared/Bottombar";
import LeftSidebar from "@/components/shared/LeftSidebar";
import RightSidebar from "@/components/shared/RightSidebar";
import Topbar from "@/components/shared/Topbar";
import { getUserByClerkId } from "@/database/actions/user.actions";

const RootGroupLayout = async ({ children }: { children: ReactNode }) => {
  // Require an authenticated Clerk session.
  const { userId } = await auth.protect();

  // Ensure the authenticated user has completed application onboarding.
  const existingUser = await getUserByClerkId(userId);

  if (!existingUser) {
    redirect("/onboarding");
  }

  const profileUrl = `/@${existingUser.username}`;

  return (
    <>
      <Topbar />
      <main className="flex flex-row">
        <LeftSidebar profileUrl={profileUrl} />
        <section className="main-container">
          <div className="w-full max-w-4xl">{children}</div>
        </section>
        <RightSidebar />
      </main>
      <Bottombar profileUrl={profileUrl} />
    </>
  );
};

export default RootGroupLayout;
