import "server-only";

import { type PipelineStage, Types } from "mongoose";

import connectToDatabase from "@/database";
import Thread from "@/database/models/thread.model";
import User from "@/database/models/user.model";
import { parseHashtagSearchTerm } from "@/lib/search/search-helpers";

export interface SearchThreadResult {
  _id: Types.ObjectId;
  publicId: string;
  text: string;
  createdAt: Date;
  author: {
    _id: Types.ObjectId;
    name: string;
    username: string;
    image: string;
  } | null;
}

export interface PaginatedThreadSearchResult {
  results: SearchThreadResult[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

interface RankedThreadSearchAggregateResult {
  results: SearchThreadResult[];
  total: { count: number }[];
}

// Escape special regex characters before using user input in a search.
const escapeSearchTerm = (searchTerm: string): string =>
  searchTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Build a global search filter using exact hashtag matching (including replies)
// or top-level text regex search.
const buildThreadSearchFilter = (normalizedSearchTerm: string) => {
  const hashtagTerm = parseHashtagSearchTerm(normalizedSearchTerm);

  if (hashtagTerm) {
    return {
      hashtagTerm,
      filter: {
        communityId: null,
        hashtags: hashtagTerm,
      },
    };
  }

  return {
    hashtagTerm: null,
    filter: {
      parentId: null,
      communityId: null,
      text: { $regex: escapeSearchTerm(normalizedSearchTerm), $options: "i" },
    },
  };
};

// Search global threads (and replies for #hashtag queries) with newest-first pagination.
export async function searchThreads(
  searchTerm: string,
  page = 1,
  limit = 20,
): Promise<PaginatedThreadSearchResult> {
  const normalizedSearchTerm = searchTerm.trim();

  if (!normalizedSearchTerm) {
    return { results: [], total: 0, page, limit, totalPages: 0 };
  }

  await connectToDatabase();

  const { filter } = buildThreadSearchFilter(normalizedSearchTerm);

  const [results, total] = await Promise.all([
    Thread.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .populate("author", "name username image")
      .select("publicId text createdAt author")
      .skip((page - 1) * limit)
      .limit(limit)
      .lean<SearchThreadResult[]>(),
    Thread.countDocuments(filter),
  ]);

  return {
    results,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

// Search global threads by content using relevance-based pagination,
// or newest-first (including replies) when filtering by an exact #hashtag.
export async function searchThreadsByRelevance(
  searchTerm: string,
  page = 1,
  limit = 20,
): Promise<PaginatedThreadSearchResult> {
  const normalizedSearchTerm = searchTerm.trim();

  if (!normalizedSearchTerm) {
    return { results: [], total: 0, page, limit, totalPages: 0 };
  }

  await connectToDatabase();

  const { hashtagTerm, filter } = buildThreadSearchFilter(normalizedSearchTerm);
  const escapedSearchTerm = escapeSearchTerm(normalizedSearchTerm);

  const pipeline: PipelineStage[] = [{ $match: filter }];

  if (!hashtagTerm) {
    pipeline.push({
      $addFields: {
        _matchRank: {
          $cond: [
            {
              $regexMatch: {
                input: "$text",
                regex: `^${escapedSearchTerm}$`,
                options: "i",
              },
            },
            0,
            {
              $cond: [
                {
                  $regexMatch: {
                    input: "$text",
                    regex: `^${escapedSearchTerm}`,
                    options: "i",
                  },
                },
                1,
                2,
              ],
            },
          ],
        },
        _matchPosition: {
          $let: {
            vars: {
              match: {
                $regexFind: {
                  input: "$text",
                  regex: escapedSearchTerm,
                  options: "i",
                },
              },
            },
            in: {
              $ifNull: ["$$match.idx", 2147483647],
            },
          },
        },
      },
    });
  }

  pipeline.push(
    {
      $lookup: {
        from: User.collection.name,
        localField: "author",
        foreignField: "_id",
        as: "author",
      },
    },
    { $unwind: "$author" },
    {
      $facet: {
        results: [
          {
            $sort: hashtagTerm
              ? { createdAt: -1, publicId: 1 }
              : {
                  _matchRank: 1,
                  _matchPosition: 1,
                  createdAt: -1,
                  publicId: 1,
                },
          },
          { $skip: (page - 1) * limit },
          { $limit: limit },
          {
            $project: {
              _id: 1,
              publicId: 1,
              text: 1,
              createdAt: 1,
              author: {
                _id: "$author._id",
                name: "$author.name",
                username: "$author.username",
                image: "$author.image",
              },
            },
          },
        ],
        total: [{ $count: "count" }],
      },
    },
  );

  const [aggregateResult] =
    await Thread.aggregate<RankedThreadSearchAggregateResult>(pipeline);

  const results = aggregateResult?.results ?? [];
  const total = aggregateResult?.total[0]?.count ?? 0;

  return {
    results,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}
