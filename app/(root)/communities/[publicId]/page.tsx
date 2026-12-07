import { notFound } from "next/navigation";

import CommunityHeader from "@/components/communities/CommunityHeader";
import CommunityMemberDirectory from "@/components/communities/CommunityMemberDirectory";
import CommunityTabs from "@/components/communities/CommunityTabs";
import { fetchCommunityByPublicId } from "@/lib/actions/community.actions";

interface CommunityDetailPageProps {
  params: Promise<{
    publicId: string;
  }>;
  searchParams: Promise<{
    tab?: string;
  }>;
}

const CommunityDetailPage = async ({
  params,
  searchParams,
}: CommunityDetailPageProps) => {
  const [{ publicId }, { tab }] = await Promise.all([params, searchParams]);

  const result = await fetchCommunityByPublicId(publicId);

  if (!result.success || !result.data) {
    notFound();
  }

  const community = result.data as {
    publicId: string;
    name: string;
    description?: string;
    image?: string;
    rules?: string[];
    visibility: "public" | "private";
    memberCount: number;
    ownerId: {
      name?: string;
      username?: string;
      image?: string;
    } | null;
  };

  return (
    <section className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <CommunityHeader community={community} />

      <CommunityTabs />

      {tab === "members" && (
        <CommunityMemberDirectory publicId={community.publicId} />
      )}

      {tab === "about" && (
        <section className="flex flex-col gap-6 rounded-2xl border border-dark-4 bg-dark-2 p-5 sm:p-8">
          <div className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold text-light-1">
              About this Community
            </h2>

            <p className="text-sm leading-6 text-light-2">
              {community.description || "No description has been added yet."}
            </p>
          </div>

          <div className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold text-light-1">
              Community Rules
            </h2>

            {community.rules && community.rules.length > 0 ? (
              <ol className="flex list-inside list-decimal flex-col gap-3">
                {community.rules.map((rule, index) => (
                  <li
                    key={`${index}-${rule}`}
                    className="text-sm leading-6 text-light-2"
                  >
                    {rule}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-gray-400">
                No Community rules have been added yet.
              </p>
            )}
          </div>
        </section>
      )}
    </section>
  );
};

export default CommunityDetailPage;
