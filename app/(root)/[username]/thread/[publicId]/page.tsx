import { notFound } from "next/navigation";

import ThreadDetails from "@/components/threads/ThreadDetails";

interface ThreadPageProps {
  params: Promise<{
    username: string;
    publicId: string;
  }>;
}

export default async function ThreadPage({ params }: ThreadPageProps) {
  const { username: usernameParam, publicId } = await params;

  if (!/^@[a-zA-Z0-9_]{3,30}$/.test(usernameParam)) {
    notFound();
  }

  return (
    <ThreadDetails username={usernameParam.slice(1)} publicId={publicId} />
  );
}
