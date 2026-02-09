# Connecting to Aptitude Server Guide

This guide explains how to connect to and work with the Aptitude test server for CSE 442.

## Prerequisites

- UB VPN connection or eduroam network access (required for server access)
- Your UBIT username and password
- SSH client installed (built-in on macOS/Linux)

## Initial Connection

### Step 1: Connect to UB VPN or eduroam

You must be on the campus network or connected via UB VPN to access the servers. If you're off-campus, connect to UB VPN first.

### Step 2: SSH into Aptitude Server

Open a terminal and connect to the server:

```bash
ssh murray87@aptitude.cse.buffalo.edu
```

**Note:** Replace `murray87` with your UBIT username.

### Step 3: Accept Server Fingerprint (First Time Only)

On your first connection, you'll see a message like:

```
The authenticity of host 'aptitude.cse.buffalo.edu (128.205.43.138)' can't be established.
ED25519 key fingerprint is SHA256:zxT4gk+YQIrW6yStS14OaIsCLl5RR0FPrDo7q1vNqQU.
Are you sure you want to continue connecting (yes/no/[fingerprint])?
```

Type `yes` and press Enter to add the server to your known hosts.

### Step 4: Enter Your Password

Enter your UBIT password when prompted. You won't see characters as you type (this is normal for security).

## Navigating the Server

### Team Shared Directory

Once connected, navigate to your team's shared folder:

```bash
cd /data/web/CSE442/2026-Spring/cse-442b/
```

This is where all team files should be stored. Files uploaded here are accessible at:
**https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/**

### Directory Structure

The recommended structure:
```
/data/web/CSE442/2026-Spring/cse-442b/
├── backend/
│   └── db_connection.php
├── frontend/
└── [other project files]
```

## Uploading Files to Aptitude

### Method 1: Using SCP (Secure Copy)

From your **local machine** (not while SSH'd into the server), use `scp`:

```bash
# Upload a single file
scp backend/db_connection.php murray87@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/backend/

# Upload entire directory
scp -r backend/ murray87@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/
```

**Note:** Replace `murray87` with your UBIT username.

### Method 2: Using SFTP

You can use SFTP clients like FileZilla, Cyberduck, or the built-in `sftp` command:

```bash
sftp murray87@aptitude.cse.buffalo.edu
```

Then use commands like:
- `put local_file.php remote_file.php` - Upload a file
- `get remote_file.php local_file.php` - Download a file
- `cd /data/web/CSE442/2026-Spring/cse-442b/` - Change remote directory
- `lcd ~/local/path` - Change local directory
- `exit` - Close SFTP session

### Method 3: Direct Editing on Server

You can edit files directly on the server using text editors:

```bash
# Using nano (beginner-friendly)
nano backend/db_connection.php

# Using vim (advanced)
vim backend/db_connection.php
```

**Note:** Make sure to save your work before exiting!

## Running PHP Scripts

### Testing Database Connection

Navigate to your backend directory and run:

```bash
cd /data/web/CSE442/2026-Spring/cse-442b/backend/
php db_connection.php
```

**Expected output:** `Connected successfully to Aptitude`

### Running Other PHP Scripts

```bash
php your_script.php
```

## Database Access

### MySQL Credentials

- **Host:** `localhost`
- **Username:** Your UBIT username (e.g., `murray87`)
- **Password:** Your 8-digit person number
- **Database:** `cse442_2026_spring_team_b_db`

### Accessing MySQL via Command Line

```bash
mysql -u murray87 -p cse442_2026_spring_team_b_db
```

Enter your 8-digit person number when prompted for the password.

### Using PhpMyAdmin

Access the web-based MySQL interface at:
**https://aptitude.cse.buffalo.edu/phpmyadmin/**

Use your UBIT username and 8-digit person number to log in.

## Testing Your Code

### Test 2: Aptitude Server Connection Test

1. Ensure you're connected to UB VPN or eduroam
2. SSH into aptitude: `ssh murray87@aptitude.cse.buffalo.edu`
3. Navigate to backend: `cd /data/web/CSE442/2026-Spring/cse-442b/backend/`
4. Run the test: `php db_connection.php`
5. **Expected output:** `Connected successfully to Aptitude`

## Common Commands

### File Management

```bash
# List files
ls -la

# Create directory
mkdir -p backend

# Copy file
cp source.php destination.php

# Move/rename file
mv old_name.php new_name.php

# Delete file
rm filename.php

# View file contents
cat filename.php
less filename.php  # For long files
```

### Permissions

Files in the shared directory should have appropriate permissions. If you need to change them:

```bash
# Make file executable
chmod +x script.php

# Set permissions (read/write for owner, read for group/others)
chmod 644 file.php
```

## Troubleshooting

### Error: "Permission denied"

**Solution:** Make sure you're in the correct directory (`/data/web/CSE442/2026-Spring/cse-442b/`) and that files have correct permissions.

### Error: "Connection timed out"

**Solution:** 
- Verify you're connected to UB VPN or eduroam
- Check your internet connection
- Try connecting again: `ssh murray87@aptitude.cse.buffalo.edu`

### Error: "No such file or directory"

**Solution:** 
- Verify the file path is correct
- Use `pwd` to see your current directory
- Use `ls` to list files in the current directory

### PHP Script Not Working

**Check:**
1. PHP syntax: `php -l your_script.php`
2. File permissions: `ls -la your_script.php`
3. File location: Make sure you're in the correct directory

## Security Notes

- Never share your UBIT password or person number
- The `db_connection.php` script has security measures to prevent credential leakage
- Always use secure file transfer methods (SCP, SFTP) when uploading files
- Be careful when editing files directly on the server - make backups if needed

## Additional Resources

- **Cattle (Production) Server:** `cattle.cse.buffalo.edu`
- **Cattle PhpMyAdmin:** https://cattle.cse.buffalo.edu/phpmyadmin/
- **Cattle Shared Folder:** `/data/web/CSE442/2026-Spring/cse-442b/`
- **Cattle URL:** https://cattle.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/

## Quick Reference

```bash
# Connect to server
ssh murray87@aptitude.cse.buffalo.edu

# Navigate to team folder
cd /data/web/CSE442/2026-Spring/cse-442b/

# Upload file from local machine (run from local terminal)
scp backend/file.php murray87@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/backend/

# Run PHP script
php backend/file.php

# Access MySQL
mysql -u murray87 -p cse442_2026_spring_team_b_db

# Exit SSH session
exit
```
