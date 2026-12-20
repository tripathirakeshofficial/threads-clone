import { notFound } from "next/navigation";

import CommunityForm from "@/components/forms/CommunityForm";
import { fetchCommunityMembership } from "@/lib/actions/community-membership.actions";
import { fetchCommunityByPublicId } from "@/lib/actions/community.actions";

interface EditCommunityPageProps {
  params: Promise<{
    publicId: string;
  }>;
}

const EditCommunityPage = async ({ params }: EditCommunityPageProps) => {
  const { publicId } = await params;

  const [communityResult, membershipResult] = await Promise.all([
    fetchCommunityByPublicId(publicId),
    fetchCommunityMembership(publicId),
  ]);

  if (
    !communityResult.success ||
    !communityResult.data ||
    !membershipResult.success ||
    !membershipResult.data
  ) {
    notFound();
  }

  const membership = membershipResult.data;

  if (membership.role !== "owner" && membership.role !== "admin") {
    notFound();
  }

  const community = communityResult.data as {
    publicId: string;
    name: string;
    description?: string;
    image?: string;
    rules?: string[];
    visibility: "public" | "private";
  };

  return (
    <section>
      <h1 className="head-text text-left">Edit Community</h1>

      <p className="mt-2 text-sm text-muted-foreground">
        Update your Community information, rules, and visibility.
      </p>

      <div className="mt-8 max-w-2xl">
        <CommunityForm
          community={{
            publicId: community.publicId,
            name: community.name,
            description: community.description ?? "",
            image: community.image ?? "",
            rules: community.rules ?? [],
            visibility: community.visibility,
          }}
        />
      </div>
    </section>
  );
};

export default EditCommunityPage;
