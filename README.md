# Threads Clone

A full-stack social media application inspired by Threads, built with Next.js 16, React 19, TypeScript, Tailwind CSS v4, Clerk, and MongoDB.

The project focuses on building a maintainable social platform with authentication, user profiles, follow relationships, private accounts, interaction controls, notification and content preferences, account lifecycle controls, text and image threads, centralized modal thread composition with community tagging, reposts and quote threads, saved bookmarks, cursor-based infinite scrolling, nested replies, direct and group messaging with message requests, real-time background sync, social interactions, an activity and notifications feed, unified search, mentions and hashtags, communities, and dark/light theming.

**Repository:** [threads-clone](https://github.com/tripathirakeshofficial/threads-clone)

## Current Status

Authentication, user onboarding, profile editing with live username availability checks, follow relationships and private accounts, tabbed account settings (privacy, notifications, content preferences, account management, interaction controls, and appearance), dark/light mode theming, centralized modal thread creation (`CreateThreadModal` portaled to `document.body` with **Tag community** support via `getJoinedCommunitiesByUserId`, triggered from `LeftSidebar`, `Bottombar`, and `HomeComposerTrigger`), reposts and quote threads (with `QuotedThreadCard`, `QuoteThreadDialog`, and a profile **Reposts** tab), bookmarks and saved threads (`/saved`, `bookmark.actions.ts`, `InfiniteSavedFeed`), cursor-based infinite scroll for home and community feeds, public user profiles, guest profile access, thread details, nested replies (`ReplyTree`) with inline composition, ancestor breadcrumbs, and media attachments, thread and reply deletion with atomic descendant and media cleanup, direct and group messaging (`/conversations` and `/conversations/[conversationId]`) with inbox/requests tabs, group invites, delivery and read receipts, delete-for-me, unsending, and conversation deletion, live background polling sync (`useLiveSync`, `useRealtimeCounts`, `/api/realtime/sync`), like interactions, an activity feed with unread badges and inline request actions, unified search (including reply-inclusive `#hashtag` search), mentions and hashtags, communities, community threads, right-sidebar discovery widgets, and member role management are implemented.

Settings Phase 2 adds persisted notification preferences (`pauseAll`, `follows`, `followRequests`, `likes`, `replies`, `mentions`, `communities`, `messages`) wired into activity feed filtering, persisted content preferences (`defaultFeed`: `for_you` | `following`, `hiddenWords`, and `hideSensitiveMedia` blurring/reveal controls in `InfiniteThreadFeed` and home feed `authorIds` filtering), and account deactivation and permanent deletion flows (`AccountSettingsCard`) with confirmation guards and Clerk sign-out. Clerk sign-in/sign-up routing in `proxy.ts` is also updated.

Search supports people, usernames, and threads through a dedicated search page and autocomplete. Results include relevance-based ranking for the combined Top view, category-specific filtering, pagination, and validated server-side search requests. Exact `#hashtag` searches include matching replies while maintaining isolation for community-gated threads.

Communities support discovery, creation, editing, public and private visibility, join requests with role assignment, role-based moderation and member role management, a searchable paginated member directory, and isolated community threads with membership gating and infinite scrolling.

Activity (`/activity`) aggregates follows, likes, replies, mentions, and community join requests/approvals into a filterable, cursor-paginated feed with per-item and bulk mark-as-read state, live unread badges in the left sidebar and bottom bar, inline approve/decline actions for follow and community requests, and preference-based notification filtering.

Direct and group messaging (`/conversations` and `/conversations/[conversationId]`) supports starting conversations from profiles (`MessageButton`) or a following picker (`/api/users/following`), inbox and message-request tabs with unread count badges, accepting or declining pending message requests, upgrading direct chats to group chats by adding followed accounts (with approval invites for private accounts), renaming group chats, viewing members and pending invites, leaving groups, sending messages with Enter/Shift+Enter handling and character limits, delete-for-me (with automatic empty-conversation cleanup), unsending own messages, cursor-based older message pagination with scroll snapshot restoration, per-message delivery and read receipt popovers, and conversation deletion with confirmation.

Real-time background sync (`lib/realtime/syncClient.ts`, `hooks/useLiveSync.ts`, `hooks/useRealtimeCounts.ts`, `/api/realtime/sync`) keeps unread activity counts, unread conversation counts, conversation lists, and active message threads synchronized automatically.

Thread, reply, profile, and community navigation use public URLs based on usernames and cryptographically generated public IDs. Both `(root)` and `(public)` layouts use a shared `2:6:2` grid shell with independent middle-column scrolling, with authenticated sidebars and the right sidebar gated to signed-in users with a database profile. Guests can view public profiles and threads, while authenticated users can compose threads from anywhere via `CreateThreadModal` (and active community members can post directly inside communities). Shared thread-detail rendering prevents duplicate implementations across public and internal routes.

The repository includes an automated Vitest test suite (`node` and `jsdom` with `vmThreads` pool) covering routes, API endpoints, components, hooks, server actions, database actions, models, and validations (**148 test files, 1,120 tests** passing, with **98.76% statements**, **94.18% branches**, **98.53% functions**, and **99.32% lines** across the configured scope).

## Features

### Implemented

- User authentication and account management with Clerk (`proxy.ts` middleware, including updated sign-in/sign-up route handling).
- User onboarding and MongoDB profile creation with profile photo uploads via UploadThing.
- User profiles with name, username, bio, and profile image, plus an in-place `EditProfileModal` with debounced username availability checks, reserved-username protection, and avatar uploads.
- Follow system (`FollowButton`, `FollowListModal`) supporting public follows, private-account follow requests, approve/decline actions, follower/following/request lists, and private profile content gating.
- Centralized thread creation modal (`CreateThreadModal`, portaled to `document.body`) accessible from the `+ Create` button in `LeftSidebar` and `Bottombar`, plus a Threads-style `HomeComposerTrigger` (avatar, `@username`, and `"What's new?"` prompt) at the top of the home feed.
- Community tagging inside `ThreadComposer` (`Tag community` picker populated via `getJoinedCommunitiesByUserId` for owned and joined active communities), with inline profile composers removed in favor of the global modal.
- Reposts and quote threads (`repost.actions.ts`, `QuoteThreadDialog`, `QuotedThreadCard`, `useThreadActions`) supporting optimistic repost/unrepost toggles on eligible public top-level threads, quoting threads, unavailable-source fallbacks, and a **Reposts** tab on `/@[username]` with ordered hydration and privacy filtering.
- Bookmarks and saved threads (`/saved`, `bookmark.actions.ts`, `InfiniteSavedFeed`, `useThreadActions`) supporting optimistic bookmark/unbookmark toggles on threads, cursor-based infinite scrolling, and ordered hydration on the Saved feed.
- Direct and group messaging (`/conversations`, `/conversations/[conversationId]`, `ConversationList`, `MessageThread`, `MessageButton`, `/api/users/following`) supporting inbox and requests tabs, unread count badges, pending request accept/decline workflows, adding followed accounts to form or expand group chats (with invite approval for private accounts), inline group renaming, member/pending-invite popovers, leaving groups, sending messages with Enter/Shift+Enter and character limits, delete-for-me with empty-conversation cleanup, unsending own messages, cursor-based older message pagination with scroll snapshot restoration, delivery and read receipt popovers, and conversation deletion with confirmation.
- Real-time background synchronization (`/api/realtime/sync`, `useLiveSync`, `useRealtimeCounts`, `syncClient`) keeping unread activity/conversation badges, conversation lists, and open message threads up to date.
- Activity & notifications feed (`/activity`, `ActivityFeedClient`) with category tabs (`All`, `Follows`, `Likes`, `Replies`, `Mentions`, `Communities`), cursor-based pagination, optimistic per-item and bulk mark-as-read controls, live unread badges in `LeftSidebar` and `Bottombar`, inline approve/decline actions for pending follow and community join requests, and notification preference filtering.
- Tabbed `/settings` page (`SettingsSectionTabs`: `Privacy`, `Notifications`, `Content`, `Account`, `Appearance`) featuring account privacy toggles (`PrivacySettingsCard`), notification controls (`NotificationsSettingsCard` with `pauseAll` and category toggles), content preferences (`ContentSettingsCard` for `defaultFeed`, `hiddenWords`, and sensitive media blurring in `InfiniteThreadFeed`), account lifecycle management (`AccountSettingsCard` for deactivation and permanent `DELETE <username>` deletion with confirmation guards and Clerk sign-out), interaction controls (`InteractionControlsCard` for `@mention` permissions, default reply audience, and hiding like counts), and theme controls (`AppearanceSettingsCard`).
- Dark and light mode theming powered by `next-themes` (`ThemeProvider`, `ThemeToggleButton` in the top bar, and appearance settings).
- Public username-based profile URLs and guest profile access.
- Display profile information, top-level threads, follower/following counts, and thread counts.
- Create text and image threads (maximum 500 characters, UploadThing media attachments) and browse chronological home and community feeds with cursor-based infinite scrolling (`InfiniteThreadFeed` via `IntersectionObserver`, including sensitive media blur/reveal toggles).
- Server-side `@mention` verification (respecting each user's `allowMentions` policy) and normalized `#hashtag` extraction with clickable `/@username` and `/search?q=%23tag&tab=threads` links.
- Debounced `@mention` and `#hashtag` autocomplete with keyboard navigation, auto-scroll, `Enter` to submit, and `Shift+Enter` for newlines.
- Open individual threads and nested replies at any depth using public URLs (`/@username/thread/:publicId`) with ancestor breadcrumb navigation (`getThreadAncestors`).
- Nested replies (`ReplyTree`) with batched level-by-level fetching (`getThreadRepliesByParentIds`), responsive indentation and thread rails, controlled inline reply composition (`ReplyComposer` with text, `@mentions`, `#hashtags`, and UploadThing image uploads), depth-capped "Continue this thread" drill-down links, `replyAudience` permission enforcement, multi-level ancestor revalidation, and descendant-inclusive reply counts with newest-reply previews ("View all X replies") on feed cards.
- Delete your own threads and replies (or moderate community posts as an owner, admin, or moderator) with lazy-loaded confirmation dialogs.
- Atomically delete all descendant replies, associated likes, reposts, bookmarks, and UploadThing media files in a MongoDB transaction when a thread or nested reply is deleted.
- Like and unlike threads and replies with live like counts (respecting `hideLikeCounts` preferences) and guest read-only visibility.
- Dynamic profile navigation, context-aware active navigation, and a right-sidebar explorer (`RightSidebar` and `RightSidebarSection`) featuring suggested communities (`/communities/:publicId`), suggested users, and trending hashtags across non-private threads and replies.
- Unified search across people, usernames, and threads (with exact `#hashtag` searches surfacing matching replies while keeping community threads isolated).
- Search autocomplete with debounced requests, lazy-loaded dropdown, loading and error states, and request cancellation.
- Dedicated search results page with Top, People, Usernames, and Threads views, relevance-based ranking, and pagination.
- Authenticated search API with server-side input validation and relevance helpers.
- Communities discovery (`getExploreCommunities`, `getJoinedCommunities`, `getSuggestedCommunities`) with debounced search and pagination.
- Create and edit communities with public/private visibility, descriptions, rules, and banner images.
- Join public communities, request to join private communities, and leave communities with confirmation dialogs.
- Manage pending join requests for private communities with role assignment (`Member`, `Moderator`, `Admin`) by owners and admins.
- Searchable, paginated community member directory with owner pinning, role badges, and inline role promotion/demotion (`Admin`, `Moderator`, `Member`) for owners and admins.
- Community threads with private-community access gating, cursor-based infinite scroll, non-member reply prompts, community badges on thread detail pages, and global home feed isolation.
- Responsive `2:6:2` application layout across `(root)` and `(public)` shells with independent middle-column scrolling, navigation, sidebars, and modular custom hooks.
- Automated unit, route, and component test suite built with Vitest, React Testing Library, and V8 coverage reporting.

## Thread URL Architecture

Individual threads and nested replies at any depth use public URLs:

```text
/@username/thread/:publicId
```

Example text: `/@funnysanta/thread/IrIWDz9IH4dyQk8H`

The public URL is rewritten internally to `/profile/:username/thread/:publicId`.

Both routes use the same shared `ThreadDetails` server component (`getThreadByPublicIdAnyDepth`). When viewing a nested reply, ancestor breadcrumbs walk `parentId` links back to the root thread.

### Thread Identity

The application separates internal database identity from public URL identity:

- MongoDB `_id` is used internally for database relations and operations.
- `publicId` is used for public thread, reply, and community URLs (`/communities/:publicId`).
- Usernames identify thread authors in public URLs.
- Replies retain their parent's MongoDB ObjectId through `parentId`, enabling multi-level nesting, ancestor breadcrumbs, and standalone sub-thread detail views.

Public IDs are generated using Node.js cryptographic random bytes and stored with a unique database index.

## Tech Stack

| Technology            | Purpose                                            |
| --------------------- | -------------------------------------------------- |
| Next.js 16            | React framework, Turbopack, and App Router         |
| React 19              | UI development                                     |
| TypeScript            | Static typing                                      |
| Tailwind CSS v4       | Styling                                            |
| next-themes           | Dark and light mode theme management               |
| Clerk                 | Authentication                                     |
| MongoDB Atlas         | Database hosting                                   |
| Mongoose              | MongoDB object modeling                            |
| UploadThing           | Image uploads (avatars, banners, and thread media) |
| Zod                   | Input validation                                   |
| React Hook Form       | Form management                                    |
| Vitest                | Unit, route, and component testing (V8 coverage)   |
| React Testing Library | Component and hook interaction testing             |

## Project Structure

```text
threads-clone/
├── app/
│   ├── (auth)/              # Sign-in, sign-up, and onboarding routes
│   ├── (public)/            # Public 2:6:2 layout and guest profile routes
│   ├── (root)/              # Authenticated 2:6:2 shell, feed, activity, conversations, saved, search, settings, threads, and communities
│   ├── api/
│   │   ├── hashtags/search/ # Authenticated hashtag autocomplete API
│   │   ├── realtime/sync/   # Live sync polling API for unread counts & active threads
│   │   ├── uploadthing/     # Image upload endpoints
│   │   ├── users/following/ # Authenticated following-accounts picker API
│   │   └── users/search/    # Authenticated search API
│   ├── globals.css
│   └── layout.tsx
├── components/
│   ├── activity/            # Activity feed client, filter tabs, and inline request actions
│   ├── communities/         # Community header, directory, discovery, and dialogs
│   ├── conversations/       # ConversationList and MessageThread (direct & group chats)
│   ├── forms/               # Account profile, thread/reply composers (with community tagging), and community forms
│   ├── profile/             # Edit profile modal, follow button, follow list modal, and message button
│   ├── providers/           # ThemeProvider wrapper
│   ├── search/              # Search autocomplete and results
│   ├── settings/            # Privacy, notifications, content, account, interaction controls, appearance cards, and section tabs
│   ├── shared/              # Topbar, theme toggle, sidebars (including RightSidebarSection), bottom bar, and CreateThreadModal
│   ├── threads/             # HomeComposerTrigger, thread cards, ReplyTree, quote/repost dialogs, infinite feeds (including InfiniteSavedFeed), details, and delete dialog
│   └── ui/                  # Shared UI primitives
├── constants/               # Shared application constants
├── database/
│   ├── actions/             # Pure database operations, nested replies, reposts, bookmarks, messaging, activity, settings, pagination, follow, discovery, and search pipelines
│   ├── models/              # Mongoose models (including repost.model.ts, bookmark.model.ts, conversation.model.ts, and message.model.ts)
│   └── index.ts             # MongoDB connection helper
├── hooks/                   # Client state hooks (live sync, realtime counts, search, communities, threads)
├── lib/
│   ├── actions/             # Server actions (including thread.actions.ts, repost.actions.ts, bookmark.actions.ts, settings.actions.ts, and message.actions.ts)
│   ├── realtime/            # Realtime sync client and event helpers
│   ├── search/              # Search ranking and query helpers
│   ├── utils/               # Shared utilities (including thread.utils.ts)
│   ├── validations/         # Zod validation schemas
│   ├── uploadthing.ts       # UploadThing client helpers
│   └── utils.ts             # General helpers
├── public/                  # Static assets
├── proxy.ts                 # Next.js 16 Clerk middleware
├── vitest.config.mts        # Vitest (node + vmThreads jsdom) & V8 coverage configuration
├── vitest.node.setup.ts     # Node test environment setup
├── vitest.setup.ts          # Shared jsdom test environment setup
├── AGENTS.md                # Next.js 16 project conventions
├── LICENSE
├── README.md
└── package.json
```

## Getting Started

### Prerequisites

Make sure you have the following installed:

- Node.js
- npm
- Git

You will also need:

- A MongoDB Atlas database.
- A Clerk application.
- An UploadThing account (for profile, community, and thread image uploads).

### Installation

Clone the repository:

```bash
git clone [https://github.com/tripathirakeshofficial/threads-clone.git](https://github.com/tripathirakeshofficial/threads-clone.git)
```

Navigate into the project:

```bash
cd threads-clone
```

Install dependencies:

```bash
npm install
```

### Environment Variables

Create a `.env.local` file in the project root.

Add the following variables:

```env
MONGODB_URI=your_mongodb_connection_string

NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=your_clerk_publishable_key
CLERK_SECRET_KEY=your_clerk_secret_key

UPLOADTHING_TOKEN=your_uploadthing_token
```

Replace the placeholders with your own credentials.

**Important:** Never commit `.env.local` or expose secret credentials in the repository.

### Run the Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Available Scripts

| Command                 | Description                         |
| ----------------------- | ----------------------------------- |
| `npm run dev`           | Start the development server        |
| `npm run build`         | Create a production build           |
| `npm run start`         | Start the production server         |
| `npm run lint`          | Run ESLint                          |
| `npm test`              | Run the Vitest test suite once      |
| `npm run test:watch`    | Run Vitest in watch mode            |
| `npm run test:coverage` | Run the test suite with V8 coverage |

## Testing & Coverage

Automated tests run in `jsdom` (with `pool: "vmThreads"` for UI/hooks) and `node` (for models, DB actions, and server actions) with Vitest (`v5`), React Testing Library, and `@vitest/coverage-v8`.

```powershell
npx tsc --noEmit
npm test
npm run test:coverage
```

**Configured coverage scope (`vitest.config.mts`):** `app/`, `components/` (excluding `components/ui/`), `constants/`, `database/index.ts`, `database/actions/`, `database/models/`, `hooks/`, `lib/`, and `proxy.ts`.

**Latest test run:**

- **Test files:** 148 passed (148)
- **Tests:** 1,120 passed (1,120)
- **Statements:** 98.76%
- **Branches:** 94.18%
- **Functions:** 98.53%
- **Lines:** 99.32%

The remaining uncovered lines are defensive/unreachable runtime guards (such as fallback checks behind Zod validation, disabled buttons, or guaranteed map initialization). Coverage reports are generated in `text`, `html`, and `lcov` formats.

## Database Design

The application uses ten primary MongoDB models:

- **User:** Stores the application's user profile, Clerk identity reference, account privacy flag (`isPrivate`), interaction control preferences (`allowMentions`, `defaultReplyAudience`, `hideLikeCounts`), notification preferences (`notificationPreferences`), content preferences (`contentPreferences`), account status/lifecycle metadata, and activity read-state tracking (`readActivityIds`, `lastCheckedActivityAt`).
- **Follow:** Stores user-to-user follow relationships (`follower`, `following`, `status`: `active` | `pending`) with a unique compound index.
- **Thread:** Stores standalone threads, community threads, nested replies, quote references (`quotedThreadId`), reply audience policies, extracted mentions and hashtags arrays (with multikey indexes), and optional UploadThing media metadata (`url`, `key`).
- **Repost:** Stores user-to-thread repost records (`userId`, `threadId`, timestamps) with a unique compound index and timeline query indexes.
- **Bookmark:** Stores user-to-thread saved/bookmarked thread records (`/saved` feed and bookmark toggles).
- **Like:** Stores user-to-thread like relationships.
- **Community:** Stores community metadata, visibility, rules, banner image, owner reference, and status (member counts are derived from active `CommunityMember` records plus the owner).
- **CommunityMember:** Stores community memberships, roles (`admin`, `moderator`, `member`), and membership status (`active`, `pending`, `banned`).
- **Conversation:** Stores direct and group message threads (`type`: `direct` | `group`, `isGroup`, `title`, `participants`, `adminIds`, `pendingParticipants`, `directKey`), status (`active` | `pending` | `declined`), request initiator metadata, `deletedFor`, `lastReadAt`, and unread tracking (`unreadCounts`).
- **Message:** Stores individual messages within a conversation, sender reference, text, optional media attachments, delivery/read receipt arrays (`deliveredTo`, `readBy`), per-user `deletedFor` visibility, and soft-delete (`deletedAt`) state for unsending.

### Thread Relationships

Each thread contains:

- `_id`: Internal MongoDB identifier.
- `publicId`: Public identifier used in thread and reply URLs.
- `author`: Reference to the author.
- `parentId`: Reference to the parent thread or reply, or `null` for a standalone thread.
- `quotedThreadId`: Reference to the quoted top-level thread, or `null`.
- `communityId`: Reference to the associated community, or `null` for global threads.
- `text`: Thread content.
- `mentions`: Verified lowercase usernames referenced in the post.
- `hashtags`: Normalized lowercase hashtags (without `#`) extracted from the post.
- `media`: Array of uploaded image attachments (`{ url, key }`).
- `createdAt` and `updatedAt`: Timestamps.

Replies use `parentId` to reference their parent thread or parent reply. Deleting a thread or nested reply atomically removes all descendant replies, associated likes, reposts, and bookmarks within a MongoDB transaction and cleans up associated UploadThing media files.

## Development Roadmap

The project is being developed incrementally:

1. Authentication and user onboarding.
2. Thread creation, feed, replies, and deletion.
3. Public thread URL architecture and social interactions.
4. Public user profiles and guest access.
5. Communities foundation, membership, join requests, and member directory.
6. Thread media uploads, community threads, reply summaries, and member role management.
7. Mentions and hashtags.
8. Right-sidebar discovery widgets and `2:6:2` layout alignment.
9. Follow system, private accounts, profile editing, settings, dark/light theming, and cursor-based infinite scrolling.
10. Activity feed, unread notification badges, and inline follow/community request actions.
11. Tabbed settings navigation and user interaction controls (`allowMentions`, `defaultReplyAudience`, `hideLikeCounts`).
12. Reposts, quote threads, and the profile Reposts tab.
13. Nested replies (`ReplyTree`), inline reply composition with media, ancestor breadcrumbs, batched reply fetching, and reply-inclusive `#hashtag` search.
14. Bookmarks and saved threads (`/saved`, `InfiniteSavedFeed`, `bookmark.actions.ts`).
15. Direct messaging (`/conversations`), message requests, read receipts, unsending, and conversation deletion.
16. Centralized `CreateThreadModal` (portaled), `HomeComposerTrigger`, and community tagging in the thread composer.
17. Settings Phase 2: notification preference filtering, content preferences (`defaultFeed`, `hiddenWords`, sensitive media blur), account deactivation/deletion flows, and Clerk routing in `proxy.ts`.
18. Group messaging, private-account group invites, delivery/read receipt popovers, delete-for-me with empty-conversation cleanup, and real-time background sync (`/api/realtime/sync`, `useLiveSync`, `useRealtimeCounts`).
19. Dedicated WebSockets / SSE push transport (planned).

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
