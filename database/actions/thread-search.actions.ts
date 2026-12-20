import "server-only";

import { Types } from "mongoose";

import connectToDatabase from "@/database";
import Thread from "@/database/models/thread.model";
import User from "@/database/models/user.model";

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

// Search top-level threads by content with newest-first pagination.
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

  const escapedSearchTerm = escapeSearchTerm(normalizedSearchTerm);

  const filter = {
    parentId: null,
    text: { $regex: escapedSearchTerm, $options: "i" },
  };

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

// Search top-level threads by content using relevance-based pagination.
// This function is intended for the combined Top search results.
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

  const escapedSearchTerm = escapeSearchTerm(normalizedSearchTerm);

  const filter = {
    parentId: null,
    text: { $regex: escapedSearchTerm, $options: "i" },
  };

  const [aggregateResult] =
    await Thread.aggregate<RankedThreadSearchAggregateResult>([
      { $match: filter },
      {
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
      },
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
              $sort: {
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
    ]);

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
