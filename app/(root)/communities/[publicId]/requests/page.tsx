import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import CommunityRequestActions from "@/components/communities/CommunityRequestActions";
import { fetchPendingCommunityRequests } from "@/lib/actions/community-request.actions";
import { fetchCommunityByPublicId } from "@/lib/actions/community.actions";

interface CommunityRequestsPageProps {
  params: Promise<{
    publicId: string;
  }>;
  searchParams: Promise<{
    page?: string;
  }>;
}

interface CommunityRequest {
  _id: string;
  userId: {
    _id?: string;
    name?: string;
    username?: string;
    image?: string;
  } | null;
  requestedAt: Date | string | null;
}

const CommunityRequestsPage = async ({
  params,
  searchParams,
}: CommunityRequestsPageProps) => {
  const [{ publicId }, { page: pageParam }] = await Promise.all([
    params,
    searchParams,
  ]);

  const parsedPage = Number(pageParam ?? "1");
  const page = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  const [communityResult, requestsResult] = await Promise.all([
    fetchCommunityByPublicId(publicId),
    fetchPendingCommunityRequests(publicId, page, 20),
  ]);

  if (!communityResult.success || !communityResult.data) {
    notFound();
  }

  if (!requestsResult.success || !requestsResult.data) {
    notFound();
  }

  const pagination = requestsResult.data as {
    requests: CommunityRequest[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };

  const formatRequestDate = (requestedAt: Date | string | null) => {
    if (!requestedAt) {
      return "Date unavailable";
    }

    const date = new Date(requestedAt);

    if (Number.isNaN(date.getTime())) {
      return "Date unavailable";
    }

    return date.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  return (
    <section className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Link
          href={`/communities/${publicId}`}
          className="w-fit text-sm font-medium text-gray-400 transition-colors hover:text-light-1"
        >
          ← Back to Community
        </Link>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-light-1">
              Membership Requests
            </h1>

            <p className="mt-1 text-sm text-gray-400">
              Review people who want to join this Community.
            </p>
          </div>

          <span className="w-fit rounded-full bg-dark-3 px-4 py-2 text-sm font-semibold text-light-1">
            {pagination.total}{" "}
            {pagination.total === 1 ? "pending request" : "pending requests"}
          </span>
        </div>
      </div>

      {pagination.requests.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dark-4 bg-dark-2 px-5 py-12 text-center">
          <h2 className="text-lg font-semibold text-light-1">
            No pending requests
          </h2>

          <p className="max-w-md text-sm leading-6 text-gray-400">
            There are currently no membership requests waiting for approval.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {pagination.requests.map((request) => {
            const applicant = request.userId;

            return (
              <article
                key={request._id}
                className="flex flex-col gap-4 rounded-2xl border border-dark-4 bg-dark-2 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-dark-3">
                    {applicant?.image ? (
                      <Image
                        src={applicant.image}
                        alt=""
                        fill
                        sizes="44px"
                        className="object-cover"
                      />
                    ) : (
                      <span className="text-sm font-semibold text-light-1">
                        {(applicant?.name ?? "?").charAt(0).toUpperCase()}
                      </span>
                    )}
                  </div>

                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="truncate text-sm font-semibold text-light-1">
                      {applicant?.name ?? "Unavailable user"}
                    </span>

                    <span className="truncate text-xs text-gray-400">
                      {applicant?.username
                        ? `@${applicant.username}`
                        : "Profile unavailable"}
                    </span>

                    <span className="text-xs text-gray-400">
                      Requested {formatRequestDate(request.requestedAt)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {applicant?._id ? (
                    <CommunityRequestActions
                      publicId={String(publicId)}
                      applicantUserId={String(applicant._id)}
                      applicantName={String(applicant.name ?? "This user")}
                    />
                  ) : (
                    <span className="rounded-full border border-yellow-500/30 bg-yellow-500/10 px-3 py-1.5 text-xs font-medium text-yellow-500">
                      Applicant unavailable
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-dark-4 pt-4">
          {pagination.page > 1 ? (
            <Link
              href={`/communities/${publicId}/requests?page=${pagination.page - 1}`}
              className="rounded-full border border-dark-4 bg-dark-3 px-4 py-2 text-sm font-medium text-light-1 transition-colors hover:bg-dark-4"
            >
              Previous
            </Link>
          ) : (
            <span className="text-sm text-gray-500">Previous</span>
          )}

          <span className="text-sm text-gray-400">
            Page {pagination.page} of {pagination.totalPages}
          </span>

          {pagination.page < pagination.totalPages ? (
            <Link
              href={`/communities/${publicId}/requests?page=${pagination.page + 1}`}
              className="rounded-full border border-dark-4 bg-dark-3 px-4 py-2 text-sm font-medium text-light-1 transition-colors hover:bg-dark-4"
            >
              Next
            </Link>
          ) : (
            <span className="text-sm text-gray-500">Next</span>
          )}
        </div>
      )}
    </section>
  );
};

export default CommunityRequestsPage;
