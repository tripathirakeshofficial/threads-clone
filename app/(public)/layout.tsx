import { auth } from "@clerk/nextjs/server";
import type { ReactNode } from "react";

import Bottombar from "@/components/shared/Bottombar";
import LeftSidebar from "@/components/shared/LeftSidebar";
import RightSidebar from "@/components/shared/RightSidebar";
import Topbar from "@/components/shared/Topbar";
import { getUserByClerkId } from "@/database/actions/user.actions";

const PublicLayout = async ({ children }: { children: ReactNode }) => {
  const { userId } = await auth();

  const user = userId ? await getUserByClerkId(userId) : null;

  return (
    <>
      <Topbar />

      <main className="flex flex-row">
        {user && <LeftSidebar profileUrl={`/@${user.username}`} />}

        <section className="main-container">
          <div className="w-full max-w-4xl">{children}</div>
        </section>

        <RightSidebar />
      </main>

      {user && <Bottombar profileUrl={`/@${user.username}`} />}
    </>
  );
};

export default PublicLayout;
