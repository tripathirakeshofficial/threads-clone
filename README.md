
# Threads Clone

A full-stack social media application inspired by Threads, built with Next.js, React, TypeScript, Clerk, and MongoDB.

The project focuses on building a maintainable social platform with authentication, user profiles, text-based threads, replies, social interactions, and unified search.

**Repository:** [threads-clone](https://github.com/tripathirakeshofficial/threads-clone)

## Current Status

Authentication, user onboarding, thread creation, feed rendering, public user profiles, guest profile access, thread details, replies, thread and reply deletion, like interactions, and unified search are implemented.

Search supports people, usernames, and threads through a dedicated search page and autocomplete. Results include relevance-based ranking for the combined Top view, category-specific filtering, pagination, and validated server-side search requests.

Thread and profile navigation use public URLs based on usernames and cryptographically generated public IDs. Guests can view public profiles and threads, while authenticated profile owners can create and manage their own threads. Shared thread-detail rendering prevents duplicate implementations across public and internal routes.

Development is ongoing, with additional social features, edge-case handling, and performance improvements planned.

## Features

### Implemented

- User authentication and account management with Clerk.
- User onboarding and MongoDB profile creation.
- User profiles with name, username, bio, and profile image.
- Public username-based profile URLs.
- Public profile access for authenticated and unauthenticated visitors.
- Display profile information and top-level threads.
- Display profile thread counts.
- Show the thread composer only to the profile owner.
- Create text-based threads (maximum 500 characters).
- View the chronological home feed.
- Open individual threads using public URLs.
- Reply to existing threads.
- Display replies in chronological order.
- Delete your own threads and replies with ownership verification and confirmation dialogs.
- Automatically delete all replies and associated likes when their parent thread is deleted.
- Delete individual replies while preserving their parent thread and sibling replies.
- Remove associated likes when a thread or reply is deleted.
- Like and unlike threads.
- Display thread like counts and the current user's like state.
- Guest access to public thread and profile content.
- Guest visitors can view like counts without accessing authenticated interactions.
- Sign In and Sign Up actions for guest visitors.
- Dynamic profile navigation based on the authenticated user's username.
- Context-aware active navigation for Home and Profile.
- Public thread IDs generated using cryptographically secure random bytes.
- Username-based public thread URLs.
- Shared server-side thread-detail implementation.
- Unified search across people, usernames, and threads.
- Search autocomplete with debounced requests, loading and error states, and request cancellation.
- Dedicated search results page with Top, People, Usernames, and Threads views.
- Relevance-based ranking for combined Top search results.
- Paginated search results with validated query, tab, and page parameters.
- Authenticated search API with server-side input validation.
- Responsive application layout with navigation and sidebars.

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

| Technology      | Purpose                                  |
| --------------- | ---------------------------------------- |
| Next.js 16      | React framework and application routing |
| React 19        | UI development                           |
| TypeScript      | Static typing                            |
| Tailwind CSS    | Styling                                  |
| Clerk           | Authentication                           |
| MongoDB Atlas   | Database hosting                         |
| Mongoose        | MongoDB object modeling                  |
| Zod             | Input validation                         |
| React Hook Form | Form management                          |

## Project Structure

```text
threads-clone/
├── app/
│   ├── api/users/search/  # Authenticated search API
│   └── search/            # Search results page
├── components/
│   ├── search/            # Search autocomplete and results
│   ├── threads/           # Thread cards and shared thread details
│   └── ui/                # Shared UI primitives
├── constants/             # Shared application constants
├── database/
│   ├── actions/           # Database operations
│   ├── migrations/        # Database migration scripts
│   └── models/            # Mongoose models
├── lib/
│   ├── actions/           # Server actions
│   ├── utils/             # Shared utilities
│   └── validations/       # Input validation
├── public/                # Static assets
├── scripts/               # Development and maintenance scripts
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

### Installation

Clone the repository:

```bash
git clone https://github.com/tripathirakeshofficial/threads-clone.git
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

The current MVP uses three primary MongoDB models:

- **User:** Stores the application's user profile and Clerk identity reference.
- **Thread:** Stores standalone threads and replies.
- **Like:** Stores user-to-thread like relationships.

### Thread Relationships

Each thread contains:

- `_id`: Internal MongoDB identifier.
- `publicId`: Public identifier used in thread URLs.
- `author`: Reference to the author.
- `parentId`: Reference to the parent thread, or `null` for a standalone thread.
- `text`: Thread content.
- `createdAt` and `updatedAt`: Timestamps.

Replies use `parentId` to reference their parent thread. The current implementation supports one level of replies.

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
5. Communities.
6. Media, mentions, and hashtags.
7. Feed pagination and performance improvements.
8. Real-time updates and notifications.
9. Moderation and additional edge-case handling.

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
