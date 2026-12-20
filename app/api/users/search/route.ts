import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

import {
  searchThreads,
  searchThreadsByRelevance,
} from "@/database/actions/thread.actions";
import {
  searchUsersByName,
  searchUsersByUsername,
} from "@/database/actions/user.actions";
import {
  buildTopResultsPage,
  PAGE_LIMIT,
  parseSearchParams,
  toPublicThreads,
  toPublicUsers,
} from "@/lib/search/search-helpers";

export async function GET(request: Request) {
  try {
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    const { searchParams } = new URL(request.url);
    const parsed = parseSearchParams(searchParams);

    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const { searchTerm, tab, requestedPage } = parsed;

    // Only the active category tab needs requestedPage; inactive tabs and "top"
    // initially query page 1 to read total counts without deep-offset scans.
    const [initialPeople, initialUsernames, initialThreads] = await Promise.all(
      [
        searchUsersByName(
          searchTerm,
          tab === "people" ? requestedPage : 1,
          PAGE_LIMIT,
        ),
        searchUsersByUsername(
          searchTerm,
          tab === "usernames" ? requestedPage : 1,
          PAGE_LIMIT,
        ),
        tab === "top"
          ? searchThreadsByRelevance(searchTerm, 1, PAGE_LIMIT)
          : searchThreads(
              searchTerm,
              tab === "threads" ? requestedPage : 1,
              PAGE_LIMIT,
            ),
      ],
    );

    let people = initialPeople;
    let usernames = initialUsernames;
    let threads = initialThreads;

    const counts = {
      people: people.total,
      usernames: usernames.total,
      threads: threads.total,
    };

    const total =
      tab === "top"
        ? counts.people + counts.usernames + counts.threads
        : counts[tab];

    const totalPages = Math.ceil(total / PAGE_LIMIT);
    const page = totalPages === 0 ? 1 : Math.min(requestedPage, totalPages);

    if (tab === "top") {
      if (page > 1) {
        const resultLimit = page * PAGE_LIMIT;

        [people, usernames, threads] = await Promise.all([
          searchUsersByName(searchTerm, 1, resultLimit),
          searchUsersByUsername(searchTerm, 1, resultLimit),
          searchThreadsByRelevance(searchTerm, 1, resultLimit),
        ]);
      }
    } else if (page !== requestedPage) {
      switch (tab) {
        case "people":
          people = await searchUsersByName(searchTerm, page, PAGE_LIMIT);
          break;

        case "usernames":
          usernames = await searchUsersByUsername(searchTerm, page, PAGE_LIMIT);
          break;

        case "threads":
          threads = await searchThreads(searchTerm, page, PAGE_LIMIT);
          break;
      }
    }

    const publicPeople = toPublicUsers(people.results);
    const publicUsernames = toPublicUsers(usernames.results);
    const publicThreads = toPublicThreads(threads.results);

    if (tab === "top") {
      return NextResponse.json({
        tab,
        results: buildTopResultsPage(
          searchTerm,
          publicPeople,
          publicUsernames,
          publicThreads,
          page,
        ),
        total,
        page,
        limit: PAGE_LIMIT,
        totalPages,
        counts,
      });
    }

    const categoryResults = {
      people: { results: publicPeople, total: people.total },
      usernames: { results: publicUsernames, total: usernames.total },
      threads: { results: publicThreads, total: threads.total },
    };

    const selected = categoryResults[tab];

    return NextResponse.json({
      tab,
      results: selected.results.map((result) => ({ type: tab, ...result })),
      total: selected.total,
      page,
      limit: PAGE_LIMIT,
      totalPages,
      counts,
    });
  } catch (error) {
    console.error("Unified search failed:", error);

    return NextResponse.json(
      { error: "Unable to complete search. Please try again." },
      { status: 500 },
    );
  }
}
