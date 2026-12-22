import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

import {
  DEFAULT_HASHTAG_LIMIT,
  MAX_HASHTAG_SEARCH_LENGTH,
  MIN_HASHTAG_SEARCH_LENGTH,
  normalizeHashtagQuery,
  searchHashtags,
} from "@/database/actions/hashtag-search.actions";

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
    const normalized = normalizeHashtagQuery(searchParams.get("q") ?? "");

    if (
      normalized.length < MIN_HASHTAG_SEARCH_LENGTH ||
      normalized.length > MAX_HASHTAG_SEARCH_LENGTH ||
      !/^[a-z0-9_]+$/.test(normalized)
    ) {
      return NextResponse.json(
        {
          error: `Hashtag query must be ${MIN_HASHTAG_SEARCH_LENGTH}-${MAX_HASHTAG_SEARCH_LENGTH} letters, numbers, or underscores.`,
        },
        { status: 400 },
      );
    }

    const hashtags = await searchHashtags(normalized, DEFAULT_HASHTAG_LIMIT);

    return NextResponse.json({ hashtags });
  } catch (error) {
    console.error("Hashtag search failed:", error);

    return NextResponse.json(
      { error: "Unable to search hashtags. Please try again." },
      { status: 500 },
    );
  }
}
