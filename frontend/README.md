# Stock Watchlist - React Frontend

This is the React frontend for the Stock Watchlist application.

## Project Structure

```text
frontend/
├── public/              # Static files
│   ├── favicon.ico     # App icon
├── src/
│   ├── components/      # React components
│   │   ├── WatchlistSection.js      # Watchlist management
│   │   ├── StocksSection.js         # Stock list with search
│   │   ├── StockTable.js            # Sortable stock table
│   │   ├── StockModal.js            # Add stock form
│   │   └── StockDetailModal.js      # Stock detail view
│   ├── App.js          # Main application component
│   ├── App.css         # Global styles
│   └── index.js        # Application entry point
├── index.html          # Vite HTML entry
├── vite.config.mjs     # Vite, API proxy, and Vitest configuration
├── package.json        # Dependencies and scripts
└── README.md          # This file
```

## Development

### Install Dependencies

```bash
npm ci
```

### Start Development Server

```bash
npm start
```

The app will run on [http://localhost:5173](http://localhost:5173) and automatically proxy API requests to the backend at `http://localhost:8000` (see `vite.config.mjs`). Set `VITE_API_TARGET` if the backend uses another URL. The former `REACT_APP_API_TARGET` variable remains supported.

### Build for Production

```bash
npm run build
```

This creates an optimized production build in the `build/` directory, which is served by the FastAPI backend.

### Test and lint

```bash
npm test
npm run lint
```

## Features

- **Watchlist Management**: Create and view multiple watchlists
- **Stock Management**: Add, view, move, and delete stocks
- **Search & Filter**: Search stocks by name, ISIN, or ticker symbol
- **Sorting**: Click column headers to sort the stock table
- **Stock Details**: Click on a stock row to view detailed information
- **Responsive Design**: Works on desktop and mobile devices
- **Admin Panel**: Accessible through the top-right Admin button; provides asset CRUD, archival, ticker import, data-quality status, and single/selected/all reload actions
- **Settings**: The top-right settings menu controls display mode, start page, and theme

The admin and settings behavior is documented in
[`../docs/ADMINISTRATION.md`](../docs/ADMINISTRATION.md).

## API Integration

The frontend communicates with the FastAPI backend using the Fetch API. The base URL is configured to work with both development (via proxy) and production modes.

All API endpoints are documented in the backend's Swagger UI at [http://localhost:8000/docs](http://localhost:8000/docs).

### API base configuration

The frontend uses a centralized `API_BASE` exported from `src/config.js`.

- Development (`npm start`): `API_BASE = '/api'` — requests like `/api/screener/run` are proxied to the backend without the `/api` prefix (see `vite.config.mjs`).
- Production build (`npm run build`): `API_BASE = ''` — the backend serves `frontend/build` and the API from the same origin.
- Override both with `VITE_API_BASE` (for example `https://api.example.com`) if the API runs elsewhere. The former `REACT_APP_API_BASE` variable remains supported.

Examples:

```bash
# Run production build with a real API base
VITE_API_BASE=https://api.stockwatchlist.com npm run build
```

The centralized config helps avoid mismatched URLs across components and keeps dev/prod behavior consistent.

## Technologies

- **React 19**: UI library
- **TanStack React Query v5**: Server-state and API caching
- **CSS3**: Styling (no external CSS framework needed)
- **Vite**: Build tooling and development server
- **Vitest**: Test runner

## Browser Support

The application works in all modern browsers that support ES6+ features.
