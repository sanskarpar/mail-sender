# Email Automation System

This application provides an automated email reply system that checks for new emails every 10 seconds and sends automated responses based on configured templates.

## Features

### 1. Automated Email Templates
- Create custom automation templates with conditions
- Set trigger conditions based on:
  - Sender email contains specific text
  - Subject contains specific text
  - Email body contains specific text
- Configure automated reply messages with placeholders:
  - `{{subject}}` - Original email subject
  - `{{from}}` - Original sender
  - `{{body}}` - Original email body
- Set optional delays before sending replies

### 2. Background Service
- Runs continuously checking for new emails every 10 seconds
- Processes emails for all users with automation enabled
- Handles IMAP connection errors gracefully
- Provides real-time status monitoring

### 3. User Controls
- Enable/disable automation per user
- Start/stop the background service
- Test automation manually
- View automation status and last check times

## Setup Instructions

### 1. Configure Email Settings
1. Go to the "Email Configuration" tab
2. Enter your IMAP/SMTP settings:
   - **Gmail**: 
     - IMAP: `imap.gmail.com:993` (SSL)
     - Use App Password (not regular password)
   - **Outlook**: 
     - IMAP: `outlook.office365.com:993` (SSL)
   - **Yahoo**: 
     - IMAP: `imap.mail.yahoo.com:993` (SSL)

### 2. Create Automation Templates
1. Go to the "Automation" tab
2. Click "Create New Template"
3. Set up your template:
   - **Name**: Descriptive name for the template
   - **Conditions**: Define when to trigger (leave empty to match all emails)
   - **Response**: Set the automated reply message
   - **Delay**: Optional delay in seconds before sending

### 3. Start Automation
1. Click "Start Background Service" to begin the 10-second email checking
2. Click "Enable User Automation" to activate your templates
3. The system will now automatically reply to matching emails

## Example Templates

### 1. Out of Office Reply
- **Name**: "Out of Office"
- **Conditions**: Leave all empty (matches all emails)
- **Reply Subject**: "Re: {{subject}} - Out of Office"
- **Reply Text**: "Thank you for your email. I am currently out of office and will respond when I return."

### 2. Support Inquiry Auto-Reply
- **Name**: "Support Auto-Reply"
- **Conditions**: 
  - Subject contains: "support"
- **Reply Subject**: "Re: {{subject}} - Support Ticket Received"
- **Reply Text**: "We have received your support inquiry and will respond within 24 hours."

### 3. Sales Inquiry Response
- **Name**: "Sales Response"
- **Conditions**: 
  - Body contains: "quote" OR "pricing"
- **Reply Subject**: "Re: {{subject}} - Sales Inquiry"
- **Reply Text**: "Thank you for your interest! Our sales team will contact you shortly."

## System Status Monitoring

### Background Service Status
- **Running**: The service is actively checking emails every 10 seconds
- **Stopped**: No automatic email checking is happening

### User Automation Status
- **Enabled**: Your templates will be used for automatic replies
- **Disabled**: No automatic replies will be sent for your account
- **Last Check**: Shows when emails were last checked for your account

## Troubleshooting

### IMAP Connection Errors
- Common error: `ECONNRESET` - This usually indicates network connectivity issues
- Solution: The system automatically retries and continues running
- Check your email provider's IMAP settings
- Ensure you're using the correct credentials (App Passwords for Gmail)

### No Automatic Replies Sent
1. Verify email configuration is correct
2. Check that automation templates are enabled
3. Ensure background service is running
4. Verify user automation is enabled
5. Check template conditions match incoming emails

### Testing Automation
- Use the "Test Now" button to manually check for new emails
- Send yourself a test email that matches your template conditions
- Check the automation logs for processing information

## Security Notes

- Email passwords are encrypted in the database
- IMAP connections use TLS/SSL encryption
- Only authenticated users can access automation features
- Templates are isolated per user account

## Performance

- The system checks emails every 10 seconds when running
- IMAP connections have timeouts to prevent hanging
- Email processing is limited to recent emails (last 5 minutes)
- Duplicate email detection prevents multiple replies to the same email

## Database Collections

The system uses the following MongoDB collections:
- `smtp_configs` - Email configuration settings
- `automation_templates` - User automation templates
- `automation_status` - User automation enable/disable status
- `automated_replies` - Log of sent automated replies