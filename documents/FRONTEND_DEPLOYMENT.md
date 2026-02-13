# Frontend Deployment Guide

This guide explains how to build and deploy the React frontend application to Aptitude and Cattle servers.

## Prerequisites

- Node.js and npm installed locally
- Access to Aptitude/Cattle servers (UB VPN or eduroam)
- Your UBIT credentials

## Local Setup

### Step 1: Install Dependencies

Navigate to the frontend directory and install dependencies:

```bash
cd frontend
npm install
```

### Step 2: Run Development Server (Optional)

To test locally before deploying:

```bash
npm run dev
```

The app will be available at `http://localhost:5173`

## Building for Production

### Step 1: Build the Application

From the `frontend` directory:

```bash
npm run build
```

This creates a `dist` folder containing all production-ready files.

### Step 2: Verify Build Output

Check that the `dist` folder was created:

```bash
ls -la dist/
```

You should see:
- `index.html`
- `assets/` folder with JS and CSS files

## Deployment to Aptitude (Test Server)

### Step 1: Create Frontend Directory on Server

SSH into Aptitude:

```bash
ssh murray87@aptitude.cse.buffalo.edu
```

Navigate to team folder and create frontend directory:

```bash
cd /data/web/CSE442/2026-Spring/cse-442b/
mkdir -p frontend
exit
```

### Step 2: Upload Build Files

From your **local machine** (not SSH'd):

```bash
cd "/Users/alex/Classes/CSE 442/s26-gradea1/frontend"
scp -r dist/* murray87@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/frontend/
```

Also upload the `.htaccess` file:

```bash
scp .htaccess murray87@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/frontend/
```

### Step 3: Verify Deployment

Access your application at:
**https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/frontend/**

## Deployment to Cattle (Production Server)

### Step 1: Create Frontend Directory on Server

SSH into Cattle:

```bash
ssh murray87@cattle.cse.buffalo.edu
```

Navigate to team folder and create frontend directory:

```bash
cd /data/web/CSE442/2026-Spring/cse-442b/
mkdir -p frontend
exit
```

### Step 2: Upload Build Files

From your **local machine**:

```bash
cd "/Users/alex/Classes/CSE 442/s26-gradea1/frontend"
scp -r dist/* murray87@cattle.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/frontend/
```

Also upload the `.htaccess` file:

```bash
scp .htaccess murray87@cattle.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/frontend/
```

### Step 3: Verify Deployment

Access your application at:
**https://cattle.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/frontend/**

## Quick Deployment Script

You can create a simple deployment script. Create `deploy.sh` in the frontend directory:

```bash
#!/bin/bash

# Build the application
echo "Building application..."
npm run build

# Deploy to Aptitude
echo "Deploying to Aptitude..."
scp -r dist/* murray87@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/frontend/
scp .htaccess murray87@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/frontend/

# Deploy to Cattle
echo "Deploying to Cattle..."
scp -r dist/* murray87@cattle.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/frontend/
scp .htaccess murray87@cattle.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/frontend/

echo "Deployment complete!"
```

Make it executable:

```bash
chmod +x deploy.sh
```

Run it:

```bash
./deploy.sh
```

## Updating the Application

When you make changes:

1. **Make your changes** to the React code
2. **Build again:** `npm run build`
3. **Upload to servers** using the same `scp` commands above

The new build will overwrite the old files.

## Troubleshooting

### Application Not Loading

- **Check file permissions:** Make sure files are readable
  ```bash
  ssh murray87@aptitude.cse.buffalo.edu
  cd /data/web/CSE442/2026-Spring/cse-442b/frontend/
  ls -la
  ```

- **Check .htaccess:** Make sure `.htaccess` file was uploaded

- **Check base path:** Verify `vite.config.js` has the correct base path:
  ```js
  base: '/CSE442/2026-Spring/cse-442b/',
  ```

### 404 Errors on Routes

If you're using React Router and getting 404s:
- Make sure `.htaccess` file is uploaded
- Verify Apache mod_rewrite is enabled (should be on UB servers)

### Assets Not Loading

- Check that the `assets` folder was uploaded
- Verify paths in browser console (F12 → Network tab)
- Make sure base path in `vite.config.js` matches your URL structure

### Build Errors

- Clear `node_modules` and reinstall:
  ```bash
  rm -rf node_modules
  npm install
  npm run build
  ```

## File Structure on Server

After deployment, your server structure should look like:

```
/data/web/CSE442/2026-Spring/cse-442b/
├── backend/
│   └── db_connection.php
└── frontend/
    ├── index.html
    ├── .htaccess
    └── assets/
        ├── index-[hash].js
        └── index-[hash].css
```

## Notes

- Always build before deploying (`npm run build`)
- The `dist` folder contains production files - don't commit it to git
- The `.htaccess` file is important for proper routing
- Test on Aptitude first before deploying to Cattle
- Keep `node_modules` out of git (already in `.gitignore`)
