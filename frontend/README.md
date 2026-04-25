# CSE 442 Frontend

React application for the CSE 442 project.

## Development

### Install Dependencies

```bash
npm install
```

### Run Development Server

```bash
npm run dev
```

The app will be available at `http://localhost:5173`

## Building for Production

### Build the Application

```bash
npm run build
```

This creates a `dist` folder with production-ready files.

### Preview Production Build

```bash
npm run preview
```

## Deployment to Aptitude/Cattle

From the **repository root** (parent of `frontend/`), use the team scripts so `dist/` lands in the correct Apache paths:

```bash
./scripts/deploy/deploy-frontend.sh        # Aptitude
./scripts/deploy/deploy-frontend-cattle.sh # Cattle
```

Or see [../documents/DEPLOY_SERVERS.md](../documents/DEPLOY_SERVERS.md) for manual `scp` and URLs.

## Project Structure

```
frontend/
├── src/
│   ├── App.jsx          # Main application component
│   ├── App.css          # Application styles
│   ├── main.jsx         # Application entry point
│   └── index.css        # Global styles
├── index.html           # HTML template
├── vite.config.js       # Vite configuration
├── package.json         # Dependencies and scripts
└── dist/                # Production build (generated)
```

## Notes

- The base path is configured for `/CSE442/2026-Spring/cse-442b/` in `vite.config.js`
- Make sure to build before deploying
- The app automatically detects which server it's running on (Aptitude/Cattle/Local)
