# Threads Clone

A full-stack social media application inspired by Threads, built with Next.js, React, TypeScript, Clerk, and MongoDB.

The project focuses on building a clean social experience with authentication, user profiles, text-based posts, replies, and thread interactions.

**Repository:** [threads-clone](https://github.com/tripathirakeshofficial/threads-clone)

## Current Status

The core authentication and thread interaction flows are implemented. Development is ongoing, with additional social features and improvements planned.

## Features

### Implemented

- User authentication and account management with Clerk.
- User onboarding and MongoDB profile creation.
- User profiles with name, username, bio, and profile image.
- Create text-based threads (maximum 500 characters).
- View the chronological home feed.
- Open individual thread detail pages.
- Reply to existing threads.
- Display replies in chronological order.
- Delete your own threads and replies.
- Automatically delete direct replies when their parent thread is deleted.
- Responsive application layout with navigation and sidebars.

### Planned

- Like and unlike threads.
- Follow and unfollow users.
- User search.
- Basic notifications.
- Communities.
- Image and media attachments.
- Mentions and hashtags.
- Feed pagination and performance improvements.
- Real-time updates.
- Moderation and additional edge-case handling.

## Tech Stack

| Technology      | Purpose                                 |
| --------------- | --------------------------------------- |
| Next.js 16      | React framework and application routing |
| React 19        | UI development                          |
| TypeScript      | Static typing                           |
| Tailwind CSS    | Styling                                 |
| Clerk           | Authentication                          |
| MongoDB Atlas   | Database hosting                        |
| Mongoose        | MongoDB object modeling                 |
| Zod             | Input validation                        |
| React Hook Form | Form management                         |

## Project Structure

```text
threads-clone/
├── app/              # Application routes and layouts
├── components/       # Reusable UI components
├── constants/        # Shared application constants
├── database/         # Database connection, models and actions
├── lib/              # Shared utilities, validations and server actions
├── public/           # Static assets
├── LICENSE           # MIT License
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

The current MVP uses two primary MongoDB models:

- **User:** Stores the application's user profile and Clerk identity reference.
- **Thread:** Stores standalone posts and replies.

Replies use a `parentId` reference to their parent thread. A `null` parent ID represents a standalone thread.

The current implementation supports one level of replies.

## Development Roadmap

The project is being developed incrementally:

1. Authentication and user onboarding.
2. Thread creation, feed, replies, and deletion.
3. Social interactions and user discovery.
4. Communities.
5. Media, mentions, and hashtags.
6. Performance, real-time features, and moderation.

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
