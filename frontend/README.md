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

### Step 1: Build the Application

```bash
npm run build
```

### Step 2: Upload to Server

#### For Aptitude (Test Server):

```bash
# From your local machine
scp -r dist/* murray87@aptitude.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/frontend/
```

#### For Cattle (Production Server):

```bash
# From your local machine
scp -r dist/* murray87@cattle.cse.buffalo.edu:/data/web/CSE442/2026-Spring/cse-442b/frontend/
```

### Step 3: Access Your Application

- **Aptitude:** https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/frontend/
- **Cattle:** https://cattle.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/frontend/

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
