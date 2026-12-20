# Threads Clone

A full-stack social media application inspired by Threads, built with Next.js 16, React 19, TypeScript, Tailwind CSS v4, Clerk, and MongoDB.

The project focuses on building a maintainable social platform with authentication, user profiles, text-based threads, replies, social interactions, unified search, and communities.

**Repository:** [threads-clone](https://github.com/tripathirakeshofficial/threads-clone)

## Current Status

Authentication, user onboarding, thread creation, feed rendering, public user profiles, guest profile access, thread details, replies, thread and reply deletion, like interactions, unified search, and communities are implemented.

Search supports people, usernames, and threads through a dedicated search page and autocomplete. Results include relevance-based ranking for the combined Top view, category-specific filtering, pagination, and validated server-side search requests.

Communities support discovery, creation, editing, public and private visibility, join requests, role-based access, and a searchable, paginated member directory.

Thread and profile navigation use public URLs based on usernames and cryptographically generated public IDs. Guests can view public profiles and threads, while authenticated profile owners can create and manage their own threads. Shared thread-detail rendering prevents duplicate implementations across public and internal routes.

Development is ongoing, with community threads, media enhancements, feed pagination, and real-time updates planned.

## Features

### Implemented

- User authentication and account management with Clerk (`proxy.ts` middleware).
- User onboarding and MongoDB profile creation with profile photo uploads via UploadThing.
- User profiles with name, username, bio, and profile image.
- Public username-based profile URLs and guest profile access.
- Display profile information, top-level threads, and thread counts.
- Show the thread composer only to the profile owner.
- Create text-based threads (maximum 500 characters) and view the chronological home feed.
- Open individual threads using public URLs (`/@username/thread/:publicId`).
- Reply to existing threads and display replies in chronological order.
- Delete your own threads and replies with ownership verification and lazy-loaded confirmation dialogs.
- Atomically delete all descendant replies and associated likes in a MongoDB transaction when a parent thread is deleted.
- Delete individual replies while preserving their parent thread and sibling replies.
- Like and unlike threads with live like counts and guest read-only visibility.
- Dynamic profile navigation and context-aware active navigation.
- Unified search across people, usernames, and threads.
- Search autocomplete with debounced requests, lazy-loaded dropdown, loading and error states, and request cancellation.
- Dedicated search results page with Top, People, Usernames, and Threads views, relevance-based ranking, and pagination.
- Authenticated search API with server-side input validation and relevance helpers.
- Communities discovery with debounced search and pagination.
- Create and edit communities with public/private visibility, descriptions, rules, and banner images.
- Join public communities, request to join private communities, and leave communities with confirmation dialogs.
- Manage pending join requests for private communities (owner/admin authorization).
- Searchable, paginated community member directory with owner pinning and role badges.
- Responsive application layout with navigation, sidebars, and modular custom hooks.

## Thread URL Architecture

Individual top-level threads use public URLs:

```text
/@username/thread/:publicId
```

Example:

```text
/@funnysanta/thread/IrIWDz9IH4dyQk8H
```

The public URL is rewritten internally to:

```text
/profile/:username/thread/:publicId
```

Both routes use the same shared thread-detail component.

### Thread Identity

The application separates internal database identity from public URL identity:

- MongoDB `_id` is used internally for database relations and operations.
- `publicId` is used for public thread URLs.
- Usernames identify thread authors in public URLs.
- Replies retain their parent's MongoDB ObjectId through `parentId`.
- Replies are displayed under their parent thread and do not have standalone thread-detail URLs.

Public IDs are generated using Node.js cryptographic random bytes and stored with a unique database index.

## Tech Stack

| Technology      | Purpose                                         |
| --------------- | ----------------------------------------------- |
| Next.js 16      | React framework, Turbopack, and App Router      |
| React 19        | UI development                                  |
| TypeScript      | Static typing                                   |
| Tailwind CSS v4 | Styling                                         |
| Clerk           | Authentication                                  |
| MongoDB Atlas   | Database hosting                                |
| Mongoose        | MongoDB object modeling                         |
| UploadThing     | Image uploads (profile avatars & banners)       |
| Zod             | Input validation                                |
| React Hook Form | Form management                                 |

## Project Structure

```text
threads-clone/
├── app/
│   ├── api/
│   │   ├── uploadthing/   # Image upload endpoints
│   │   └── users/search/  # Authenticated search API
│   ├── communities/       # Community discovery, detail, edit, and requests
│   └── search/            # Search results page
├── components/
│   ├── communities/       # Community header, directory, discovery, and dialogs
│   ├── forms/             # Account profile and community forms
│   ├── search/            # Search autocomplete and results
│   ├── threads/           # Thread cards and shared thread details
│   └── ui/                # Shared UI primitives
├── constants/             # Shared application constants
├── database/
│   ├── actions/           # Pure database operations and search pipelines
│   ├── migrations/        # Database migration scripts
│   └── models/            # Mongoose models
├── hooks/                 # Client state hooks (search, communities, threads)
├── lib/
│   ├── actions/           # Server actions
│   ├── search/            # Search ranking and query helpers
│   ├── utils/             # Shared utilities
│   └── validations/       # Zod validation schemas
├── public/                # Static assets
├── proxy.ts               # Next.js 16 Clerk middleware
├── AGENTS.md              # Next.js 16 project conventions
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
- An UploadThing account (for profile and community image uploads).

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

| Command         | Description                  |
| --------------- | ---------------------------- |
| `npm run dev`   | Start the development server |
| `npm run build` | Create a production build    |
| `npm run start` | Start the production server  |
| `npm run lint`  | Run ESLint                   |

## Database Design

The application uses five primary MongoDB models:

- **User:** Stores the application's user profile and Clerk identity reference.
- **Thread:** Stores standalone threads and replies.
- **Like:** Stores user-to-thread like relationships.
- **Community:** Stores community metadata, visibility, rules, banner image, owner reference, and member count.
- **CommunityMember:** Stores community memberships, roles (`admin`, `moderator`, `member`), and membership status (`active`, `pending`, `banned`).

### Thread Relationships

Each thread contains:

- `_id`: Internal MongoDB identifier.
- `publicId`: Public identifier used in thread URLs.
- `author`: Reference to the author.
- `parentId`: Reference to the parent thread, or `null` for a standalone thread.
- `text`: Thread content.
- `createdAt` and `updatedAt`: Timestamps.

Replies use `parentId` to reference their parent thread. Deleting a top-level thread atomically removes all descendant replies and associated likes within a MongoDB transaction.

### Public ID Migration

The project includes a migration script:

```text
database/migrations/backfill-thread-public-ids.ts
```

This migration backfills public IDs for existing thread records and creates/verifies the unique public ID index.

**Migration status:** Successfully executed against the development database.

The migration is retained in the repository for traceability and future maintenance. It should not run automatically during application startup or development server execution.

## Development Roadmap

The project is being developed incrementally:

1. Authentication and user onboarding.
2. Thread creation, feed, replies, and deletion.
3. Public thread URL architecture and social interactions.
4. Public user profiles and guest access.
5. Communities foundation, membership, join requests, and member directory.
6. Community threads, media, mentions, and hashtags.
7. Feed pagination and performance improvements.
8. Real-time updates and notifications.
9. Moderation and additional edge-case handling.

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
