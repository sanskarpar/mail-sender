# Mails App - NextAuth with MongoDB

A Next.js application with authentication using NextAuth.js and MongoDB for user storage.

## Features

- User registration and login with email/password
- Secure password hashing with bcrypt
- Session management with NextAuth.js
- MongoDB integration for user storage
- Protected routes with middleware
- Responsive UI with Tailwind CSS

## Setup Instructions

### 1. Install Dependencies

Dependencies are already installed. If you need to reinstall:

```bash
npm install
```

### 2. MongoDB Setup

You have two options for MongoDB:

#### Option A: MongoDB Atlas (Recommended)
1. Create a free account at [MongoDB Atlas](https://www.mongodb.com/cloud/atlas)
2. Create a new cluster
3. Get your connection string
4. Update `.env.local` with your connection string:
   ```
   MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/mails?retryWrites=true&w=majority
   ```

#### Option B: Local MongoDB with Replica Set
1. Install MongoDB locally
2. Start MongoDB with replica set:
   ```bash
   # Start MongoDB with replica set
   mongod --replSet rs0 --port 27017 --dbpath /data/db1
   
   # In another terminal, initiate the replica set
   mongo --port 27017
   rs.initiate()
   ```
3. Update `.env.local`:
   ```
   MONGODB_URI=mongodb://localhost:27017/mails?replicaSet=rs0
   ```

### 3. Environment Variables

Update `.env.local` with your configuration:

```env
# MongoDB connection string
MONGODB_URI=your-mongodb-connection-string-here

# NextAuth configuration
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=your-strong-secret-key-here
```

Generate a strong secret for NEXTAUTH_SECRET:
```bash
openssl rand -base64 32
```

### 4. Run the Application

```bash
npm run dev
```

Visit `http://localhost:3000` - you'll be redirected to the login page.

## Usage

1. **Registration**: Click "Don't have an account? Sign up" on the login page
2. **Login**: Enter your email and password
3. **Protected Routes**: All routes except `/login` are protected
4. **Logout**: Click the "Sign out" button in the navigation

## Database Collections

The app automatically creates the following collections in your "mails" database:

- `users` - Stores user accounts with hashed passwords
- `accounts` - NextAuth account linking (for future OAuth providers)
- `sessions` - User sessions (if using database sessions)

## File Structure

```
src/
├── app/
│   ├── api/
│   │   ├── auth/[...nextauth]/route.ts  # NextAuth API route
│   │   └── register/route.ts            # User registration API
│   ├── login/page.tsx                   # Login/Register page
│   ├── layout.tsx                       # Root layout with SessionProvider
│   └── page.tsx                         # Protected home page
├── components/
│   └── session-provider.tsx             # Client-side SessionProvider
auth.ts                                  # NextAuth configuration
middleware.ts                            # Route protection middleware
```

## Security Features

- Passwords are hashed using bcrypt with salt rounds of 12
- JWT tokens for session management
- CSRF protection built into NextAuth
- Route protection via middleware
- Secure HTTP-only cookies

## Troubleshooting

1. **MongoDB Connection Issues**: Ensure your IP is whitelisted in MongoDB Atlas or your local MongoDB is running
2. **Environment Variables**: Make sure `.env.local` is in the root directory and not committed to git
3. **Build Issues**: Clear `.next` folder and restart: `rm -rf .next && npm run dev`

## Next Steps

You can extend this app by:
- Adding OAuth providers (Google, GitHub, etc.)
- Implementing email verification
- Adding user profiles
- Creating mail functionality
- Adding role-based access control