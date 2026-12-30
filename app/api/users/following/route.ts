import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

import { getFollowingList } from "@/database/actions/follow.actions";
import connectToDatabase from "@/database/index";
import User from "@/database/models/user.model";

export async function GET() {
  try {
    const { userId: clerkId } = await auth();
    if (!clerkId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();

    const currentUser = await User.findOne({ clerkId })
      .select("_id")
      .lean<{ _id: unknown } | null>();

    if (!currentUser?._id) {
      return NextResponse.json({ users: [] }, { status: 200 });
    }

    const following = await getFollowingList(String(currentUser._id));
    return NextResponse.json({
      users: following.map((u) => ({
        id: u._id,
        name: u.name,
        username: u.username,
        image: u.image || "/assets/profile.svg",
        isPrivate: u.isPrivate,
      })),
    });
  } catch (error) {
    console.error("Failed to load following list:", error);
    return NextResponse.json(
      { error: "Unable to load following list" },
      { status: 500 },
    );
  }
}
