# Mails App - Email Management System

A Next.js application that allows users to configure their email settings and view their emails through IMAP connection.

## Features

- 🔐 User authentication with NextAuth.js
- 📧 Email configuration (IMAP settings)
- 📬 Email fetching and display
- 🔒 Encrypted storage of email credentials
- 💾 MongoDB database for user and email data
- 📱 Responsive design with Tailwind CSS

## Prerequisites

- Node.js 18+ installed
- MongoDB database (local or MongoDB Atlas)
- Email account with IMAP access enabled

## Installation

1. Install dependencies:
   ```bash
   npm install
   ```

2. Set up environment variables:
   Create a `.env.local` file in the root directory with:
   ```env
   MONGODB_URI=mongodb://localhost:27017
   NEXTAUTH_URL=http://localhost:3000
   NEXTAUTH_SECRET=your-nextauth-secret-key-here
   ENCRYPTION_KEY=your-encryption-key-for-passwords-here
   ```

3. Update MongoDB URI:
   - For local MongoDB: `mongodb://localhost:27017`
   - For MongoDB Atlas: `mongodb+srv://username:password@cluster.mongodb.net/`
   - For replica set: `mongodb://localhost:27017,localhost:27018,localhost:27019/mails?replicaSet=rs0`

## Email Provider Setup

### Gmail
1. Enable 2-factor authentication
2. Generate an App Password:
   - Go to Google Account settings
   - Security → 2-Step Verification → App passwords
   - Generate password for "Mail"
3. Use these settings:
   - Host: `imap.gmail.com`
   - Port: `993`
   - Security: SSL/TLS
   - Username: Your Gmail address
   - Password: Generated App Password

### Outlook/Hotmail
1. Enable IMAP in Outlook settings
2. Use these settings:
   - Host: `outlook.office365.com`
   - Port: `993`
   - Security: SSL/TLS
   - Username: Your Outlook email
   - Password: Your account password

### Yahoo Mail
1. Enable IMAP in Yahoo Mail settings
2. Generate App Password if 2FA is enabled
3. Use these settings:
   - Host: `imap.mail.yahoo.com`
   - Port: `993`
   - Security: SSL/TLS
   - Username: Your Yahoo email
   - Password: Account password or App Password

## Running the Application

1. Start the development server:
   ```bash
   npm run dev
   ```

2. Open [http://localhost:3000](http://localhost:3000) in your browser

3. Create an account or login

4. Configure your email settings in the "Email Configuration" tab

5. View your emails in the "Emails" tab

## Security Features

- Passwords are encrypted using AES encryption before storage
- JWT-based session management
- Protected API routes
- Secure IMAP connections with TLS

## Database Collections

- `users` - User account information
- `smtp_configs` - Encrypted email configuration per user
- `emails` - Cached email data
- `accounts` - NextAuth account linking
- `sessions` - NextAuth session data

## Troubleshooting

### Common Issues

1. **IMAP Connection Errors**:
   - Ensure IMAP is enabled in your email provider
   - Check firewall settings
   - Verify credentials and server settings

2. **Gmail "Less Secure Apps" Error**:
   - Use App Passwords instead of regular password
   - Enable 2-factor authentication first

3. **MongoDB Connection Issues**:
   - Ensure MongoDB is running
   - Check connection string format
   - Verify network connectivity
